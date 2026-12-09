# 1889 — Player View Test

Testing at https://localhost:5173/laytrack/

**Prerequisite:** Run the 1889 Umpire test first, or have a game in progress.

## Player View Checks

Switch to Player view (use Role Switches or the back arrow).

1. Game card: phase 2, limit 4, train roster (2/3/4/5/6/D)
2. Market card: ALL corps listed (floated + unfloated with ▸)
3. AR corp card: color header, tokens (✓/green/grey), big train name, shareholder line
4. Tap train area → action sheet with 2-train + upcoming
5. Tap Market row → Buy/Sell action sheet
6. Player cards: cash, net worth, holdings with values
7. Dots + arrow key navigation between all cards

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
