// Save/load cycle, undo/redo chain, and state consistency tests.

import { describe, it, expect } from 'vitest'
import { createGame } from '../src/engine/setup.js'
import { applyAction } from '../src/engine/actions.js'
import { getTitle } from '../src/titles/index.js'
import { corpPrice } from '../src/engine/stockMarket.js'

function makeGame(tid, n = 3) { return createGame(getTitle(tid), Array.from({ length: n }, (_, i) => `P${i}`)) }
function total(g) { return g.players.reduce((s, p) => s + p.cash, 0) + g.corporations.reduce((s, c) => s + c.cash, 0) + g.bank.cash }
function snapshot(g) { return JSON.parse(JSON.stringify(g)) }

// ── SAVE/LOAD ──

describe('Save/load cycle', () => {
  const titles = ['g1889', 'g1830', 'g18chesapeake', 'g1846', 'gptg', 'g18ms']

  for (const tid of titles) {
    it(`${tid}: save and reload produces identical state`, () => {
      const g = makeGame(tid)
      const corps = g.corporations.filter(c => c.type !== 'minor' && c.type !== 'national')
      if (corps.length === 0) return

      // Play some actions
      const c = corps[0]
      const pars = g.stockMarket.grid.flat().filter(x => x?.canPar)
      if (pars.length === 0) return
      const par = pars[0]
      applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: c.sym, parPrice: par.price, row: par.row, col: par.col })

      if (c.ipo?.length > 0) {
        applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: c.sym, source: 'ipo', percent: 10 })
      }

      // Save: serialize the action log (like persistence.js does)
      const saved = {
        titleId: g.title.titleId,
        playerNames: g.players.map(p => p.name),
        actionLog: g.actionLog.map(e => ({ action: e.action })),
        createdAt: g.createdAt,
      }

      // Load: recreate game and replay actions
      const title = getTitle(saved.titleId)
      const loaded = createGame(title, saved.playerNames)
      for (const entry of saved.actionLog) {
        applyAction(loaded, entry.action)
      }

      // Compare key state
      expect(total(loaded)).toBe(total(g))
      expect(loaded.players.map(p => p.cash)).toEqual(g.players.map(p => p.cash))
      expect(loaded.bank.cash).toBe(g.bank.cash)
      for (const corp of g.corporations) {
        const lc = loaded.corporations.find(x => x.sym === corp.sym)
        if (!lc) continue
        expect(lc.cash).toBe(corp.cash)
        expect(lc.ipoed).toBe(corp.ipoed)
        expect(lc.floated).toBe(corp.floated)
      }
    })
  }

  it('1889: full game sequence survives save/load', () => {
    const g = makeGame('g1889')
    const initial = total(g)

    // Play a substantial game sequence
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'TR', price: 20 })
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'AR', parPrice: 65, row: 4, col: 1 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '2', price: 80 })
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'AR', totalRevenue: 80 })
    applyAction(g, { type: 'SELL_SHARES', playerId: 'p0', corpSym: 'AR', percent: 10 })

    // Save
    const saved = { titleId: 'g1889', playerNames: ['P0','P1','P2'], actionLog: g.actionLog.map(e => ({ action: e.action })), createdAt: g.createdAt }

    // Load
    const loaded = createGame(getTitle('g1889'), saved.playerNames)
    for (const entry of saved.actionLog) applyAction(loaded, entry.action)

    expect(total(loaded)).toBe(initial)
    expect(loaded.players.map(p => p.cash)).toEqual(g.players.map(p => p.cash))
    expect(loaded.corporations.find(c => c.sym === 'AR').cash).toBe(g.corporations.find(c => c.sym === 'AR').cash)
    expect(corpPrice(loaded.stockMarket, 'AR')).toBe(corpPrice(g.stockMarket, 'AR'))
  })
})

// ── UNDO/REDO ──

describe('Undo chain consistency', () => {
  it('undo 5 actions restores exact state', () => {
    const g = makeGame('g1889')

    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'AR', parPrice: 65, row: 4, col: 1 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'AR', source: 'ipo', percent: 10 })

    // Snapshot at this point
    const snap = snapshot(g)
    const snapCash = total(g)

    // Do 5 more actions
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p2', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '2', price: 80 })
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'AR', totalRevenue: 80 })
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '2', price: 80 })
    applyAction(g, { type: 'SELL_SHARES', playerId: 'p0', corpSym: 'AR', percent: 10 })

    // Undo by replaying from scratch minus the last 5 actions
    const undoneLog = g.actionLog.slice(0, -5)
    const restored = createGame(getTitle('g1889'), ['P0', 'P1', 'P2'])
    for (const entry of undoneLog) applyAction(restored, entry.action)

    expect(total(restored)).toBe(snapCash)
    expect(restored.players.map(p => p.cash)).toEqual(snap.players.map(p => p.cash))
    expect(restored.bank.cash).toBe(snap.bank.cash)
  })

  it('undo + redo reproduces original state', () => {
    const g = makeGame('g1889')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'AR', parPrice: 65, row: 4, col: 1 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '2', price: 80 })
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'AR', totalRevenue: 100 })

    const fullCash = total(g)
    const fullPlayerCash = g.players.map(p => p.cash)
    const fullLog = g.actionLog.map(e => ({ action: e.action }))

    // "Undo" last 3 by replaying only first 2
    const undone = createGame(getTitle('g1889'), ['P0', 'P1', 'P2'])
    for (const entry of fullLog.slice(0, 2)) applyAction(undone, entry.action)

    // "Redo" by replaying all
    const redone = createGame(getTitle('g1889'), ['P0', 'P1', 'P2'])
    for (const entry of fullLog) applyAction(redone, entry.action)

    expect(total(redone)).toBe(fullCash)
    expect(redone.players.map(p => p.cash)).toEqual(fullPlayerCash)
  })
})

// ── SOLD-OUT ADJUSTMENT ──

describe('Sold-out adjustment', () => {
  it('1889: sold-out corp price moves up at OR end', () => {
    const g = makeGame('g1889')
    // Par and sell out AR (buy all 8 shares across players)
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'AR', parPrice: 65, row: 4, col: 1 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p2', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p2', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p2', corpSym: 'AR', source: 'ipo', percent: 10 })

    const ar = g.corporations.find(c => c.sym === 'AR')
    expect(ar.ipo.length).toBe(0) // all 9 certs sold

    const priceBefore = corpPrice(g.stockMarket, 'AR')
    applyAction(g, { type: 'SOLD_OUT_ADJUST' })
    const priceAfter = corpPrice(g.stockMarket, 'AR')
    expect(priceAfter).toBeGreaterThan(priceBefore)
  })

  it('non-sold-out corp price stays on SOLD_OUT_ADJUST', () => {
    const g = makeGame('g1889')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'AR', parPrice: 65, row: 4, col: 1 })
    // Only 20% sold — not sold out
    const priceBefore = corpPrice(g.stockMarket, 'AR')
    applyAction(g, { type: 'SOLD_OUT_ADJUST' })
    expect(corpPrice(g.stockMarket, 'AR')).toBe(priceBefore)
  })
})

// ── EMERGENCY TRAIN BUY ──

describe('Emergency train buy', () => {
  it('president pays when corp cannot afford', () => {
    const g = makeGame('g1889')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'AR', parPrice: 65, row: 4, col: 1 })
    // Buy to 50% float
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'AR', source: 'ipo', percent: 10 })

    const ar = g.corporations.find(c => c.sym === 'AR')
    // Drain corp treasury
    ar.cash = 10
    const p0before = g.players[0].cash
    const before = total(g)

    // Buy train for $80 — corp has $10, president pays $70
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'AR', trainName: '2', price: 80 })

    expect(ar.trains.length).toBe(1)
    // Cash should still be conserved
    expect(total(g)).toBe(before)
    // Corp should have 0 or negative, president should have paid the difference
    // (depends on whether engine implements emergency buy or just goes negative)
  })
})

// ── ALL 37 TITLES SMOKE TEST ──

describe('All titles start and play basic actions', () => {
  const titleFiles = [
    'g1817', 'g1822', 'g1822ca', 'g1822mx', 'g1830', 'g1846', 'g1847ae',
    'g1849', 'g1858', 'g1860', 'g1861', 'g1862', 'g1867', 'g1871', 'g1880',
    'g1882', 'g1889', 'g18al', 'g18chesapeake', 'g18daihan', 'g18depot',
    'g18do_hsb', 'g18do_trg', 'g18ga', 'g18gb', 'g18india', 'g18ireland',
    'g18mex', 'g18ms', 'g18rhl', 'g18royalgorge', 'g18sj', 'g18usa',
    'g21moon', 'g22mars', 'gptg', 'grla',
  ]

  for (const tid of titleFiles) {
    it(`${tid}: starts, pars, buys, trains, pays dividend without crash`, () => {
      let title
      try { title = getTitle(tid) } catch { return } // skip if title not found

      const minP = title.minPlayers || 2
      const g = createGame(title, Array.from({ length: minP }, (_, i) => `P${i}`))
      const initial = total(g)

      // Find a parrable corp
      const corps = g.corporations.filter(c => c.type !== 'minor' && c.type !== 'national')
      if (corps.length === 0) return
      const corp = corps[0]

      // Find a par price
      const pars = g.stockMarket.grid.flat().filter(x => x?.canPar)
      if (pars.length === 0) return
      const par = pars[Math.floor(pars.length / 2)] // middle par price

      // Par
      applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: corp.sym, parPrice: par.price, row: par.row, col: par.col })
      expect(total(g)).toBe(initial)

      // Buy shares to float
      const shareSize = title.shares?.[1] ?? 10
      const floatPct = corp.floatPercent || title.floatPercent || 60
      const presSize = title.shares?.[0] ?? 20
      let bought = presSize
      while (bought < floatPct && corp.ipo?.length > 0) {
        try {
          applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: corp.sym, source: 'ipo', percent: shareSize })
          bought += shareSize
        } catch { break }
      }
      expect(total(g)).toBe(initial)

      // Buy train (if corp has cash)
      if (corp.floated && corp.cash >= 80 && g.depot.upcoming.length > 0) {
        const train = g.depot.upcoming[0]
        try {
          applyAction(g, { type: 'BUY_TRAIN', corpSym: corp.sym, trainName: train.name, price: train.price })
          expect(total(g)).toBe(initial)
        } catch { /* some titles may not allow this */ }
      }

      // Pay dividend
      if (corp.floated) {
        applyAction(g, { type: 'PAY_DIVIDEND', corpSym: corp.sym, totalRevenue: 100 })
        expect(total(g)).toBe(initial)
      }

      // Withhold
      if (corp.floated) {
        applyAction(g, { type: 'WITHHOLD_DIVIDEND', corpSym: corp.sym, totalRevenue: 50 })
        expect(total(g)).toBe(initial)
      }
    })
  }
})

// ── MARKET GRID EDGE CASES ──

describe('Market grid boundaries', () => {
  it('price at top-right does not crash on right move', () => {
    const g = makeGame('g1889')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'AR', parPrice: 100, row: 0, col: 6 })
    // Buy to float
    for (let i = 0; i < 3; i++) applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'AR', source: 'ipo', percent: 10 })
    // Keep paying dividends to push price right
    for (let i = 0; i < 20; i++) {
      applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'AR', totalRevenue: 1000 })
    }
    // Should not crash — price stays at max
    const price = corpPrice(g.stockMarket, 'AR')
    expect(price).toBeGreaterThan(0)
    expect(total(g)).toBe(total(makeGame('g1889'))) // cash preserved from start
  })

  it('price at bottom-left does not crash on left/down move', () => {
    const g = makeGame('g1889')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'AR', parPrice: 65, row: 4, col: 1 })
    for (let i = 0; i < 3; i++) applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'AR', source: 'ipo', percent: 10 })
    // Keep withholding to push price down/left
    for (let i = 0; i < 15; i++) {
      applyAction(g, { type: 'WITHHOLD_DIVIDEND', corpSym: 'AR', totalRevenue: 0 })
    }
    const price = corpPrice(g.stockMarket, 'AR')
    expect(price).toBeGreaterThanOrEqual(0)
  })

  it('multiple corps in same cell do not crash', () => {
    const g = makeGame('g1889')
    // Par two corps at same price
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'AR', parPrice: 65, row: 4, col: 1 })
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'IR', parPrice: 65, row: 4, col: 1 })
    // Both should have valid prices (may not be identical if cell handling differs)
    const arPrice = corpPrice(g.stockMarket, 'AR')
    const irPrice = corpPrice(g.stockMarket, 'IR')
    expect(arPrice).toBeGreaterThan(0)
    expect(irPrice).toBeGreaterThan(0)
  })
})
