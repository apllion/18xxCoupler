# 1849 — Umpire Mode Test

Testing at https://localhost:5173/laytrack/

**Family:** incremental | **Currency:** L.
**Special mechanics:** Incremental cap, Sequential random founding, Par price gates, Bonds

## Setup

Start 1849 with 3 players (Alice, Bob, Charlie).
Enable Role Switches in Settings.

## Umpire Steps

1. Corps may appear in random order (sequential_random)
2. Par first available corp
3. Buy to float, buy train, pay dividend
4. Cash invariant preserved

## What to report

- Does each step execute without crash?
- Do the special mechanics (Incremental cap, Sequential random founding, Par price gates) work correctly?
- Cash invariant holds?
- Console errors?
