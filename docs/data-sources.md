# Data sources

Every file is public. The pipeline fetches each once through `bg.http.fetch` and caches it under `~/Library/Caches/building-gap/raw/`. Layouts below were checked against the real files on 2026-12-13.

## Building Permits Survey (permits)

- URL: `https://www2.census.gov/econ/bps/County/co<YYYY>a.txt`, one file per year. 2000 to 2025 exist. Cache key `bps/co<YYYY>a.txt`.
- Comma separated. Three header lines: two text lines and a blank (a single space in some years).
- Columns 0 to 5: survey year, state FIPS, county FIPS, region, division, county name (padded with spaces).
- Then eight groups of three columns (buildings, units, value). Groups 1 to 4 are 1-unit, 2-units, 3-4 units and 5+ units, imputed to cover places that did not report. Groups 5 to 8 repeat the four sizes with reported figures only ("rep"). The reader uses units from groups 1 to 4, at columns 7, 10, 13 and 16.
- A county with no permit-issuing office has no row in any year. About 70 current counties never appear.
- Rows with county code `000` are state "Balance of State" or "Unorganized Territory" rows (Alaska to 2014, Maine, Michigan, Montana, New Mexico, Oregon). They are dropped.
- Connecticut rows use the eight counties through 2022 and the nine planning regions from 2023. The county rows are dropped. For 2000 to 2022 the regions are summed from the town rows of the place files (next section).

## Building Permits Survey, Connecticut place files

- URL: `https://www2.census.gov/econ/bps/Place/Northeast%20Region/ne<YYYY>a.txt`, 2000 to 2022 checked. Cache key `bps/ne<YYYY>a.txt`.
- Same three header lines. 173 Connecticut rows a year (174 in 2000 to 2004, 172 in 2022): towns, plus the City of Groton and boroughs that issue their own permits.
- Two layouts. 2000 to 2006 (37 columns): column 2 is the 6-digit place ID, 13 the place name, units at 15, 18, 21, 24. 2007 on (40 columns, header has `FIPS MCD`): column 6 is the Census town code, 16 the name, units at 18, 21, 24, 27. Groups are 1-unit, 2-units, 3-4 units, 5+ units, then the same four with `rep` figures, which are not used.
- The place ID in column 2 is the same in every year. Checked 2000 to 2022: no ID changes its town code. Rows sharing a town code (Groton town, City of Groton, Groton Long Point borough) are added together.
- 2000 to 2004 have Bantam borough (ID 017000), which is not in later files and has no town code. It reports zero in each year.
- Checked: the nine regions summed from these files equal the sum of the county file's Connecticut rows in every year 2000 to 2022, in all four size groups.

## Population estimates

Each year comes from one file.

| Years | File | Notes |
|---|---|---|
| 2000 to 2009 | `popest/datasets/2000-2010/intercensal/county/co-est00int-tot.csv` | Wide. `POPESTIMATE2000` to `POPESTIMATE2010`. Has state rows (`SUMLEV` 40). `STATE` and `COUNTY` are not zero padded. Uses 2009 boundaries: Bedford city is separate, Valdez-Cordova and Wade Hampton are old, Shannon is old. |
| 2010 to 2019 | `popest/datasets/2010-2020/intercensal/county/asrh/cc-est2020int-agesex-all.csv` | Long. One row per county and `YEAR` code. Total in `POPESTIMATE`. 17 MB. Codes 2 to 11 are July 1, 2010 to 2019. Code 1 is the April 2010 base and 12 is April 2020. Uses 2020 boundaries, Connecticut counties. |
| 2020 on | `popest/datasets/2020-2025/counties/totals/co-est2025-alldata.csv` | Wide. `POPESTIMATE2020` to `POPESTIMATE2025`. `SUMLEV` is `050`. Connecticut planning regions. |

- The Census publishes no totals file for the 2010 to 2020 intercensal series. The `cc-est2020int-*` files are the only county files in that folder. The age-and-sex file is the smallest.
- Checked: Autauga County July 1 values run 54,828 (2010) to 58,251 (2019) in the intercensal file and 54,761 to 55,769 in the old postcensal file, so the intercensal file has the upward revision toward the 2020 census.
- Connecticut regions before 2020 are sums of town rows (`SUMLEV` 061, state 09, 169 towns). 2000 to 2009: `popest/datasets/2000-2010/intercensal/cities/sub-est00int.csv` (`COUSUB` is the town code, `COUNTY` the old county). 2010 to 2019: `popest/datasets/2010-2020/cities/SUB-EST2020_ALL.csv`, vintage 2020, because no intercensal subcounty file exists for the 2010s. The town rows add up to the state row in both files. The 2000s town rows match the intercensal county totals exactly (asserted in a test). The vintage 2020 rows do not: they run 0.03 percent (2010) to 1.14 percent (2019) below the intercensal county totals and fall about 29,000 from 2014 to 2019 while the intercensal series is flat. So for 2010 to 2019 the towns of each old county are scaled each year to that county's intercensal total (`cc-est2020int-agesex-all.csv`, `YEAR` codes 2 to 11), with whole-person rounding that keeps the sum exact. The scaled regions add up to the intercensal state total in every year, and the same scaled towns are the household weights. 2020 on is not scaled.
- Town to region: `https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2022_Gazetteer/2022_gaz_cousubs_09.txt`, cache key `ct/gaz_cousubs_09.txt`. Tab separated. GEOID is state (2) + region (3) + town code (5). 169 towns, plus one "County subdivisions not defined" water row per region, which is skipped. Region sizes: 110 has 38 towns, 160 has 21, 140, 180 and 190 have 19, 130 has 17, 150 has 16, 170 has 15, 120 has 6.
- Latest vintage is 2025. When a 2026 file appears, change `URL_2020S` and the cache key in `popest.py`.

## Household size and households

The Census Data API, `https://api.census.gov/data/<path>?get=NAME,<variables>&for=county:*`.

| Year | Path | Size | Households |
|---|---|---|---|
| 2000 | `2000/dec/sf1` | `P017001` | `P015001` |
| 2010 | `2010/dec/sf1` | `H012001` | `P018001` |
| 2020 | `2020/dec/dhc` | `H8_001N` / `H9_001N` | `H9_001N` |
| 2009 to 2024 | `<year>/acs/acs5` | `B25010_001E` | `B11001_001E` |

- Every variable name was confirmed in that dataset's `variables.json` (which needs no key).
- 2020 DHC has no average-size variable. `H8_001N` is "total population in occupied housing units" and `H9_001N` is the household total, so size is their ratio.
- ACS 5-year files exist through 2024. The 2025 file returned 404.
- Connecticut regions appear in the API from ACS 2022 (checked with a key: the 2021 table has the eight old counties, 2022 on has 09110 to 09190). Before that Connecticut is in its eight old counties. The reader keeps those rows and builds the regions from them with the population shares of each region in each old county (method in decision 0005 and the `households.py` docstring). It was also run on the real API once (see the Task 3 report, fix round 1).
- ACS marks missing values with large negative numbers. They are skipped.
- **A key is now required.** On 2026-12-13 a request with no key got a 302 to `missing_key.html`, even for one state. The reader adds `&key=` from the `CENSUS_API_KEY` environment variable when set. The key is free, comes by email from the Census, and is never stored in the repo or the cache. With a key, every household table (ACS 2009 to 2024 and the three census years) has been fetched and is in the cache.

## Metro areas

- `https://www2.census.gov/programs-surveys/metro-micro/geographies/reference-files/2023/delineation-files/list1_2023.xlsx` (OMB, July 2023). Cache key `cbsa/list1_2023.xlsx`.
- One sheet, "List 1". Two title lines, then the header on row 3. Column 4 is the type. 393 metropolitan areas; 387 after Puerto Rico is removed. Metropolitan division codes repeat inside a metro and do not split it.
- Connecticut rows carry the planning region codes (110 to 190) in the county column.
- Two notes at the foot of the sheet are skipped (no CBSA code).

## Map shapes

`https://www2.census.gov/geo/tiger/GENZ2023/shp/cb_2023_us_county_20m.zip` (Task 5). It has 3,222 counties including Puerto Rico, and the nine Connecticut planning regions. Minus Puerto Rico it matches the 2025 population file exactly.
