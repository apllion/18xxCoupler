# 1871 — Player View Test

Testing at https://localhost:5173/laytrack/

**Prerequisite:** Run the 1871 Umpire test first, or have a game in progress.

## Player View Checks

Switch to Player view (use Role Switches or the back arrow).

1. All 14 corps in Market card
2. PEIR shows 5×20% if started
3. Branch corps can be parred
4. Half-pay available as option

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
