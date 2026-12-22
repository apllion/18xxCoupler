# laytrack findings

* this is a list of findings for our laytrack webapp
* focus on new findings.
* add tags:
    * `OPEN` — confirmed issue, not yet actioned
    * `UNPOLISHED` — rough note, needs refinement and planing
    * `PITCHED` — proposed improvement, awaiting buy-in, needs discussion
    * `TICKETED` — logged in tracker, awaiting work
    * `DONE` — resolved and closed
    * `REJECTED` — invalid or out of scope
    * `BLOCKED` — waiting on dependency or access
    * `

* AI instructions:
    * if there are other status, show them.
    * you are allowed to edit this file.
    * if it gets too long you are allowed to delete first `DONE` second `REJECTED` findings oldest first
    * findings without status are `OPEN` add this status
    * this file's structure:
        * level '#' meta information
        * level '##' date
        * level '###' game title(s)
        * level '####' findings, may be followed by more text


## 202612212030

### All Titles

#### numpad navigation `DONE`
    * in stock market
    * cursor now moves to Price, Par, Treasury, IPO, Pool, Trains, Revenue, Tokens, Loans, Privates, Cards, corp holdings rows
    * gold outline cursor shown on extra rows, scroll-into-view works

#### limit level warnings `UNPOLISHED`
    * settings / options should have its own level each
    * some warn, some do nothing, some block concept/overview missing

#### corps owned by corps `DONE`
    * show what player is running it (if so), by just a P in corp's column cross player's row
    * cyan 'P' shown for indirect presidency (player presides corp that holds president cert)

#### when buying, .... `DONE`
    * player should not go negative
    * buy/share panels now show red disabled buttons when player can't afford
    * also shows correct IPO price for market-price titles (PTG)

#### bankruptcy `OPEN`
    * is special in most games
    * and when it happens, many actions are allowed in rounds where action are not allowed otherwise
    * **Trigger**: corp operates without trains and must buy one
    * **Three strategy families**:
        * `president_pays` (25 titles: 1830, PTG, ...): corp can't afford → president sells shares (even during OR, even when sell rules forbid it) → contributes cash → if still short → bankruptcy
        * `loans` (10 titles: 1817, 1822, 18MS, ...): corp/player takes loan, interest accrues
        * `none` (3 titles: 1860, 18GB, 18India): corp leases a train or stays trainless
    * **president_pays workflow**:
        1. Corp treasury checked against cheapest train
        2. If short, president must sell shares — OR round, overriding normal sell rules
        3. Shares sold at market price, proceeds go to player (not corp)
        4. President pays gap from personal cash to corp
        5. Corp buys train
        6. If president can't cover even after selling everything → PLAYER_BANKRUPT
    * **What exists**: emergencyBuy config per title, reminder warnings, PLAYER_BANKRUPT action, trainRush.js analysis
    * **What's needed**: emergency buy panel (show shortfall, sellable shares), forced sell during OR for bankrupt president, auto-calculate shares to sell
    * **Corp-as-president chain**: if the president of the trainless corp is another corp (not a player), that holding corp must sell shares to cover. This may trigger presidency swap. If the holding corp can't cover it either, the chain continues to the player who presides the holding corp — cascading bankruptcy is possible.
    * **Design choice**: guided panel (step-by-step) vs unlock sell actions during OR + show numbers (umpire-driven). Latter fits current design better.

#### private income `DONE`
    * only once per SR
    * CEO income reminder now guards against double-collection (checks for COLLECT_CEO_INCOME or COLLECT_ALL_REVENUE in current OR)

### PTG

#### CEO$ `DONE`
    * only once per SR
    * reminder suppressed after COLLECT_CEO_INCOME or COLLECT_ALL_REVENUE already executed this OR

#### Empty Cards Row `DONE`
    * in umpire matrix view
    * cards row now only shown when at least one corp has an attached strategy card

#### Corp Trade `DONE`
    * should also handle issue, as this is just another case of selling
    * issue section added to corp trade panel (yellow buttons, incremental cap only)
    * shows available issue counts with revenue per option

### Pay Tax `DONE`
    * PAY_TAX action added — deducts calculated tax from selected player's cash
    * Tax button in action bar (SR round, PTG only)


