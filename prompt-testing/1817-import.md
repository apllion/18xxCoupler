# 1817 — Import Game Test

Testing at https://localhost:5173/laytrack/

Import 1817-210766.json. 5-player 1945-action game. Bankruptcy at step 1580.

## Steps

1. Go to Depot → Import from 18xx.games JSON
2. Pick the JSON file
3. Game loads — check state in Umpire view
4. Switch to Player view — check cards
5. Try entering an action on top of imported state
6. Undo — verify it works

## Special mechanics to verify in imported state

- Loans
- Shorts
- Corp sizing 2/5/10 shares
- Selection auction
- No sell movement
- Half pay
- Bankruptcy

## What to report

- Does the import work without crash?
- Is the imported state reasonable?
- Can you play actions on top?
