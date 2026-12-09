# 18Chesapeake — Umpire Mode Test

Testing at https://localhost:5173/laytrack/

**Family:** classic | **Currency:** $
**Special mechanics:** CV random president cert, B&OR→10% B&O share, D-train trade-in $200, terrain $40/$80

## Setup

Start 18Chesapeake with 3 players (Alice, Bob, Charlie).
Enable Role Switches in Settings.

## Umpire Steps

1. Buy B&OR ($100) → buyer gets 10% B&O share
2. Buy CV ($200) → buyer gets RANDOM president cert (saved for replay)
3. The CV corp appears in Par list → par it (no charge)
4. Verify terrain buttons show $40 and $80 (water/mountain)
5. Par another corp, float, buy trains, pay dividend
6. Undo CV purchase → redo → same corp (deterministic)
7. Cash invariant: total = $8,000

## What to report

- Does each step execute without crash?
- Do the special mechanics (CV random president cert, B&OR→10% B&O share, D-train trade-in $200) work correctly?
- Cash invariant holds?
- Console errors?
