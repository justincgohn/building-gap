"""Paths, identity and thresholds."""

from pathlib import Path

CACHE_DIR = Path.home() / "Library" / "Caches" / "building-gap"

# <repo root>/site/data, found from this file, not the working directory.
SITE_DATA = Path(__file__).resolve().parents[2] / "site" / "data"

USER_AGENT = "CRE-data-research-script research@example.org"

FIRST_YEAR = 2000
FIRST_END_YEAR = 2005  # five permit years need 2001 to 2005 and a 2000 population base

# Small-number note: population under SMALL_POP, or |homes needed| under SMALL_NEED.
SMALL_POP = 10_000
SMALL_NEED = 100

# Ranked metro lists include metros with at least this population.
RANK_LIST_MIN_POP = 500_000
