# 0003. Household size method

Date: 2026-12-13

## Context

Homes needed is the growth in households: population divided by average household size at the end of the window, minus the same at the start (decision 0001). Household size changes slowly but not never. The Census Bureau publishes it for the 2000, 2010 and 2020 censuses and, from 2009, in the American Community Survey (ACS) five-year estimates. Metros need one figure for all their counties.

## Decision

Use each county's own average household size, by year, from one series.

- 2009 on: ACS five-year `B25010_001E` only, dated to the last year of the estimate. The 2010 and 2020 Census values do not replace it.
- Before 2009: one bridged point for 2000. Size in 2000 = Census 2000 size times (ACS 2010 size divided by Census 2010 size), for that place. If the place lacks any of those three values, the Census 2000 size is used as published. Every county had all three in the 2026-12-13 build, so none was left unscaled.
- Census 2000 size comes from SF1 `P017001`, Census 2010 size from SF1 `H012001`.
- Between points, a straight line. That includes 2000 to 2009. After the last ACS year, the latest value is carried forward. Before a place's first point, its first value is carried back.
- A Census point (2010 or 2020) is used only where a place has no ACS value for that year. No county needed this in the 2026-12-13 build. The 2020 Census (DHC, `H8_001N` divided by `H9_001N`) is still read for this fallback.
- A window ending in Y uses the values for Y and for Y-5.

Why one series. The Census and the ACS measure household size at different levels. The Census counts everyone on one day. The ACS is a survey averaged over five years. The decennial values sit below the nearby ACS values. Mixing them made a step at each Census year. For the nation the weighted size went 2.6219 (ACS 2019), 2.5486 (Census 2020), 2.5956 (ACS 2021). That step of about 0.07 at 2020 moved the national gap by about 10 per 1,000 in one year: -1.9 for the window ending 2024 and +8.0 for the window ending 2025. Homes needed uses size at both ends of a window, so any window that started or ended on a Census year jumped. With one series the national size runs 2.6219, 2.6032, 2.5956 for 2019 to 2021, and the window ending 2025 reads 0.0.

The bridge keeps the 2000 point in use. Without it the line from 2000 to 2009 would run from the Census level to the ACS level and show a rise in size that is only the change of source.

Connecticut planning regions. The ACS lists the regions only from 2022. For earlier years a region's size and households come from the old Connecticut counties, weighted by the region's population in each (see `pipeline/bg/households.py`). The old counties get the same one-series treatment: ACS 2009 to 2021, a bridged 2000 point, and Census points only for years with no ACS value. Where a region has its own ACS point, that wins.

Other places with no ACS for some years follow the same rules. Chugach and Copper River, Alaska, first appear in ACS 2020, so their 2020 value is carried back. They have no window ending before 2028, because their population starts in 2023, but their households enter the national weights.

Households for metro weights come from ACS `B11001_001E` for 2009 on, and from Census 2000 `P015001` before that, not scaled. Households run in a straight line from the Census 2000 count to the ACS 2009 count. `P018001` (2010) and `H9_001N` (2020) are used only in the fallback above.

A metro's household size is the household-weighted average of its counties, worked out separately for Y and for Y-5. Metro homes needed is metro population divided by that figure in Y, minus the same in Y-5. It is not the sum of the county figures.

The pipeline build confirmed every variable name above in each dataset's `variables.json`. `H012001` and `P018001` for 2010, `P017001` and `P015001` for 2000, `B25010_001E` and `B11001_001E` for ACS all exist as named.

## Consequences

- Household size is an estimate and carries survey error in small counties.
- The straight line from 2000 to 2009 hides year-to-year change in that span.
- ACS five-year values overlap, so each year's value shares four years of survey with the one before. Year-to-year change is smooth but late.
- The decennial counts, the most complete measure, are not used directly after 2000. The series is consistent rather than tied to the Census level.
- Revised 2026-12-13 from a mixed series where Census years won. See the reasons above.
- Metro and county figures can differ slightly from a sum of counties. The methodology page says so.
- The ACS 2010 five-year vintage sits low. A low size in 2010 means more households in 2010, so the window that starts in 2010 shows less household growth. For the nation, homes needed for the five years through 2015 is about 2.6 million, against about 3.4 million through 2014 and 3.1 million through 2016. The dip comes from the survey series, not from a real slowdown in household growth.
- The bridge can drift in small counties. McDowell County, WV is the clearest case. Its Census sizes are 2.42 (2000) and 2.36 (2010), but its ACS 2010 size is 2.67, so the bridged 2000 point is about 2.74. ACS 2009 is 2.38, so the straight line falls from 2.74 to 2.38 over 2000 to 2009. The ACS jumps back up to 2.62 in 2011. In the five years through 2015 its population fell from 22,144 to 20,822, yet the measure counts 419 homes needed.
- The Census fallback (a Census size where ACS has no value) is in the code but affects no county in the current data.
- Household size for 2025 is the latest ACS value (2024) carried forward. Windows ending in 2025 therefore count population change at a fixed end size.
- The Census API now redirects a request with no key to a "Missing Key" page (checked 2026-12-13). The reader sends a free key from the `CENSUS_API_KEY` environment variable when one is set. The key is never stored in the repo. Without it the household step cannot run. About 20 calls are needed in all, far under the daily limit.
