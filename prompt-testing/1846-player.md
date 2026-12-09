# 1846 — Player View Test

Testing at https://localhost:5173/laytrack/

**Prerequisite:** Run the 1846 Umpire test first, or have a game in progress.

## Player View Checks

Switch to Player view (use Role Switches or the back arrow).

1. Game card: setup notes ("Remove 2 corps...")
2. Minors show as cards with 50/50 dividend info
3. Issue/redeem buttons on presided corp card
4. Half-pay button available
5. 1D market visible (single row of prices)
6. Train action sheet shows 3/5 variant

## Standard Checks (all titles)

1. Card sequence: Game → Mkt → [corps] → [players]
2. Game card: title, phase, bank, train limit, train roster
3. Market card: all corps listed, action sheets work in SR
4. Corp cards: color header, tokens, trains, shareholder line
5. Player cards: cash, net worth, holdings, privates
6. Revenue + Pay/Withhold inline on presided corp
7. Train buy via action sheet (tap train area)
8. Navigation: dots, arrow keys, swipe
9. Portrait (~400px): no horizontal overflow

## What to report

- Do title-specific features show correctly in Player view?
- Any missing data or wrong display?
- Console errors?
