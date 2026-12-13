# 0005. Geography: the 2023 county set

Date: 2026-12-13

## Context

County boundaries change. Connecticut replaced its counties with planning regions in the 2020s data. Other cases include Broomfield CO (2001), Bedford city VA (2013), Shannon to Oglala Lakota SD (2015) and Alaska borough changes. The map shapes must match the data, or a place is drawn that has no figures, or the reverse.

The old site loaded `us-atlas` from a CDN. That file uses the pre-2022 Connecticut counties, so it cannot match a 2023 set.

## Decision

All data and the map use the 2023 county and Connecticut planning region set.

- Map shapes: the Census cartographic boundary file for 2023, counties at 1:20m (`cb_2023_us_county_20m.zip`), simplified with mapshaper into TopoJSON with a `states` mesh. This replaces `us-atlas` from spec section 7.1. Same publisher, same projection.
- A county that merged into a current county is added to it for all years.
- A current county split out of an old one shows "not available" for windows that need years before the split.
- Connecticut planning regions show "not available" where the source series lacks them.
- A place that is "not available" for a window is left out of that window's rankings and percentiles.

## Cases found

The 2023 set is 3,144 places: the 50 states and D.C., with Connecticut's nine planning regions. It equals the county list in the 2025 population file and the 2023 cartographic boundary file, less Puerto Rico. Every source code was checked against it. These are all the differences. The code is `pipeline/bg/geography.py`.

Merged into a current county, added to it for all years:

- Bedford city VA (51515) into Bedford County (51019). Merged in 2013. The permit file has the city to 2012. The 2000s population file has it apart, so it is added for 2000 to 2009. The 2010s and later files already include it.
- Clifton Forge city VA (51560) into Alleghany County (51005). Merged in 2001. In the permit file for 2000 and 2001 only. The 2000s population file already includes it.

Renamed, same area:

- Shannon County SD (46113) is Oglala Lakota (46102), from 2015.
- Wade Hampton Census Area AK (02270) is Kusilvak (02158), from 2015.

Split, so the new places start later:

- Broomfield CO (08014) was cut from Adams, Boulder, Jefferson and Weld in 2001. The permit file lists it from 2003. Before that its permits sit inside the four parents, while the population series already use the new lines. Broomfield and the four parents are not available for windows that need permits before 2003. Their first window ends in 2007.
- Alaska boroughs the permit file reports on old lines to 2012: Prince of Wales-Outer Ketchikan, Skagway-Hoonah-Angoon, Wrangell-Petersburg. The new areas (Prince of Wales-Hyder, Hoonah-Angoon, Skagway, Petersburg, Wrangell) start in 2014. Their first window ends in 2018.
- Valdez-Cordova AK (02261) split into Chugach (02063) and Copper River (02066) in 2019. The permit file reports it whole to 2022. Chugach starts in 2023 and Copper River has no permit rows. Both are unavailable for every window the data supports (the first would end in 2027).

Replaced, Connecticut:

- The eight counties (09001 to 09015) were replaced by nine planning regions (09110 to 09190). No county falls inside one region. The permit file uses regions from 2023, and the 2020 population vintage from 2020, but the 2021 and 2022 permit rows are on counties. The first window with five permit years on regions would end in 2027, so the nine regions are unavailable in every window the data supports today. The old counties are not shown. The five Connecticut metros are unavailable for the same reason.

Dropped, not places:

- Rows with county code 000: Alaska, Michigan, Montana, New Mexico and Oregon "Balance of State", and Maine "Unorganized Territory". Their permits cannot be given to a county. The methodology page says so.
- Puerto Rico and the Virgin Islands (state codes 72, 52, and a stray 43 in the 2000 permit file). The site covers the 50 states and D.C.

Counties absent from the permit file in a year (most of them in Texas, Kentucky, New Mexico and Nebraska) have no permit-issuing office. The measure step counts them as zero permits.

## Consequences

- Shapes, permits, population and metros all share one key set.
- Some places have gaps in early windows. The map hatches them and the detail says why in one line.
- The methodology page lists every case.
