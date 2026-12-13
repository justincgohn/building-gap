# 0004. Metro definitions

Date: 2026-12-13

## Context

Readers ask about metro areas as well as counties. The Office of Management and Budget (OMB) defines metros as sets of counties. It revises the list every few years. Using a new list for some years and an old list for others would make windows incomparable.

## Decision

Use the July 2023 OMB delineation file from the Census Bureau, one fixed vintage for all years.

- Metropolitan statistical areas only. Micropolitan areas are left out.
- A metro's permits and population are the sums over its 2023 counties, for every year.
- Metro keys are `m` plus the 5-digit CBSA code, for example `m12420`.
- Connecticut follows the 2023 delineation, which uses planning regions (decision 0005).
- The delineation is an Excel file, which is why the pipeline depends on `openpyxl`.

## Consequences

- A metro's past is drawn on today's boundaries. Counties that joined a metro later are counted in it for earlier years.
- Counties outside any metro show on the map and in county detail, but have no metro.
- Ranked lists use metros of 500,000 people or more, so names are recognizable.
- A new OMB delineation means a new decision record and a full rebuild.
