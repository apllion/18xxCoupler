# Laytrack Browser Test Prompts

Test prompts for 14 titles, covering Umpire mode, Player mode, and imported game state.
Each prompt targets the title's specific mechanics. Run them one at a time to control token usage.

## Structure

Each title has up to 4 files:
- `{title}-umpire.md` — Umpire mode: setup, par, float, trains, dividends, title-specific actions
- `{title}-player.md` — Player view: card sequence, action sheets, title-specific display
- `{title}-import.md` — Import a real 18xx.games game and verify the state
- `{title}-game-{id}.md` — Step-by-step replay of a specific game (legacy, less detailed)

## Test results

Save results in `results/` using `results/TEMPLATE.md` as a starting point.
Name: `results/{title}-{mode}-{date}.md` (e.g. `results/1889-umpire-2026-12-09.md`)

## Priority order

Test these first (most played, most mechanics):
1. **1889** — reference classic title
2. **1846** — incremental + minors + variants
3. **PTG** — exotic, 20% shares, Thursday game night
4. **1830** — share grants, the original
5. **18Chesapeake** — CV random president

Then these (engine-verified but not browser-tested):
6. **1849** — incremental, sequential founding
7. **1861** — mergers, conversions, minors
8. **1867** — mergers, nationalization
9. **18MEX** — NdM merge
10. **1880** — building permits, player loans

Then these (less common):
11. **18MS** — player loans, salvage
12. **1871** — branch/mainline, PEIR
13. **21Moon** — corporate round
14. **1817** — loans, shorts, bankruptcy (incomplete)

## Title mechanics coverage

| Title | Family | Key mechanics to test |
|-------|--------|----------------------|
| 1889 | classic | 50% float, full cap, standard dividends |
| 1830 | classic | BO→B&O pres, CA→PRR share, par-after-grant, no half-pay |
| 18Ches | classic | CV random pres (deterministic), B&OR→B&O share, terrain $40/$80 |
| 1846 | incremental | 20% float, minors, issue/redeem, half-pay+IPO, 3/5 variants, corp removal |
| 18MS | classic | Draft, player loans, salvage, multiplier D-trains |
| PTG | exotic | 20% shares, CEO salary, corp trading, strategy cards, tax, mergers |
| 1871 | classic | Branch/mainline, PEIR 5×20%, concessions, salvage, half-pay stays |
| 1849 | incremental | Sequential founding, par gates, bonds |
| 1861 | 1822 | 16 minors→8 majors→RSR, mergers, conversions, loans |
| 1867 | 1822 | Minors→majors→CN, merger rounds, multiplier trains |
| 1880 | exotic | Building permits, variable float, player loans |
| 18MEX | exotic | NdM national merge, minors close phase 3.5 |
| 1817 | exotic | Loans, shorts, corp sizing, bankruptcy |
| 21Moon | incremental | Corporate round, minerals, corp trading |

## Game data files

JSON files for import testing (decompressed from ../18AI/data/games/):

| File | Title | Players | Actions | Engine status |
|------|-------|---------|---------|---------------|
| 1889-220058.json | 1889 | 3p | 730 | ✅ 0 errors |
| 1830-219976.json | 1830 | 3p | 562 | ✅ 0 errors |
| 18chesapeake-200124.json | 18Ches | 3p | 780 | ✅ 0 errors |
| 18ms-199508.json | 18MS | 3p | 9 | ✅ 0 errors |
| 1846-232436.json | 1846 | 3p | 731 | ✅ 0 errors |
| 1849-202408.json | 1849 | 3p | 553 | ✅ 0 errors |
| 1861-213627.json | 1861 | 3p | 743 | ✅ 0 errors |
| 1867-205753.json | 1867 | 3p | 744 | ✅ 0 errors |
| 1880-203140.json | 1880 | 3p | 962 | ✅ 0 errors |
| 18mex-204902.json | 18MEX | 3p | 596 | ✅ 0 errors |
| 1817-210766.json | 1817 | 5p | 1945 | ⚠️ bankruptcy |
| 21moon-213621.json | 21Moon | 3p | 837 | ✅ 0 errors |

## Automated test coverage

Before running browser prompts, verify: `npx vitest run` — 15,828 tests should pass.
