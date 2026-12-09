# PTG — Umpire Mode Test

Testing at https://localhost:5173/laytrack/

**Family:** exotic | **Currency:** $
**Special mechanics:** All 20% shares, CEO salary $10/round, Corp share trading, Strategy cards, Tax on 60%+ ownership, Fixed 7 rounds, 5→10 share merger from Brown phase

## Setup

Start PTG with 3 players (Alice, Bob, Charlie).
Enable Role Switches in Settings.

## Umpire Steps

1. Par RED $80 → costs $80 (20% share, NOT $160)
2. Buy 2 more RED (60%) → T20 tax badge appears
3. OR: Collect CEO salary ($10 per presidency)
4. RED buys 2-train ($120)
5. Revenue $50, Pay → per-share $10 < $40 (0.5×$80) → price LEFT
6. Verify IPO shares (40%) paid RED treasury $20
7. Revenue $200, Pay → per-share $40 ≥ $40 → price RIGHT
8. Corp Trade: RED buys BLU IPO share ($90)
9. Strategy card: assign Central Station to Alice via Card action
10. Sell 20% RED → price drops one row per share
11. Merger action: check "available from Brown phase" message
12. Cash invariant: total = $99,999

## What to report

- Does each step execute without crash?
- Do the special mechanics (All 20% shares, CEO salary $10/round, Corp share trading) work correctly?
- Cash invariant holds?
- Console errors?
