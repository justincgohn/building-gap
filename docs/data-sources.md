# Data sources

Every file is public. The pipeline fetches each once through `bg.http.fetch` and caches it under `~/Library/Caches/building-gap/raw/`. Layouts below were checked against the real files on 2026-12-13.

## Building Permits Survey (permits)

- URL: `https://www2.census.gov/econ/bps/County/co<YYYY>a.txt`, one file per year. 2000 to 2025 exist. Cache key `bps/co<YYYY>a.txt`.
- Comma separated. Three header lines: two text lines and a blank (a single space in some years).
- Columns 0 to 5: survey year, state FIPS, county FIPS, region, division, county name (padded with spaces).
- Then eight groups of three columns (buildings, units, value). Groups 1 to 4 are 1-unit, 2-units, 3-4 units and 5+ units, imputed to cover places that did not report. Groups 5 to 8 repeat the four sizes with reported figures only ("rep"). The reader uses units from groups 1 to 4, at columns 7, 10, 13 and 16.
- A county with no permit-issuing office has no row in any year. About 70 current counties never appear.
- Rows with county code `000` are state "Balance of State" or "Unorganized Territory" rows (Alaska to 2014, Maine, Michigan, Montana, New Mexico, Oregon). They are dropped.
- Connecticut rows use the eight counties through 2022 and the nine planning regions from 2023.

## Population estimates

Each year comes from one file.

| Years | File | Notes |
|---|---|---|
| 2000 to 2009 | `popest/datasets/2000-2010/intercensal/county/co-est00int-tot.csv` | Wide. `POPESTIMATE2000` to `POPESTIMATE2010`. Has state rows (`SUMLEV` 40). `STATE` and `COUNTY` are not zero padded. Uses 2009 boundaries: Bedford city is separate, Valdez-Cordova and Wade Hampton are old, Shannon is old. |
| 2010 to 2019 | `popest/datasets/2010-2020/intercensal/county/asrh/cc-est2020int-agesex-all.csv` | Long. One row per county and `YEAR` code. Total in `POPESTIMATE`. 17 MB. Codes 2 to 11 are July 1, 2010 to 2019. Code 1 is the April 2010 base and 12 is April 2020. Uses 2020 boundaries, Connecticut counties. |
| 2020 on | `popest/datasets/2020-2025/counties/totals/co-est2025-alldata.csv` | Wide. `POPESTIMATE2020` to `POPESTIMATE2025`. `SUMLEV` is `050`. Connecticut planning regions. |

- The Census publishes no totals file for the 2010 to 2020 intercensal series. The `cc-est2020int-*` files are the only county files in that folder. The age-and-sex file is the smallest.
- Checked: Autauga County July 1 values run 54,828 (2010) to 58,251 (2019) in the intercensal file and 54,761 to 55,769 in the old postcensal file, so the intercensal file has the upward revision toward the 2020 census.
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
- ACS marks missing values with large negative numbers. They are skipped.
- **A key is now required.** On 2026-12-13 a request with no key got a 302 to `missing_key.html`, even for one state. The reader adds `&key=` from the `CENSUS_API_KEY` environment variable when set. The key is free, comes by email from the Census, and is never stored in the repo or the cache. No household table has been fetched yet for that reason.

## Metro areas

- `https://www2.census.gov/programs-surveys/metro-micro/geographies/reference-files/2023/delineation-files/list1_2023.xlsx` (OMB, July 2023). Cache key `cbsa/list1_2023.xlsx`.
- One sheet, "List 1". Two title lines, then the header on row 3. Column 4 is the type. 393 metropolitan areas; 387 after Puerto Rico is removed. Metropolitan division codes repeat inside a metro and do not split it.
- Connecticut rows carry the planning region codes (110 to 190) in the county column.
- Two notes at the foot of the sheet are skipped (no CBSA code).

## Map shapes

`https://www2.census.gov/geo/tiger/GENZ2023/shp/cb_2023_us_county_20m.zip` (Task 5). It has 3,222 counties including Puerto Rico, and the nine Connecticut planning regions. Minus Puerto Rico it matches the 2025 population file exactly.
