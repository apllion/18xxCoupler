// 1846 scenario checkpoint tests.
// Minimal constructed scenarios that exercise title-specific mechanics
// and verify exact cash/share values at key points.

import { describe, it, expect } from 'vitest'
import { createGame } from '../src/engine/setup.js'
import { applyAction } from '../src/engine/actions.js'
import { getTitle } from '../src/titles/index.js'
import { corpPrice } from '../src/engine/stockMarket.js'

function makeGame(players = ['Alice', 'Bob', 'Carol']) {
  return createGame(getTitle('g1846'), players)
}

function totalCash(g) {
  return g.players.reduce((s, p) => s + p.cash, 0)
    + g.corporations.reduce((s, c) => s + c.cash, 0)
    + g.bank.cash
}

function corp(g, sym) { return g.corporations.find(c => c.sym === sym) }
function player(g, id) { return g.players.find(p => p.id === id) }
function company(g, sym) { return g.companies.find(c => c.sym === sym) }
function playerShares(g, pid, corpSym) {
  return player(g, pid).shares.filter(s => s.corpSym === corpSym)
}

// ═══════════════════════════════════════════════════════════════════
// Scenario 1: Minor lifecycle — activate, operate, acquire, close
// ═══════════════════════════════════════════════════════════════════

describe('1846 Scenario: Minor lifecycle', () => {
  it('MS activates with $60 cash, 2-train, and token', () => {
    const g = makeGame()
    const TOTAL = totalCash(g) // 6500
    const bank0 = g.bank.cash
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MS', price: 60 })
    expect(totalCash(g)).toBe(TOTAL)

    const ms = corp(g, 'MS')
    expect(ms.floated).toBe(true)
    expect(ms.cash).toBe(60)
    expect(ms.trains.length).toBe(1)
    expect(ms.trains[0].name).toBe('2')
    expect(ms.tokensPlaced).toBe(1)
    // Player paid $60 for private (→ bank), bank gave $60 to MS (net zero for bank)
    expect(player(g, 'p0').cash).toBe(400 - 60)
    expect(g.bank.cash).toBe(bank0) // +60 from buy, -60 to minor = net zero
  })

  it('MS dividend splits 50/50 — owner and treasury', () => {
    const g = makeGame()
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MS', price: 60 })
    const ms = corp(g, 'MS')
    const p0Before = player(g, 'p0').cash
    const msBefore = ms.cash

    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'MS', totalRevenue: 80 })
    expect(player(g, 'p0').cash).toBe(p0Before + 40) // half to owner
    expect(ms.cash).toBe(msBefore + 40) // half to treasury
    expect(totalCash(g)).toBe(6500) // 3p bank
  })

  it('major acquires MS — gets cash + train, MS removed', () => {
    const g = makeGame()
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MS', price: 60 })
    // Par NYC
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'NYC', parPrice: 80, row: 0, col: 8 })
    const nyc = corp(g, 'NYC')
    const ms = corp(g, 'MS')
    const nycBefore = nyc.cash
    const msCash = ms.cash
    const p0Before = player(g, 'p0').cash

    // Sell MS private to NYC for $60
    applyAction(g, { type: 'SELL_PRIVATE', companySym: 'MS', fromPlayerId: 'p0', toCorpSym: 'NYC', price: 60 })

    // MS should be gone from corporations
    expect(g.corporations.find(c => c.sym === 'MS')).toBeUndefined()
    // NYC paid $60, got MS's cash + train
    expect(nyc.cash).toBe(nycBefore - 60 + msCash)
    expect(nyc.trains.some(t => t.name === '2')).toBe(true)
    // Player got $60 sale price
    expect(player(g, 'p0').cash).toBe(p0Before + 60)
    expect(totalCash(g)).toBe(6500)
  })

  it('Phase III closes remaining minors', () => {
    const g = makeGame()
    // Activate both minors
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MS', price: 60 })
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p1', companySym: 'BIG4', price: 40 })
    expect(corp(g, 'MS')).toBeTruthy()
    expect(corp(g, 'BIG4')).toBeTruthy()

    // Par a corp and buy through to 5-train
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p2', corpSym: 'GT', parPrice: 40, row: 0, col: 4 })
    const gt = corp(g, 'GT')
    gt.cash = 50000

    const twos = g.depot.upcoming.filter(t => t.name === '2').length
    for (let i = 0; i < twos; i++) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'GT', trainName: '2', price: null })
    const fours = g.depot.upcoming.filter(t => t.name === '4').length
    for (let i = 0; i < fours; i++) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'GT', trainName: '4', price: null })
    // Buy 5-train → Phase III → close_companies
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'GT', trainName: '5', price: null })

    // Both minors should be removed
    expect(g.corporations.find(c => c.sym === 'MS')).toBeUndefined()
    expect(g.corporations.find(c => c.sym === 'BIG4')).toBeUndefined()
    // Privates should be closed too (except MAIL which has neverCloses)
    const openPrivates = g.companies.filter(c => !c.closed)
    const mailOpen = openPrivates.find(c => c.sym === 'MAIL')
    expect(mailOpen).toBeTruthy()
    // All other non-neverCloses privates should be closed
    const nonMailOpen = openPrivates.filter(c => !c.neverCloses)
    expect(nonMailOpen.length).toBe(0)
  })
})

// ═══════════════════════════════════════════════════════════════════
// Scenario 2: IC float subsidy
// ═══════════════════════════════════════════════════════════════════

describe('1846 Scenario: IC float subsidy', () => {
  it('IC gets 3× par on float: 2× from president cert + 1× subsidy', () => {
    const g = makeGame()
    const bank0 = g.bank.cash
    const p0Before = player(g, 'p0').cash

    // Par IC at $80
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'IC', parPrice: 80, row: 0, col: 8 })
    const ic = corp(g, 'IC')

    // Player paid 20% president cert at $80 = $160
    expect(player(g, 'p0').cash).toBe(p0Before - 160)
    // IC treasury: $160 (incremental from cert) + $80 (subsidy) = $240
    expect(ic.cash).toBe(240)
    // Bank gave $80 subsidy
    expect(g.bank.cash).toBe(bank0 - 80)
    expect(totalCash(g)).toBe(6500)
  })

  it('subsequent IPO buys still work incrementally', () => {
    const g = makeGame()
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'IC', parPrice: 80, row: 0, col: 8 })
    const ic = corp(g, 'IC')
    const icBefore = ic.cash

    // p1 buys 10% IC from IPO
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'IC', source: 'ipo', percent: 10 })
    // IC gets $80 more (incremental)
    expect(ic.cash).toBe(icBefore + 80)
    expect(totalCash(g)).toBe(6500)
  })
})

// ═══════════════════════════════════════════════════════════════════
// Scenario 3: Incremental capitalization flow
// ═══════════════════════════════════════════════════════════════════

describe('1846 Scenario: Incremental capitalization', () => {
  it('corp gets exact par×shares from IPO buys, not lump sum', () => {
    const g = makeGame()
    // Par GT at $50
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: 50, row: 0, col: 5 })
    const gt = corp(g, 'GT')
    expect(gt.cash).toBe(100) // 20% pres = 2 shares × $50

    // p1 buys 10%
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'GT', source: 'ipo', percent: 10 })
    expect(gt.cash).toBe(150) // +$50

    // p2 buys 10%
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p2', corpSym: 'GT', source: 'ipo', percent: 10 })
    expect(gt.cash).toBe(200) // +$50

    // Total: 40% sold, GT has $200. 60% still in IPO.
    expect(totalCash(g)).toBe(6500)
  })
})

// ═══════════════════════════════════════════════════════════════════
// Scenario 4: Dividend movement tiers
// ═══════════════════════════════════════════════════════════════════

describe('1846 Scenario: Dividend movement', () => {
  it('withhold → left, below price → stay, >=1x → right, >=2x → right 2', () => {
    const g = makeGame()
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: 100, row: 0, col: 10 })

    // Withhold → left
    applyAction(g, { type: 'WITHHOLD_DIVIDEND', corpSym: 'GT', totalRevenue: 100 })
    expect(corpPrice(g.stockMarket, 'GT')).toBe(90) // left from 100

    // Pay below price: $50/10 = $5/share < $90 → stays
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'GT', totalRevenue: 50 })
    expect(corpPrice(g.stockMarket, 'GT')).toBe(90) // stays

    // Pay >= 1x price: $1000/10 = $100 >= $90 → right 1
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'GT', totalRevenue: 1000 })
    expect(corpPrice(g.stockMarket, 'GT')).toBe(100) // right from 90

    // Pay >= 2x price: $2500/10 = $250 >= 2×$100 → right 2
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'GT', totalRevenue: 2500 })
    expect(corpPrice(g.stockMarket, 'GT')).toBe(124) // right 2 from 100 → 112 → 124

    expect(totalCash(g)).toBe(6500)
  })
})

// ═══════════════════════════════════════════════════════════════════
// Scenario 5: Issue shares
// ═══════════════════════════════════════════════════════════════════

describe('1846 Scenario: Issue shares', () => {
  it('issue moves share to market, corp gets current price', () => {
    const g = makeGame()
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'PRR', parPrice: 100, row: 0, col: 10 })
    const prr = corp(g, 'PRR')
    const ipoBefore = prr.ipo.length
    const marketBefore = prr.market.length
    const cashBefore = prr.cash

    applyAction(g, { type: 'ISSUE_SHARES', corpSym: 'PRR', count: 1 })

    expect(prr.ipo.length).toBe(ipoBefore - 1)
    expect(prr.market.length).toBe(marketBefore + 1)
    // Corp gets current market price (which may differ from par after movements)
    expect(prr.cash).toBeGreaterThan(cashBefore)
    expect(totalCash(g)).toBe(6500)
  })
})

// ═══════════════════════════════════════════════════════════════════
// Scenario 6: IPO shares pay dividends to corp (unsoldShareDividends: 'ipo')
// ═══════════════════════════════════════════════════════════════════

describe('1846 Scenario: IPO dividends to corp', () => {
  it('p0 owns 20%, 80% in IPO: corp gets IPO payout', () => {
    const g = makeGame()
    // Par GT at $100 — only president owns shares (20%)
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: 100, row: 0, col: 10 })
    const gt = corp(g, 'GT')
    const p0Before = player(g, 'p0').cash
    const gtBefore = gt.cash

    // Pay $100 dividend: $10/share
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'GT', totalRevenue: 100 })

    // p0 gets $10/share × 2 shares = $20
    expect(player(g, 'p0').cash).toBe(p0Before + 20)
    // GT gets $10/share × 8 IPO shares = $80
    expect(gt.cash).toBe(gtBefore + 80)
    expect(totalCash(g)).toBe(6500)
  })
})

// ═══════════════════════════════════════════════════════════════════
// Scenario 7: Corp removal
// ═══════════════════════════════════════════════════════════════════

describe('1846 Scenario: Corp removal', () => {
  it('3p game allows removing from C&O/ERIE/PRR', () => {
    const g = makeGame()
    const corpsBefore = g.corporations.length

    // Remove C&O
    applyAction(g, { type: 'REMOVE_CORP', corpSym: 'C&O' })
    expect(g.corporations.length).toBe(corpsBefore - 1)
    expect(g.corporations.find(c => c.sym === 'C&O')).toBeUndefined()

    // Remove ERIE
    applyAction(g, { type: 'REMOVE_CORP', corpSym: 'ERIE' })
    expect(g.corporations.length).toBe(corpsBefore - 2)

    // Remaining majors should still work
    const remaining = g.corporations.filter(c => c.type !== 'minor')
    expect(remaining.length).toBeGreaterThanOrEqual(5) // NYC, B&O, PRR, GT, IC
    expect(totalCash(g)).toBe(6500)
  })
})

// ═══════════════════════════════════════════════════════════════════
// Scenario 8: Full mini-game — par, buy, dividend, sell, acquire minor
// ═══════════════════════════════════════════════════════════════════

describe('1846 Scenario: Full mini-game', () => {
  it('cash invariant through 15 actions', () => {
    const g = makeGame()
    const BANK = 6500

    // 1. Buy MS private → activates minor
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MS', price: 60 })
    expect(totalCash(g)).toBe(BANK)

    // 2. Buy BIG4 private → activates minor
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p1', companySym: 'BIG4', price: 40 })
    expect(totalCash(g)).toBe(BANK)

    // 3. Par IC at $80 (gets subsidy)
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'IC', parPrice: 80, row: 0, col: 8 })
    expect(totalCash(g)).toBe(BANK)
    expect(corp(g, 'IC').cash).toBe(240) // 160 + 80 subsidy

    // 4. Par NYC at $100
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'NYC', parPrice: 100, row: 0, col: 10 })
    expect(totalCash(g)).toBe(BANK)

    // 5-6. Buy IC shares
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p2', corpSym: 'IC', source: 'ipo', percent: 10 })
    expect(totalCash(g)).toBe(BANK)
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p2', corpSym: 'IC', source: 'ipo', percent: 10 })
    expect(totalCash(g)).toBe(BANK)

    // 7. MS dividend $80 → $40 to p0, $40 to MS
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'MS', totalRevenue: 80 })
    expect(totalCash(g)).toBe(BANK)

    // 8. BIG4 dividend $60 → $30 to p1, $30 to BIG4
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'BIG4', totalRevenue: 60 })
    expect(totalCash(g)).toBe(BANK)

    // 9. IC pays $200 dividend (p0 20%, p2 20%, 60% IPO → corp)
    const icBefore = corp(g, 'IC').cash
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'IC', totalRevenue: 200 })
    expect(totalCash(g)).toBe(BANK)
    // $20/share: p0 gets $40, p2 gets $40, IC gets $120 (6 IPO shares)
    expect(corp(g, 'IC').cash).toBe(icBefore + 120)

    // 10. NYC withholds
    const nycBefore = corp(g, 'NYC').cash
    applyAction(g, { type: 'WITHHOLD_DIVIDEND', corpSym: 'NYC', totalRevenue: 150 })
    expect(totalCash(g)).toBe(BANK)
    expect(corp(g, 'NYC').cash).toBe(nycBefore + 150)

    // 11. Sell MS private to NYC
    const p0Before = player(g, 'p0').cash
    applyAction(g, { type: 'SELL_PRIVATE', companySym: 'MS', fromPlayerId: 'p0', toCorpSym: 'NYC', price: 50 })
    expect(totalCash(g)).toBe(BANK)
    expect(player(g, 'p0').cash).toBe(p0Before + 50)
    expect(g.corporations.find(c => c.sym === 'MS')).toBeUndefined()

    // 12. Issue IC share
    applyAction(g, { type: 'ISSUE_SHARES', corpSym: 'IC', count: 1 })
    expect(totalCash(g)).toBe(BANK)

    // 13-14. Sell IC shares
    applyAction(g, { type: 'SELL_SHARES', playerId: 'p2', corpSym: 'IC', percent: 10 })
    expect(totalCash(g)).toBe(BANK)

    // 15. Half-pay IC
    applyAction(g, { type: 'HALF_DIVIDEND', corpSym: 'IC', totalRevenue: 160 })
    expect(totalCash(g)).toBe(BANK)
  })
})
