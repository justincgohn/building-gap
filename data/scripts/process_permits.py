#!/usr/bin/env python3
"""
Process Census Building Permits Survey + Population Estimates into
county-level JSON for The Building Gap frontend.

Downloads BPS annual county files (2000-2024) and population estimates,
computes permits per 1,000 population, classifications, and outputs JSON.

Data sources:
- Census BPS: https://www.census.gov/construction/bps/
- Census POPEST: https://www.census.gov/programs-surveys/popest.html
"""

import json
import os
import csv
import io
import urllib.request
from pathlib import Path
from collections import defaultdict

# --- Configuration ---

YEARS = list(range(2000, 2025))  # 2000-2024

BPS_URL = "https://www2.census.gov/econ/bps/County/co{year}a.txt"

POP_URLS = [
    ("2000_2010", "https://www2.census.gov/programs-surveys/popest/datasets/2000-2010/intercensal/county/co-est00int-tot.csv"),
    ("2010_2020", "https://www2.census.gov/programs-surveys/popest/datasets/2010-2020/counties/totals/co-est2020-alldata.csv"),
    ("2020_2024", "https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/counties/totals/co-est2024-alldata.csv"),
]

# FIPS code changes
FIPS_CHANGES = {
    "46113": "46102",  # Shannon County SD → Oglala Lakota County (2015)
    "51515": "51019",  # Bedford city VA → merged into Bedford County (2013)
}

SMALL_COUNTY_POP = 5000

# State FIPS → abbreviation
STATE_FIPS_TO_ABBR = {
    "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA",
    "08": "CO", "09": "CT", "10": "DE", "11": "DC", "12": "FL",
    "13": "GA", "15": "HI", "16": "ID", "17": "IL", "18": "IN",
    "19": "IA", "20": "KS", "21": "KY", "22": "LA", "23": "ME",
    "24": "MD", "25": "MA", "26": "MI", "27": "MN", "28": "MS",
    "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH",
    "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND",
    "39": "OH", "40": "OK", "41": "OR", "42": "PA", "44": "RI",
    "45": "SC", "46": "SD", "47": "TN", "48": "TX", "49": "UT",
    "50": "VT", "51": "VA", "53": "WA", "54": "WV", "55": "WI",
    "56": "WY",
}


def download_file(url, dest):
    """Download a file if not already cached."""
    if dest.exists() and dest.stat().st_size > 0:
        return True
    try:
        print(f"  Downloading {dest.name}")
        urllib.request.urlretrieve(url, str(dest))
        return True
    except Exception as e:
        print(f"  FAILED ({dest.name}): {e}")
        return False


def download_bps(raw_dir):
    """Download all BPS annual county files."""
    bps_dir = raw_dir / "bps"
    bps_dir.mkdir(parents=True, exist_ok=True)
    files = {}
    for year in YEARS:
        url = BPS_URL.format(year=year)
        dest = bps_dir / f"co{year}a.txt"
        if download_file(url, dest):
            files[year] = dest
    return files


def download_pop(raw_dir):
    """Download population estimate files."""
    pop_dir = raw_dir / "pop"
    pop_dir.mkdir(parents=True, exist_ok=True)
    files = {}
    for key, url in POP_URLS:
        dest = pop_dir / f"{key}.csv"
        if download_file(url, dest):
            files[key] = dest
    return files


def fix_fips(fips):
    """Apply FIPS code changes."""
    return FIPS_CHANGES.get(fips, fips)


def safe_int(val):
    """Safely convert a value to int, handling commas and empty strings."""
    if val is None:
        return 0
    s = str(val).strip().replace(',', '')
    if not s or s == '.' or s == 'NA' or s == 'nan':
        return 0
    try:
        return int(float(s))
    except (ValueError, TypeError):
        return 0


def parse_bps_file(filepath, year):
    """Parse a BPS county annual file. Returns {fips: {sf, mf, total}} and county names.

    BPS county files have a two-row header and fixed column positions:
    Col 0: Survey Date, Col 1: State FIPS, Col 2: County FIPS,
    Col 3: Region, Col 4: Division, Col 5: County Name,
    Col 6: 1-unit Bldgs, Col 7: 1-unit Units, Col 8: 1-unit Value,
    Col 9: 2-unit Bldgs, Col 10: 2-unit Units, Col 11: 2-unit Value,
    Col 12: 3-4 unit Bldgs, Col 13: 3-4 unit Units, Col 14: 3-4 unit Value,
    Col 15: 5+ unit Bldgs, Col 16: 5+ unit Units, Col 17: 5+ unit Value,
    Col 18+: "rep" (reported) columns (mirror of above)
    """
    results = {}
    names = {}

    # Fixed column indices
    STATE_IDX = 1
    COUNTY_IDX = 2
    NAME_IDX = 5
    SF_UNITS_IDX = 7
    U2_UNITS_IDX = 10
    U34_UNITS_IDX = 13
    U5_UNITS_IDX = 16
    MIN_COLS = 17

    try:
        with open(filepath, 'r', encoding='latin-1') as f:
            content = f.read()
    except Exception as e:
        print(f"  ERROR reading {filepath.name}: {e}")
        return results, names

    reader = csv.reader(io.StringIO(content))
    rows = list(reader)

    # Skip header rows (row 0: group header, row 1: sub-header, row 2: blank)
    data_rows = [r for r in rows[2:] if len(r) >= MIN_COLS]

    for row in data_rows:
        try:
            st = row[STATE_IDX].strip().zfill(2)
            ct = row[COUNTY_IDX].strip().zfill(3)

            if not st.isdigit() or not ct.isdigit() or ct == '000':
                continue

            fips = fix_fips(st + ct)

            sf = safe_int(row[SF_UNITS_IDX])
            u2 = safe_int(row[U2_UNITS_IDX])
            u34 = safe_int(row[U34_UNITS_IDX])
            u5 = safe_int(row[U5_UNITS_IDX])

            mf = u2 + u34 + u5
            total = sf + mf

            if total <= 0:
                continue

            # Aggregate if FIPS appears multiple times (e.g., from FIPS merges)
            if fips in results:
                results[fips]['sf'] += sf
                results[fips]['mf'] += mf
                results[fips]['total'] += total
            else:
                results[fips] = {'sf': sf, 'mf': mf, 'total': total}

            # Capture county name
            raw_name = row[NAME_IDX].strip()
            if raw_name and fips not in names:
                names[fips] = raw_name

        except (IndexError, ValueError):
            continue

    return results, names


def parse_population(pop_files):
    """Build unified population lookup: {fips: {year: pop}} and county names."""
    pop = defaultdict(dict)
    names = {}

    for key, filepath in pop_files.items():
        try:
            with open(filepath, 'r', encoding='latin-1') as f:
                content = f.read()
        except Exception as e:
            print(f"  ERROR reading {filepath.name}: {e}")
            continue

        reader = csv.DictReader(io.StringIO(content))

        for row in reader:
            state = row.get('STATE', '').strip().zfill(2)
            county = row.get('COUNTY', '').strip().zfill(3)

            if not state.isdigit() or not county.isdigit() or county == '000':
                continue

            fips = fix_fips(state + county)

            # Get county name
            ctyname = row.get('CTYNAME', '').strip()
            stname = row.get('STNAME', '').strip()
            if ctyname and fips not in names:
                abbr = STATE_FIPS_TO_ABBR.get(state, stname[:2])
                names[fips] = f"{ctyname}, {abbr}"

            # Get population estimates for each year
            for col_name, value in row.items():
                if col_name.startswith('POPESTIMATE'):
                    year_str = col_name.replace('POPESTIMATE', '')
                    try:
                        year = int(year_str)
                        val = safe_int(value)
                        if val > 0:
                            pop[fips][year] = val
                    except ValueError:
                        continue

    return dict(pop), names


def build_permits_data(bps_data, pop_data, county_names):
    """Build the final permits_data.json structure."""
    print("  Computing national averages...")

    # Compute national totals per year
    national_avg = {}
    for year in YEARS:
        total_units = 0
        total_pop = 0
        year_data = bps_data.get(year, {})
        for fips, d in year_data.items():
            p = pop_data.get(fips, {}).get(year, 0)
            if p > 0:
                total_units += d['total']
                total_pop += p
        if total_pop > 0:
            national_avg[str(year)] = round(total_units / total_pop * 1000, 2)
        else:
            national_avg[str(year)] = 0

    print("  National averages computed:")
    for y in [2000, 2005, 2010, 2015, 2020, 2024]:
        print(f"    {y}: {national_avg.get(str(y), 'N/A')} per 1K")

    # Collect all FIPS codes that appear in BPS data
    all_fips = set()
    for year_data in bps_data.values():
        all_fips.update(year_data.keys())

    print(f"  Building data for {len(all_fips)} counties...")

    counties = {}
    for fips in sorted(all_fips):
        county_pop = pop_data.get(fips, {})
        name = county_names.get(fips, f"County {fips}")

        # Build time series
        time_series = {}
        for year in YEARS:
            year_data = bps_data.get(year, {})
            if fips in year_data:
                d = year_data[fips]
                p = county_pop.get(year, 0)
                per_1k = round(d['total'] / p * 1000, 2) if p > 0 else 0
                time_series[str(year)] = {
                    'per_1k': per_1k,
                    'total': d['total'],
                    'sf': d['sf'],
                    'mf': d['mf'],
                    'pop': p,
                }

        if not time_series:
            continue

        # Latest year with data
        latest_year = max(time_series.keys())
        latest = time_series[latest_year]

        # Peak year (by per_1k)
        years_with_data = {y: ts for y, ts in time_series.items() if ts['per_1k'] > 0}
        if years_with_data:
            peak_year = max(years_with_data.keys(), key=lambda y: years_with_data[y]['per_1k'])
            peak_per_1k = years_with_data[peak_year]['per_1k']
        else:
            peak_year = latest_year
            peak_per_1k = 0

        # Classification (based on latest year)
        nat_avg_latest = national_avg.get(latest_year, 0)
        if nat_avg_latest > 0:
            ratio = latest['per_1k'] / nat_avg_latest
        else:
            ratio = 1.0

        if ratio < 0.5:
            classification = "Underbuilding"
        elif ratio < 0.8:
            classification = "Below Average"
        elif ratio <= 1.2:
            classification = "On Pace"
        elif ratio <= 2.0:
            classification = "Building Boom"
        else:
            classification = "Surge"

        # Consecutive years under national avg (counting back from latest)
        consecutive_under = 0
        for y in sorted(time_series.keys(), reverse=True):
            nat = national_avg.get(y, 0)
            per1k = time_series[y]['per_1k']
            if nat > 0 and per1k < nat:
                consecutive_under += 1
            else:
                break

        # Small county flag
        latest_pop = latest.get('pop', 0)
        small = latest_pop > 0 and latest_pop < SMALL_COUNTY_POP

        counties[fips] = {
            'name': name,
            'latest_per_1k': latest['per_1k'],
            'percentile': 0,  # computed below
            'classification': classification,
            'consecutive_under': consecutive_under,
            'peak_year': int(peak_year),
            'peak_per_1k': peak_per_1k,
            'small_county': small,
            'time_series': time_series,
        }

    # Compute percentiles (based on latest_per_1k, excluding small counties)
    print("  Computing percentiles...")
    values = sorted([
        c['latest_per_1k'] for c in counties.values()
        if not c['small_county'] and c['latest_per_1k'] > 0
    ])
    n = len(values)
    for fips, data in counties.items():
        val = data['latest_per_1k']
        count_below = sum(1 for v in values if v < val)
        data['percentile'] = round((count_below / n) * 100) if n > 0 else 50

    return {
        'meta': {
            'years': YEARS,
            'national_avg': national_avg,
        },
        'counties': counties,
    }


def build_county_list(counties_data):
    """Build autocomplete county list."""
    county_list = []
    for fips, data in sorted(counties_data.items()):
        name = data['name']
        parts = name.rsplit(', ', 1)
        state = parts[1] if len(parts) > 1 else ''
        county_list.append({
            'fips': fips,
            'name': name,
            'state': state,
        })
    return county_list


def save_json(data, path):
    """Save data as compact JSON."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, 'w') as f:
        json.dump(data, f, separators=(',', ':'))
    size_mb = path.stat().st_size / (1024 * 1024)
    print(f"  Saved {path} ({size_mb:.1f} MB)")


def main():
    script_dir = Path(__file__).parent
    raw_dir = script_dir.parent / "raw"
    processed_dir = script_dir.parent / "processed"
    docs_data_dir = script_dir.parent.parent / "docs" / "data"

    print("=" * 60)
    print("The Building Gap — Data Pipeline")
    print("=" * 60)

    # Step 1: Download BPS files
    print("\n[1/6] Downloading BPS county annual files...")
    bps_files = download_bps(raw_dir)
    print(f"  Downloaded {len(bps_files)} BPS files")

    # Step 2: Download population files
    print("\n[2/6] Downloading population estimate files...")
    pop_files = download_pop(raw_dir)
    print(f"  Downloaded {len(pop_files)} population files")

    # Step 3: Parse population data
    print("\n[3/6] Parsing population estimates...")
    pop_data, pop_names = parse_population(pop_files)
    print(f"  Parsed population for {len(pop_data)} counties")

    # Step 4: Parse BPS files
    print("\n[4/6] Parsing BPS files...")
    bps_data = {}  # {year: {fips: {sf, mf, total}}}
    bps_names = {}
    for year in YEARS:
        if year in bps_files:
            year_results, year_names = parse_bps_file(bps_files[year], year)
            bps_data[year] = year_results
            bps_names.update(year_names)
            print(f"  {year}: {len(year_results)} counties")
        else:
            print(f"  {year}: NO FILE")

    # Merge county names (prefer population data names, fall back to BPS names)
    county_names = {}
    # First add BPS names
    for fips, raw_name in bps_names.items():
        abbr = STATE_FIPS_TO_ABBR.get(fips[:2], '')
        if abbr and ', ' not in raw_name:
            county_names[fips] = f"{raw_name}, {abbr}"
        else:
            county_names[fips] = raw_name
    # Override with population names (more complete)
    county_names.update(pop_names)

    # Step 5: Build output
    print("\n[5/6] Computing metrics...")
    permits_data = build_permits_data(bps_data, pop_data, county_names)
    print(f"  Total counties in output: {len(permits_data['counties'])}")

    # Step 6: Save JSON
    print("\n[6/6] Saving JSON output...")
    save_json(permits_data, processed_dir / "permits_data.json")
    save_json(permits_data, docs_data_dir / "permits_data.json")

    county_list = build_county_list(permits_data['counties'])
    save_json(county_list, processed_dir / "county_list.json")
    save_json(county_list, docs_data_dir / "county_list.json")

    # Spot checks
    print("\n" + "=" * 60)
    print("SPOT CHECKS")
    print("=" * 60)
    spot_checks = ["42101", "04013", "48453", "16001", "06075"]
    labels = ["Philadelphia PA", "Maricopa AZ", "Travis TX", "Ada ID", "San Francisco CA"]
    for fips, label in zip(spot_checks, labels):
        if fips in permits_data['counties']:
            d = permits_data['counties'][fips]
            print(f"\n  {d['name']} ({fips}) — expected: {label}")
            print(f"    Latest per 1K: {d['latest_per_1k']}")
            print(f"    Classification: {d['classification']}")
            print(f"    Percentile: {d['percentile']}")
            print(f"    Peak year: {d['peak_year']} ({d['peak_per_1k']} per 1K)")
            print(f"    Consecutive under avg: {d['consecutive_under']}")
            ts = d['time_series']
            years_avail = sorted(ts.keys())
            print(f"    Years with data: {years_avail[0]}-{years_avail[-1]} ({len(years_avail)} years)")
        else:
            print(f"\n  {fips} ({label}): NOT FOUND")

    print(f"\nTotal counties: {len(permits_data['counties'])}")
    print("Done!")


if __name__ == "__main__":
    main()
