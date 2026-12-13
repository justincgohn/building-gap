# Changelog

Dated entries for each release and each data refresh.

## 2026-12-13: Redesign

The site is rebuilt from scratch in the same house style as [Effective Date](https://justincgohn.github.io/effective-date/).

- New measure. The map compares homes permitted with the homes that household growth calls for, over a rolling five-year window, for every U.S. county, 387 metros and the nation. The old map showed permits per 1,000 residents only. That view stays as a second map view.
- Homes needed is population over average household size at the end of the window, minus the same at the start. Household size comes from the ACS five-year tables, bridged to the 2000 Census before 2009.
- Five fixed gap classes from Well behind to Well ahead, set from the 2020 to 2024 county distribution.
- Detail views for any county or metro: homes permitted against homes needed by window, homes permitted by building size, rank among places of its kind, and for a metro its counties.
- Ranked lists of the large metros furthest behind and furthest ahead, and a full table of all metros.
- Rule-written sentences from the figures, with no AI model.
- Every exhibit carries a Census source line. A "Cite this view" line and a print layout on letter paper.
- Links of the form `?place=<key>&end=<year>&view=rate`. Old `#fips=` and `?metro=` links still open.
- 2023 county set, with Connecticut planning regions rebuilt from towns for earlier years, and every boundary change listed on the methodology page.
- D3 and Census county shapes are copied into the repo. The page makes no request to another site.
- New Python pipeline (`uv run python -m bg build`) with tests, decision records, data dictionary and a full methodology page.
- Pages now publishes `site/` through a GitHub Actions workflow.
- The page opens on the five years through 2024, the latest window with a published ACS household size. The window through 2025 stays on the slider. It uses the 2024 household size, and a note says so; source lines read "Data through 2025 (household size through 2024)".
- Data: permits and population through 2025, ACS household size through 2024. Built 2026-12-13.
