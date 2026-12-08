# Laytrack Browser Test Prompts

Test prompts for every supported title, covering both Umpire and Player modes.

## How to use

1. Copy a prompt file's contents into the browser testing tool
2. The tester follows the steps, entering actions as Umpire and checking results in Player view
3. Game JSON files can be imported via Depot → "Import from 18xx.games JSON"

## Titles with 18xx.games replay data (engine-verified)

These have real game JSON files from 18xx.games. The engine has replayed every action with zero cash errors (except 1817).

| Title | Prompt | Game Data | Engine | Special mechanics tested |
|-------|--------|-----------|--------|------------------------|
| 1889 | `1889-game-220058.md` | `1889-220058.json` | ✅ 0 err | Standard classic |
| 1830 | `1830-game-219976.md` | `1830-219976.json` | ✅ 0 err | BO→B&O pres, CA→PRR share |
| 18Chesapeake | `18chesapeake-game-200124.md` | `18chesapeake-200124.json` | ✅ 0 err | CV random pres, B&OR→B&O share |
| 18MS | `18ms-game-199679.md` | `18ms-199508.json` | ✅ 0 err | Player loans |
| 1846 | `1846-game-232436.md` | `1846-232436.json` | ✅ 0 err | Minors, incremental cap, issue/redeem, variants |
| 1849 | `1849-game-202408.md` | `1849-202408.json` | ✅ 0 err | Sequential founding |
| 1861 | `1861-game-213627.md` | `1861-213627.json` | ✅ 0 err | Mergers, conversions |
| 1867 | `1867-game-205753.md` | `1867-205753.json` | ✅ 0 err | Mergers, conversions |
| 1880 | `1880-game-203140.md` | `1880-203140.json` | ✅ 0 err | Destinations |
| 18MEX | `18mex-game-204902.md` | `18mex-204902.json` | ✅ 0 err | Mergers |
| 1817 | `1817-game-210608.md` | `1817-210766.json` | ⚠️ 1 err | Loans, shorts, bankruptcy |
| 21Moon | `21moon-game-213621.md` | `21moon-213621.json` | ✅ 0 err | Graph usage |

## Titles with manual test prompts (no game data)

These don't have 18xx.games logs. Test prompts are written manually covering title-specific mechanics.

| Title | Prompt | Special mechanics |
|-------|--------|-------------------|
| PTG | `ptg-umpire-player.md` | 20% shares, CEO salary, corp trading, strategy cards, mergers, tax |
| 1871 | `1871-umpire-player.md` | Branch/mainline, PEIR national, concessions, salvage, half-pay |

## Titles without test prompts yet

These titles exist in the app but have no dedicated test prompt. They should work for basic Umpire operations (par, buy, sell, train, dividend) based on their family.

| Family | Titles |
|--------|--------|
| Classic | 1882, 18AL, 18GA, 18Depot, 18RoyalGorge, 18GB, 18Ireland, 18SJ |
| Incremental | 18USA, 18Daihan |
| 1822 | 1822, 1822CA, 1822MX |
| Exotic | 22Mars, RLA, 1858, 1860, 1862, 18DO_HSB, 18DO_TRG, 18India, 18Rhl, 1847AE |

## Test coverage checklist

For each title, verify in both Umpire and Player modes:

### Umpire mode
- [ ] Game starts without crash
- [ ] Correct player count, starting cash, bank
- [ ] All corps visible in matrix
- [ ] Privates listed with correct values
- [ ] Par at correct prices
- [ ] Float at correct threshold
- [ ] Train buy from depot
- [ ] Revenue entry + Pay/Withhold/Half
- [ ] Price movement correct
- [ ] Sell shares + price drop
- [ ] Round switching SR ↔ OR
- [ ] Collect private revenue
- [ ] Undo/redo works

### Player mode
- [ ] Card sequence: Game → Mkt → Corps → Players
- [ ] Game card: phase, bank, train roster
- [ ] Market card: all corps listed, action sheets work
- [ ] Corp cards: charter layout, tokens, trains
- [ ] Player cards: cash, holdings, privates
- [ ] Revenue + pay/withhold inline
- [ ] Train buy via action sheet
- [ ] Sell via Market card or Player card action sheet

### Title-specific (check if applicable)
- [ ] Incremental capitalization
- [ ] Half-pay dividends
- [ ] Issue/redeem shares
- [ ] Minors (1846)
- [ ] Mergers (1861, 1867, 18MEX, PTG)
- [ ] Loans (1817, 18MS)
- [ ] Shorts (1817)
- [ ] Corp share trading (PTG)
- [ ] Strategy cards (PTG)
- [ ] Train variants (1846: 3/5, 4/6, 7/8)
- [ ] Concessions (1822 family, 1871)
- [ ] Private share grants (1830, 18Ches, 1871)
- [ ] CEO salary (PTG)
- [ ] Tax thresholds (PTG)
- [ ] Train salvage values (1871, 18MS)
- [ ] 20% share structure (PTG, PEIR in 1871)
- [ ] Corp removal at setup (1846)
