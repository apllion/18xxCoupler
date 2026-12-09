# 1889 — Umpire Mode Test

Testing at https://localhost:5173/laytrack/

**Family:** classic | **Currency:** ¥
**Special mechanics:** 50% float, full cap, D-train trade-in

## Setup

Start 1889 with 3 players (Alice, Bob, Charlie).
Enable Role Switches in Settings.

## Umpire Steps

1. Buy 3 privates (TR ¥20, MF ¥35, DR ¥65)
2. SR: Par AR ¥65 (Alice), Par IR ¥70 (Bob)
3. Buy shares to float both at 50%
4. Verify: AR treasury = 10×¥65 = ¥650
5. OR: Collect private revenue
6. AR buys 2-train (¥80), pays ¥80 dividend → price RIGHT
7. Withhold ¥80 → price LEFT (undo after)
8. IR buys 2-train, pays ¥60
9. SR: Alice sells 20% AR → price drops, check president auto-swap
10. Cash invariant: total = ¥7,000

## What to report

- Does each step execute without crash?
- Do the special mechanics (50% float, full cap, D-train trade-in) work correctly?
- Cash invariant holds?
- Console errors?
