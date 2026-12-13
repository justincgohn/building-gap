# The Building Gap

The Building Gap answers one question: is this place building enough homes for its growth? It answers for every U.S. county, every metro area and the nation.

Live site: https://justincgohn.github.io/building-gap/

By [Justin C Gohn CRE MAI](https://justingohn.com).

## What it shows

- Homes permitted in the five years through a chosen year, from the Census Bureau's Building Permits Survey.
- Homes needed: the growth in households over the same span. That is population divided by average household size at the end, minus the same at the start.
- The gap between the two, and the gap per 1,000 residents, on a county map, in a detail view for any county or metro, and in ranked lists of large metros.
- A second map view of permits per 1,000 residents.
- The page opens on the five years through 2024, the latest window with a published ACS household size (`data_through.acs` in `site/data/meta.json`). The window through 2025 stays on the slider, with a note that it uses the 2024 household size.

Every number comes from a public Census file and carries a source line. The methodology page, `site/methodology.html`, says how each figure is built and lists every limit. Its source text is `docs/methodology.md`.

## Layout

- `site/` is the published site. It is plain HTML, CSS and ES modules, with D3 and topojson-client copied into `site/vendor/`. There is no build step and no request to another site.
- `site/data/` holds the JSON the pipeline writes: `meta.json`, `places.json`, `windows.json`, `annual.json` and `counties.topo.json`.
- `pipeline/` is the Python data pipeline, package `bg`.
- `shared/measure-cases.json` holds hand-computed cases that both the Python and the browser measure code must pass.
- `docs/` holds the spec, the plan, decision records, the data dictionary, data sources and the methodology source.

## Rebuild the data

The pipeline needs Python 3.12 or later and [uv](https://docs.astral.sh/uv/). It needs a free Census API key for the household size tables. The key comes from the builder's own Census account (request one at https://api.census.gov/data/key_signup.html). Pass it in the environment. It is never stored in the repo.

```
CENSUS_API_KEY=... uv run python -m bg build
```

Replace `...` with your key. The command fetches every Census file, checks that the class cut points still fit the data and that every place has a map shape, writes `site/data/`, and prints a summary. The summary gives place counts, the national figures for the latest window, and national permits for each year against the Census U.S. total from the state files. It stops with a message if a check fails.

Raw downloads are cached in `~/Library/Caches/building-gap/` and never committed. The county map shapes are built once, before the first build, with `bash pipeline/make_shapes.sh`. It runs mapshaper through npx.

After a rebuild, run the tests. `site/tests/methodology.test.mjs` fails when a figure quoted on the methodology page no longer matches the data, so the page is updated in the same commit. Add a dated entry to `CHANGELOG.md`.

## Run the tests

```
uv run pytest -q
node --test 'site/tests/*.test.mjs'
```

The Python tests cover the pipeline. The node tests cover the measure, the sentence rules, formatting, URL state, the source lines and the methodology page figures. They need Node 20 or later and no packages.

To look at the site locally, serve `site/` with any static server, for example `python3 -m http.server -d site 8000`, and open http://localhost:8000/.

## Publishing

GitHub Pages publishes `site/` through the workflow in `.github/workflows/pages.yml`. It runs on every push to `main` and can be run by hand. It copies `site/` without `site/tests/`, uploads it as the Pages artifact, and deploys it. The repo's Pages setting must be "GitHub Actions".

## License

MIT. See `LICENSE`.
