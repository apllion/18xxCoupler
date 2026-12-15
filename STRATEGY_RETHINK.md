# Strategic Rethink: Laytrack

**2026-11-13** — Questioning every fundamental decision.

> *"Lay track. I do the numbers."*
>
> Laytrack speaks in first person — it's an assistant at the table, not a tool. Players focus on the game — tiles, routes, strategy. Laytrack does the numbers — money, shares, dividends, the market. Every feature decision: does this let players focus on laying track?

**Logo:** Railroad track + rising bar chart. Teal bars, gold track. File: `/Users/droste/Downloads/Golden Growth Track Icon.png`

---

## The Core Question

We built a single app that tries to handle every 18xx title through one configurable model. CiuffCiuff built focused support for 13 titles and has a better experience for each. Is our approach right?

---

## 1. One Model vs. Many Models

### What we have now

One `defaults.js` base, each title overrides fields. The engine code is full of conditionals:
- `if (opOrder === '1846')` — special operating order
- `dividendMovement: '1846'` / `'1822'` — string-based dispatch
- `emergencyBuy: 'president_pays'` / `'loans'` — different mechanics per title
- `capitalization: 'full'` / `'incremental'` — fundamental economic difference
- `loans.type: '1817'` / `'1849'` / `'18rg_debt'` / `'1880_player'` — four different loan systems
- `merger.type: '1867_minor_major'` / `'1822_acquire'` / `'1862_peer'` / `'ptg_combine'` / `'rla_merge'` / `'1817_merge'` — six merger types

This works, but it means every new title potentially adds more conditionals to shared code, and the UI has to handle all possible combinations.

### The actual families

18xx games cluster into families. The differences within a family are small; the differences between families are large:

**Family 1: 1830-like (classic)**
1830, 1889, 18Chesapeake, 18MS, 18Mex, 18AL, etc.
- Full cap, 60% float, sell/buy stock rounds
- Simple corporations (no minors, no mergers)
- 2D grid market, standard dividend movement
- Waterfall auction for privates

**Family 2: 1846-like (incremental cap)**
1846, 18USA, 18Depot
- Incremental cap, 20% float
- Draft or secret draft for privates
- 1D market, issue/redeem shares
- Half pay, different stock movement rules

**Family 3: 1822-like (concessions + minors)**
1822, 1822MX, 1822CA
- 30+ minors that merge into majors
- Concessions, bidbox auction
- L-trains, complex train roster
- Player loans with compound interest

**Family 4: 1817-like (mergers + shorts)**
1817
- Short selling, corp-to-corp mergers
- Multiple share denominations (2/5/10)
- Completely different economic model

**Family 5: Exotic**
1862 (complete deregulation), 1880 (foreign investors, compound interest), PTG (corp-starts-corp), 21Moon/22Mars (fictional), 18Daihan (executive cars), etc.

### Should we split?

**Arguments for splitting into family-specific models:**
- Cleaner code per family (no conditionals for mechanics that don't exist)
- UI can be tailored per family (1822's minor management needs different screens than 1830)
- Testing is simpler (test 1830 family without worrying about 1822 mergers)
- Each family model can be deeply polished instead of broadly adequate

**Arguments for keeping one model:**
- Code sharing across families (stock market, dividends, share math — 70% is common)
- Adding a new title doesn't require choosing a family first
- User learns one interface for all titles
- Maintenance is one codebase, not five

**My assessment:** The one-model approach is right for the engine, wrong for the UI. The engine should stay shared (the math is the math). But the UI should present differently for different game families. A 1830 game doesn't need a minor management panel. A 1822 game needs one prominently. Today we show everything always.

---

## 2. The Name: Laytrack

**Old name:** "18xxCoupler" — vague, forgettable, doesn't say what it does.

**New name:** **Laytrack**

**Why it works:**
- Two syllables, punchy, easy to say at a table: "pull it up on Laytrack"
- Immediately evokes 18xx — laying track is THE core physical action of the genre
- Active verb, has energy
- Works as a domain (`laytrack.com`, `laytrack.app`)
- Doesn't sound like a spreadsheet

**The pitch:** *"Lay track. I do the numbers."*

This is both tagline and design principle. Players focus on the game — the tiles, the routes, the strategy. Laytrack handles everything else — the money, the shares, the dividends, the stock market. Every feature decision becomes: "does this let the players focus on laying track?" If it pulls them into spreadsheet management, rethink it.

**Compared to competitors:**
- CiuffCiuff = "choo choo" (playful, memorable, but says nothing about function)
- 18xxcalculator = (descriptive, boring, forgettable)
- Laytrack = (evokes the genre, implies "we handle the boring parts", memorable)

---

## 3. The UI/UX Foundation

### Current approach: Spreadsheet matrix

Our Umpire view is a spreadsheet. Players as rows, corps as columns, everything visible. The ActionPanel slides up from the bottom.

**Who this serves well:** experienced umpires who want total information at a glance. Someone who's run 50+ games and knows exactly what every number means.

**Who this fails:** newcomers, phone users, anyone who wants the app to guide them through the game.

### CiuffCiuff's approach: Task-focused screens

They show one thing at a time. "You're in the stock round. Here's what each player can do. Pick one." "You're operating PRR. Enter revenue. Pay or withhold."

**Who this serves well:** anyone at the table, including people who don't normally run the bank. Lower cognitive load.

**Who this fails:** power users who want to see everything at once, or who want to do things out of sequence.

### What we should consider

**The matrix is fine for the umpire.** Don't tear it apart. It's our power-user advantage.

**The Driver view needs a complete rethink.** It's currently a card-swipe version of the same data. It should be a task-focused, mode-aware, CiuffCiuff-style experience:
- SR mode: show players, their cash, what they can buy/sell, whose turn it is
- OR mode: show corps in operating order, guide through revenue → dividend → train → next corp
- Kibitzer mode: read-only state, live action feed

**The setup flow needs work.** CiuffCiuff: pick title → turn order → players → seating → rules summary → variants → go. Ours: pick title → pick players → start. No rules summary, no variant explanation, no seating.

---

## 4. Advisory vs. Enforcing

We deliberately chose "advisory" — the app doesn't enforce turn order or block illegal moves. The user is trusted to do the right thing. The app helps with math.

CiuffCiuff chose "enforcing" — it tracks whose turn it is, which actions are legal, and guides the user through them.

### Is advisory right?

**Yes — but advisory doesn't mean unguided.** The game state is the authority, not another player. All roles see what actions are available based on current game state. The umpire doesn't gate or approve other roles' actions.

**For the umpire:** Full control, can do things out of order (fix mistakes, edge cases, house rules). Super Umpire mode is the extreme.

**For the player:** Guided by game state. SR mode shows what you can buy/sell/par. OR mode guides through revenue → dividend → train. The UI presents available actions — the player acts directly, no approval needed.

**For the kibitzer:** Read-only because the role is read-only, not because someone blocked them.

---

## 5. Sync Model

### P2P (WebRTC via Nostr relays) — what we have

**Pros:** No server, no costs, no accounts, works offline, no vendor dependency
**Cons:** Flaky NAT traversal, relay availability, no conflict resolution, any peer can dispatch anything

### Host/Guest (Firebase) — what CiuffCiuff has

**Pros:** Reliable, host is authoritative, guests can't break things, request queue is clean UX
**Cons:** Firebase dependency, ongoing costs, needs auth, data leaves the device

### What we should consider

We don't have to pick one. We could offer both:
- **Local mode:** single device, no sync. This is how most people use the app today.
- **Room mode (P2P):** what we have now. Keep it for power users who want shared umpire control.
- **Room mode with roles:** same P2P sync, but each device picks a role. All roles act on the same game state. The game state determines what each role can do — no human gatekeeper.

---

## 6. What Are We, Actually?

*"Lay track. I do the numbers."*

We're not a tool for the banker. We're a tool for the **table**. Every device at the table gets a purpose-built view of the same game. The banker gets full control. Each player gets a guided experience. A tablet on the table shows the stock market. A TV on the wall shows the scoreboard.

### The Role System

Instead of "umpire" and "driver" (two views), Laytrack has **roles**.

### Roles

Each connected device picks a role. The role defines everything: what you see, what you can do, how the layout works.

| Role | Device | Layout | What you do | Shortcuts |
|------|--------|--------|-------------|-----------|
| **Umpire** | Laptop/desktop | Dense matrix. Players × corps grid. Action bar bottom. All data visible. | Full control, all actions | P/W/H, arrows, digits, all hotkeys |
| **Player** | Phone portrait | Stacked cards. Mode-aware: SR cards vs OR cards. One thing at a time. Big touch targets. | Own holdings, guided flows, requests | No — touch only |
| **Player** | Phone landscape + numpad | Same data as portrait. Two-panel: left = compact status, right = active input. No virtual keyboard. | Same as portrait | Digits, P/W/H, arrows |
| **Kibitzer** | Phone | Single scroll. Standings, live action feed, net worths. Spectator bar at top. | Watch only | No |
| **Market** | Tablet landscape | Full-bleed grid. Corp tokens on cells. No chrome — the grid IS the screen. | Display only | No |
| **Scoreboard** | TV/monitor | Dark background. Huge fonts. Player rows with rank, cash, shares, total. Readable from 3 meters. | Display only | No |

Player portrait vs landscape+numpad is the same role — the app detects orientation and physical keyboard, renders accordingly. Five roles, not six.

### Number Input: No OS Virtual Keyboard, Ever

The OS virtual keyboard never opens for number fields in Laytrack. It wrecks viewport, pushes content off screen, breaks layout — especially on iOS webapps.

Instead, Laytrack has its own **numeric pad** component — a fixed overlay that doesn't resize the viewport. Digits 0-9, +, −, =, clear, done. It's a calculator when you need to add up stops, and a simple number entry when you don't.

**The flow for any number input (touch mode):**
1. **Predefined button available?** → tap it, done. Par prices from the market, train prices from depot, token costs from corp data
2. **Recent/frequent value offered?** → tap it, done. Last revenue for this corp, amounts you've entered before
3. **Need a specific number?** → Laytrack's numeric pad opens. Add stops: 40 + 60 + 30 = 130. Or just type a number
4. **Physical keyboard attached?** → just type, pad stays out of the way. Digits go straight to the active field

Recent values are remembered and offered again next time. The system learns your game.

### How rooms work
1. Umpire creates a room → QR code / short link
2. Others join → pick role
3. One person can run multiple roles on multiple devices (umpire on laptop, market on tablet)
4. Player role is mode-aware: SR shows buy/sell/par flows, OR shows operate/revenue/train flows
5. Read-only roles update in real-time, zero interaction needed

**Why this is stronger than CiuffCiuff:**
- They have two roles: host + guest. We have five, each purpose-built
- They open the OS keyboard for number entry. We never do
- A kibitzer at a convention can follow any game. A market display makes the table feel professional. A scoreboard on TV makes game nights an event
- A player with a numpad can bank while playing without looking away from the board
- Same game engine underneath, just different lenses

**Design principle check:** Does this let players focus on laying track?
- Umpire handles money → players don't touch the bank
- Player view guides actions → no manual math or rule lookup
- Numeric pad with recent values → fastest possible number entry, no fumbling with keyboards
- Market display always visible → no switching tabs to check prices
- Scoreboard shows standings → no mental arithmetic about "who's winning"

Yes. Every role removes bookkeeping from someone's plate.

---

## 7. Decisions Made

| Question | Old answer | New answer |
|----------|-----------|------------|
| One model or family-specific? | One model | Engine: shared primitives + pluggable family modules. UI: per-family presentation |
| Advisory or enforcing? | Advisory everywhere | Advisory everywhere. Game state constrains actions per role. No human gatekeeper |
| Spreadsheet matrix? | Yes, always | Umpire role: yes. All other roles: purpose-built |
| P2P sync only? | Yes | Role-based rooms. Game state is authoritative. P2P sync between all roles |
| Project name? | 18xxCoupler | **Laytrack** — "You lay track. Laytrack does the rest." |
| Who are we for? | Umpire power users | The whole table. Every device gets a role |
| Number input? | OS virtual keyboard | Never. Own numeric pad with calculator, recent values, predefined buttons |
| Where to invest next? | UX patches | Role system + Player role rethink, then Umpire UX signals |

---

## 8. The Player Role: What It Looks Like

The highest-leverage build. A purpose-built Player role as smooth as CiuffCiuff, backed by our 34-title engine.

**SR mode:**
- My holdings with values, F value, cert count
- "Your turn" indicator (if turn tracking on)
- Buy: tap corp → see price, source (IPO/market) → confirm → done
- Sell: tap holding → pick count or "sell all" → confirm
- Par: tap unfloated corp → pick price → confirm
- Sold-this-SR indicators
- Pass button
- Game state determines what actions are available

**OR mode:**
- Corp cards in operating order, swipe through
- My corps highlighted. Operating flow per corp:
  1. Revenue entry (with last-rev recall)
  2. Pay / Withhold / Half
  3. Buy train (from depot or other corps)
  4. Place token
  5. → Next corp
- Player delta bar at bottom
- "Already operated" tick on completed corps
- Emergency buy: guided flow if train exceeds treasury

**Other roles are simpler to build:**
- Kibitzer / Market / Depot / Scoreboard are all read-only views of existing data
- No new game logic needed, just new React components with the right data lens
- Could ship these incrementally — Player role first, display roles after

This fundamentally changes what Laytrack is: from "the umpire's spreadsheet" to "the app for the whole table."
