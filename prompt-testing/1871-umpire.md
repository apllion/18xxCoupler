# 1871: The Old Prince — Umpire Mode Test

Testing at https://localhost:5173/laytrack/

**Family:** classic | **Currency:** $
**Special mechanics:** 7 mainline + 6 branch + PEIR national (5×20%), English auction, train salvage (2+/3+/4+), half-pay stays, RA/RF random share grants, concessions (ML/SLC), King's Mail ($0 → PEIR)

Based on real game #271756 (3-player, 829 actions, engine-verified 0 errors).

## Setup

Start **1871** with 3 players: **papavk**, **apetrie**, **ajpl** ($580 each, bank $99,999).
Enable Role Switches in Settings.

## Phase 1: Privates (English Auction)

Enter winning bids via Priv Buy:

| # | Player | Private | Price | Special |
|---|--------|---------|-------|---------|
| 1 | apetrie | VR | $50 | — |
| 2 | ajpl | UB | $135 | Should grant 1 mainline + 1 random share |
| 3 | papavk | RA | $115 | Should grant random mainline 10% share |
| 4 | apetrie | SB | $95 | — |
| 5 | apetrie | HSE | $140 | Can sell to corp for $1-$200 |
| 6 | ajpl | SBC | $135 | — |
| 7 | ajpl | MC | $45 | — |
| 8 | Try KM at $0 | | $0 | Should work — verify OK button accepts $0 |

**Check after privates:**
- papavk holds a random mainline 10% share (from RA)
- ajpl holds shares (from UB) — verify which corps
- Cash invariant: total = $99,999

## Phase 2: Stock Round — Par

| # | Player | Action |
|---|--------|--------|
| 1 | apetrie | Par Summerside (S) at $80 |
| 2 | Buy S shares to 60% → floats with $800 |
| 3 | papavk | Par Charlottetown (C) at nearest available par |
| 4 | Buy to float |

**Check:**
- Full capitalization (10× par to treasury)
- S and C visible in matrix with prices
- 14 corps total (7 mainline + 6 branch + PEIR)
- Branch corps (CB, SB, MB, BB, WB, HRB) can be parred

## Phase 3: Operating Round

1. Collect private revenue (RA $10, SB $15, HSE $20, SBC $30, VR $5, MC $15)
2. S buys a 2H train ($80)
3. S revenue $100, **Pay** → price moves RIGHT (verify)
4. S revenue $100, **Half-pay** → price STAYS at same position (verify, then undo)
5. S revenue $0, **Withhold** → price moves LEFT (verify, then undo)

**Critical check:** half-pay movement. 1871's rule: pay=right, half=stay, withhold=left. This was broken before (half moved right). Verify it stays.

## Phase 4: Train roster

1. Check all 10 train types: 2H, 3H, 4H, 5H, 6H, 2+, 3+, 4+, 7, D
2. D-train shows **∞** (not "20x")
3. Salvage values: 2+ ($20), 3+ ($30), 4+ ($60) — check if shown anywhere
4. Train limits: phase 2H = limit 4

## Phase 5: PEIR National

1. Check if PEIR appears in the corp list (type: national)
2. PEIR has 5×20% shares and 5 free tokens ($0 each)
3. KM assigns to PEIR with $200 treasury (check if this works)
4. If PEIR can be parred, try it

## Phase 6: Multiple train purchases

Buy enough trains to advance phases:
1. Buy all 2H trains (4) → phase changes to 3H on first 3H purchase
2. Buy a 3H → verify phase change, train limit update
3. Check: 2H trains don't rust until 5H

## Cash Invariant

Total = $99,999 at every step. Check after each phase.

## What to report

- Does $0 KM purchase work?
- Does RA grant a random mainline share?
- Does half-pay keep price steady?
- Do all 14 corps show (mainline + branch + PEIR)?
- Does PEIR work with 5×20% shares?
- Train roster shows all 10 types with correct prices?
- Salvage values visible?
- Phase advancement on train purchase?
- Console errors?
- **Is 1871 playable for a game night?**
