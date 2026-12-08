# Laytrack Browser Test — 18Chesapeake Game #200124

Replay of a real 3-player 18Chesapeake game from 18xx.games.
Engine verified: Done. 0 errors found. Final cash: 8000 (initial: 8000)

Testing at https://localhost:5173/laytrack/

## Setup

Start a new **18Chesapeake** game with 3 players:
1. **ojeylo**
2. **David Sanmeeple**
3. **CGomez**

## First 30 Actions

Enter as Umpire:

| # | Player/Corp | Action | Detail |
|---|-------------|--------|--------|
| 1 | ojeylo | Buy Private | B&OR for $105 |
| 2 | David Sanmeeple | Buy Private | D&R for $20 |
| 3 | CGomez | Buy Private | C-P for $40 |
| 4 | ojeylo | Buy Private | C&OC for $85 |
| 5 | David Sanmeeple | Buy Private | C&OC for $90 |
| 6 | CGomez | Buy Private | B&S for $50 |
| 7 | ojeylo | Buy Private | C&OC for $95 |
| 8 | ojeylo | Buy Private | CV for $200 |
| 9 | ojeylo | Par | PLE at $95 |
| 10 | David Sanmeeple | Par | B&O at $70 |
| 11 | CGomez | Buy IPO | B&O |
| 12 | ojeylo | Buy IPO | B&O |
| 13 | David Sanmeeple | Buy IPO | B&O |
| 14 | CGomez | Buy IPO | B&O |
| 15 | ojeylo | Buy IPO | B&O |
| 16 | David Sanmeeple | Buy IPO | B&O |
| 17 | CGomez | Buy IPO | PLE |
| 18 | ojeylo | Buy IPO | PLE |
| 19 | David Sanmeeple | Par | C&O at $80 |
| 20 | CGomez | Buy IPO | C&O |
| 21 | David Sanmeeple | Buy IPO | C&O |
| 22 | CGomez | Buy IPO | B&O |
| 23 | David Sanmeeple | Buy IPO | C&O |
| 24 | CGomez | Buy IPO | C&O |
| 25 | David Sanmeeple | Buy IPO | C&O |
| 26 | CGomez | Buy IPO | C&O |
| 27 | David Sanmeeple | Buy IPO | C&O |
| 28 | C&O | Buy Train | 2 for $80 |
| 29 | B&O | Buy Train | 2 for $80 |
| 30 | CGomez | Buy IPO | C&O |

## Cash Invariant

At every step, verify total cash = starting total.

## What to report

- Does each action execute without errors?
- Do cash balances look correct?
- Console errors?
- Missing actions or wrong numbers?
