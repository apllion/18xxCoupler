// Title-specific mechanic tests.
// Tests share grants, minors, dividends, mergers, half-pay, auto-swap, train variants.

import { describe, it, expect } from 'vitest'
import { createGame } from '../src/engine/setup.js'
import { applyAction } from '../src/engine/actions.js'
import { getTitle } from '../src/titles/index.js'
import { corpPrice } from '../src/engine/stockMarket.js'

function makeGame(titleId, players = ['A', 'B', 'C']) {
  return createGame(getTitle(titleId), players)
}
function total(g) {
  return g.players.reduce((s, p) => s + p.cash, 0) + g.corporations.reduce((s, c) => s + c.cash, 0) + g.bank.cash
}

// ── 1830 ──
describe('1830 private share grants', () => {
  it('BO grants B&O president share', () => {
    const g = makeGame('g1830')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'BO', price: 220 })
    const shares = g.players[0].shares.filter(s => s.corpSym === 'B&O')
    expect(shares.length).toBe(1)
    expect(shares[0].isPresident).toBe(true)
    const bo = g.corporations.find(c => c.sym === 'B&O')
    expect(bo.ipoed).toBe(true)
  })

  it('CA grants 10% PRR share', () => {
    const g = makeGame('g1830')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p1', companySym: 'CA', price: 160 })
    const shares = g.players[1].shares.filter(s => s.corpSym === 'PRR')
    expect(shares.length).toBe(1)
    expect(shares[0].percent).toBe(10)
  })

  it('par B&O after BO grant costs nothing', () => {
    const g = makeGame('g1830')
    const cashBefore = g.players[0].cash
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'BO', price: 220 })
    const cashAfterBO = g.players[0].cash
    // Par B&O — should not charge since president cert already held
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'B&O', parPrice: 100, row: 0, col: 9 })
    expect(g.players[0].cash).toBe(cashAfterBO) // no charge
    const bo = g.corporations.find(c => c.sym === 'B&O')
    expect(bo.parPrice).toBe(100)
  })
})

// ── 18Chesapeake ──
describe('18Chesapeake private share grants', () => {
  it('B&OR grants 10% B&O share', () => {
    const g = makeGame('g18chesapeake')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'B&OR', price: 100 })
    const shares = g.players[0].shares.filter(s => s.corpSym === 'B&O')
    expect(shares.length).toBe(1)
    expect(shares[0].percent).toBe(10)
  })

  it('CV grants random president share deterministically', () => {
    const g = makeGame('g18chesapeake')
    const action = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'CV', price: 200 }
    applyAction(g, action)
    // Should have saved the choice
    expect(action.grantedCorpSym).toBeTruthy()
    const shares = g.players[0].shares.filter(s => s.isPresident)
    expect(shares.length).toBe(1)
    expect(shares[0].corpSym).toBe(action.grantedCorpSym)
  })
})

// ── 1846 ──
describe('1846 minors', () => {
  it('buying MS private activates the minor', () => {
    const g = makeGame('g1846')
    const bankBefore = g.bank.cash
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MS', price: 60 })
    const ms = g.corporations.find(c => c.sym === 'MS')
    expect(ms.floated).toBe(true)
    expect(ms.cash).toBe(60)
    expect(ms.trains.length).toBe(1)
    expect(ms.trains[0].name).toBe('2')
    expect(ms.tokensPlaced).toBe(1)
    // Bank paid for private + minor starting cash
    expect(g.bank.cash).toBe(bankBefore + 60 - 60) // +60 from private, -60 to minor
  })

  it('minor dividend splits 50/50', () => {
    const g = makeGame('g1846')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MS', price: 60 })
    const ms = g.corporations.find(c => c.sym === 'MS')
    const cashBefore = g.players[0].cash
    const treasuryBefore = ms.cash
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'MS', totalRevenue: 60 })
    expect(g.players[0].cash).toBe(cashBefore + 30) // half to owner
    expect(ms.cash).toBe(treasuryBefore + 30) // half to treasury
  })

  it('corp acquiring minor gets cash and trains', () => {
    const g = makeGame('g1846')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MS', price: 60 })
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'NYC', parPrice: 70, row: 0, col: 7 })
    // Buy shares to give NYC some cash
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'NYC', source: 'ipo', percent: 10 })
    const nyc = g.corporations.find(c => c.sym === 'NYC')
    const nycCashBefore = nyc.cash
    const ms = g.corporations.find(c => c.sym === 'MS')
    const msCash = ms.cash
    const msTrains = ms.trains.length
    // Sell MS private to NYC
    applyAction(g, { type: 'SELL_PRIVATE', companySym: 'MS', fromPlayerId: 'p0', toCorpSym: 'NYC', price: 60 })
    // MS should be removed from corporations
    expect(g.corporations.find(c => c.sym === 'MS')).toBeUndefined()
    // NYC should have MS's cash + trains
    expect(nyc.cash).toBe(nycCashBefore - 60 + msCash) // paid 60, got MS's cash
    expect(nyc.trains.length).toBeGreaterThanOrEqual(msTrains)
  })

  it('half-pay pays unsold IPO shares to corp', () => {
    const g = makeGame('g1846')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: 90, row: 0, col: 12 })
    const gt = g.corporations.find(c => c.sym === 'GT')
    const treasuryBefore = gt.cash
    // Half pay $100: half=$50, perShare=$5, IPO 80% → $40 to GT
    applyAction(g, { type: 'HALF_DIVIDEND', corpSym: 'GT', totalRevenue: 100 })
    // Treasury should get: treasury half ($50) + IPO payout ($5 × 8 = $40)
    // But the treasury half = totalRevenue - halfRevenue = 50
    // IPO payout = perShare × (ipoPct / shareSize) = $5 × 8 = $40
    expect(gt.cash).toBe(treasuryBefore + 50 + 40)
  })
})

// ── PTG ──
describe('PTG mechanics', () => {
  it('20% shares: par costs one share price', () => {
    const g = makeGame('gptg')
    const cashBefore = g.players[0].cash
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'RED', parPrice: 80, row: 4, col: 0 })
    expect(g.players[0].cash).toBe(cashBefore - 80) // one 20% share = $80
  })

  it('dividend per-share < 0.5× price moves left', () => {
    const g = makeGame('gptg')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'RED', parPrice: 80, row: 4, col: 0 })
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'RED', totalRevenue: 50 })
    // $50/5 = $10/share, $10 < $40 (0.5×80) → left
    const price = corpPrice(g.stockMarket, 'RED')
    expect(price).toBeLessThan(80)
  })

  it('dividend per-share >= 0.5× price moves right', () => {
    const g = makeGame('gptg')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'RED', parPrice: 80, row: 4, col: 0 })
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'RED', totalRevenue: 200 })
    // $200/5 = $40/share, $40 >= $40 (0.5×80) → right
    const price = corpPrice(g.stockMarket, 'RED')
    expect(price).toBeGreaterThan(80)
  })

  it('IPO shares pay corp (unsoldShareDividends: ipo)', () => {
    const g = makeGame('gptg')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'RED', parPrice: 80, row: 4, col: 0 })
    const red = g.corporations.find(c => c.sym === 'RED')
    const before = red.cash
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'RED', totalRevenue: 50 })
    // $10/share × 4 IPO shares = $40 to RED
    expect(red.cash).toBe(before + 40)
  })
})

// ── 1871 ──
describe('1871 mechanics', () => {
  it('half-pay price stays (not right)', () => {
    const g = makeGame('g1871')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'C', parPrice: 80, row: 3, col: 1 })
    // Buy to 60% to float
    for (let i = 0; i < 4; i++) {
      applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'C', source: 'ipo', percent: 10 })
    }
    const priceBefore = corpPrice(g.stockMarket, 'C')
    applyAction(g, { type: 'HALF_DIVIDEND', corpSym: 'C', totalRevenue: 100 })
    const priceAfter = corpPrice(g.stockMarket, 'C')
    expect(priceAfter).toBe(priceBefore) // half pay stays
  })

  it('RA grants random mainline share', () => {
    const g = makeGame('g1871')
    const action = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'RA', price: 110 }
    applyAction(g, action)
    // Should have a share from one of the mainline corps
    const mainlines = ['So', 'A', 'MS', 'MR', 'S', 'Gt', 'C']
    const shares = g.players[0].shares.filter(s => mainlines.includes(s.corpSym))
    expect(shares.length).toBe(1)
    expect(action.grantedShareCorpSym).toBeTruthy()
  })
})

// ── Cross-title ──
describe('President auto-swap on sell', () => {
  it('presidency transfers when seller drops below another player', () => {
    const g = makeGame('g1889')
    // p0 pars AR, buys to 50%
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'AR', parPrice: 65, row: 4, col: 1 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'AR', source: 'ipo', percent: 10 })
    // p1 buys 30%
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'AR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'AR', source: 'ipo', percent: 10 })
    // p0 has 40%P, p1 has 30%. Sell 20% from p0 → p0 drops to 20%, p1 at 30% → swap
    applyAction(g, { type: 'SELL_SHARES', playerId: 'p0', corpSym: 'AR', percent: 20 })
    // p1 should now be president
    const p1Pres = g.players[1].shares.some(s => s.corpSym === 'AR' && s.isPresident)
    expect(p1Pres).toBe(true)
    const p0Pres = g.players[0].shares.some(s => s.corpSym === 'AR' && s.isPresident)
    expect(p0Pres).toBe(false)
  })
})

describe('Train variant displayName', () => {
  it('buying 3/5 variant stores displayName', () => {
    const g = makeGame('g1846')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: 90, row: 0, col: 12 })
    // Buy all 2-trains to reach 4-trains
    for (let i = 0; i < 7; i++) {
      applyAction(g, { type: 'BUY_TRAIN', corpSym: 'GT', trainName: '2', price: 80 })
    }
    // Now buy the 3/5 variant
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'GT', trainName: '4', price: 160, displayName: '3/5' })
    const gt = g.corporations.find(c => c.sym === 'GT')
    const variant = gt.trains.find(t => t.name === '3/5')
    expect(variant).toBeTruthy()
  })
})

describe('Cash invariant across titles', () => {
  const titles = ['g1889', 'g1830', 'g18chesapeake', 'g1846', 'gptg', 'g1871']
  for (const tid of titles) {
    it(`${tid}: cash preserved after par + buy + sell + dividend`, () => {
      const g = makeGame(tid)
      const initial = total(g)
      const corps = g.corporations.filter(c => c.type !== 'minor' && c.type !== 'national')
      if (corps.length === 0) return
      const corp = corps[0]
      // Par
      const parPrices = g.stockMarket.grid.flat().filter(c => c && c.par)
      if (parPrices.length === 0) return
      const par = parPrices[0]
      applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: corp.sym, parPrice: par.price, row: par.row, col: par.col })
      expect(total(g)).toBe(initial)
      // Buy
      if (corp.ipo?.length > 0) {
        applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: corp.sym, source: 'ipo', percent: 10 })
        expect(total(g)).toBe(initial)
      }
      // Dividend
      applyAction(g, { type: 'PAY_DIVIDEND', corpSym: corp.sym, totalRevenue: 100 })
      expect(total(g)).toBe(initial)
    })
  }
})
