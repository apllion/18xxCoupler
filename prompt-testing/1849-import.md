# 1849 — Import Game Test

Testing at https://localhost:5173/laytrack/

Import 1849-202408.json. Check sequential founding order.

## Steps

1. Go to Depot → Import from 18xx.games JSON
2. Pick the JSON file
3. Game loads — check state in Umpire view
4. Switch to Player view — check cards
5. Try entering an action on top of imported state
6. Undo — verify it works

## Special mechanics to verify in imported state

- Incremental cap
- Sequential random founding
- Par price gates
- Bonds

## What to report

- Does the import work without crash?
- Is the imported state reasonable?
- Can you play actions on top?
