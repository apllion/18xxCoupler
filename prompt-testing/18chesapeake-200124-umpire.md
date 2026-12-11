# 18Chesapeake Game #200124 — Umpire Action Scenarios

You are testing Laytrack at https://localhost:5173/laytrack/

18Chesapeake. 3 players. Full cap, waterfall auction, sell/buy order. B&OR grants B&O share. CV grants random president cert.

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

Game: `/laytrack/prompt-testing/18chesapeake-200124.json`
Players: ojeylo, David Sanmeeple, CGomez ($800 each, bank $5,600, total $8,000)

---

## Scenario 1: B&OR grants 10% B&O share

**Import:** `importGame('/laytrack/prompt-testing/18chesapeake-200124.json', 0)`

**Action:** Buy B&OR for ojeylo at $100.

**Verify after:**
- ojeylo: $800 → $700
- ojeylo holds 10% B&O (not president — regular share)
- B&OR shows under ojeylo's privates
- Total: $8,000

---

## Scenario 2: CV grants random president cert

**Import:** `importGame('/laytrack/prompt-testing/18chesapeake-200124.json', 0)`

**Action:** Buy CV for some player at $200.

**Verify after:**
- Player paid $200
- Player holds a 20% president cert of a random corp
- That corp is now IPO'd
- CV shows under player's privates, canSellToCorp: false (cannot be sold to a corp)
- Total: $8,000

---

## Scenario 3: Par and float

**Import:** `importGame('/laytrack/prompt-testing/18chesapeake-200124.json', 13)`

**State before:** Privates distributed.

**Action:** Par a corp at $100. Buy shares until 60% sold.

**Verify after:**
- After 60% sold: corp floats with $1,000 (10 × $100)
- Total: $8,000

---

## Scenario 4: Buy first train

**Import:** `importGame('/laytrack/prompt-testing/18chesapeake-200124.json', 42)`

**Action:** Select a floated corp with cash. Train → "2-train $80".

**Verify after:**
- Corp trains shows "2"
- Corp treasury decreased by $80
- Total: $8,000

---

## Scenario 5: Pay dividend

**Import:** `importGame('/laytrack/prompt-testing/18chesapeake-200124.json', 57)`

**Action:** Select operating corp. Revenue → type 150 → Pay.

**Verify after:**
- $15/share to each holder
- Price moved right (1 or 2 steps depending on ratio)
- Total: $8,000

---

## Scenario 6: Sell shares (sell/buy order)

**Import:** `importGame('/laytrack/prompt-testing/18chesapeake-200124.json', 50)`

**Action:** Select player with shares. Sell → 10%.

**Verify after:**
- Player got cash at market price
- Price dropped down per share
- 18Chesapeake is sell_buy order (not sell_buy_sell like 1830)
- Total: $8,000

---

## Scenario 7: D-train with discount

**Import:** `importGame('/laytrack/prompt-testing/18chesapeake-200124.json', 583)`

**State before:** Late game.

**Action:** If D-trains available, buy one with trade-in.

**Verify after:**
- D-train in corp roster
- D-train discount: $200 for trading 4/5/6 train
- Total: $8,000

---

## Scenario 8: Close companies at phase 5

**Import:** `importGame('/laytrack/prompt-testing/18chesapeake-200124.json', 162)`

**State before:** Approaching phase 5 (5-train triggers close_companies).

**Action:** Buy the first 5-train.

**Verify after:**
- All open privates are closed (no longer show owners)
- Phase is now 5
- Total: $8,000

---

## For each scenario:
1. Console errors — none expected
2. Undo — reverses the action exactly
3. Redo — reapplies correctly
4. Total cash = $8,000
