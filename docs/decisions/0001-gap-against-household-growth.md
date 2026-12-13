# 0001. Measure the gap against household growth

Date: 2026-12-13. Revised the same day: homes needed now counts household growth, not population growth alone.

## Context

The old site colored each county by residential permits per 1,000 residents. That shows where building is busy. It does not show whether building keeps up with demand.

A shrinking county that permits little showed as "Underbuilding". A fast-growing county that permitted twice the national rate showed as a "Building Boom" while it fell behind its own growth.

## Decision

The main measure compares homes permitted with homes needed.

- Homes permitted: housing units authorized by permit in the window, all structure types.
- Homes needed: the growth in households over the window. For a window ending in year Y it is population in Y divided by average household size in Y, minus population in Y-5 divided by average household size in Y-5. It is rounded once, at the end, to a whole number, with halves rounded away from zero. It can be negative. If household size is missing for either year, homes needed is not available.
- For a metro or the nation, household size for each year is the average of the county sizes weighted by that year's households. Homes needed is figured once from those totals. It is not the sum of the county figures.
- The gap: homes permitted minus homes needed. Positive means building ahead of growth. Negative means falling behind.
- Gap per 1,000 residents: the gap divided by the population at the end of the window, times 1,000. The map and the rankings use this, so places of any size compare.
- Homes permitted per home needed: shown only when homes needed is 100 or more. It is never computed for flat or shrinking places.

### Why household growth

The first version divided population change by household size in Y. That counts homes for new people only. It treated the people already there as if they needed no more homes, even when they were spreading into more, smaller households.

That reading did not match the country. Under population growth alone, 81% of counties read ahead for 2020 to 2024. The nation read 11.8 per 1,000 ahead: 7.87 million homes permitted against 3.87 million needed. Over the same years the ACS count of households grew by about 8.4 million, from 120.8 million (ACS 2019) to 129.2 million (ACS 2024). The homes those households live in had to come from somewhere.

Shrinking household size is real demand. Children move out. People live longer, often alone. Couples split. Each of those is a new household that needs a home, with no change in population. Household growth counts it. Population growth does not.

When household size does not change, the new formula gives the same answer as the old one. The difference is only the change in household size.

Five map classes: Well behind, Behind, About even, Ahead, Well ahead. The cut points are fixed in gap per 1,000 for all years, so a color means the same thing in 2007 and 2024.

### Class cut points

The cut points are -25, -5, 5 and 25 homes per 1,000 residents. They were set on 2026-12-13 from the window 2020 to 2024, across the 3,142 counties and planning regions with a value. (Chugach and Copper River, Alaska, have no 2024 window. They start in 2023.) `measure.class_cuts()` computes them and `measure.GAP_CUTS` holds them. They replace -20, -5, 5 and 20, which were set the same day under population growth alone.

| Class | Gap per 1,000 | Counties, 2020 to 2024 |
|---|---|---|
| Well behind | under -25 | 11.9% |
| Behind | -25 to under -5 | 23.2% |
| About even | -5 to 5 | 21.8% |
| Ahead | over 5 to 25 | 28.4% |
| Well ahead | over 25 | 14.7% |

The 2024 county distribution of gap per 1,000:

| Percentile | 5th | 10th | 15th | 25th | 50th | 75th | 85th | 90th | 95th |
|---|---|---|---|---|---|---|---|---|---|
| Gap per 1,000 | -44.2 | -28.5 | -20.5 | -11.0 | 1.7 | 15.1 | 24.6 | 33.0 | 47.3 |

46% of counties are below zero. The distribution is close to even on the two sides, with a longer tail on the behind side.

How they were chosen:

- The cuts must be symmetric, so a step means the same distance behind as ahead.
- So the cuts come from the size of the gap, ignoring its sign. The outer cut is the 70th percentile of the size (22.6), rounded to the nearest 5. That aims for about 30% in the two Well classes taken together, 15% a side. The result is 26.6%: 14.7% Well ahead and 11.9% Well behind.
- The inner cut is the 20th percentile of the size (4.6), rounded to a whole number. A gap of 5 per 1,000 over five years is one home per 1,000 residents a year. That is small next to what the measure leaves out (demolitions, vacancy, the lag from permit to completion). Calling such a place ahead or behind would claim more than the data shows. So places within 5 either way are About even. That is about a fifth of counties.
- Exactly 5 or -5 is About even. Exactly 25 is Ahead and exactly -25 is Behind.
- The cuts are fixed for every year. The same cuts give 23.6% About even in the window ending 2010 and 21.8% in the one ending 2024.

### Rate-view breaks

The second view colors five-year permits per 1,000 residents in five classes. The breaks are 2, 7, 14 and 25. They use permits only, so the change to homes needed did not move them. They are the quintiles of the same 2024 county distribution (2.4, 7.0, 13.5 and 25.2), each rounded to a whole number. `measure.rate_breaks()` computes them and `measure.RATE_BREAKS` holds them. Each class includes its lower break. The national figure for 2020 to 2024 is 23.1 per 1,000, in the fourth class, close to the top break.

The 2024 county distribution of five-year permits per 1,000:

| Percentile | 10th | 20th | 25th | 40th | 50th | 60th | 75th | 80th | 90th |
|---|---|---|---|---|---|---|---|---|---|
| Permits per 1,000 | 0.5 | 2.4 | 3.5 | 7.0 | 10.1 | 13.5 | 20.8 | 25.2 | 38.2 |

The old permits-per-1,000 measure stays as a second map view. It uses single-hue colors and amount labels, never "behind" or "ahead".

The measure ignores demolitions, vacancy, the lag between permit and completion, group quarters and Census imputation. The methodology page states each limit.

## Consequences

- A shrinking county can still need homes if its households shrink faster than its population. Philadelphia lost 32,670 people from 2019 to 2024 but needed 66,330 homes. It reads Behind.
- A shrinking county whose household size holds or rises reads as ahead when it permits homes, which is true: it permitted more than its household growth called for.
- A reader gets an answer to "enough for its growth?" and not only "how busy?".
- Real need is higher than shown everywhere, because demolitions and obsolescence are not counted.
- The figures depend on household size estimates at both ends of the window (decision 0003). Small changes in household size move homes needed a lot, because they apply to the whole population. In a small county the ACS figure carries wide survey error.
- Household size comes from one series, the ACS, from 2009 on (decision 0003). So a window that starts or ends on a Census year does not jump. With the earlier mixed series the nation read -1.9 per 1,000 for the window ending 2024 and +8.0 for 2025. With one series it reads -1.9 and 0.0. The class cuts did not change: the 2024 window uses ACS 2019 and ACS 2024 under both methods.
