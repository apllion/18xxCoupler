# 1846 — Umpire Mode Test

Testing at https://localhost:5173/laytrack/

**Family:** incremental | **Currency:** $
**Special mechanics:** Incremental cap, 20% float, Minors (MS, BIG4), Issue/redeem shares, Half-pay with IPO shares paying corp, Train variants (3/5, 4/6, 7/8), Corp removal at 3p, 1D single-row market, Secret draft

## Setup

Start 1846 with 3 players (Alice, Bob, Charlie).
Enable Role Switches in Settings.

## Umpire Steps

1. Remove 2 corps (C&O, ERIE) using Remove button → button disappears after 2
2. Buy MS ($60) → MS minor activates: floated, $60, 2-train, home token
3. Buy BIG4 ($40) → BIG4 activates similarly
4. SR: Par PRR $100 → $200 goes to PRR treasury (incremental), bank unchanged
5. Buy IPO shares → money to corp treasury (not bank)
6. OR: MS dividend $60 → 50/50 split (owner +$30, MS +$30), no price movement
7. PRR issues 1 share → corp gets price-left-of-current, share to market
8. PRR redeems 1 share → corp pays price-right, share back to IPO
9. PRR half-pay $100 → unsold IPO shares pay corp treasury
10. Sell BIG4 private to PRR → PRR gets BIG4 cash + train, BIG4 disappears entirely
11. Buy enough trains to see 3/5 variant offered alongside 4-train
12. Cash invariant: total = $6,500

## What to report

- Does each step execute without crash?
- Do the special mechanics (Incremental cap, 20% float, Minors (MS, BIG4)) work correctly?
- Cash invariant holds?
- Console errors?
