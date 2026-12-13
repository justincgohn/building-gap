# Data dictionary

This file describes the five files in `site/data`. They are written by `uv run python -m bg build`. The map shapes come from `bash pipeline/make_shapes.sh`.

All figures are public Census data. The build reads them into the cache at `~/Library/Caches/building-gap/`. Raw files are never committed.

## How to rebuild

1. Run `bash pipeline/make_shapes.sh` once. It writes `counties.topo.json`.
2. Run the build. Household size needs a Census API key, passed inline:

   `CENSUS_API_KEY=$(security find-generic-password -s building-gap-census-api -a "$USER" -w) uv run python -m bg build`

The build stops without writing if a check fails. The checks are:

- The class cuts and rate breaks from the 2024 county window must equal `GAP_CUTS` and `RATE_BREAKS` in `pipeline/bg/measure.py`.
- Every county in `places.json` must have a map shape, and every shape must have a place.
- The national total must have a value in every window.

## The measure

A window is five calendar years, Y-4 through Y. It is named by its end year Y.

- Permitted (p): new housing units authorized by building permits in the five years. All unit types count.
- Population change: population on July 1 of Y minus population on July 1 of Y-5.
- Homes needed (n): population change divided by average household size in Y. Rounded to a whole number, with halves rounded away from zero.
- Gap: permitted minus needed. Gap per 1,000 is the gap divided by population in Y, times 1,000.

For a metro, population and permits are summed over its counties. Household size is the average of the county sizes, weighted by households. Homes needed is then figured once for the metro. It is not the sum of the county figures.

The nation is figured the same way as a metro, over every county.

## meta.json

| Field | Meaning |
|---|---|
| `generated` | Date of the build, YYYY-MM-DD. |
| `years` | Calendar years in `annual.json`, 2000 to the last year with permits and population. |
| `end_years` | Window end years in `windows.json`, 2005 to the same last year. |
| `classes.gap` | Four cut points in gap per 1,000. They split five classes: Well behind, Behind, About even, Ahead, Well ahead. |
| `classes.rate` | Four breaks in five-year permits per 1,000 residents. They split five classes. |
| `data_through` | Last year read from each source: permits (`bps`), population (`popest`) and the ACS (`acs`). |
| `sources` | Publisher, series and address of each source. |

The first build covers 2000 to 2025. The 2025 window uses 2025 permits and the Vintage 2025 population. The latest ACS is 2024, so the 2024 household size is carried forward to 2025.

## places.json

One entry per place, keyed as follows.

| Key | Place |
|---|---|
| 5 digits | A county, county equivalent or Connecticut planning region, by its 2023 FIPS code. |
| `m` + 5 digits | A 2023 metropolitan statistical area, by its CBSA code. Micropolitan areas are not included. |
| `us` | The nation. |

| Field | Meaning |
|---|---|
| `name` | Census name. |
| `kind` | `county`, `metro` or `nation`. |
| `state` | Postal code. For a metro, the state part of its name, such as `PA-NJ-DE-MD`. Null for the nation. |
| `metro` | For a county in a metro, the metro key. |
| `counties` | For a metro, its county keys. |
| `short` | For a metro, its principal city names. |
| `unavailable_before` | First window end year with figures. Present only when that is after 2005. A year after the last window means no window yet. |
| `note` | One sentence on the place's geography. |

## windows.json

`{end_years, places: {key: {p, n, pop}}}`. Each list has one value per end year. `pop` is population in the end year. When a window is not available, `p` and `n` are both null.

A window is not available when the place did not exist on today's lines in every year of it, or when population or household size is missing. A county with no permit row in a year counts as zero permits for that year.

## annual.json

`{years, places: {key: {sf, u24, u5, pop}}}`. Each list has one value per year.

| Field | Meaning |
|---|---|
| `sf` | Units in single-family buildings. |
| `u24` | Units in buildings with two to four units. |
| `u5` | Units in buildings with five or more units. |
| `pop` | Population on July 1. |

A county's permit values are null before the year it starts on today's lines. A metro's values are null in a year when any of its counties is null.

## counties.topo.json

TopoJSON in unprojected longitude and latitude. Two objects:

- `counties`: one shape per county, `id` is the 5-digit FIPS code. Puerto Rico is left out.
- `states`: counties dissolved by state, `id` is the 2-digit state FIPS code.

The source is the Census 2023 cartographic boundary file at 1:20,000,000, simplified with mapshaper. The file is about 630 KB.

## Places with notes

- Broomfield County, Colorado, was formed in 2001 from parts of Adams, Boulder, Jefferson and Weld counties. The permit file counts it on its own only from 2003. Before that its permits are in the four parents. So all five counties, and the Boulder, Denver and Greeley metros, have windows only from 2007.
- Five Alaska areas split from older ones are on today's lines only from 2014: Hoonah-Angoon, Petersburg, Prince of Wales-Hyder, Skagway and Wrangell. Their windows start in 2018.
- Chugach and Copper River, Alaska, split from Valdez-Cordova. The permit file reports them only from 2023, so they have no window yet. Their first window ends in 2027.
- The nine Connecticut planning regions replaced the counties. Figures before the Census used the regions are summed from each region's towns.
- Bedford County and Alleghany County, Virginia, include the independent cities that joined them, in every year.
- Oglala Lakota County, South Dakota, and Kusilvak Census Area, Alaska, carry their former names' figures.

The nation still counts every permit and resident in these areas in every year. It sums the county files as published, plus the old Alaska areas that have no 2023 place.

## National check

The nation's annual permits were compared with the "United States" row of the Census state annual file.

| Year | Sum of county file | Census U.S. total | Difference | Balance of state rows |
|---|---|---|---|---|
| 2003 | 1,886,534 | 1,889,214 | -2,680 | 2,665 |
| 2013 | 989,979 | 990,822 | -843 | 817 |
| 2024 | 1,475,090 | 1,478,000 | -2,910 | 2,910 |

The reason is the same each year. The county file has "balance of state" rows with county code 000. They hold permits from places that the Census does not assign to a county, mostly in New Mexico, Oregon, Michigan, Maine and Alaska. These rows belong to no county, so the build leaves them out. In 2024 they explain the whole difference. In 2003 and 2013 they explain all but 15 and 26 units. The U.S. row does not include Puerto Rico or the Virgin Islands, and neither does the build.

In every year from 2000 to 2025 the difference is under 0.25 percent.

## Spot checks

Each check shows the raw Census figures and the published result for the window ending 2024. Permits are 2020 to 2024. Population change is July 2019 to July 2024. Household size is ACS 5-year 2024, table B25010.

### Travis County, Texas (48453)

| Year | 1 unit | 2 units | 3 and 4 units | 5 or more |
|---|---|---|---|---|
| 2020 | 10,361 | 218 | 47 | 16,484 |
| 2021 | 9,204 | 310 | 117 | 19,421 |
| 2022 | 7,579 | 260 | 123 | 17,908 |
| 2023 | 4,432 | 222 | 183 | 18,311 |
| 2024 | 4,559 | 226 | 60 | 12,145 |

- Permitted: 122,170.
- Population: 1,269,593 in 2019 and 1,374,921 in 2024, a change of 105,328.
- Household size: 2.23. Homes needed: 105,328 / 2.23 = 47,232.
- Gap: 74,938, or 54.5 per 1,000 residents. Class: Well ahead.

### Philadelphia County, Pennsylvania (42101)

| Year | 1 unit | 2 units | 3 and 4 units | 5 or more |
|---|---|---|---|---|
| 2020 | 983 | 432 | 598 | 3,652 |
| 2021 | 1,553 | 808 | 979 | 21,917 |
| 2022 | 478 | 280 | 431 | 2,034 |
| 2023 | 405 | 180 | 251 | 3,027 |
| 2024 | 539 | 240 | 335 | 1,848 |

- Permitted: 40,970. Over half came in 2021.
- Population: 1,605,405 in 2019 and 1,572,735 in 2024, a change of -32,670.
- Household size: 2.26. Homes needed: -32,670 / 2.26 = -14,456.
- Gap: 55,426, or 35.2 per 1,000 residents. Class: Well ahead.

### McDowell County, West Virginia (54047), a shrinking rural county

| Year | 1 unit | 2 units | 3 and 4 units | 5 or more |
|---|---|---|---|---|
| 2020 | 2 | 0 | 6 | 10 |
| 2021 | 4 | 0 | 0 | 5 |
| 2022 | 4 | 0 | 0 | 0 |
| 2023 | 5 | 0 | 0 | 0 |
| 2024 | 7 | 0 | 0 | 0 |

- Permitted: 43.
- Population: 19,457 in 2019 and 17,186 in 2024, a change of -2,271.
- Household size: 2.44. Homes needed: -2,271 / 2.44 = -931.
- Gap: 974, or 56.7 per 1,000 residents. Class: Well ahead. Rate: 2.5 permits per 1,000, the lowest rate class.

This shows how the measure reads a county that is losing people. Need is negative, so even a few permits put it ahead. The rate view shows how little is being built.

### Austin-Round Rock-San Marcos, Texas metro (m12420)

| County | Population 2019 | Population 2024 | Household size | Households |
|---|---|---|---|---|
| Bastrop (48021) | 94,499 | 115,937 | 2.81 | 36,868 |
| Caldwell (48055) | 45,385 | 52,939 | 2.74 | 16,647 |
| Hays (48209) | 232,520 | 294,339 | 2.61 | 99,849 |
| Travis (48453) | 1,269,593 | 1,374,921 | 2.23 | 583,747 |
| Williamson (48491) | 589,365 | 729,013 | 2.65 | 252,323 |

- Permitted: 206,600 across the five counties.
- Population: 2,231,362 in 2019 and 2,567,149 in 2024, a change of 335,787.
- Household size, weighted by households: 2.4056. Homes needed: 335,787 / 2.4056 = 139,583.
- Gap: 67,017, or 26.1 per 1,000 residents. Class: Well ahead.

The metro need is figured once from the metro totals. It is not the sum of the five county needs.

### The nation

For the window ending 2024: permitted 7,865,881, needed 3,867,173, gap 3,998,708, or 11.8 per 1,000 residents. Population in 2024 was 340,003,797.

For the window ending 2025: permitted 7,824,119, needed 4,036,921, gap 3,787,198, or 11.1 per 1,000 residents.
