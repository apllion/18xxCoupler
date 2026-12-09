# 1830 — Umpire Mode Test

Testing at https://localhost:5173/laytrack/

**Family:** classic | **Currency:** $
**Special mechanics:** BO→B&O president share, CA→10% PRR share, 60% float, D-train trade-in $300, no half-pay

## Setup

Start 1830 with 3 players (Alice, Bob, Charlie).
Enable Role Switches in Settings.

## Umpire Steps

1. Buy BO ($220) → buyer gets B&O 20% president cert automatically
2. Buy CA ($160) → buyer gets free 10% PRR share
3. Verify: B&O appears in Par list (needs par price set)
4. Par B&O at $100 → NO CHARGE (president cert already held)
5. Par PRR, buy to 60% → floats with $1,000
6. OR: buy trains, pay dividend → price moves right
7. Verify NO half-pay option (1830 doesn't have it)
8. Cash invariant: total = $12,000

## What to report

- Does each step execute without crash?
- Do the special mechanics (BO→B&O president share, CA→10% PRR share, 60% float) work correctly?
- Cash invariant holds?
- Console errors?
