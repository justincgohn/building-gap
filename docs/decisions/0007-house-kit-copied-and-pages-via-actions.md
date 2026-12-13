# 0007. House kit copied per repo, Pages through GitHub Actions

Date: 2026-12-13

## Context

Five older builds are being rebuilt in one family look: The Building Gap, Migration Flow, Daytime Magnet, Peak Business Calculator and Storm Tax. Effective Date already has that look. The Building Gap is the first rebuild that lifts the kit out.

The old site was published from the `docs/` folder. In the new layout `docs/` holds documentation, not the site.

## Decision

Copy the house kit into each repo. Do not share it by link or package. The kit is `css/base.css`, `css/print.css`, `vendor/` (fonts, D3, licenses), `js/format.js` and the cite and source-line helpers. Effective Date's versions are the starting point, written to be general.

A GitHub Actions workflow publishes the `site/` folder on every push to `main`. It is a copy of Effective Date's workflow, with each action pinned to a full commit SHA. The browser tests in `site/tests/` are left out of the published artifact. Justin approved the switch on 2026-12-13. It changes one repo setting: the Pages build type becomes `workflow`.

## Consequences

- A change to one build cannot break another.
- A fix to the kit must be copied to each repo by hand.
- The site folder and the docs folder are separate.
- Deploys depend on the Actions service.
- Nothing is pushed until the new site is checked. The old site stays live until then.
