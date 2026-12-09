# 1830 — Import Game Test

Testing at https://localhost:5173/laytrack/

Import 1830-219976.json. Check BO/CA share grants happened correctly.

## Steps

1. Go to Depot → Import from 18xx.games JSON
2. Pick the JSON file
3. Game loads — check state in Umpire view
4. Switch to Player view — check cards
5. Try entering an action on top of imported state
6. Undo — verify it works

## Special mechanics to verify in imported state

- BO→B&O president share
- CA→10% PRR share
- 60% float
- D-train trade-in $300
- no half-pay

## What to report

- Does the import work without crash?
- Is the imported state reasonable?
- Can you play actions on top?
