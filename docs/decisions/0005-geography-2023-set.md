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
- Connecticut planning regions are rebuilt from towns for the years before the Census files carry them (see the Connecticut case below), so they are available from the first window.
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

- The eight counties (09001 to 09015) were replaced by nine planning regions (09110 to 09190). No county falls inside one region, so the old counties have no place in the 2023 set and are not shown. A region is made of whole towns, so the regions are rebuilt for the early years from town data.
- Permits: from 2023 the county file lists the regions. For 2000 to 2022 the regions are the sum of the Connecticut rows in the Northeast place files (`ne<YYYY>a.txt`). Places inside a town (the City of Groton, boroughs) share the town's code and are added to it. 2007 on has the Census town code in the file. 2000 to 2006 have none, so the town code comes from the same 6-digit place ID in the 2007 file. One place has no code that way: Bantam borough in 2000 to 2004. It reported zero permits in each of those years and is skipped. A place with permits and no code stops the build. Check: the nine regions sum to the Connecticut county rows exactly, in every year from 2000 to 2022.
- Population: 2000 to 2009 is the sum of the town rows of the 2000s intercensal subcounty file, which matches the county file's Connecticut total exactly. 2010 to 2019 starts from the town rows of the vintage 2020 subcounty file, because the Census publishes no intercensal subcounty file for the 2010s. That file is not tied to the 2020 census. It runs 0.03 percent under the intercensal county total in 2010 and 1.14 percent under in 2019, and Connecticut falls about 29,000 from 2014 to 2019 where the intercensal series is flat. Left alone it would show false change in every window that crosses 2019 to 2020. So each year the towns of each old county are scaled to that county's intercensal total (whole people, exact sum), then summed into regions. The scaled regions add up to the intercensal state total in every year. The household weights use the same scaled towns. 2020 on comes from the county file, which already has regions.
- Town to region: the 2022 Census Gazetteer county subdivision file for Connecticut (169 towns). The region code sits in the county position of the GEOID. Nothing is typed by hand.
- Households: the household API tables list Connecticut in old counties until ACS 2021 (the 2022 table is the first with regions). For those years a region's average size is the average of the old counties' sizes weighted by the region's population in each old county, and its households are that population divided by each county's size. The region's own ACS figure replaces it from 2022. This assumes the part of a county that lies in a region lives like the county as a whole.
- The nine regions and the five Connecticut metros start in the first window, the one ending in 2005.

Dropped, not places:

- Rows with county code 000: Alaska, Michigan, Montana, New Mexico and Oregon "Balance of State", and Maine "Unorganized Territory". Their permits cannot be given to a county. The methodology page says so.
- Puerto Rico and the Virgin Islands (state codes 72, 52, and a stray 43 in the 2000 permit file). The site covers the 50 states and D.C.

Counties absent from the permit file in a year (most of them in Texas, Kentucky, New Mexico and Nebraska) have no permit-issuing office. The measure step counts them as zero permits.

## Consequences

- Shapes, permits, population and metros all share one key set.
- Some places have gaps in early windows. The map hatches them and the detail says why in one line.
- The methodology page lists every case.
