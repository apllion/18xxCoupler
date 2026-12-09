# 1846 — Import Game Test

Testing at https://localhost:5173/laytrack/

Import 1846-232436.json. Game has minors operated, mergers, train variants purchased.

## Steps

1. Go to Depot → Import from 18xx.games JSON
2. Pick the JSON file
3. Game loads — check state in Umpire view
4. Switch to Player view — check cards
5. Try entering an action on top of imported state
6. Undo — verify it works

## Special mechanics to verify in imported state

- Incremental cap
- 20% float
- Minors (MS, BIG4)
- Issue/redeem shares
- Half-pay with IPO shares paying corp
- Train variants (3/5, 4/6, 7/8)
- Corp removal at 3p
- 1D single-row market
- Secret draft

## What to report

- Does the import work without crash?
- Is the imported state reasonable?
- Can you play actions on top?
