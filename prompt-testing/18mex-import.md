# 18MEX — Import Game Test

Testing at https://localhost:5173/laytrack/

Import 18mex-204902.json. Check if NdM merge visible.

## Steps

1. Go to Depot → Import from 18xx.games JSON
2. Pick the JSON file
3. Game loads — check state in Umpire view
4. Switch to Player view — check cards
5. Try entering an action on top of imported state
6. Undo — verify it works

## Special mechanics to verify in imported state

- NdM national merge at phase 5
- Minors close at phase 3.5
- 5% shares
- 50% float

## What to report

- Does the import work without crash?
- Is the imported state reasonable?
- Can you play actions on top?
