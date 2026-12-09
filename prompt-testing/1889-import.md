# 1889 — Import Game Test

Testing at https://localhost:5173/laytrack/

Import 1889-220058.json. Full 730-action game. Check final state: 7 corps floated, various train phases.

## Steps

1. Go to Depot → Import from 18xx.games JSON
2. Pick the JSON file
3. Game loads — check state in Umpire view
4. Switch to Player view — check cards
5. Try entering an action on top of imported state
6. Undo — verify it works

## Special mechanics to verify in imported state

- 50% float
- full cap
- D-train trade-in

## What to report

- Does the import work without crash?
- Is the imported state reasonable?
- Can you play actions on top?
