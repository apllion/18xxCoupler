// Engine mechanics tests — covers gaps not tested elsewhere:
// sell movement, train rusting, phase advancement, float mechanics,
// operating order, sold-out adjustment, market boundaries, close companies.

import { describe, it, expect } from 'vitest'
import { createGame } from '../src/engine/setup.js'
import { applyAction } from '../src/engine/actions.js'
import { getTitle } from '../src/titles/index.js'
import { corpPrice } from '../src/engine/stockMarket.js'
import { ipoPercent, marketPercent } from '../src/engine/certificate.js'
import { currentPhase, trainLimit } from '../src/engine/phase.js'
import { remainingCount } from '../src/engine/depot.js'

function makeGame(tid, n = 3) { return createGame(getTitle(tid), Array.from({ length: n }, (_, i) => `P${i}`)) }
function total(g) { return g.players.reduce((s, p) => s + p.cash, 0) + g.corporations.reduce((s, c) => s + c.cash, 0) + g.bank.cash }

function parAndFloat(g, pid, sym, parPrice, row, col, floatPct = 60) {
  applyAction(g, { type: 'PAR_SHARE', playerId: pid, corpSym: sym, parPrice, row, col })
  const shareSize = g.title.shares?.[1] ?? 10
  const presSize = g.title.shares?.[0] ?? 20
  const needed = floatPct - presSize
  for (let bought = 0; bought < needed; bought += shareSize) {
    applyAction(g, { type: 'BUY_SHARE', playerId: pid, corpSym: sym, source: 'ipo', percent: shareSize })
  }
}

// ── SELL MOVEMENT ──

describe('Sell movement', () => {
  it('1889: sell drops price down per share (down_share)', () => {
    const g = makeGame('g1889')
    parAndFloat(g, 'p0', 'AR', 65, 4, 1, 50)
    const posBefore = { ...g.stockMarket.corpPositions['AR'] }
    // Sell 10%
    applyAction(g, { type: 'SELL_SHARES', playerId: 'p0', corpSym: 'AR', percent: 10 })
    const posAfter = g.stockMarket.corpPositions['AR']
    // Should move down (higher row number) or left
    expect(posAfter.row > posBefore.row || posAfter.col < posBefore.col).toBe(true)
  })

  it('1889: selling 20% drops price twice', () => {
    const g = makeGame('g1889')
    parAndFloat(g, 'p0', 'AR', 65, 4, 1, 50)
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'AR', source: 'ipo', percent: 10 })
    const rowBefore = g.stockMarket.corpPositions['AR'].row
    applyAction(g, { type: 'SELL_SHARES', playerId: 'p0', corpSym: 'AR', percent: 20 })
    const rowAfter = g.stockMarket.corpPositions['AR'].row
    expect(rowAfter - rowBefore).toBe(2)
  })

  it('1830: sell moves down per share (standard)', () => {
    const g = makeGame('g1830')
    parAndFloat(g, 'p0', 'PRR', 100, 0, 6)
    const rowBefore = g.stockMarket.corpPositions['PRR'].row
    applyAction(g, { type: 'SELL_SHARES', playerId: 'p0', corpSym: 'PRR', percent: 10 })
    expect(g.stockMarket.corpPositions['PRR'].row).toBeGreaterThan(rowBefore)
  })
})

// ── TRAIN RUSTING ──

describe('Train rusting', () => {
  it('1889: 2-trains rust when 4-train bought', () => {
    const g = makeGame('g1889')
    parAndFloat(g, 'p0', 'AR', 65, 4, 1, 50)
    const ar = g.corporations.find(c => c.sym === 'AR')
    ar.cash = 10000

    // Buy a 2-train
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '2', price: 80 })
    expect(ar.trains.some(t => t.name === '2')).toBe(true)

    // Buy all remaining 2-trains and 3-trains to reach 4-trains
    while (remainingCount(g.depot, '2') > 0) {
      applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '2', price: 80 })
    }
    while (remainingCount(g.depot, '3') > 0) {
      applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '3', price: 180 })
    }

    // Now buy a 4-train — should rust all 2-trains
    const twosBefore = ar.trains.filter(t => t.name === '2').length
    expect(twosBefore).toBeGreaterThan(0)
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '4', price: 300 })
    expect(ar.trains.filter(t => t.name === '2').length).toBe(0) // all rusted
  })

  it('cash invariant holds through rusting', () => {
    const g = makeGame('g1889')
    parAndFloat(g, 'p0', 'AR', 65, 4, 1, 50)
    const ar = g.corporations.find(c => c.sym === 'AR')
    ar.cash = 50000
    const before = total(g)

    // Buy through all 2s and 3s
    while (remainingCount(g.depot, '2') > 0) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '2', price: 80 })
    while (remainingCount(g.depot, '3') > 0) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '3', price: 180 })
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '4', price: 300 })

    expect(total(g)).toBe(before)
  })
})

// ── PHASE ADVANCEMENT ──

describe('Phase advancement', () => {
  it('1889: buying 3-train triggers phase 3', () => {
    const g = makeGame('g1889')
    parAndFloat(g, 'p0', 'AR', 65, 4, 1, 50)
    const ar = g.corporations.find(c => c.sym === 'AR')
    ar.cash = 10000

    expect(currentPhase(g.phaseManager).name).toBe('2')

    // Buy all 2-trains
    while (remainingCount(g.depot, '2') > 0) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '2', price: 80 })

    // Buy first 3-train → phase 3
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '3', price: 180 })
    expect(currentPhase(g.phaseManager).name).toBe('3')
  })

  it('1889: train limit changes with phase', () => {
    const g = makeGame('g1889')
    expect(trainLimit(g.phaseManager)).toBe(4) // phase 2: limit 4

    parAndFloat(g, 'p0', 'AR', 65, 4, 1, 50)
    const ar = g.corporations.find(c => c.sym === 'AR')
    ar.cash = 50000

    while (remainingCount(g.depot, '2') > 0) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '2', price: 80 })
    while (remainingCount(g.depot, '3') > 0) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '3', price: 180 })
    while (remainingCount(g.depot, '4') > 0) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '4', price: 300 })

    // Phase 5: train limit should be 2
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '5', price: 450 })
    expect(currentPhase(g.phaseManager).name).toBe('5')
    expect(trainLimit(g.phaseManager)).toBe(2)
  })
})

// ── FLOAT MECHANICS ──

describe('Float mechanics', () => {
  it('1889: floats at 50% with full cap (10× par)', () => {
    const g = makeGame('g1889')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'AR', parPrice: 65, row: 4, col: 1 })
    const ar = g.corporations.find(c => c.sym === 'AR')
    expect(ar.floated).toBeFalsy()

    // Buy to 40%
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'AR', source: 'ipo', percent: 10 })
    expect(ar.floated).toBeFalsy() // 40% < 50%

    // Buy to 50% → floats
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'AR', source: 'ipo', percent: 10 })
    expect(ar.floated).toBe(true)
    expect(ar.cash).toBe(650) // 10 × 65
  })

  it('1846: floats at 20% with incremental cap', () => {
    const g = makeGame('g1846')
    const bankBefore = g.bank.cash
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'PRR', parPrice: 100, row: 0, col: 14 })
    const prr = g.corporations.find(c => c.sym === 'PRR')
    expect(prr.floated).toBe(true) // 20% float
    expect(prr.cash).toBe(200) // 20% × $100 × (20/10) = $200
    // Bank unchanged — incremental cap goes to corp
    expect(g.bank.cash).toBe(bankBefore)
  })

  it('1830: floats at 60% with full cap', () => {
    const g = makeGame('g1830')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'PRR', parPrice: 100, row: 0, col: 6 })
    const prr = g.corporations.find(c => c.sym === 'PRR')
    expect(prr.floated).toBeFalsy() // 20% < 60%

    // Buy to 60%
    for (let i = 0; i < 4; i++) {
      applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'PRR', source: 'ipo', percent: 10 })
    }
    expect(prr.floated).toBe(true)
    expect(prr.cash).toBe(1000) // 10 × 100
  })
})

// ── DIVIDEND MOVEMENT (standard) ──

describe('Dividend movement — standard (1889/1830)', () => {
  it('pay with per-share >= price moves right', () => {
    const g = makeGame('g1889')
    parAndFloat(g, 'p0', 'AR', 65, 4, 1, 50)
    const colBefore = g.stockMarket.corpPositions['AR'].col
    // $650 / 10 = $65/share = price → right
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'AR', totalRevenue: 650 })
    expect(g.stockMarket.corpPositions['AR'].col).toBeGreaterThan(colBefore)
  })

  it('pay with per-share < price stays or moves right once', () => {
    const g = makeGame('g1889')
    parAndFloat(g, 'p0', 'AR', 65, 4, 1, 50)
    const colBefore = g.stockMarket.corpPositions['AR'].col
    // $10 / 10 = $1/share < 65 → stays or moves right 1 depending on strategy
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'AR', totalRevenue: 10 })
    // Standard: any positive payout moves right
    expect(g.stockMarket.corpPositions['AR'].col).toBeGreaterThanOrEqual(colBefore)
  })

  it('withhold moves left', () => {
    const g = makeGame('g1889')
    parAndFloat(g, 'p0', 'AR', 65, 4, 1, 50)
    // Move right first
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'AR', totalRevenue: 100 })
    const colBefore = g.stockMarket.corpPositions['AR'].col
    applyAction(g, { type: 'WITHHOLD_DIVIDEND', corpSym: 'AR', totalRevenue: 100 })
    expect(g.stockMarket.corpPositions['AR'].col).toBeLessThan(colBefore)
  })
})

// ── OPERATING ORDER ──

describe('Operating order', () => {
  it('1846: minors operate before majors', () => {
    const g = makeGame('g1846')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MS', price: 60 })
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'PRR', parPrice: 100, row: 0, col: 14 })
    applyAction(g, { type: 'SET_ROUND', roundType: 'OR' })
    // MS should be first in turnQueue
    expect(g.turnQueue[0]).toBe('MS')
    expect(g.turnQueue.indexOf('PRR')).toBeGreaterThan(g.turnQueue.indexOf('MS'))
  })

  it('1889: highest price first in OR', () => {
    const g = makeGame('g1889')
    parAndFloat(g, 'p0', 'AR', 65, 4, 1, 50)
    parAndFloat(g, 'p1', 'IR', 70, 3, 1, 50)
    applyAction(g, { type: 'SET_ROUND', roundType: 'OR' })
    // IR ($70) before AR ($65)
    expect(g.turnQueue.indexOf('IR')).toBeLessThan(g.turnQueue.indexOf('AR'))
  })
})

// ── ISSUE / REDEEM (1846) ──

describe('Issue / Redeem (1846)', () => {
  it('issue moves share from IPO to market, corp gets price-left', () => {
    const g = makeGame('g1846')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: 90, row: 0, col: 9 })
    const gt = g.corporations.find(c => c.sym === 'GT')
    const ipoBefore = ipoPercent(gt)
    const cashBefore = gt.cash
    // Price at $90, left of $90 is $80
    applyAction(g, { type: 'ISSUE_SHARES', corpSym: 'GT', count: 1 })
    expect(ipoPercent(gt)).toBe(ipoBefore - 10) // one share left IPO
    expect(marketPercent(gt)).toBe(10) // one share in market
    expect(gt.cash).toBe(cashBefore + 80) // price-left = $80
  })

  it('redeem moves share from market to IPO, corp pays price-right', () => {
    const g = makeGame('g1846')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: 90, row: 0, col: 9 })
    const gt = g.corporations.find(c => c.sym === 'GT')
    // Issue first to have something in market
    applyAction(g, { type: 'ISSUE_SHARES', corpSym: 'GT', count: 1 })
    const cashBefore = gt.cash
    // Price-right of $90 is $100
    applyAction(g, { type: 'REDEEM_SHARES', corpSym: 'GT', count: 1 })
    expect(marketPercent(gt)).toBe(0)
    expect(gt.cash).toBe(cashBefore - 100)
  })

  it('cash invariant holds through issue + redeem', () => {
    const g = makeGame('g1846')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: 90, row: 0, col: 9 })
    const before = total(g)
    applyAction(g, { type: 'ISSUE_SHARES', corpSym: 'GT', count: 2 })
    expect(total(g)).toBe(before)
    applyAction(g, { type: 'REDEEM_SHARES', corpSym: 'GT', count: 1 })
    expect(total(g)).toBe(before)
  })
})

// ── CLOSE COMPANIES ──

describe('Close companies on phase event', () => {
  it('1889: privates close on phase 5', () => {
    const g = makeGame('g1889')
    parAndFloat(g, 'p0', 'AR', 65, 4, 1, 50)
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'TR', price: 20 })

    const ar = g.corporations.find(c => c.sym === 'AR')
    ar.cash = 100000

    // Buy through to phase 5
    while (remainingCount(g.depot, '2') > 0) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '2', price: 80 })
    while (remainingCount(g.depot, '3') > 0) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '3', price: 180 })
    while (remainingCount(g.depot, '4') > 0) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '4', price: 300 })
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '5', price: 450 })

    expect(currentPhase(g.phaseManager).name).toBe('5')
    // TR should be closed
    const tr = g.companies.find(c => c.sym === 'TR')
    expect(tr.closed).toBe(true)
  })
})

// ── CASH INVARIANT ACROSS COMPLEX SEQUENCES ──

describe('Cash invariant — complex sequences', () => {
  const titles = [
    ['g1889', 65, 4, 1, 50],
    ['g1830', 100, 0, 6, 60],
    ['g18chesapeake', 80, 0, 4, 60],
  ]

  for (const [tid, par, row, col, floatPct] of titles) {
    it(`${tid}: par + float + buy + sell + dividend + train = invariant`, () => {
      const g = makeGame(tid)
      const initial = total(g)
      const corp = g.corporations.find(c => c.type !== 'minor' && c.type !== 'national')

      // Par and float
      parAndFloat(g, 'p0', corp.sym, par, row, col, floatPct)
      expect(total(g)).toBe(initial)

      // Buy more
      if (corp.ipo?.length > 0) {
        applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: corp.sym, source: 'ipo', percent: 10 })
        expect(total(g)).toBe(initial)
      }

      // Buy train
      applyAction(g, { type: 'BUY_TRAIN', corpSym: corp.sym, trainName: '2', price: 80 })
      expect(total(g)).toBe(initial)

      // Pay dividend
      applyAction(g, { type: 'PAY_DIVIDEND', corpSym: corp.sym, totalRevenue: 100 })
      expect(total(g)).toBe(initial)

      // Sell
      const sellable = g.players[0].shares.filter(s => s.corpSym === corp.sym && !s.isPresident)
      if (sellable.length > 0) {
        applyAction(g, { type: 'SELL_SHARES', playerId: 'p0', corpSym: corp.sym, percent: 10 })
        expect(total(g)).toBe(initial)
      }
    })
  }
})
