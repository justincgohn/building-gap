# Methodology

This file is being written. Task 11 adds the measure, the window, household size, classes, metros, geography and limits. The Measure and Design sections below are complete.

## Measure

For a window ending in year Y:

- Homes permitted: permits in Y-4 through Y.
- Homes needed: the growth in households. Population on July 1 of Y divided by average household size in Y, minus population on July 1 of Y-5 divided by average household size in Y-5. Rounded once, at the end, half away from zero.
- Gap: permitted minus needed. Gap per 1,000 is the gap divided by population in Y, times 1,000.

Homes needed counts new people and people already there who now live in smaller households. With flat household size it equals population change divided by household size. If household size is missing at either end, homes needed is not available. Metros and the nation use the household-weighted average size for each of the two years. Decision 0001 gives the reasons and the class cut points. `docs/data-dictionary.md` has worked examples.

## Design

### Type

Body text and headings use Source Serif 4. Labels, tables, chart axes and source lines use IBM Plex Sans. Both are self-hosted WOFF2 files under `site/vendor/fonts/`, licensed under the SIL Open Font License 1.1. No font host is used. Numbers use tabular figures so columns line up.

The type, page furniture and base colors are the house kit shared with Effective Date. They sit in the top part of `site/css/base.css`. Everything specific to this build sits in the "Building Gap" section at the end of that file.

### Base colors

Contrast was computed with the WCAG 2.1 relative luminance formula. The target is 4.5:1 for text and 3:1 for chart marks.

Light mode, paper #F6F1E7:

| Token | Value | Contrast on paper | Use |
|---|---|---|---|
| ink | #1B1A17 | 15.46:1 | Text, rules |
| muted | #5E5A52 | 6.10:1 | Deks, source lines, axes |
| behind (accent) | #9C2F1F | 6.57:1 | Building less than growth needs |
| ahead (compare) | #2F5D7C | 6.26:1 | Building more than growth needs |
| na (faint) | #8A8478 | 3.30:1 | Hatch for "not available", de-emphasized marks |

Dark mode, paper #16150F:

| Token | Value | Contrast on paper | Use |
|---|---|---|---|
| ink | #ECE6D8 | 14.70:1 | Text, rules |
| muted | #A8A193 | 7.13:1 | Deks, source lines, axes |
| behind (accent) | #E07A62 | 6.21:1 | Building less than growth needs |
| ahead (compare) | #86AECB | 7.78:1 | Building more than growth needs |
| na (faint) | #7A7468 | 3.94:1 | Hatch for "not available", de-emphasized marks |

All text colors pass AA. Behind and ahead also pass 4.5:1, so they can label text. The na color is never used for text.

### Map classes

The gap view uses five classes on a diverging scale: brick for behind, slate for ahead, through a pale neutral for about even. The rate view, permits per 1,000 residents, uses five steps of one slate hue, light to dark.

The darkest marks at each end must reach 3:1 against paper. The middle classes are fills, not lines, and are separated from each other by their difference in color, not by contrast with paper.

Gap view, light mode:

| Class | Label | Value | Contrast on paper |
|---|---|---|---|
| 0 | Well behind | #9C2F1F | 6.57:1 |
| 1 | Behind | #D98E78 | 2.31:1 |
| 2 | About even | #E3DACA | 1.23:1 |
| 3 | Ahead | #8DB0C8 | 2.03:1 |
| 4 | Well ahead | #2F5D7C | 6.26:1 |

Gap view, dark mode:

| Class | Label | Value | Contrast on paper |
|---|---|---|---|
| 0 | Well behind | #E07A62 | 6.21:1 |
| 1 | Behind | #9A4A3A | 2.97:1 |
| 2 | About even | #3E3B33 | 1.64:1 |
| 3 | Ahead | #3F6681 | 2.99:1 |
| 4 | Well ahead | #86AECB | 7.78:1 |

Rate view:

| Class | Light value | Contrast on paper | Dark value | Contrast on paper |
|---|---|---|---|---|
| 0 | #E2E8E8 | 1.10:1 | #283036 | 1.36:1 |
| 1 | #AEC4D2 | 1.60:1 | #344F60 | 2.12:1 |
| 2 | #7DA1B9 | 2.43:1 | #4A7590 | 3.69:1 |
| 3 | #4D7895 | 4.21:1 | #6E9CBB | 6.21:1 |
| 4 | #24475F | 8.71:1 | #A9CBE2 | 10.74:1 |

In dark mode the rate scale runs from dark to light, so the strongest class is still the one that stands out most from the paper.

The about-even fill differs from paper by a CIEDE2000 difference of 5.6 in light mode and 12.2 in dark mode. The palest rate class differs from paper by 6.6 in light mode and 11.4 in dark mode. Map counties also carry a thin border, so a pale county is never lost against the page.

"Not available" is a diagonal hatch drawn in the na color, not a sixth fill. It cannot be mistaken for a class.

### Telling classes apart

The measure is the CIEDE2000 color difference between each pair of neighboring classes. The criterion is a difference of at least 10 for every neighboring pair, in normal vision and under the three common color vision differences. The three were simulated with the Machado (2009) matrices at full severity.

Gap view, neighboring pairs (0 and 1, 1 and 2, 2 and 3, 3 and 4):

| Mode | Normal | Protan | Deutan | Tritan |
|---|---|---|---|---|
| Light | 30.5 / 24.9 / 24.2 / 31.4 | 31.8 / 18.9 / 22.2 / 30.2 | 27.7 / 16.7 / 25.3 / 32.2 | 30.5 / 24.1 / 29.7 / 30.8 |
| Dark | 20.8 / 26.4 / 23.7 / 26.2 | 19.8 / 13.0 / 23.7 / 25.5 | 20.5 / 20.1 / 23.8 / 26.6 | 20.8 / 25.8 / 27.9 / 26.1 |

Gap view, the two ends (class 0 and class 4):

| Mode | Normal | Protan | Deutan | Tritan |
|---|---|---|---|---|
| Light | 41.6 | 34.0 | 40.0 | 51.3 |
| Dark | 39.8 | 32.4 | 36.7 | 49.3 |

Rate view, neighboring pairs:

| Mode | Normal | Protan | Deutan | Tritan |
|---|---|---|---|---|
| Light | 11.7 / 11.2 / 14.9 / 17.2 | 10.9 / 10.6 / 14.3 / 17.8 | 12.0 / 11.6 / 15.4 / 16.8 | 12.7 / 11.7 / 14.9 / 17.2 |
| Dark | 11.5 / 13.7 / 14.3 / 13.9 | 11.5 / 14.4 / 14.0 / 13.3 | 11.0 / 13.2 / 14.5 / 14.4 | 13.3 / 14.0 / 14.2 / 14.0 |

Every pair passes. The weakest is the rate view in light mode under protan, classes 1 and 2, at 10.6. The rate view is a single hue, so its steps differ in lightness. Lightness survives every color vision difference, which is why the rate numbers barely move across the columns. The gap view's weakest pair is behind and about even in dark mode under protan, at 13.0.

The two ends of the gap view are brick and slate. They differ in hue, not just lightness, and stay at least 32 apart in every case.

### Print

The print stylesheet sets letter paper with 0.6 inch margins. It hides the search box, the view toggle and all buttons. It keeps every exhibit's source line, the citation and the byline, and it prints the byline's web address. It forces the light colors, including the light class colors, on white paper, even when the screen is in dark mode. White paper is lighter than the screen's paper, so print contrast for text and for the darkest marks is at least as high as the light mode figures above.
