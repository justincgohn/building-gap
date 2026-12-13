#!/usr/bin/env bash
# Build site/data/counties.topo.json from the Census 2023 cartographic
# boundary file (counties, 1:20,000,000). Run once, offline, from the repo root:
#   bash pipeline/make_shapes.sh
#
# The zip is fetched through bg.http (the project User-Agent, cached under
# ~/Library/Caches/building-gap/raw/shapes/). mapshaper is a free npm package
# run through npx. Output: TopoJSON, unprojected lon/lat, with two objects:
#   counties  id = 5-digit GEOID, Puerto Rico left out
#   states    counties dissolved on the state code, id = 2-digit state FIPS
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$REPO/site/data/counties.topo.json"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

cd "$REPO"
uv run python -c '
import sys
from bg import http
url = "https://www2.census.gov/geo/tiger/GENZ2023/shp/cb_2023_us_county_20m.zip"
sys.stdout.buffer.write(http.fetch(url, cache_key="shapes/cb_2023_us_county_20m.zip"))
' > "$WORK/counties.zip"

mkdir -p "$WORK/shp"
unzip -q "$WORK/counties.zip" -d "$WORK/shp"

npx --yes mapshaper@0.6 \
  -i "$WORK/shp/cb_2023_us_county_20m.shp" name=counties \
  -filter 'STATEFP != "72"' \
  -simplify 40% keep-shapes \
  -each 'id = GEOID, st = STATEFP' \
  -filter-fields id,st \
  -dissolve st + name=states \
  -each 'id = st' target=states \
  -filter-fields id target=states \
  -filter-fields id target=counties \
  -o "$WORK/counties.topo.json" format=topojson id-field=id quantization=100000 target=counties,states

mkdir -p "$(dirname "$OUT")"
mv "$WORK/counties.topo.json" "$OUT"
ls -l "$OUT"
