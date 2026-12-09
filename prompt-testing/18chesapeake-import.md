# 18Chesapeake — Import Game Test

Testing at https://localhost:5173/laytrack/

Import 18chesapeake-200124.json. Check CV assignment persisted correctly.

## Steps

1. Go to Depot → Import from 18xx.games JSON
2. Pick the JSON file
3. Game loads — check state in Umpire view
4. Switch to Player view — check cards
5. Try entering an action on top of imported state
6. Undo — verify it works

## Special mechanics to verify in imported state

- CV random president cert
- B&OR→10% B&O share
- D-train trade-in $200
- terrain $40/$80

## What to report

- Does the import work without crash?
- Is the imported state reasonable?
- Can you play actions on top?
