# Laytrack Browser Test — 1871: The Old Prince (Umpire + Player)

Testing at https://localhost:5173/laytrack/

1871 has 7 mainline corps, 6 branch lines, PEIR national (5×20% shares), 12 privates with share grants and concessions, train salvage values, and 10 phases.

## Setup

Start 1871 with 3 players: Alice, Bob, Charlie ($580 each, bank $99,999).

## Umpire Tests

### Privates with share grants
1. Buy RA ($110) for Bob → should grant a random mainline 10% share
2. Buy RF ($120) for Charlie → should grant a random mainline 10% share
3. Verify Bob and Charlie each hold one mainline share
4. Buy KM ($0) for Alice → should work at $0 price
5. Buy MC ($40) for Alice

### Par and float
1. Par Charlottetown (C) at $80
2. Buy shares to 60% → C floats with $800 treasury
3. Verify full capitalization

### Operating round
1. Switch to OR, collect private revenue
2. C buys a 2H train ($80)
3. Revenue $100:
   - **Pay**: price $80 → $86 (right one step)
   - **Half**: price stays at $80 (undo and verify)
   - **Withhold**: price $80 → $78 (left one step, undo and verify)

### Train roster
1. Check all 10 train types visible: 2H, 3H, 4H, 5H, 6H, 2+, 3+, 4+, 7, D
2. D-train shows ∞
3. Salvage values: 2+ ($20), 3+ ($30), 4+ ($60) — check if shown

### All 14 corps
1. Verify all 14 appear: So, A, MS, MR, S, Gt, C (mainlines) + CB, SB, MB, BB, WB, HRB (branches) + PEIR (national)
2. Branches can be parred at $80

## Player Tests

### Card sequence
1. Switch to Player view
2. Cards: Game → Mkt → floated corps → players
3. Game card: phase 2H, limit 4, train roster, bank

### Market card
1. All 14 corps listed (floated with prices, unfloated with "—")
2. During SR: tap unfloated corp → "Par this corporation"
3. Tap floated corp → Buy/Sell options

### Corp card
1. Charter layout: color band, tokens, trains
2. Revenue inline, pay/withhold/half all available
3. Train buy via action sheet

### Player cards
1. Each player shows cash, holdings, privates
2. RA holder shows their random mainline share

## Cash Invariant

Total = $99,999 at every step.

## What to report

- Do RA/RF grant random mainline shares?
- Does KM buy at $0?
- Does half-pay keep the price steady?
- Do all 14 corps show in Player Market card?
- Train roster correct with all 10 types?
- Console errors?
