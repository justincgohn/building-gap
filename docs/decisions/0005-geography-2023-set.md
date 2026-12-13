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

Cases listed in Task 3.

## Consequences

- Shapes, permits, population and metros all share one key set.
- Some places have gaps in early windows. The map hatches them and the detail says why in one line.
- The methodology page lists every case.
