# 0002. Rolling five-year window

Date: 2026-12-13

## Context

A single year of permits swings with the weather, interest rates and one large project. A running total from a fixed start year grows without limit and hides recent change. Population estimates are dated July 1.

## Decision

Every figure covers a rolling five-year window ending in the chosen year Y.

- Permits: years Y-4 through Y.
- Population change: July 1 of year Y-5 to July 1 of year Y.
- Labels: "the five years through Y" or "Y-4 to Y". Never "Y-5 to Y".

Population is measured July to July, so it runs half a year ahead of the permit years. The methodology page states this as a limit.

Population series: the Census intercensal series for 2000 to 2009 and for 2010 to 2019, and the latest vintage for 2020 on. The intercensal series tie to each census, so a window across 2010 or 2020 has no false step. Task 3 confirms the 2010s intercensal file. If it is missing, the 2020 vintage file is used for the 2010s and the fallback is recorded here.

The earliest window ends in 2005. The slider runs from 2005 to the latest year that has both permits and population.

## Consequences

- Each window needs six population dates and five permit years.
- Windows end in the same year the data does, so the latest window is current.
- A place with a one-time project shows it for five years, then it drops out.
- Small places can still swing on a few hundred homes. The page notes this under 10,000 people or under 100 homes needed.
