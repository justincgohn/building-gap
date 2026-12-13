"""Command line: `uv run python -m bg build`."""

from __future__ import annotations

import argparse
import sys

from bg import build


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="bg", description="The Building Gap data pipeline.")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("build", help="Fetch the Census files and write site/data.")
    args = parser.parse_args(argv)
    if args.command == "build":
        try:
            build.run()
        except build.BuildError as err:
            print(f"Build stopped: {err}", file=sys.stderr)
            return 1
    return 0
