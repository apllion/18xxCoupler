# 1861 — Umpire Mode Test

Testing at https://localhost:5173/laytrack/

**Family:** 1822 | **Currency:** ₽
**Special mechanics:** 16 minors→8 majors→RSR, Nationalization, Mergers, Conversions, 20% float, Loans

## Setup

Start 1861 with 3 players (Alice, Bob, Charlie).
Enable Role Switches in Settings.

## Umpire Steps

1. Buy privates via auction
2. Par a minor, buy to float
3. OR: minor operates, pays dividend
4. Conversion: minor converts to major
5. Merger: major absorbs other corps
6. Check merge action available after conversion

## What to report

- Does each step execute without crash?
- Do the special mechanics (16 minors→8 majors→RSR, Nationalization, Mergers) work correctly?
- Cash invariant holds?
- Console errors?
