# Methodology

This is the source text for the site's methodology page, `site/methodology.html`. The page is the reader's version and carries the live figures. Each live figure on the page is marked with a data attribute, and `site/tests/methodology.test.mjs` recomputes it from `site/data/`. Figures quoted here are from the build of 2026-12-13 (permits and population through 2025, ACS through 2024).

Author: Justin C Gohn CRE MAI.

## Measure

For a place and a window ending in year Y:

| Figure | How it is worked out |
|---|---|
| Homes permitted (p) | Housing units authorized by permit in Y-4 through Y, all structure types |
| Homes needed (n) | pop(Y) / hh(Y) - pop(Y-5) / hh(Y-5), rounded once at the end, half away from zero |
| Gap | p - n |
| Gap per 1,000 | gap / pop(Y) x 1,000 |
| Homes permitted per home needed | p / n, shown only when n is 100 or more |
| Permits per 1,000 | p / pop(Y) x 1,000, the second map view |

pop is the July 1 population estimate. hh is average household size.

Homes needed counts new people and people already there who now live in smaller households. With flat household size it equals population change divided by household size. It can be negative. If household size is missing at either end, homes needed is not available. Both the pipeline and the browser compute it as change / hh(Y) + pop(Y-5) x (1 / hh(Y) - 1 / hh(Y-5)), which is the same number.

The small-number note applies when population is under 10,000 or |n| is under 100.

Worked example, Travis County TX, 2020 to 2024: p = 122,170, n = 116,717, gap = 5,453, population 1,374,921, gap per 1,000 = 4.0 (About even), ratio 1.05. The nation in the same window: 7,865,881 permitted against 8,526,485 needed, a gap of -660,604, or -1.9 per 1,000.

Decision 0001 gives the reasons. `docs/data-dictionary.md` has the field definitions.

## Window

Five permit years, named "the five years through Y" or "Y-4 to Y" (for example 2020 to 2024). Never "Y-5 to Y". The first window ends in 2005 and the last in the latest year with permits and population. The main page opens on the window ending in the last year with a published ACS household size (`data_through.acs` in `meta.json`, now 2024). The window ending 2025 stays on the slider, uses the 2024 household size, and shows a note saying so.

Permits are calendar years. Population is July 1, so the window ending 2024 uses population from July 1, 2019 to July 1, 2024. The population span runs half a year ahead of the permit span. Household size for year Y is the ACS five-year estimate labeled Y, an average over the surveys of Y-4 through Y, not a July 1 figure. Decision 0002.

## Household size

One series, by county and year (decision 0003):

- 2009 on: ACS five-year table B25010. Households from B11001.
- 2000: the 2000 Census size scaled by the county's ACS 2010 size over its 2010 Census size.
- 2001 to 2008: a straight line from the 2000 point to ACS 2009.
- A Census value is used where ACS has none. No county needs this in the current data.
- The latest ACS value is carried forward. 2025 uses ACS 2024.

Known effects:

- The ACS 2010 vintage sits low, so windows starting in 2010 show less household growth. National homes needed through 2015 is 2,573,130, against 3,428,807 through 2014 and 3,127,901 through 2016.
- The bridge can drift in small counties. McDowell County WV: Census 2.42 (2000) and 2.36 (2010), ACS 2010 2.67, so the bridged 2000 point is about 2.74, falling to ACS 2009's 2.38. Its window through 2015 counts 419 homes needed while its population fell.

## Classes

Gap per 1,000, fixed for every window:

| Class | Range | Share of counties, 2020 to 2024 |
|---|---|---|
| Well behind | below -25 | 11.9% |
| Behind | -25 up to, not including, -5 | 23.2% |
| About even | -5 to 5, both included | 21.8% |
| Ahead | above 5, up to and including 25 | 28.4% |
| Well ahead | above 25 | 14.7% |

Cuts are symmetric: the inner cut is the 20th percentile of |gap| to the nearest whole number, the outer the 70th percentile to the nearest 5, both from the 2020 to 2024 county window. Permits per 1,000 breaks are 2, 7, 14 and 25, near the quintiles. Each rate class includes its lower break. The live values are `classes.gap` and `classes.rate` in `site/data/meta.json`.

## Metros and the nation

Metropolitan statistical areas from the July 2023 OMB delineation, one vintage for every year, Puerto Rico left out: 387 metros (decision 0004). A metro sums its counties' permits, population and households. Its household size is the household-weighted average of its counties' sizes, at each end of the window. A metro is available only when all its counties are.

The nation sums every county and the old Alaska areas with no 2023 place. It leaves out balance-of-state permit rows, so its permits run 0.03 to 0.22 percent below the Census U.S. total (under 0.25 percent in every year; see the data dictionary). The build checks its permits against the BPS state-file U.S. total.

Ranked lists use metros of 500,000 people or more in the window's last year, without a small-number note. Rankings leave out places not available for the window, and the rank sentence names the count.

## Geography

The 2023 county set: 3,144 places in the 50 states and D.C., with Connecticut's nine planning regions (decision 0005).

- Merged, added for all years: Bedford city VA into Bedford County; Clifton Forge city VA into Alleghany County.
- Renamed: Shannon SD to Oglala Lakota; Wade Hampton AK to Kusilvak (2015).
- Split: Broomfield CO and its four parents start with the window ending 2007, as do the Boulder, Denver and Greeley metros. The new Alaska areas from the 2013 changes start with the window ending 2018. Chugach and Copper River are not available yet.
- Connecticut regions are rebuilt from towns for permits (to 2022), population (to 2019) and household size (to ACS 2021), so they start with the first window.
- Left out: balance-of-state and unorganized-territory permit rows; Puerto Rico and the Virgin Islands.
- Counties with no permit office in a year count as zero permits.

## Limits

- Ignores demolitions, homes lost to disaster, and obsolescence. Real need is higher than shown everywhere.
- Ignores vacancy.
- Permits are not completions.
- Population growth includes people in group quarters, who do not form households.
- Permit counts include Census imputation.
- Population runs half a year ahead of permits.
- Household size is a five-year survey average with error in small counties, and the pre-2009 bridge can drift.
- The last year's household size is carried forward.
- Metros use 2023 boundaries for every year.

## Sentence rules

All in `site/js/rules.js`, no AI model:

- Direction comes from the class: Well behind and Behind say "fewer", Ahead and Well ahead say "more", About even says "about as many", unless the gap is 100,000 homes or more, where the sentence gives the count.
- Shrinking case (n below zero): "needed no new homes for its growth", the household loss, and the homes it still permitted.
- Population fell but n at or above zero: "Its population fell, but smaller households meant it still needed homes."
- Homes in sentences: nearest thousand at 10,000 and up, hundred from 1,000, ten from 100, exact under 100. An exact count drops "about". One home is "1 home".
- National totals: millions with one decimal at 1 million and up. The national gap: "about" plus two significant figures.
- Per 1,000: one decimal, no sign; "under 0.1" when it rounds to 0.0. Ratio: two decimals. Percentiles: whole numbers.
- Rank: "ahead of X%" at or above the middle, else "behind Y%". Names the count when places are left out.

## Sources

| Key | Series | Data through |
|---|---|---|
| bps | Building Permits Survey, county annual files | 2025 |
| bps_places | Building Permits Survey, Northeast place annual files | 2022 (Connecticut towns) |
| popest | Population Estimates Program, intercensal 2000s and 2010s, Vintage 2025 | 2025 |
| acs | ACS 5-year, B25010 and B11001 | 2024 |
| decennial | 2000 and 2010 SF1, 2020 DHC | 2020 Census |
| cbsa | OMB delineation, July 2023 | July 2023 |
| shapes | Cartographic boundary file, counties, 2023, 1:20m | 2023 |

All from the U.S. Census Bureau. Addresses are in `docs/data-sources.md`. Source lines read "Source: U.S. Census Bureau, <series>. Data through <YYYY>."

## How to cite

The "Cite this view" line, from `site/js/cite.js`:

> The Building Gap: Travis County, TX, the five years through 2024. By Justin C Gohn CRE MAI. https://justincgohn.github.io/building-gap/?place=48453&end=2024

The link always keeps the end year. `view=rate` is added for the permits per 1,000 view. Old `#fips=` and `?metro=` links still open.

## Design

### Type

Body text and headings use Source Serif 4. Labels, tables, chart axes and source lines use IBM Plex Sans. Both are self-hosted WOFF2 files under `site/vendor/fonts/`, licensed under the SIL Open Font License 1.1. No font host is used. Numbers use tabular figures so columns line up.

The type, page furniture and base colors are the house kit shared with Effective Date. They sit in the top part of `site/css/base.css`. Everything specific to this build sits in the "Building Gap" section at the end of that file.

### Base colors

Contrast was computed with the WCAG 2.1 relative luminance formula. The target is 4.5:1 for text and 3:1 for chart marks.

Light mode, paper #F6F1E7:

| Token | Value | Contrast on paper | Use |
|---|---|---|---|
| ink | #1B1A17 | 15.46:1 | Text, rules |
| muted | #5E5A52 | 6.10:1 | Deks, source lines, axes |
| behind (accent) | #9C2F1F | 6.57:1 | Building less than growth needs |
| ahead (compare) | #2F5D7C | 6.26:1 | Building more than growth needs |
| na (faint) | #8A8478 | 3.30:1 | Hatch for "not available", de-emphasized marks |

Dark mode, paper #16150F:

| Token | Value | Contrast on paper | Use |
|---|---|---|---|
| ink | #ECE6D8 | 14.70:1 | Text, rules |
| muted | #A8A193 | 7.13:1 | Deks, source lines, axes |
| behind (accent) | #E07A62 | 6.21:1 | Building less than growth needs |
| ahead (compare) | #86AECB | 7.78:1 | Building more than growth needs |
| na (faint) | #7A7468 | 3.94:1 | Hatch for "not available", de-emphasized marks |

All text colors pass AA. Behind and ahead also pass 4.5:1, so they can label text. The na color is never used for text.

### Map classes

The gap view uses five classes on a diverging scale: brick for behind, slate for ahead, through a pale neutral for about even. The rate view, permits per 1,000 residents, uses five steps of one slate hue, light to dark.

The darkest marks at each end must reach 3:1 against paper. The middle classes are fills, not lines, and are separated from each other by their difference in color, not by contrast with paper.

Gap view, light mode:

| Class | Label | Value | Contrast on paper |
|---|---|---|---|
| 0 | Well behind | #9C2F1F | 6.57:1 |
| 1 | Behind | #D98E78 | 2.31:1 |
| 2 | About even | #E3DACA | 1.23:1 |
| 3 | Ahead | #8DB0C8 | 2.03:1 |
| 4 | Well ahead | #2F5D7C | 6.26:1 |

Gap view, dark mode:

| Class | Label | Value | Contrast on paper |
|---|---|---|---|
| 0 | Well behind | #E07A62 | 6.21:1 |
| 1 | Behind | #9A4A3A | 2.97:1 |
| 2 | About even | #3E3B33 | 1.64:1 |
| 3 | Ahead | #3F6681 | 2.99:1 |
| 4 | Well ahead | #86AECB | 7.78:1 |

Rate view:

| Class | Light value | Contrast on paper | Dark value | Contrast on paper |
|---|---|---|---|---|
| 0 | #E2E8E8 | 1.10:1 | #283036 | 1.36:1 |
| 1 | #AEC4D2 | 1.60:1 | #344F60 | 2.12:1 |
| 2 | #7DA1B9 | 2.43:1 | #4A7590 | 3.69:1 |
| 3 | #4D7895 | 4.21:1 | #6E9CBB | 6.21:1 |
| 4 | #24475F | 8.71:1 | #A9CBE2 | 10.74:1 |

In dark mode the rate scale runs from dark to light, so the strongest class is still the one that stands out most from the paper.

The about-even fill differs from paper by a CIEDE2000 difference of 5.6 in light mode and 12.2 in dark mode. The palest rate class differs from paper by 6.6 in light mode and 11.4 in dark mode. Map counties also carry a thin border, so a pale county is never lost against the page.

"Not available" is a diagonal hatch drawn in the na color, not a sixth fill. It cannot be mistaken for a class.

### Telling classes apart

The measure is the CIEDE2000 color difference between each pair of neighboring classes. The criterion is a difference of at least 10 for every neighboring pair, in normal vision and under the three common color vision differences. The three were simulated with the Machado (2009) matrices at full severity.

Gap view, neighboring pairs (0 and 1, 1 and 2, 2 and 3, 3 and 4):

| Mode | Normal | Protan | Deutan | Tritan |
|---|---|---|---|---|
| Light | 30.5 / 24.9 / 24.2 / 31.4 | 31.8 / 18.9 / 22.2 / 30.2 | 27.7 / 16.7 / 25.3 / 32.2 | 30.5 / 24.1 / 29.7 / 30.8 |
| Dark | 20.8 / 26.4 / 23.7 / 26.2 | 19.8 / 13.0 / 23.7 / 25.5 | 20.5 / 20.1 / 23.8 / 26.6 | 20.8 / 25.8 / 27.9 / 26.1 |

Gap view, the two ends (class 0 and class 4):

| Mode | Normal | Protan | Deutan | Tritan |
|---|---|---|---|---|
| Light | 41.6 | 34.0 | 40.0 | 51.3 |
| Dark | 39.8 | 32.4 | 36.7 | 49.3 |

Rate view, neighboring pairs:

| Mode | Normal | Protan | Deutan | Tritan |
|---|---|---|---|---|
| Light | 11.7 / 11.2 / 14.9 / 17.2 | 10.9 / 10.6 / 14.3 / 17.8 | 12.0 / 11.6 / 15.4 / 16.8 | 12.7 / 11.7 / 14.9 / 17.2 |
| Dark | 11.5 / 13.7 / 14.3 / 13.9 | 11.5 / 14.4 / 14.0 / 13.3 | 11.0 / 13.2 / 14.5 / 14.4 | 13.3 / 14.0 / 14.2 / 14.0 |

Every pair passes. The weakest is the rate view in light mode under protan, classes 1 and 2, at 10.6. The rate view is a single hue, so its steps differ in lightness. Lightness survives every color vision difference, which is why the rate numbers barely move across the columns. The gap view's weakest pair is behind and about even in dark mode under protan, at 13.0.

The two ends of the gap view are brick and slate. They differ in hue, not just lightness, and stay at least 32 apart in every case.

### Print

The print stylesheet sets letter paper with 0.6 inch margins. It hides the search box, the view toggle and all buttons. It keeps every exhibit's source line, the citation and the byline, and it prints the byline's web address. It forces the light colors, including the light class colors, on white paper, even when the screen is in dark mode. White paper is lighter than the screen's paper, so print contrast for text and for the darkest marks is at least as high as the light mode figures above.
