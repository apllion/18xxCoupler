# 18India Game #271809 — Umpire Action Scenarios

You are testing Laytrack at https://localhost:5173/laytrack/

18India. 2 players. Incremental cap, 30% float, sell movement NONE, corp can buy shares (not sell), GIPR has all 10% shares. English auction.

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

Game: `/laytrack/prompt-testing/18india-271809.json`
Players: WyoBadger, Ledgeoflove ($1,100 each, bank $6,800, total $9,000)

---

## Scenario 1: Par and incremental cap

**Import:** `importGame('/laytrack/prompt-testing/18india-271809.json', 25)`

**State before:** Privates distributed via English auction.

**Action:** Par a corp at some price.

**Verify after:**
- Corp treasury = 2× par (20% president, incremental)
- Corp floats at 30% (needs one more 10% buy)
- Player paid 2× par
- Total: $9,000

---

## Scenario 2: Buy share from IPO (incremental)

**Import:** `importGame('/laytrack/prompt-testing/18india-271809.json', 25)`

**Setup:** Par a corp.

**Action:** Another player buys 10% from IPO.

**Verify after:**
- Corp treasury increased by par price (incremental: each IPO buy adds to treasury)
- After 30% sold (president + one more): corp floats
- Total: $9,000

---

## Scenario 3: Sell shares — NO price movement

**Import:** `importGame('/laytrack/prompt-testing/18india-271809.json', 166)`

**State before:** Players hold shares.

**Action:** Select player + corp. Sell → 10%.

**Verify after:**
- Player got cash at market price
- **Price DID NOT MOVE** (18India: sellMovement = 'none')
- Share in market pool
- Total: $9,000

**Critical: Selling shares causes NO price movement in 18India.**

---

## Scenario 4: Corp buys share (corpCanBuyShares)

**Import:** `importGame('/laytrack/prompt-testing/18india-271809.json', 122)`

**State before:** Corps are floated and operating.

**Action:** Select a floated corp. Corp Trade → buy 10% of another corp from IPO.

**Verify after:**
- Corp's sharesHeld shows the purchased share
- Corp paid market/par price
- Target corp treasury increased (if IPO buy)
- Total: $9,000

**Note: corpCanSellShares is false — corps CANNOT sell shares back.**

---

## Scenario 5: Pay dividend

**Import:** `importGame('/laytrack/prompt-testing/18india-271809.json', 122)`

**Action:** Select operating corp. Revenue → type 200 → Pay.

**Verify after:**
- Shareholders receive per-share payouts
- Price moved (standard movement rules)
- Total: $9,000

---

## Scenario 6: Withhold

**Import:** `importGame('/laytrack/prompt-testing/18india-271809.json', 143)`

**Action:** Select operating corp. Revenue → type 200 → Withhold.

**Verify after:**
- Corp treasury increased by $200
- Price moved left
- Total: $9,000

---

## Scenario 7: GIPR — all 10% shares (no president)

**Import:** `importGame('/laytrack/prompt-testing/18india-271809.json', 25)`

**Verify:** Check GIPR in corp list.
- GIPR has 10 × 10% shares (all equal, no 20% president)
- shares: [10,10,10,10,10,10,10,10,10,10]
- Any player buying 10% GIPR gets a regular cert

**Action:** Par GIPR. Buy 2 more shares.

**Verify after:**
- GIPR floated (30% = 3 × 10% certs)
- No president cert — first buyer doesn't get a bigger share
- Total: $9,000

---

## Scenario 8: First to pass SR order

**Import:** `importGame('/laytrack/prompt-testing/18india-271809.json', 25)`

**Verify:** 18India uses `nextSRPlayerOrder: 'first_to_pass'`.
- After SR ends, the first player who passed gets priority deal for next SR
- This should be reflected in priority deal marker

---

## Scenario 9: Buy train

**Import:** `importGame('/laytrack/prompt-testing/18india-271809.json', 58)`

**Action:** Select floated corp with cash. Train → first available train.

**Verify after:**
- Train added to corp
- Corp treasury decreased
- Total: $9,000

---

## Scenario 10: No emergency buy

**Import:** `importGame('/laytrack/prompt-testing/18india-271809.json', 122)`

**Verify:** 18India has `emergencyBuy: 'none'`.
- If a corp can't afford a train, it simply doesn't buy one
- No president forced contribution, no bankruptcy
- Reminder should say "no forced purchase" if shown

---

## For each scenario:
1. Console errors — none expected
2. Undo — reverses the action exactly
3. Redo — reapplies correctly
4. Total cash = $9,000
