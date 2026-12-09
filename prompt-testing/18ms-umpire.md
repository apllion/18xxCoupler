# 18MS — Umpire Mode Test

Testing at https://localhost:5173/laytrack/

**Family:** classic | **Currency:** $
**Special mechanics:** Draft privates, Player loans, Salvage train values, Multiplier D-trains, 70% max ownership

## Setup

Start 18MS with 3 players (Alice, Bob, Charlie).
Enable Role Switches in Settings.

## Umpire Steps

1. Privates are drafted (not auctioned) — use Priv Buy
2. Par GMO at $75, buy to 60% → floats with full cap
3. Player loan: take $50 loan → cash +$50, debt shown
4. OR: buy train, pay dividend
5. Train roster: 2+/3+/4+ trains with salvage values
6. Cash invariant: total = $10,000

## What to report

- Does each step execute without crash?
- Do the special mechanics (Draft privates, Player loans, Salvage train values) work correctly?
- Cash invariant holds?
- Console errors?
