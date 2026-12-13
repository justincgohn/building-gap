# 0001. Measure the gap against population growth

Date: 2026-12-13

## Context

The old site colored each county by residential permits per 1,000 residents. That shows where building is busy. It does not show whether building keeps up with demand.

A shrinking county that permits little showed as "Underbuilding". A fast-growing county that permitted twice the national rate showed as a "Building Boom" while it fell behind its own growth.

## Decision

The main measure compares homes permitted with homes needed.

- Homes permitted: housing units authorized by permit in the window, all structure types.
- Homes needed: population change over the window divided by average household size. It can be negative.
- The gap: homes permitted minus homes needed. Positive means building ahead of growth. Negative means falling behind.
- Gap per 1,000 residents: the gap divided by the population at the end of the window, times 1,000. The map and the rankings use this, so places of any size compare.
- Homes permitted per home needed: shown only when homes needed is 100 or more. It is never computed for flat or shrinking places.

Five map classes: Well behind, Behind, About even, Ahead, Well ahead. The cut points are fixed in gap per 1,000 for all years, so a color means the same thing in 2007 and 2024.

Class cut-point reasoning: to be added in Task 4, when the cut points are set from the national distribution.

The old permits-per-1,000 measure stays as a second map view. It uses single-hue colors and amount labels, never "behind" or "ahead".

The measure ignores demolitions, vacancy, the lag between permit and completion, group quarters and Census imputation. The methodology page states each limit.

## Consequences

- A shrinking county that permits homes reads as ahead, which is true: it permitted more than its growth called for.
- A reader gets an answer to "enough for its growth?" and not only "how busy?".
- Real need is higher than shown everywhere, because demolitions and obsolescence are not counted.
- The figures depend on household size estimates (decision 0003).
