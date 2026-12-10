# 1871 Game #271756 — Umpire Action Scenarios

You are testing Laytrack at https://localhost:5173/laytrack/

1871: The Old Prince. Prince Edward Island. 7 mainline + 6 branch + PEIR national. English auction, train salvage, half-pay stays.

## How to import

Navigate to Depot (Load Game), then run:

```js
async function importGame(path, stopAt) {
  const response = await fetch(path)
  const text = await response.text()
  if (stopAt !== undefined) {
    const stopInput = document.querySelector('input[type="number"][placeholder*="Stop"]')
    if (stopInput) {
      const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      nativeSetter.call(stopInput, String(stopAt))
      stopInput.dispatchEvent(new Event('input', { bubbles: true }))
    }
  }
  const file = new File([text], 'game.json', { type: 'application/json' })
  const input = document.querySelector('input[accept*=".json.gz"]')
  const dt = new DataTransfer()
  dt.items.add(file)
  input.files = dt.files
  input.dispatchEvent(new Event('change', { bubbles: true }))
}
```

Game: `/laytrack/prompt-testing/1871-271756.json`
Players: papavk, apetrie, ajpl ($580 each, bank $99,999)

---

## Scenario 1: Private with share grant — RA

**Import:** `importGame('/laytrack/prompt-testing/1871-271756.json', 10)`

**State before:** VR ($50) and UB ($135) already bought.
- papavk: $465
- apetrie: $530
- ajpl: $445
- Bank: $98,859

**Action:** Select papavk. Buy Private → RA → $115.

**Verify after:**
- papavk: $465 → $350 (paid $115)
- papavk holds a 10% share of a random mainline corp (So, A, MS, MR, S, Gt, or C)
- RA shows under papavk's privates
- Total: $99,999

---

## Scenario 1b: ML — Mainline Concession grants president cert

**Import:** `importGame('/laytrack/prompt-testing/1871-271756.json', 10)`

**Action:** Buy ML for some player at $160.

**Verify after:**
- Player paid $160
- Player holds a 20% president cert of a random MAINLINE corp (So, A, MS, MR, S, Gt, or C)
- That corp is now IPO'd (appears in Par list for price setting)
- Total: $99,999

---

## Scenario 1c: SLC — Short Line Concession grants president cert

**Import:** `importGame('/laytrack/prompt-testing/1871-271756.json', 10)`

**Action:** Buy SLC for some player at $160.

**Verify after:**
- Player holds a 20% president cert of a random BRANCH corp (CB, SB, MB, BB, WB, or HRB)
- That branch corp is IPO'd
- Total: $99,999

---

## Scenario 1d: UB — Union Bank grants 2 shares

**Import:** `importGame('/laytrack/prompt-testing/1871-271756.json', 10)`

**Action:** Buy UB for some player at $120.

**Verify after:**
- Player holds TWO 10% shares: one from a mainline corp, one from any corp (mainline or branch)
- Total: $99,999

---

## Scenario 1e: KM — King's Mail at $0

**Import:** `importGame('/laytrack/prompt-testing/1871-271756.json', 10)`

**Action:** Buy KM for some player at $0.

**Verify after:**
- KM assigned to player (shows under privates)
- Player cash unchanged ($0 price)
- KM has $80 revenue per round
- Note: KM should auto-assign to PEIR with $200 — this is NOT yet implemented
- Total: $99,999

---

## Scenario 2: Par Summerside at $80

**Import:** `importGame('/laytrack/prompt-testing/1871-271756.json', 124)`

**State before:** No major corps parred yet. apetrie: $-80.
- Phase: 4H

**Action:** Select apetrie. Par → S → $80.

**Verify after:**
- S appears with price $80
- apetrie paid $160 (20% president at $80)
- S: $0 treasury (not floated, needs 60%)
- S IPO shows 80%
- Total: $99,999

---

## Scenario 3: Buy 2H train

**Import:** `importGame('/laytrack/prompt-testing/1871-271756.json', 59)`

**State before:** MR has cash, no trains. Phase 2H, train limit 4.

**Action:** Select MR. Train → "2H-train $80".

**Verify after:**
- MR trains column shows "2H"
- MR treasury decreased by $80
- Depot: 2H count decreased
- Phase still 2H
- Total: $99,999

---

## Scenario 4: Pay dividend — price RIGHT

**Import:** `importGame('/laytrack/prompt-testing/1871-271756.json', 86)`

**State before:** MR has trains, some price. Phase 3H.

**Action:** Select MR. Revenue → type amount → Pay.

**Verify after:**
- MR price moved RIGHT by one step (1871: pay = right 1)
- Players received per-share payouts
- Total: $99,999

---

## Scenario 5: Half-pay — price STAYS (critical 1871 test)

**Import:** `importGame('/laytrack/prompt-testing/1871-271756.json', 260)`

**State before:** S has trains, price $102. Phase 4+.
- S treasury: $39
- apetrie: $-157

**Action:** Select S. Revenue → type 100 → Half.

**Verify after:**
- S price: **STAYS at $102** (1871: half-pay = no price movement)
- S treasury: $39 + $50 (treasury half) + IPO payouts
- apetrie received half of per-share × shares held
- Total: $99,999

**This was broken before (moved right instead of staying). Verify it stays.**

---

## Scenario 6: Withhold — price LEFT

**Import:** `importGame('/laytrack/prompt-testing/1871-271756.json', 86)`

**State before:** Same as Scenario 4.

**Action:** Select MR. Revenue → type amount → Withhold.

**Verify after:**
- MR price moved LEFT by one step
- MR treasury increased by full revenue
- Players received nothing
- Total: $99,999

---

## Scenario 7: Sell private to corp

**Import:** `importGame('/laytrack/prompt-testing/1871-271756.json', 115)`

**State before:** apetrie owns HSE. MS is operating.
- apetrie: $80

**Action:** Select apetrie + MS. Priv Sell → HSE → $200.

**Verify after:**
- apetrie: $80 → $280
- MS treasury decreased by $200
- HSE under MS privates
- Total: $99,999

---

## Scenario 8: Sell shares

**Import:** `importGame('/laytrack/prompt-testing/1871-271756.json', 71)`

**State before:** apetrie holds MR shares.

**Action:** Select apetrie + MR. Sell 10%.

**Verify after:**
- apetrie MR holding -10%
- apetrie +cash at market price
- MR price moved down
- Total: $99,999

---

## Scenario 9: D-train

**Import:** `importGame('/laytrack/prompt-testing/1871-271756.json', 434)`

**State before:** Late game, phase 7.

**Action:** Select a corp with cash. Train → "D-train $600".

**Verify after:**
- Corp trains shows "D"
- Phase D
- D shows ∞ in depot
- Train limit: 2
- Total: $99,999

---

## Scenario 10: All 14 corps visible

**Import:** `importGame('/laytrack/prompt-testing/1871-271756.json')` (full)

**Verify in Umpire matrix:**
- 7 mainline: So, A, MS, MR, S, Gt, C
- 6 branch: CB, SB, MB, BB, WB, HRB
- PEIR national
- Some parred with prices, trains on various corps

---

## For each scenario:
1. Console errors — none expected
2. Undo — reverses the action exactly
3. Redo — reapplies correctly
4. Total cash = $99,999
