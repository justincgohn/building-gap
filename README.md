# The Building Gap

The Building Gap answers one question: is this place building enough homes for its growth? It answers for every U.S. county and metro area.

Live site: https://justincgohn.github.io/building-gap/

By [Justin C Gohn CRE MAI](https://justingohn.com).

## What it shows

- Homes permitted in the five years through a chosen year, from the Census Bureau's Building Permits Survey.
- Homes needed: the growth in households over the same span. That is population divided by average household size at the end, minus the same at the start.
- The gap between the two, and the gap per 1,000 residents, on a county map and in ranked lists of large metros.
- A second map view of permits per 1,000 residents.

Every number comes from a public Census file and carries a source line.

## Layout

- `site/` is the published site. It is plain HTML, CSS and ES modules. There is no build step.
- `pipeline/` is the Python data pipeline. It runs offline on the owner's Mac.
- `docs/` holds the spec, the plan, decision records and data documentation.

## Run the pipeline

```
uv run python -m bg build
```

The build command is not written yet. Raw downloads are cached in `~/Library/Caches/building-gap/` and never committed.

## Run the tests

```
uv run pytest
node --test site/tests/
```

## License

MIT. See `LICENSE`.
