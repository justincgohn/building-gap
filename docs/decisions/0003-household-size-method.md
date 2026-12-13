# 0003. Household size method

Date: 2026-12-13

## Context

Homes needed is population change divided by average household size. Household size changes slowly but not never. The Census Bureau publishes it for the 2000, 2010 and 2020 censuses and, from 2009, in the American Community Survey (ACS) five-year estimates. Metros need one figure for all their counties.

## Decision

Use each county's own average household size, by year.

- 2000: decennial census, SF1 `P017001`.
- 2010: decennial census, SF1 `H012001`.
- 2020: decennial census, DHC. The file has no average-size variable, so size is `H8_001N` (population in households) divided by `H9_001N` (households).
- 2009 on: ACS five-year `B25010_001E`, dated to the last year of the estimate.
- Census years win over the ACS in 2010 and 2020.
- Between published points, a straight line. After the last point, the latest value carried forward.
- A window uses the value for its end year Y.

Households for metro weights come from `P015001` (2000), `P018001` (2010), `H9_001N` (2020) and ACS `B11001_001E`.

A metro's household size is the household-weighted average of its counties. Metro homes needed is metro population change divided by that figure. It is not the sum of the county figures.

The pipeline build confirmed every variable name above in each dataset's `variables.json`. `H012001` and `P018001` for 2010, `P017001` and `P015001` for 2000, `B25010_001E` and `B11001_001E` for ACS all exist as named.

## Consequences

- Household size is an estimate and carries survey error in small counties.
- The straight line hides year-to-year change between published points.
- Metro and county figures can differ slightly from a sum of counties. The methodology page says so.
- The Census API now redirects a request with no key to a "Missing Key" page (checked 2026-12-13). The reader sends a free key from the `CENSUS_API_KEY` environment variable when one is set. The key is never stored in the repo. Without it the household step cannot run. About 20 calls are needed in all, far under the daily limit.
