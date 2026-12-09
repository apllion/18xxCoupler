# 1867 — Import Game Test

Testing at https://localhost:5173/laytrack/

Import 1867-205753.json. Check merger and conversion state.

## Steps

1. Go to Depot → Import from 18xx.games JSON
2. Pick the JSON file
3. Game loads — check state in Umpire view
4. Switch to Player view — check cards
5. Try entering an action on top of imported state
6. Undo — verify it works

## Special mechanics to verify in imported state

- Minors→majors→CN
- Merger Rounds
- Nationalization
- Multiplier trains
- 20% float

## What to report

- Does the import work without crash?
- Is the imported state reasonable?
- Can you play actions on top?
