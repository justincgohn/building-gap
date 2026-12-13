# 0003. Household size method

Date: 2026-12-13

## Context

Homes needed is the growth in households: population divided by average household size at the end of the window, minus the same at the start (decision 0001). Household size changes slowly but not never. The Census Bureau publishes it for the 2000, 2010 and 2020 censuses and, from 2009, in the American Community Survey (ACS) five-year estimates. Metros need one figure for all their counties.

## Decision

Use each county's own average household size, by year.

- 2000: decennial census, SF1 `P017001`.
- 2010: decennial census, SF1 `H012001`.
- 2020: decennial census, DHC. The file has no average-size variable, so size is `H8_001N` (population in households) divided by `H9_001N` (households).
- 2009 on: ACS five-year `B25010_001E`, dated to the last year of the estimate.
- Census years win over the ACS in 2010 and 2020.
- Between published points, a straight line. After the last point, the latest value carried forward.
- A window ending in Y uses the values for Y and for Y-5.

Households for metro weights come from `P015001` (2000), `P018001` (2010), `H9_001N` (2020) and ACS `B11001_001E`.

A metro's household size is the household-weighted average of its counties, worked out separately for Y and for Y-5. Metro homes needed is metro population divided by that figure in Y, minus the same in Y-5. It is not the sum of the county figures.

The pipeline build confirmed every variable name above in each dataset's `variables.json`. `H012001` and `P018001` for 2010, `P017001` and `P015001` for 2000, `B25010_001E` and `B11001_001E` for ACS all exist as named.

## Consequences

- Household size is an estimate and carries survey error in small counties.
- The straight line hides year-to-year change between published points.
- The decennial counts in 2010 and 2020 sit below the nearby ACS values. Homes needed uses size at both ends of a window, so a window that starts or ends on a Census year can jump against its neighbors. For the nation, size is 2.6219 in 2019, 2.5486 in 2020 and 2.5956 in 2021 (weighted). This was noted on 2026-12-13 and not changed.
- Metro and county figures can differ slightly from a sum of counties. The methodology page says so.
- The Census API now redirects a request with no key to a "Missing Key" page (checked 2026-12-13). The reader sends a free key from the `CENSUS_API_KEY` environment variable when one is set. The key is never stored in the repo. Without it the household step cannot run. About 20 calls are needed in all, far under the daily limit.
