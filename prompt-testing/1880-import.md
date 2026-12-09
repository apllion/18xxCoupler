# 1880 — Import Game Test

Testing at https://localhost:5173/laytrack/

Import 1880-203140.json. 962-action game with destinations.

## Steps

1. Go to Depot → Import from 18xx.games JSON
2. Pick the JSON file
3. Game loads — check state in Umpire view
4. Switch to Player view — check cards
5. Try entering an action on top of imported state
6. Undo — verify it works

## Special mechanics to verify in imported state

- Building permits
- Communist takeover
- Variable float 20-60%
- Foreign investors
- Player loans

## What to report

- Does the import work without crash?
- Is the imported state reasonable?
- Can you play actions on top?
