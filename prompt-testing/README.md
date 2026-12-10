# Prompt Testing

Browser test prompts derived from real 18xx.games data.

## Test Goals

We have three layers of testing:

### Layer 1: Engine tests (automated, `npx vitest run`)
- **8,605 game replays** across 16 titles — cash invariant verified
- **Checkpoint tests** — verify engine state at key moments in real games
- **Mechanics tests** — title-specific features in isolation
- These catch math bugs but tell us nothing about the UI

### Layer 2: UI action tests (browser AI)
The core of what we're building here. For each title:
1. **Import a game to a specific point** (using `stopAtAction`)
2. **Perform an action through the UI** — click Buy, Sell, Pay, Withhold, etc.
3. **Verify the result** — in both Umpire and Player views

This tests that the UI:
- Dispatches the correct engine action when you click a button
- Updates the display after the action (prices, cash, trains, shares)
- Shows the right options (action sheets, buttons, inputs)
- Handles edge cases (selling the president's share, rusting, phase change)

**Example scenarios for 1889:**

| Import to step | Action | Verify in Umpire | Verify in Player |
|----------------|--------|------------------|------------------|
| 10 | Par IR at ¥65 | IR in matrix, treasury ¥0 | IR card appears in dots |
| 22 | Buy 2-train for IR | Trains column shows "2", depot -1 | Corp card shows big "2" |
| 39 | Pay ¥70 dividend | Price ¥65→¥70, players +cash | "ran" badge, revenue history |
| 39 | Withhold ¥70 | Price ¥65→¥60, treasury +¥70 | Price dropped in Market card |
| 84 | Sell private MF to TR | MF under TR privates, cash moved | Player card cash updated |
| 87 | Sell 50% IR | Price crashes, shares in pool | Holdings reduced, sell amount |
| 146 | Buy 4-train | 2-trains rust, phase changes | Train roster updated, "sold out" |
| 163 | Buy 5, discard 3 | KO trains: 5 only, privates close | Train count changes on card |

### Layer 3: Full UI review (browser AI)
Import the complete game and walk through every UI element:
- Umpire matrix, action bar, depot, round switching
- Player cards, action sheets, navigation, portrait layout
- These catch display bugs, missing data, layout issues

## Directive: Use checkpoints for every prompt

Every browser test prompt MUST use the checkpoint data from real games:

1. **Import to a specific step** using `stopAtAction` — don't start from scratch
2. **State the expected values BEFORE the action** — player cash, corp treasury, price, trains
3. **Perform ONE action** through the UI — click a specific button, enter a specific number
4. **State the expected values AFTER the action** — exact numbers, not "should change"
5. **Verify in BOTH Umpire and Player views** — matrix AND cards
6. **Check undo** — does it reverse the action exactly?

Bad: "Buy a train and check it works"
Good: "Import to step 22. IR treasury is ¥650. Tap train area → action sheet. Tap '2-train ¥80 (5 left)'. IR treasury should now be ¥570. Big '2' appears in train area. Depot count drops to 4."

The expected values come from the automated checkpoint tests (`tests/1889-game-checkpoints.test.js`). Every number in a prompt must match a verified engine value.

## Requirements for Layer 2

To make this work, we need:
1. **`stopAtAction` in the import UI** — currently the import always replays the full game. Need a way to stop at action N (URL param, input field, or console API).
2. **Known expected values** at each checkpoint — from the automated engine tests
3. **Detailed prompts** that tell the browser AI exactly: what to click, what value to type, what number should appear where

## Process for each title

### 1. Find a good game file
Pick a finished game that covers the title's specialties:
- All (or most) train types bought
- Sells, withholds, payouts
- Private sales to corps, train discards
- Title-specific actions (mergers, conversions, loans, etc.)

### 2. Verify it replays with zero errors
```bash
node tests/import-debug.mjs path/to/game.json.gz
```

### 3. Find points of interest
Identify action indices where mechanics happen. For each point:
- What action to test (buy, sell, pay, etc.)
- What the state should be BEFORE the action
- What the state should be AFTER the action
- What should change in Umpire view
- What should change in Player view

### 4. Write checkpoint tests (engine)
Automated vitest tests that replay to each point and verify state.

### 5. Write action scenario prompts (browser)
For each point of interest, a prompt that:
1. Imports to step N-1 (before the action)
2. Tells the browser AI exactly what to click
3. Lists the expected values after the click
4. Says what to verify in Umpire AND Player view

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

### Browser prompts
- `1889-221865-umpire.md` — Umpire UI test on imported game
- `1889-221865-player.md` — Player view element-by-element check

### Results
Save test results in `results/` using the template.

## Title status

| Title | Game file | Engine checkpoints | Action scenarios | Browser prompts |
|-------|-----------|-------------------|-----------------|-----------------|
| 1889 | ✅ 221865 | ✅ 12 tests | TODO (needs stopAtAction) | ✅ umpire + player |
| 1846 | ✅ 232436 | — | — | — |
| 1871 | ✅ 271756 | — | — | — |
| 1830 | ✅ 219976 | — | — | — |
| 18Ches | ✅ 200124 | — | — | — |
| 18MS | ✅ 199508 | — | — | — |
| PTG | — (manual) | — | — | — |
| Others | ✅ various | — | — | — |

## Next step

Expose `stopAtAction` in the import UI so browser tests can jump to any point in a game. Then write action scenario prompts for each title's key moments.
