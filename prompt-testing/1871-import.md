# 1871 — Import Game Test

Testing at https://localhost:5173/laytrack/

Import `1871-271756.json` — a completed 3-player game (829 actions) with half-pay (split), English auction, and multiple train phases.

Engine verified: 0 errors, $99,999 cash invariant.

## Steps

1. Go to Depot → Import from 18xx.games JSON
2. Pick `1871-271756.json`
3. Game loads — check state in Umpire view
4. Switch to Player view — check cards
5. Try entering an action on top of imported state
6. Undo — verify it works

## Special mechanics to verify in imported state

- Branch/mainline corps
- PEIR national (5×20%)
- Concessions
- Train salvage
- Half-pay stays (no price move)
- RA/RF random mainline share grants

## What to report

- Does the import work without crash?
- Is the imported state reasonable?
- Can you play actions on top?
