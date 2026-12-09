# 1817 — Umpire Mode Test

Testing at https://localhost:5173/laytrack/

**Family:** exotic | **Currency:** $
**Special mechanics:** Loans, Shorts, Corp sizing 2/5/10 shares, Selection auction, No sell movement, Half pay, Bankruptcy

## Setup

Start 1817 with 3 players (Alice, Bob, Charlie).
Enable Role Switches in Settings.

## Umpire Steps

1. Corp loans: take loan, repay loan
2. Short sell: short a corp share
3. Check loan/short display in matrix
4. Note: bankruptcy handler is incomplete

## What to report

- Does each step execute without crash?
- Do the special mechanics (Loans, Shorts, Corp sizing 2/5/10 shares) work correctly?
- Cash invariant holds?
- Console errors?
