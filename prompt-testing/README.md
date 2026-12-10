# Prompt Testing

Browser test prompts derived from real 18xx.games data.

## Process for each title

### 1. Find a good game file

Pick a finished game that covers the title's specialties:
- All (or most) train types bought
- Sells, withholds, payouts
- Private sales to corps
- Train discards
- Multiple corps parred
- Title-specific actions (mergers, conversions, loans, etc.)

Use this script pattern to score games:
```bash
node tests/import-debug.mjs path/to/game.json.gz
```

### 2. Verify it replays with zero errors

```bash
node tests/import-debug.mjs path/to/game.json.gz
# Should show: Done. 0 errors found. Final cash: XXXX (initial: XXXX)
```

### 3. Find points of interest

Identify the action indices where interesting mechanics happen:
- First par, first float
- First sell (president swap?)
- First payout, first withhold, first half-pay
- First private sale to corp
- Each new train type (phase changes, rusting)
- Train discard
- Title-specific: mergers, conversions, loans, etc.

### 4. Get verified state at each point

Run the replay and capture player cash, corp treasuries, prices, trains at each checkpoint. These become the expected values in the test.

### 5. Write tests

For each point of interest, write tests that:

**Umpire tests** (`stopAtAction` to reach the point, then verify):
- Cash invariant holds
- Corp treasury matches expected value
- Share price at expected position
- Trains on the right corps
- Phase is correct

**Player view tests** (import the game, switch to Player):
- Card sequence shows the right corps
- Corp card shows correct trains, tokens, treasury
- Market card shows correct prices and holdings
- Action sheets offer the right options for the current round

### 6. Store game file

Decompress and save as `{title}-{gameid}.json` in this folder.

## Files

### Game data (JSON, for import)
- `1889-221865.json` — 3p, 528 actions, all train types, sells, withholds, discards
- `1846-232436.json` — 3p, 731 actions, minors, incremental cap, variants
- `1871-271756.json` — 3p, 829 actions, half-pay (split), English auction
- `1830-219976.json` — 3p, 562 actions, BO/CA share grants
- `18chesapeake-200124.json` — 3p, 780 actions, CV random president
- Plus: 18ms, 1849, 1861, 1867, 1880, 18mex, 1817, 21moon, 18ga, 18al, 18india

### Results
Save test results in `results/` using the template.

## Title status

| Title | Game file | Engine verified | Points of interest | Tests written |
|-------|-----------|-----------------|-------------------|---------------|
| 1889 | ✅ 221865 | ✅ 0 errors | ✅ 12 checkpoints | TODO |
| 1846 | ✅ 232436 | ✅ 0 errors | Partial | — |
| 1871 | ✅ 271756 | ✅ 0 errors | Partial | — |
| 1830 | ✅ 219976 | ✅ 0 errors | — | — |
| 18Ches | ✅ 200124 | ✅ 0 errors | — | — |
| 18MS | ✅ 199508 | ✅ 0 errors | — | — |
| PTG | — (manual) | — | — | — |
| Others | ✅ various | ✅ 0 errors | — | — |
