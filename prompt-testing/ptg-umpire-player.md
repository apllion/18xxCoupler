# Laytrack Browser Test — PTG Full Retest

You are testing Laytrack at https://localhost:5173/laytrack/

All PTG fixes are in and no more edits are coming. Test everything.

## Setup

Start PTG with 3 players: Alice, Bob, Charlie ($230 each).

## Test 1: Market card shows ALL 8 corps

1. Switch to Player view → Market card
2. **Expected**: 8 corps listed: RED, BLU, GRN, YEL, PUR, BLK, WHT, GRY
3. Unfloated corps show "—" for price
4. During SR: unfloated rows have ▸ indicator (tappable to par)
5. Tap an unfloated corp → action sheet with "Par this corporation"

## Test 2: Par and buy (20% shares)

As Umpire:
1. Par RED for Alice at $80 → Alice pays $80, RED gets $80
2. Par BLU for Bob at $90
3. Par GRN for Charlie at $100
4. Alice buys 2 more RED (total 60%P, RED $240)
5. Bob buys 1 more BLU (total 40%P, BLU $180)

**Checkpoint**: Alice $-10, Bob $50, Charlie $130, RED $240, BLU $180, GRN $100

## Test 3: CEO salary

1. Switch to OR
2. Click Collect in the action bar
3. **Expected**: Alice +$10, Bob +$10, Charlie +$10 (CEO salary)

## Test 4: Dividend — price LEFT on low revenue

1. RED buys 2-train ($120, RED $240→$120)
2. Revenue $50, Pay
3. Per-share: $10. IPO 40% pays RED $20. Alice 60% gets $30.
4. **Price**: $10 < $40 (0.5×$80) → **LEFT to $70**
5. RED treasury: $120 + $20 = $140
6. **Verify** price is $70 and RED is $140

## Test 5: Dividend — price RIGHT on medium revenue

1. Undo Test 4
2. Revenue $200, Pay
3. Per-share: $40. $40 ≥ $40 (0.5×$80) → **RIGHT to $90**
4. **Verify** price is $90

## Test 6: Withhold

1. Undo Test 5
2. Withhold $50 → all to RED treasury, price LEFT to $70
3. **Verify**

## Test 7: Corp share trading

1. RED buys BLU IPO → RED treasury -$90, BLU +$90
2. RED's holdings should show 20% BLU
3. Check in Umpire matrix

## Test 8: Strategy cards

1. Use "Card" action to assign a card to Alice
2. Check: does the card name show anywhere?

## Test 9: Sell shares — price drop per 20%

1. Switch to SR
2. Alice sells 20% RED → price drops one row
3. Check the sell amount matches market price

## Test 10: Reminder × button

1. Switch back to OR
2. The "No trains" reminder should appear
3. Click × to dismiss → **should NOT go to home screen**
4. Should stay in Umpire view, in OR

## Test 11: Player view — Market card with all corps

1. Switch to Player view
2. Market card: all 8 corps visible (3 with prices, 5 with "—")
3. In SR: tap an unfloated corp → "Par this corporation" option
4. Corp cards: 20% share structure
5. No half-pay option (PTG doesn't have it)

## Cash Invariant

Total = $99,999 at every step.

## What to report

- All 8 corps on Market card?
- Dividend price LEFT on low, RIGHT on medium?
- IPO shares pay corp $20?
- Withhold LEFT?
- Corp trading works?
- Reminder × doesn't navigate away?
- Console errors?
- **Ready for Thursday?**
