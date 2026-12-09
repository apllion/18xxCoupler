# 1871 — Umpire Mode Test

Testing at https://localhost:5173/laytrack/

**Family:** classic | **Currency:** $
**Special mechanics:** Branch/mainline corps, PEIR national (5×20%), Concessions, Train salvage, Half-pay stays (no price move), RA/RF random mainline share grants

## Setup

Start 1871 with 3 players (Alice, Bob, Charlie).
Enable Role Switches in Settings.

## Umpire Steps

1. All 14 corps visible: 7 mainline + 6 branch + PEIR
2. Buy RA ($110) → buyer gets random mainline 10% share
3. Buy KM ($0) → should work at $0 price
4. Par Charlottetown (C) at $80, buy to 60% → floats with $800
5. OR: C buys 2H train ($80)
6. Pay $100 → price RIGHT
7. Half-pay $100 → price STAYS (undo to verify)
8. Withhold → price LEFT
9. D-train shows ∞ in roster
10. Cash invariant: total = $99,999

## What to report

- Does each step execute without crash?
- Do the special mechanics (Branch/mainline corps, PEIR national (5×20%), Concessions) work correctly?
- Cash invariant holds?
- Console errors?
