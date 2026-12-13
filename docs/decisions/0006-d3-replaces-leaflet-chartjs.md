# 0006. D3 replaces Leaflet and Chart.js

Date: 2026-12-13

## Context

The old site drew its map with Leaflet and its charts with Chart.js, both loaded from a CDN. Their built-in look fights the house style on every chart. A CDN also means the page makes requests to other sites, which the rebuild forbids.

## Decision

Draw the map and every chart as SVG with D3 7.9.0. Read the map shapes with topojson-client 3.1.0. Copy both libraries into `site/vendor/`. The map uses an Albers USA projection with Alaska and Hawaii inset. There is no build step.

The other options were to keep Leaflet and Chart.js and restyle them, or to load one shared design package from a link. Both were rejected. The first keeps the generic look. The second makes one build depend on another.

## Consequences

- One charting system across Effective Date and the later rebuilds.
- Full control of color, labels and print output.
- More code to write and test than a chart library.
- No tile layers. The map is a county choropleth only.
- Libraries are updated by hand, and their licenses are kept in `site/vendor/LICENSES.md`.
