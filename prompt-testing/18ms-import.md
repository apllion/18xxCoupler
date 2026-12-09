# 18MS — Import Game Test

Testing at https://localhost:5173/laytrack/

Import 18ms-199508.json. Check player loans and train salvage display.

## Steps

1. Go to Depot → Import from 18xx.games JSON
2. Pick the JSON file
3. Game loads — check state in Umpire view
4. Switch to Player view — check cards
5. Try entering an action on top of imported state
6. Undo — verify it works

## Special mechanics to verify in imported state

- Draft privates
- Player loans
- Salvage train values
- Multiplier D-trains
- 70% max ownership

## What to report

- Does the import work without crash?
- Is the imported state reasonable?
- Can you play actions on top?
