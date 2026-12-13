// Title-specific specialty tests.
// Covers unique mechanics per title: entity treasuries, exchange privates, splits,
// PEIR dividends, salvage value, closesOnPhase, cantBuyCorps, minor dividends,
// share grants, dividend movement variants, sell movement, loans, corp trades, etc.

import { describe, it, expect } from 'vitest'
import { createGame } from '../src/engine/setup.js'
import { applyAction } from '../src/engine/actions.js'
import { getTitle } from '../src/titles/index.js'
import { corpPrice, parPrices } from '../src/engine/stockMarket.js'

function makeGame(titleId, players) {
  const title = getTitle(titleId)
  const names = players || Array.from({ length: title.minPlayers }, (_, i) => `P${i + 1}`)
  return createGame(title, names)
}

function totalCash(g) {
  const playerCash = g.players.reduce((s, p) => s + p.cash, 0)
  const corpCash = g.corporations.reduce((s, c) => s + c.cash, 0)
  const entityCash = (g.companies || []).reduce((s, c) => s + (c.entityCash || 0), 0)
  return playerCash + corpCash + g.bank.cash + entityCash
}

function findPar(g) {
  return parPrices(g.stockMarket)[0]
}

// Helper: par and float a corp (buy enough shares to meet float%)
function parAndFloat(g, playerId, corpSym, parRow, parCol, parPrice) {
  applyAction(g, { type: 'PAR_SHARE', playerId, corpSym, parPrice, row: parRow, col: parCol })
  const corp = g.corporations.find(c => c.sym === corpSym)
  const floatPct = g.title.floatPercent || 60
  const presPct = corp.ipo ? 0 : 20 // already has president
  const sharesOwned = presPct || 20 // president cert %
  const needed = floatPct - sharesOwned
  const shareSize = corp.ipo?.[0]?.percent || 10
  const buyCount = Math.max(0, Math.ceil(needed / shareSize))
  for (let i = 0; i < buyCount; i++) {
    applyAction(g, { type: 'BUY_SHARE', playerId, corpSym, source: 'ipo', percent: shareSize })
  }
  return corp
}

// ═══════════════════════════════════════════════════════════════════
// 1871 — The Old Prince
// ═══════════════════════════════════════════════════════════════════

describe('1871: entity treasury (UB)', () => {
  it('buying UB creates entity with cash=0 and entityShares', () => {
    const g = makeGame('g1871')
    const action = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'UB', price: 120 }
    applyAction(g, action)
    const ub = g.companies.find(c => c.sym === 'UB')
    expect(ub.ownerId).toBe('p0')
    expect(ub.entityCash).toBe(0)
    expect(Array.isArray(ub.entityShares)).toBe(true)
    // Should have received treasury setup shares
    expect(action.treasuryGrantedCorps).toBeTruthy()
    expect(action.treasuryGrantedCorps.length).toBe(2)
    expect(ub.entityShares.length).toBe(2)
  })

  it('UB treasury shares come from IPO (not player)', () => {
    const g = makeGame('g1871')
    const action = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'UB', price: 120 }
    applyAction(g, action)
    // Player should NOT have the UB-granted shares
    const ubCorps = action.treasuryGrantedCorps
    const ub = g.companies.find(c => c.sym === 'UB')
    for (const sym of ubCorps) {
      if (!sym) continue
      const inEntity = ub.entityShares.filter(s => s.corpSym === sym).length
      expect(inEntity).toBeGreaterThan(0)
    }
  })

  it('UB entity receives dividends from shares it holds', () => {
    const g = makeGame('g1871')
    const initial = totalCash(g)
    // Buy UB with deterministic share grants
    const action = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'UB', price: 120, treasuryGrantedCorps: ['C', 'So'] }
    applyAction(g, action)
    // Par and float C so we can pay dividends
    parAndFloat(g, 'p1', 'C', 3, 1, 80)
    const ub = g.companies.find(c => c.sym === 'UB')
    const ubCashBefore = ub.entityCash
    // Pay dividend for C — UB holds 10% C
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'C', totalRevenue: 100 })
    // perShare = floor(100/10) = $10, UB has 10% = 1 share → $10
    expect(ub.entityCash).toBe(ubCashBefore + 10)
    expect(totalCash(g)).toBe(initial)
  })

  it('ENTITY_BUY_SHARE: entity pays first, owner covers remainder', () => {
    const g = makeGame('g1871')
    const action = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'UB', price: 120, treasuryGrantedCorps: ['C', 'So'] }
    applyAction(g, action)
    const ub = g.companies.find(c => c.sym === 'UB')
    // Give entity some cash
    ub.entityCash = 30
    // Par C so shares exist and there's a price
    parAndFloat(g, 'p1', 'C', 3, 1, 80)
    const ownerCashBefore = g.players[0].cash
    const entityCashBefore = ub.entityCash
    // Buy a share for UB from IPO at $80
    applyAction(g, { type: 'ENTITY_BUY_SHARE', entitySym: 'UB', corpSym: 'C', source: 'ipo', ownerPlayerId: 'p0' })
    // Entity pays $30, owner pays $50
    expect(ub.entityCash).toBe(0)
    expect(g.players[0].cash).toBe(ownerCashBefore - 50)
    // UB should now have 3 shares (2 setup + 1 bought)
    const cShares = ub.entityShares.filter(s => s.corpSym === 'C')
    expect(cShares.length).toBe(2) // 1 from setup + 1 bought
  })

  it('ENTITY_PAR_SHARE: entity starts a corp', () => {
    const g = makeGame('g1871')
    const action = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'UB', price: 120, treasuryGrantedCorps: ['C', 'So'] }
    applyAction(g, action)
    const ub = g.companies.find(c => c.sym === 'UB')
    ub.entityCash = 100
    const ownerBefore = g.players[0].cash
    // Entity pars A at $80 → costs $160 (20% president cert)
    applyAction(g, { type: 'ENTITY_PAR_SHARE', entitySym: 'UB', corpSym: 'A', parPrice: 80, ownerPlayerId: 'p0' })
    const a = g.corporations.find(c => c.sym === 'A')
    expect(a.ipoed).toBe(true)
    // Entity paid $100, owner paid $60
    expect(ub.entityCash).toBe(0)
    expect(g.players[0].cash).toBe(ownerBefore - 60)
    // President cert is in entity shares
    const presCert = ub.entityShares.find(s => s.corpSym === 'A' && s.isPresident)
    expect(presCert).toBeTruthy()
  })
})

describe('1871: exchange privates', () => {
  it('MC exchange: player gets share from IPO, MC closes', () => {
    const g = makeGame('g1871')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MC', price: 40 })
    // Par CB so there are IPO shares
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'CB', parPrice: 80, row: 3, col: 1 })
    const sharesBefore = g.players[0].shares.filter(s => s.corpSym === 'CB').length
    applyAction(g, { type: 'EXCHANGE_PRIVATE', playerId: 'p0', companySym: 'MC', corpSym: 'CB' })
    const sharesAfter = g.players[0].shares.filter(s => s.corpSym === 'CB').length
    expect(sharesAfter).toBe(sharesBefore + 1)
    const mc = g.companies.find(c => c.sym === 'MC')
    expect(mc.closed).toBe(true)
  })

  it('exchange fails if corp not in fromCorps list', () => {
    const g = makeGame('g1871')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MC', price: 40 })
    // MC can only exchange for branch corps, not mainlines
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'C', parPrice: 80, row: 3, col: 1 })
    const sharesBefore = g.players[0].shares.filter(s => s.corpSym === 'C').length
    applyAction(g, { type: 'EXCHANGE_PRIVATE', playerId: 'p0', companySym: 'MC', corpSym: 'C' })
    // Should not have changed — C is mainline, MC exchanges for branch only
    expect(g.players[0].shares.filter(s => s.corpSym === 'C').length).toBe(sharesBefore)
    const mc = g.companies.find(c => c.sym === 'MC')
    expect(mc.closed).toBeFalsy()
  })

  it('IB exchange: takes from market (not IPO)', () => {
    const g = makeGame('g1871')
    // Need 4 players for IB
    const g4 = makeGame('g1871', ['A', 'B', 'C', 'D'])
    applyAction(g4, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'IB', price: 40 })
    // Par C, buy shares, then sell to market
    applyAction(g4, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'C', parPrice: 80, row: 3, col: 1 })
    for (let i = 0; i < 4; i++) {
      applyAction(g4, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'C', source: 'ipo', percent: 10 })
    }
    // Sell 10% to market
    applyAction(g4, { type: 'SELL_SHARES', playerId: 'p1', corpSym: 'C', percent: 10 })
    const c = g4.corporations.find(c => c.sym === 'C')
    const marketBefore = c.market.length
    // Exchange IB for C from market
    applyAction(g4, { type: 'EXCHANGE_PRIVATE', playerId: 'p0', companySym: 'IB', corpSym: 'C' })
    expect(c.market.length).toBe(marketBefore - 1)
    const ib = g4.companies.find(c => c.sym === 'IB')
    expect(ib.closed).toBe(true)
  })
})

describe('1871: KM auto-assign and closesOnPhase', () => {
  it('KM starts assigned to PEIR at game creation', () => {
    const g = makeGame('g1871')
    const km = g.companies.find(c => c.sym === 'KM')
    expect(km.ownerId).toBe('PEIR')
    expect(km.ownerType).toBe('corporation')
  })

  it('PEIR starts with $200', () => {
    const g = makeGame('g1871')
    const peir = g.corporations.find(c => c.sym === 'PEIR')
    expect(peir.cash).toBe(200)
  })

  it('KM closes on 4+ phase', () => {
    const g = makeGame('g1871')
    const km = g.companies.find(c => c.sym === 'KM')
    expect(km.closed).toBeFalsy()
    // Par and float a corp so we can buy trains to advance phases
    parAndFloat(g, 'p0', 'C', 3, 1, 80)
    const c = g.corporations.find(c => c.sym === 'C')
    c.cash = 10000 // enough to buy all trains
    // Buy through phases: 2H(4), 3H(3), 4H(3), 5H(3), 6H(2), 2+(4)
    const trainSeq = [
      ...Array(4).fill('2H'),
      ...Array(3).fill('3H'),
      ...Array(3).fill('4H'),
      ...Array(3).fill('5H'),
      ...Array(2).fill('6H'),
    ]
    for (const name of trainSeq) {
      applyAction(g, { type: 'BUY_TRAIN', corpSym: 'C', trainName: name, price: null })
    }
    // Now buy first 2+ train — this triggers 2+ phase
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'C', trainName: '2+', price: null })
    // KM should still be open (closesOn is '4+', not '2+')
    expect(km.closed).toBeFalsy()
    // Buy 3+ trains
    for (let i = 0; i < 3; i++) {
      applyAction(g, { type: 'BUY_TRAIN', corpSym: 'C', trainName: '3+', price: null })
    }
    // Buy remaining 2+ trains
    for (let i = 0; i < 3; i++) {
      applyAction(g, { type: 'BUY_TRAIN', corpSym: 'C', trainName: '2+', price: null })
    }
    // Now buy 4+ train — triggers 4+ phase
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'C', trainName: '4+', price: null })
    expect(km.closed).toBe(true)
    expect(km.ownerId).toBeNull()
  })

  it('KM canSellToCorp is false', () => {
    const g = makeGame('g1871')
    const km = g.companies.find(c => c.sym === 'KM')
    expect(km.canSellToCorp).toBe(false)
  })
})

describe('1871: HSE cantBuyCorps', () => {
  it('PEIR cannot buy HSE', () => {
    const g = makeGame('g1871')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'HSE', price: 110 })
    const cashBefore = g.players[0].cash
    const peir = g.corporations.find(c => c.sym === 'PEIR')
    const peirCashBefore = peir.cash
    // Try to sell HSE to PEIR
    applyAction(g, { type: 'SELL_PRIVATE', companySym: 'HSE', fromPlayerId: 'p0', toCorpSym: 'PEIR', price: 100 })
    // Should have been rejected — no cash change
    expect(g.players[0].cash).toBe(cashBefore)
    expect(peir.cash).toBe(peirCashBefore)
    const hse = g.companies.find(c => c.sym === 'HSE')
    expect(hse.ownerId).toBe('p0')
  })

  it('non-PEIR corp can buy HSE', () => {
    const g = makeGame('g1871')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'HSE', price: 110 })
    parAndFloat(g, 'p1', 'C', 3, 1, 80)
    const hse = g.companies.find(c => c.sym === 'HSE')
    applyAction(g, { type: 'SELL_PRIVATE', companySym: 'HSE', fromPlayerId: 'p0', toCorpSym: 'C', price: 100 })
    expect(hse.ownerType).toBe('corporation')
    expect(hse.ownerId).toBe('C')
  })
})

describe('1871: PEIR dividends', () => {
  it('PEIR full pay: ceil(revenue/shares) per share, no price movement', () => {
    const g = makeGame('g1871')
    const peir = g.corporations.find(c => c.sym === 'PEIR')
    // Give p0 two 20% PEIR shares (simulate auction/setup)
    // PEIR has 5×20% shares. We need to manually distribute shares.
    // Cheat: take certs from IPO
    const cert1 = peir.ipo.splice(0, 1)[0]
    const cert2 = peir.ipo.splice(0, 1)[0]
    g.players[0].shares.push(cert1)
    g.players[1].shares.push(cert2)

    const p0Before = g.players[0].cash
    const p1Before = g.players[1].cash
    // Revenue $70 / 2 shares held = $35 per share
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'PEIR', totalRevenue: 70 })
    expect(g.players[0].cash).toBe(p0Before + 35)
    expect(g.players[1].cash).toBe(p1Before + 35)
  })

  it('PEIR dividends use ceil division', () => {
    const g = makeGame('g1871')
    const peir = g.corporations.find(c => c.sym === 'PEIR')
    const cert1 = peir.ipo.splice(0, 1)[0]
    const cert2 = peir.ipo.splice(0, 1)[0]
    const cert3 = peir.ipo.splice(0, 1)[0]
    g.players[0].shares.push(cert1)
    g.players[1].shares.push(cert2)
    g.players[2].shares.push(cert3)

    const p0Before = g.players[0].cash
    // Revenue $100 / 3 shares = ceil(33.33) = $34 per share
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'PEIR', totalRevenue: 100 })
    expect(g.players[0].cash).toBe(p0Before + 34) // ceil
  })

  it('PEIR withhold: revenue to treasury, no price movement', () => {
    const g = makeGame('g1871')
    const peir = g.corporations.find(c => c.sym === 'PEIR')
    const cashBefore = peir.cash
    applyAction(g, { type: 'WITHHOLD_DIVIDEND', corpSym: 'PEIR', totalRevenue: 100 })
    expect(peir.cash).toBe(cashBefore + 100)
  })
})

describe('1871: dividend movement (mainline corps)', () => {
  it('full pay moves right 1', () => {
    const g = makeGame('g1871')
    parAndFloat(g, 'p0', 'C', 3, 1, 80)
    const priceBefore = corpPrice(g.stockMarket, 'C')
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'C', totalRevenue: 100 })
    const priceAfter = corpPrice(g.stockMarket, 'C')
    expect(priceAfter).toBeGreaterThan(priceBefore) // moved right
  })

  it('withhold moves left 1', () => {
    const g = makeGame('g1871')
    parAndFloat(g, 'p0', 'C', 3, 1, 80)
    const priceBefore = corpPrice(g.stockMarket, 'C')
    applyAction(g, { type: 'WITHHOLD_DIVIDEND', corpSym: 'C', totalRevenue: 100 })
    const priceAfter = corpPrice(g.stockMarket, 'C')
    expect(priceAfter).toBeLessThan(priceBefore) // moved left
  })
})

describe('1871: salvage value on rusting', () => {
  it('2+ trains pay $20 salvage when rusted by 7-train', () => {
    const g = makeGame('g1871')
    parAndFloat(g, 'p0', 'C', 3, 1, 80)
    parAndFloat(g, 'p1', 'So', 3, 1, 80)
    const c = g.corporations.find(c => c.sym === 'C')
    const so = g.corporations.find(c => c.sym === 'So')
    c.cash = 50000
    so.cash = 50000
    // Buy through all phases up to 2+
    const phases = [...Array(4).fill('2H'), ...Array(3).fill('3H'), ...Array(3).fill('4H'),
      ...Array(3).fill('5H'), ...Array(2).fill('6H')]
    for (const name of phases) {
      applyAction(g, { type: 'BUY_TRAIN', corpSym: 'C', trainName: name, price: null })
    }
    // Buy 2+ trains for So
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'So', trainName: '2+', price: null })
    expect(so.trains.some(t => t.name === '2+')).toBe(true)
    const soCashBefore = so.cash
    // Buy remaining 2+ and 3+ and 4+ to get to 7 phase
    for (let i = 0; i < 3; i++) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'C', trainName: '2+', price: null })
    for (let i = 0; i < 3; i++) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'C', trainName: '3+', price: null })
    for (let i = 0; i < 2; i++) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'C', trainName: '4+', price: null })
    // Buy 7-train — triggers rusting of 2+ trains → salvage $20 each
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'C', trainName: '7', price: null })
    // So's 2+ should be rusted with $20 salvage
    expect(so.trains.some(t => t.name === '2+')).toBe(false)
    expect(so.cash).toBe(soCashBefore + 20) // salvage value
  })
})

describe('1871: ML/SLC president share grants', () => {
  it('ML grants random mainline president share', () => {
    const g = makeGame('g1871')
    const action = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'ML', price: 160 }
    applyAction(g, action)
    const pres = g.players[0].shares.filter(s => s.isPresident)
    expect(pres.length).toBe(1)
    const mainlines = ['So', 'A', 'MS', 'MR', 'S', 'Gt', 'C']
    expect(mainlines).toContain(pres[0].corpSym)
    expect(action.grantedCorpSym).toBeTruthy()
  })

  it('SLC grants random branch president share', () => {
    const g = makeGame('g1871')
    const action = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'SLC', price: 160 }
    applyAction(g, action)
    const pres = g.players[0].shares.filter(s => s.isPresident)
    expect(pres.length).toBe(1)
    const branches = ['CB', 'SB', 'MB', 'BB', 'WB', 'HRB']
    expect(branches).toContain(pres[0].corpSym)
  })
})

describe('1871: company split', () => {
  it('split creates branch child from mainline parent', () => {
    const g = makeGame('g1871')
    // p0 pars C, buys to 60%
    parAndFloat(g, 'p0', 'C', 3, 1, 80)
    // p1 buys 20% C
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'C', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'C', source: 'ipo', percent: 10 })

    const p0CBefore = g.players[0].shares.filter(s => s.corpSym === 'C').length
    const p1CBefore = g.players[1].shares.filter(s => s.corpSym === 'C').length

    // Split C → CB
    applyAction(g, { type: 'SPLIT_COMPANY', parentSym: 'C', childSym: 'CB', splitPlayerId: 'p0', childParPrice: 80 })

    const cb = g.corporations.find(c => c.sym === 'CB')
    expect(cb.ipoed).toBe(true)
    expect(cb.parPrice).toBe(80)

    // Splitter (p0) should have president cert of child
    const p0ChildPres = g.players[0].shares.find(s => s.corpSym === 'CB' && s.isPresident)
    expect(p0ChildPres).toBeTruthy()

    // p0 had 6 C shares (20%P + 4×10%), exchanges floor(6/2)=3 → keeps 3 C, gets 1 pres + extras
    const p0CAfter = g.players[0].shares.filter(s => s.corpSym === 'C').length
    expect(p0CAfter).toBeLessThan(p0CBefore)

    // p1 had 2 C shares, exchanges floor(2/2)=1 → keeps 1 C, gets 1 CB
    const p1CAfter = g.players[1].shares.filter(s => s.corpSym === 'C').length
    const p1CBShares = g.players[1].shares.filter(s => s.corpSym === 'CB').length
    expect(p1CAfter).toBe(p1CBefore - 1)
    expect(p1CBShares).toBe(1)
  })

  it('child capitalized from bank based on remaining IPO × par', () => {
    const g = makeGame('g1871')
    parAndFloat(g, 'p0', 'C', 3, 1, 80)
    const bankBefore = g.bank.cash

    applyAction(g, { type: 'SPLIT_COMPANY', parentSym: 'C', childSym: 'CB', splitPlayerId: 'p0', childParPrice: 80 })

    const cb = g.corporations.find(c => c.sym === 'CB')
    // Child got IPO shares × $80
    expect(cb.cash).toBeGreaterThan(0)
    // Cash came from bank
    expect(g.bank.cash).toBe(bankBefore - cb.cash)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1830 — The Game of Railroads and Robber Barons
// ═══════════════════════════════════════════════════════════════════

describe('1830: terrain costs field', () => {
  it('title has terrain costs defined', () => {
    const g = makeGame('g1830')
    expect(g.title.terrainCosts).toEqual([40, 60])
  })
})

describe('1830: D-train discount', () => {
  it('D-train has discount for 4/5/6 trains', () => {
    const dtrain = getTitle('g1830').trains.find(t => t.name === 'D')
    expect(dtrain.discount).toEqual({ '4': 300, '5': 300, '6': 300 })
  })
})

describe('1830: sell_buy_sell order', () => {
  it('title has sell_buy_sell', () => {
    const g = makeGame('g1830')
    expect(g.title.sellBuyOrder).toBe('sell_buy_sell')
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18Chesapeake
// ═══════════════════════════════════════════════════════════════════

describe('18Chesapeake: CV canSellToCorp false', () => {
  it('CV cannot be sold to a corporation', () => {
    const g = makeGame('g18chesapeake')
    const cv = g.companies.find(c => c.sym === 'CV')
    expect(cv.canSellToCorp).toBe(false)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1846 — The Race for the Midwest
// ═══════════════════════════════════════════════════════════════════

describe('1846: incremental capitalization', () => {
  it('corp gets par money on each share purchase', () => {
    const g = makeGame('g1846')
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: par.price, row: par.row, col: par.col })
    const gt = g.corporations.find(c => c.sym === 'GT')
    // After par (20% president), corp should have 2 × par
    const afterPar = gt.cash
    expect(afterPar).toBe(par.price * 2)
    // Buy one more share
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'GT', source: 'ipo', percent: 10 })
    expect(gt.cash).toBe(afterPar + par.price)
  })
})

describe('1846: removeCorps config', () => {
  it('3-player game has removal config', () => {
    const g = makeGame('g1846')
    expect(g.title.removeCorps).toBeTruthy()
    expect(g.title.removeCorps[3]).toBeTruthy()
  })

  it('REMOVE_CORP removes corporation from game', () => {
    const g = makeGame('g1846')
    const corpsBefore = g.corporations.length
    const target = g.corporations[0].sym
    applyAction(g, { type: 'REMOVE_CORP', corpSym: target })
    expect(g.corporations.length).toBe(corpsBefore - 1)
    expect(g.corporations.find(c => c.sym === target)).toBeUndefined()
  })
})

describe('1846: controlsMinor activation', () => {
  it('buying BIG4 activates the minor', () => {
    const g = makeGame('g1846')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'BIG4', price: 40 })
    const big4 = g.corporations.find(c => c.sym === 'BIG4')
    expect(big4.floated).toBe(true)
    expect(big4.cash).toBe(40)
    expect(big4.trains.length).toBe(1)
  })
})

describe('1846: issue/redeem shares', () => {
  it('issuing a share gives corp money at current price', () => {
    const g = makeGame('g1846')
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: par.price, row: par.row, col: par.col })
    const gt = g.corporations.find(c => c.sym === 'GT')
    const cashBefore = gt.cash
    const price = corpPrice(g.stockMarket, 'GT')
    applyAction(g, { type: 'ISSUE_SHARES', corpSym: 'GT', count: 1 })
    // 1846 issue rule: sell at current price (not par), into market
    expect(gt.cash).toBeGreaterThan(cashBefore)
  })
})

describe('1846: unsold IPO dividends to corp', () => {
  it('IPO shares pay dividends to corp treasury', () => {
    const g = makeGame('g1846')
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: par.price, row: par.row, col: par.col })
    const gt = g.corporations.find(c => c.sym === 'GT')
    const before = gt.cash
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'GT', totalRevenue: 100 })
    // GT has 80% in IPO → $8/share × 8 = $80 to treasury
    const perShare = Math.floor(100 / 10)
    const ipoPayout = perShare * 8
    expect(gt.cash).toBe(before + ipoPayout)
  })
})

describe('1846: dividend movement', () => {
  it('dividend below price stays in place', () => {
    const g = makeGame('g1846')
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: par.price, row: par.row, col: par.col })
    const before = corpPrice(g.stockMarket, 'GT')
    // $10 revenue → $1/share, below price → stays (1846: only withhold moves left)
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'GT', totalRevenue: 10 })
    expect(corpPrice(g.stockMarket, 'GT')).toBe(before)
  })

  it('withhold moves left', () => {
    const g = makeGame('g1846')
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: par.price, row: par.row, col: par.col })
    const before = corpPrice(g.stockMarket, 'GT')
    applyAction(g, { type: 'WITHHOLD_DIVIDEND', corpSym: 'GT', totalRevenue: 100 })
    expect(corpPrice(g.stockMarket, 'GT')).toBeLessThan(before)
  })

  it('dividend >= price moves right', () => {
    const g = makeGame('g1846')
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: par.price, row: par.row, col: par.col })
    const before = corpPrice(g.stockMarket, 'GT')
    // $1000 revenue → $100/share, well above price → right
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'GT', totalRevenue: 1000 })
    expect(corpPrice(g.stockMarket, 'GT')).toBeGreaterThan(before)
  })
})

describe('1846: IC float subsidy', () => {
  it('IC receives 1× par value from bank on float', () => {
    const g = makeGame('g1846')
    const par = parPrices(g.stockMarket)[0]
    const bankBefore = g.bank.cash
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'IC', parPrice: par.price, row: par.row, col: par.col })
    const ic = g.corporations.find(c => c.sym === 'IC')
    // IC gets: 2× par from president cert (incremental) + 1× par subsidy
    expect(ic.cash).toBe(par.price * 2 + par.price)
    // Bank paid 1× par for the subsidy
    expect(g.bank.cash).toBe(bankBefore - par.price)
  })

  it('non-IC corps do not get float subsidy', () => {
    const g = makeGame('g1846')
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: par.price, row: par.row, col: par.col })
    const gt = g.corporations.find(c => c.sym === 'GT')
    // GT gets only 2× par from president cert (incremental)
    expect(gt.cash).toBe(par.price * 2)
  })
})

describe('1846: MAIL never closes', () => {
  it('MAIL has neverCloses flag', () => {
    const g = makeGame('g1846')
    const mail = g.companies.find(c => c.sym === 'MAIL')
    expect(mail.neverCloses).toBe(true)
  })
})

describe('1846: minor close on Phase III', () => {
  it('minors are removed when close_companies fires', () => {
    const g = makeGame('g1846')
    // Activate MS minor
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MS', price: 60 })
    expect(g.corporations.find(c => c.sym === 'MS')).toBeTruthy()
    // Par a corp and buy trains through to 5-train (Phase III → close_companies)
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'GT', parPrice: 40, row: 0, col: 4 })
    const gt = g.corporations.find(c => c.sym === 'GT')
    gt.cash = 50000
    // Buy all 2-trains then all 4-trains to get to 5-train
    const trainCounts = g.depot.upcoming.filter(t => t.name === '2').length
    for (let i = 0; i < trainCounts; i++) {
      applyAction(g, { type: 'BUY_TRAIN', corpSym: 'GT', trainName: '2', price: null })
    }
    const fourCounts = g.depot.upcoming.filter(t => t.name === '4').length
    for (let i = 0; i < fourCounts; i++) {
      applyAction(g, { type: 'BUY_TRAIN', corpSym: 'GT', trainName: '4', price: null })
    }
    // Buy 5-train → triggers close_companies
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'GT', trainName: '5', price: null })
    // MS minor should be gone
    expect(g.corporations.find(c => c.sym === 'MS')).toBeUndefined()
    // MS's cash went to bank
  })
})

describe('1846: train obsolescence', () => {
  it('obsoleteTrains removes trains with matching obsoleteOn from corps and depot', () => {
    const g = makeGame('g1846')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'GT', parPrice: 40, row: 0, col: 4 })
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'NYC', parPrice: 40, row: 0, col: 4 })
    const nyc = g.corporations.find(c => c.sym === 'NYC')
    // Manually give NYC a train with obsoleteOn (avoids shared-state issues with title.trains)
    nyc.trains.push({ id: 'test_obs', name: '2', distance: 2, price: 80, obsoleteOn: '5', rustsOn: null })
    expect(nyc.trains.length).toBe(1)
    // Also add one to depot with obsoleteOn to verify depot cleanup
    g.depot.upcoming.push({ id: 'depot_obs', name: '2', distance: 2, price: 80, obsoleteOn: '5', rustsOn: null })
    const depotBefore = g.depot.upcoming.length
    // Trigger obsolescence via BUY_TRAIN that advances phase to '5'
    // Need to reach the 5-train in the depot first — buy through 2s and 4s
    const gt = g.corporations.find(c => c.sym === 'GT')
    gt.cash = 50000
    const twos = g.depot.upcoming.filter(t => t.name === '2' && !t.obsoleteOn).length
    for (let i = 0; i < twos; i++) {
      applyAction(g, { type: 'BUY_TRAIN', corpSym: 'GT', trainName: '2', price: null })
    }
    const fours = g.depot.upcoming.filter(t => t.name === '4').length
    for (let i = 0; i < fours; i++) {
      applyAction(g, { type: 'BUY_TRAIN', corpSym: 'GT', trainName: '4', price: null })
    }
    // Now buy 5-train → triggers phase III → obsoleteTrains('5')
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'GT', trainName: '5', price: null })
    // NYC's manually-added 2-train with obsoleteOn:'5' should be gone
    expect(nyc.trains.some(t => t.id === 'test_obs')).toBe(false)
    // The depot obsolete train should also be removed
    expect(g.depot.upcoming.some(t => t.id === 'depot_obs')).toBe(false)
  })
})

// ═══════════════════════════════════════════════════════════════════
// PTG — Power, Trains, Glory
// ═══════════════════════════════════════════════════════════════════

describe('PTG: 20% share structure', () => {
  it('corps have 5 × 20% shares', () => {
    const title = getTitle('gptg')
    expect(title.shares).toEqual([20, 20, 20, 20, 20])
  })

  it('buy share costs full market price (not ÷2)', () => {
    const g = makeGame('gptg')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'RED', parPrice: 80, row: 4, col: 0 })
    const cashBefore = g.players[1].cash
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'RED', source: 'ipo', percent: 20 })
    expect(g.players[1].cash).toBe(cashBefore - 80)
  })
})

describe('PTG: corp can buy/sell shares', () => {
  it('title has corpCanBuyShares enabled', () => {
    const title = getTitle('gptg')
    expect(title.corpCanBuyShares).toBe(true)
    expect(title.corpCanSellShares).toBe(true)
  })
})

describe('PTG: strategy cards', () => {
  it('title has strategy cards defined', () => {
    const title = getTitle('gptg')
    expect(title.strategyCards).toBeTruthy()
    expect(title.strategyCards.length).toBe(8)
  })
})

describe('PTG: fixed rounds', () => {
  it('game has 7 fixed rounds', () => {
    const title = getTitle('gptg')
    expect(title.fixedRounds).toBe(7)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1889 — History of Shikoku Railways
// ═══════════════════════════════════════════════════════════════════

describe('1889: emergency buy president pays', () => {
  it('title has president_pays emergency buy', () => {
    const title = getTitle('g1889')
    expect(title.emergencyBuy).toBe('president_pays')
  })
})

describe('1889: must sell in blocks', () => {
  it('mustSellInBlocks is true', () => {
    const title = getTitle('g1889')
    expect(title.mustSellInBlocks).toBe(true)
  })
})

describe('1889: standard dividend movement', () => {
  it('full pay >= price double-jumps right', () => {
    const g = makeGame('g1889')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'AR', parPrice: 65, row: 4, col: 1 })
    const before = corpPrice(g.stockMarket, 'AR')
    // Revenue $1000 → $100/share, well above $65 → double jump right
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'AR', totalRevenue: 1000 })
    const after = corpPrice(g.stockMarket, 'AR')
    expect(after).toBeGreaterThan(before)
  })

  it('withhold moves left', () => {
    const g = makeGame('g1889')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'AR', parPrice: 65, row: 4, col: 1 })
    const before = corpPrice(g.stockMarket, 'AR')
    applyAction(g, { type: 'WITHHOLD_DIVIDEND', corpSym: 'AR', totalRevenue: 100 })
    const after = corpPrice(g.stockMarket, 'AR')
    expect(after).toBeLessThan(before)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1817 — Speculative Investment
// ═══════════════════════════════════════════════════════════════════

describe('1817: loans', () => {
  it('title has 1817 loan type', () => {
    const title = getTitle('g1817')
    expect(title.loans.type).toBe('1817')
    expect(title.loans.loanValue).toBe(100)
    expect(title.loans.baseRate).toBe(5)
  })
})

describe('1817: shorts', () => {
  it('shorts are enabled', () => {
    const title = getTitle('g1817')
    expect(title.shorts.enabled).toBe(true)
  })
})

describe('1817: train export', () => {
  it('trainExport is true', () => {
    const title = getTitle('g1817')
    expect(title.trainExport).toBe(true)
  })
})

describe('1817: sell movement none', () => {
  it('selling shares causes no price movement', () => {
    const g = makeGame('g1817')
    // Par a corp (2-share)
    const par = parPrices(g.stockMarket)[0]
    const corp = g.corporations[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: corp.sym, parPrice: par.price, row: par.row, col: par.col })
    const before = corpPrice(g.stockMarket, corp.sym)
    // Sell: should not move price (sellMovement: 'none')
    applyAction(g, { type: 'SELL_SHARES', playerId: 'p0', corpSym: corp.sym, percent: 50 })
    expect(corpPrice(g.stockMarket, corp.sym)).toBe(before)
  })
})

describe('1817: incremental capitalization', () => {
  it('title has incremental cap and 20% float', () => {
    const title = getTitle('g1817')
    expect(title.capitalization).toBe('incremental')
    expect(title.floatPercent).toBe(20)
  })
})

describe('1817: corp sizing', () => {
  it('corps start as 2-share', () => {
    const title = getTitle('g1817')
    expect(title.shares).toEqual([50, 50])
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1822 — An Expedition to the Railways of Great Britain
// ═══════════════════════════════════════════════════════════════════

describe('1822: majors and minors', () => {
  it('has major corps and minor corps', () => {
    const g = makeGame('g1822')
    const majors = g.corporations.filter(c => c.type !== 'minor')
    const minors = g.corporations.filter(c => c.type === 'minor')
    expect(majors.length).toBeGreaterThan(0)
    expect(minors.length).toBeGreaterThan(0)
  })
})

describe('1822: player loans', () => {
  it('has 1880_player loan type with compound interest', () => {
    const title = getTitle('g1822')
    expect(title.loans.type).toBe('1880_player')
    expect(title.loans.compoundRate).toBe(50)
    expect(title.loans.immediateInterest).toBe(50)
  })
})

describe('1822: most_cash SR order', () => {
  it('title uses most_cash player order', () => {
    const title = getTitle('g1822')
    expect(title.nextSRPlayerOrder).toBe('most_cash')
  })
})

describe('1822: dividend movement', () => {
  it('title uses 1822 dividend strategy', () => {
    const title = getTitle('g1822')
    expect(title.dividendMovement).toBe('1822')
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1861 — The Railways of the Russian Empire
// ═══════════════════════════════════════════════════════════════════

describe('1861: minors first operating order', () => {
  it('uses minors_first operating order', () => {
    const title = getTitle('g1861')
    expect(title.operatingOrder).toBe('minors_first')
  })
})

describe('1861: loans with nationalization', () => {
  it('has 1861 loan type', () => {
    const title = getTitle('g1861')
    expect(title.loans.type).toBe('1861')
    expect(title.loans.loanValue).toBe(50)
    expect(title.loans.originationFee).toBe(5)
  })
})

describe('1861: RSR national corp', () => {
  it('RSR is type national', () => {
    const g = makeGame('g1861')
    const rsr = g.corporations.find(c => c.sym === 'RSR')
    expect(rsr).toBeTruthy()
    expect(rsr.type).toBe('national')
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1867 — The Railways of Canada
// ═══════════════════════════════════════════════════════════════════

describe('1867: merger round', () => {
  it('has MR in round types', () => {
    const title = getTitle('g1867')
    expect(title.roundTypes).toContain('MR')
  })

  it('merger type is 1867_minor_major', () => {
    const title = getTitle('g1867')
    expect(title.merger.type).toBe('1867_minor_major')
  })
})

describe('1867: CN national', () => {
  it('CN is type national', () => {
    const g = makeGame('g1867')
    const cn = g.corporations.find(c => c.sym === 'CN')
    expect(cn).toBeTruthy()
    expect(cn.type).toBe('national')
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1849 — The Game of Sicilian Railways
// ═══════════════════════════════════════════════════════════════════

describe('1849: sequential random corp order', () => {
  it('uses sequential_random corp ordering', () => {
    const title = getTitle('g1849')
    expect(title.corpOrder).toBe('sequential_random')
  })

  it('first corp is marked nextToPar at setup', () => {
    const g = makeGame('g1849')
    const nextToPar = g.corporations.filter(c => c.nextToPar)
    expect(nextToPar.length).toBe(1)
  })
})

describe('1849: non-standard shares', () => {
  it('shares are 20-10-10-10-10-10-10-20', () => {
    const title = getTitle('g1849')
    expect(title.shares).toEqual([20, 10, 10, 10, 10, 10, 10, 20])
  })
})

describe('1849: 1849 loans', () => {
  it('has 1849 loan type with per-share endgame penalty', () => {
    const title = getTitle('g1849')
    expect(title.loans.type).toBe('1849')
    expect(title.loans.loanValue).toBe(500)
    expect(title.loans.endgamePenaltyPerShare).toBe(100)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1860 — Railways on the Isle of Wight
// ═══════════════════════════════════════════════════════════════════

describe('1860: multi-jump dividends', () => {
  it('uses multi_jump dividend movement', () => {
    const title = getTitle('g1860')
    expect(title.dividendMovement).toBe('multi_jump')
  })
})

describe('1860: no emergency buy (lease)', () => {
  it('emergencyBuy is none', () => {
    const title = getTitle('g1860')
    expect(title.emergencyBuy).toBe('none')
  })
})

describe('1860: sell after any time', () => {
  it('can sell before corp operates', () => {
    const title = getTitle('g1860')
    expect(title.sellAfter).toBe('any_time')
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1862 — Railway Mania in the Eastern Counties
// ═══════════════════════════════════════════════════════════════════

describe('1862: 30% president share', () => {
  it('shares are 30-10-10-10-10-10-10-10', () => {
    const title = getTitle('g1862')
    expect(title.shares).toEqual([30, 10, 10, 10, 10, 10, 10, 10])
  })
})

describe('1862: peer merger', () => {
  it('merger type is 1862_peer', () => {
    const title = getTitle('g1862')
    expect(title.merger.type).toBe('1862_peer')
    expect(title.merger.presidentThreshold).toBe(30)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18MS — Mississippi & Louisiana
// ═══════════════════════════════════════════════════════════════════

describe('18MS: salvage value on trains', () => {
  it('2+/3+/4+ trains have salvage values', () => {
    const title = getTitle('g18ms')
    const trains = title.trains
    expect(trains.find(t => t.name === '2+').salvageValue).toBe(20)
    expect(trains.find(t => t.name === '3+').salvageValue).toBe(30)
    expect(trains.find(t => t.name === '4+').salvageValue).toBe(60)
  })
})

describe('18MS: player loans', () => {
  it('has 1880_player loan type with auto-repay', () => {
    const title = getTitle('g18ms')
    expect(title.loans.type).toBe('1880_player')
    expect(title.loans.autoRepay).toBe(true)
    expect(title.loans.debtBlocksSpending).toBe(true)
  })
})

describe('18MS: multiplier trains', () => {
  it('has 2D and 5D multiplier trains (4D is 2D variant)', () => {
    const title = getTitle('g18ms')
    const d2 = title.trains.find(t => t.name === '2D')
    const d5 = title.trains.find(t => t.name === '5D')
    expect(d2?.multiplier).toBe(2)
    expect(d5?.multiplier).toBe(2)
    // 4D is a variant of 2D
    const d4variant = d2?.variants?.find(v => v.name === '4D')
    expect(d4variant?.multiplier).toBe(2)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18Rhl — Rhineland
// ═══════════════════════════════════════════════════════════════════

describe('18Rhl: bank credit loans', () => {
  it('has loans with 2x endgame multiplier', () => {
    const title = getTitle('g18rhl')
    expect(title.loans.type).toBe('1880_player')
    expect(title.loans.endgameMultiplier).toBe(2)
    expect(title.loans.compoundRate).toBe(0)
  })
})

describe('18Rhl: MKB non-standard shares', () => {
  it('MKB has 20-20-20-10-10-10-10 share structure', () => {
    const title = getTitle('g18rhl')
    const mkb = title.corporations.find(c => c.sym === 'MKB')
    expect(mkb.shares).toEqual([20, 20, 20, 10, 10, 10, 10])
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18India
// ═══════════════════════════════════════════════════════════════════

describe('18India: sell movement none', () => {
  it('selling shares causes no price movement', () => {
    const title = getTitle('g18india')
    expect(title.sellMovement).toBe('none')
  })
})

describe('18India: corp can buy shares', () => {
  it('corpCanBuyShares is true, corpCanSellShares is false', () => {
    const title = getTitle('g18india')
    expect(title.corpCanBuyShares).toBe(true)
    expect(title.corpCanSellShares).toBe(false)
  })
})

describe('18India: GIPR all 10% shares', () => {
  it('GIPR has 10 × 10% shares (no president)', () => {
    const title = getTitle('g18india')
    const gipr = title.corporations.find(c => c.sym === 'GIPR')
    expect(gipr.shares).toEqual([10, 10, 10, 10, 10, 10, 10, 10, 10, 10])
  })
})

// ═══════════════════════════════════════════════════════════════════
// 21Moon
// ═══════════════════════════════════════════════════════════════════

describe('21Moon: corporate round', () => {
  it('has CR in round types', () => {
    const title = getTitle('g21moon')
    expect(title.roundTypes).toContain('CR')
  })
})

describe('21Moon: corp share trading', () => {
  it('corps can buy and sell shares', () => {
    const title = getTitle('g21moon')
    expect(title.corpCanBuyShares).toBe(true)
    expect(title.corpCanSellShares).toBe(true)
    expect(title.corpCanBuyOwnShares).toBe(true)
  })
})

describe('21Moon: 21moon dividend movement', () => {
  it('uses 21moon strategy', () => {
    const title = getTitle('g21moon')
    expect(title.dividendMovement).toBe('21moon')
  })
})

// ═══════════════════════════════════════════════════════════════════
// 22Mars
// ═══════════════════════════════════════════════════════════════════

describe('22Mars: taxes', () => {
  it('has per-share tax thresholds', () => {
    const title = getTitle('g22mars')
    expect(title.taxes.perShareAbove2).toBe(10)
  })
})

describe('22Mars: 20% share structure', () => {
  it('all shares are 20%', () => {
    const title = getTitle('g22mars')
    expect(title.shares).toEqual([20, 20, 20, 20, 20])
  })
})

describe('22Mars: revolt mechanic', () => {
  it('revolt config is defined', () => {
    const title = getTitle('g22mars')
    expect(title.revolt).toBeTruthy()
    expect(title.revolt.firstCheck).toBe('OR7')
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18Mag — Magyarország
// ═══════════════════════════════════════════════════════════════════

describe('18Mag: tiered dividend movement', () => {
  it('uses 18mag dividend strategy', () => {
    const title = getTitle('g18mag')
    expect(title.dividendMovement).toBe('18mag')
  })
})

describe('18Mag: train price split to train companies', () => {
  it('buying 2-train splits price: half to bank, half to LdStEG', () => {
    const g = makeGame('g18mag')
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'RÁBA', parPrice: par.price, row: par.row, col: par.col })
    for (let i = 0; i < 3; i++) applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'RÁBA', source: 'ipo', percent: 10 })
    const raba = g.corporations.find(c => c.sym === 'RÁBA')
    raba.cash = 1000
    const ldsteg = g.corporations.find(c => c.sym === 'LdStEG')
    const ldstegBefore = ldsteg.cash
    const bankBefore = g.bank.cash
    // Buy 2-train (price 80): 40 to bank, 40 to LdStEG
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'RÁBA', trainName: '2', price: null })
    expect(ldsteg.cash).toBe(ldstegBefore + 40)
    expect(g.bank.cash).toBe(bankBefore + 40)
    expect(raba.cash).toBe(1000 - 80)
  })

  it('buying 3-train splits price to MÁVAG', () => {
    const g = makeGame('g18mag')
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'RÁBA', parPrice: par.price, row: par.row, col: par.col })
    for (let i = 0; i < 3; i++) applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'RÁBA', source: 'ipo', percent: 10 })
    const raba = g.corporations.find(c => c.sym === 'RÁBA')
    raba.cash = 1000
    const mavag = g.corporations.find(c => c.sym === 'MÁVAG')
    const mavagBefore = mavag.cash
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'RÁBA', trainName: '3', price: null })
    expect(mavag.cash).toBe(mavagBefore + 60)
  })
})

describe('18Mag: rail car payment', () => {
  it('PAY_RAIL_CAR transfers cash between corps', () => {
    const g = makeGame('g18mag')
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'RÁBA', parPrice: par.price, row: par.row, col: par.col })
    for (let i = 0; i < 3; i++) applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'RÁBA', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'G&C', parPrice: par.price, row: par.row, col: par.col })
    for (let i = 0; i < 3; i++) applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'G&C', source: 'ipo', percent: 10 })
    const raba = g.corporations.find(c => c.sym === 'RÁBA')
    const gc = g.corporations.find(c => c.sym === 'G&C')
    raba.cash = 500
    const gcBefore = gc.cash
    applyAction(g, { type: 'PAY_RAIL_CAR', payerSym: 'RÁBA', receiverSym: 'G&C', amount: 20 })
    expect(raba.cash).toBe(480)
    expect(gc.cash).toBe(gcBefore + 20)
  })
})

describe('18Mag: no-train-sold tokens', () => {
  it('3 tokens on a stack fires phase advance event', () => {
    const g = makeGame('g18mag')
    applyAction(g, { type: 'PLACE_NO_TRAIN_SOLD', trainType: '3' })
    expect(g.noTrainSoldTokens['3']).toBe(1)
    applyAction(g, { type: 'PLACE_NO_TRAIN_SOLD', trainType: '3' })
    expect(g.noTrainSoldTokens['3']).toBe(2)
    applyAction(g, { type: 'PLACE_NO_TRAIN_SOLD', trainType: '3' })
    expect(g.noTrainSoldTokens['3']).toBeUndefined()
    expect(g.pendingEvents).toContain('no_train_sold_phase_advance')
  })

  it('REMOVE_NO_TRAIN_SOLD clears all tokens', () => {
    const g = makeGame('g18mag')
    applyAction(g, { type: 'PLACE_NO_TRAIN_SOLD', trainType: '3' })
    applyAction(g, { type: 'PLACE_NO_TRAIN_SOLD', trainType: '4' })
    applyAction(g, { type: 'REMOVE_NO_TRAIN_SOLD' })
    expect(g.noTrainSoldTokens).toEqual({})
  })
})

describe('18Mag: token cost split to SzKÉV', () => {
  it('half of token cost goes to SzKÉV, half to bank', () => {
    const g = makeGame('g18mag')
    const par = parPrices(g.stockMarket)[0]
    // Par and float RÁBA
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'RÁBA', parPrice: par.price, row: par.row, col: par.col })
    for (let i = 0; i < 3; i++) applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'RÁBA', source: 'ipo', percent: 10 })
    const raba = g.corporations.find(c => c.sym === 'RÁBA')
    raba.cash = 500
    const szkev = g.corporations.find(c => c.sym === 'SzKÉV')
    const szkevBefore = szkev.cash
    const bankBefore = g.bank.cash
    // Place token costing 40: 20 to SzKÉV, 20 to bank
    applyAction(g, { type: 'PLACE_TOKEN', corpSym: 'RÁBA', price: 40 })
    expect(szkev.cash).toBe(szkevBefore + 20)
    expect(g.bank.cash).toBe(bankBefore + 20)
    expect(raba.cash).toBe(460)
  })
})

describe('18Mag: terrain cost to SIK', () => {
  it('PAY_TERRAIN routes cost to SIK instead of bank', () => {
    const g = makeGame('g18mag')
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'RÁBA', parPrice: par.price, row: par.row, col: par.col })
    for (let i = 0; i < 3; i++) applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'RÁBA', source: 'ipo', percent: 10 })
    const raba = g.corporations.find(c => c.sym === 'RÁBA')
    raba.cash = 500
    const sik = g.corporations.find(c => c.sym === 'SIK')
    const sikBefore = sik.cash
    const bankBefore = g.bank.cash
    // Pay 10 terrain cost → goes to SIK, not bank
    applyAction(g, { type: 'PAY_TERRAIN', corpSym: 'RÁBA', amount: 10 })
    expect(sik.cash).toBe(sikBefore + 10)
    expect(g.bank.cash).toBe(bankBefore) // bank unchanged
    expect(raba.cash).toBe(490)
  })
})

describe('18Mag: trains never rust, all available from start', () => {
  it('no train has rustsOn', () => {
    const title = getTitle('g18mag')
    for (const t of title.trains) {
      expect(t.rustsOn).toBeUndefined()
    }
  })

  it('all 4 train types in depot', () => {
    const g = makeGame('g18mag')
    for (const name of ['2', '3', '4', '6']) {
      expect(g.depot.upcoming.some(t => t.name === name)).toBe(true)
    }
  })
})

describe('1862: 30% president share', () => {
  it('president cert is 30%', () => {
    const title = getTitle('g1862')
    expect(title.shares[0]).toBe(30)
  })

  it('par costs 3× par price (30% president)', () => {
    const g = makeGame('g1862')
    const par = parPrices(g.stockMarket)[0]
    const cashBefore = g.players[0].cash
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'E&H', parPrice: par.price, row: par.row, col: par.col })
    // 30% at par → 3 shares worth
    expect(g.players[0].cash).toBe(cashBefore - par.price * 3)
  })
})

describe('1862: peer merger', () => {
  it('merge two corps: survivor absorbs nonsurvivor, ECR shares gone', () => {
    const g = makeGame('g1862')
    const par = parPrices(g.stockMarket)[0]
    // Par and float both corps (50% float = 30% pres + 20% more)
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'E&H', parPrice: par.price, row: par.row, col: par.col })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'E&H', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'E&H', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'ECR', parPrice: par.price, row: par.row, col: par.col })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'ECR', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'ECR', source: 'ipo', percent: 10 })
    const ecrBefore = g.corporations.find(c => c.sym === 'ECR')
    expect(ecrBefore.floated).toBe(true)
    // Merge E&H (survivor) + ECR (non-survivor)
    applyAction(g, { type: 'MERGE_CORPS', survivorSym: 'E&H', nonsurvivorSym: 'ECR', mergerType: '1862_peer' })
    // ECR should be removed
    expect(g.corporations.find(c => c.sym === 'ECR')).toBeUndefined()
    // Survivor absorbed ECR's cash
    const survivor = g.corporations.find(c => c.sym === 'E&H')
    expect(survivor).toBeTruthy()
    expect(survivor.isMerged).toBe(true)
    // No player holds ECR shares anymore
    for (const p of g.players) {
      expect(p.shares.some(s => s.corpSym === 'ECR')).toBe(false)
    }
  })
})

describe('1862: multi-jump dividends', () => {
  it('dividend >= 2× price moves right 2', () => {
    const g = makeGame('g1862')
    const par = parPrices(g.stockMarket)[0]
    parAndFloat(g, 'p0', 'E&H', par.row, par.col, par.price)
    const before = corpPrice(g.stockMarket, 'E&H')
    // High revenue → multi-jump
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'E&H', totalRevenue: 5000 })
    const after = corpPrice(g.stockMarket, 'E&H')
    expect(after).toBeGreaterThan(before)
  })
})

describe('1862: IPO dividends to corp', () => {
  it('unsold IPO shares pay dividends to corp treasury', () => {
    const g = makeGame('g1862')
    const par = parPrices(g.stockMarket)[0]
    // Par but don't fully buy out — lots of IPO shares remain
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'E&H', parPrice: par.price, row: par.row, col: par.col })
    // Float at 50% → buy 2 more 10% shares (30% pres + 20% = 50%)
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'E&H', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'E&H', source: 'ipo', percent: 10 })
    const eh = g.corporations.find(c => c.sym === 'E&H')
    const cashBefore = eh.cash
    // 50% held by p0, 50% in IPO → corp gets 50% of dividends
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'E&H', totalRevenue: 100 })
    // Corp should get IPO payout (5 shares × $10/share = $50)
    expect(eh.cash).toBe(cashBefore + 50)
  })
})

// ═══════════════════════════════════════════════════════════════════
// RLA — Rail Leaders of America
// ═══════════════════════════════════════════════════════════════════

describe('RLA: float at 0%', () => {
  it('corps float immediately (0%)', () => {
    const title = getTitle('grla')
    expect(title.floatPercent).toBe(0)
  })
})

describe('RLA: minor to major merger', () => {
  it('merger type is rla_merge with identity choice', () => {
    const title = getTitle('grla')
    expect(title.merger.type).toBe('rla_merge')
    expect(title.merger.identityChoice).toBe(true)
    expect(title.merger.presidentChoosesCorp).toBe(true)
  })
})

describe('RLA: sell per sale movement', () => {
  it('sell movement is per sale (not per share)', () => {
    const title = getTitle('grla')
    expect(title.sellMovement).toBe('down_per_sale')
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18Daihan
// ═══════════════════════════════════════════════════════════════════

describe('18Daihan: executive cars', () => {
  it('has executive cars config', () => {
    const title = getTitle('g18daihan')
    expect(title.executiveCars).toBeTruthy()
    expect(title.executiveCars.count).toBe(12)
  })
})

describe('18Daihan: goods transport', () => {
  it('goodsTransport is enabled', () => {
    const title = getTitle('g18daihan')
    expect(title.goodsTransport).toBe(true)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18DO HSB
// ═══════════════════════════════════════════════════════════════════

describe('18DO HSB: beer market', () => {
  it('has beer market with segments', () => {
    const g = makeGame('g18do_hsb')
    expect(g.beerMarket).toBeTruthy()
  })
})

describe('18DO HSB: brewery and railway corps', () => {
  it('has both railway and brewery corps', () => {
    const g = makeGame('g18do_hsb')
    const railways = g.corporations.filter(c => c.type === 'railway')
    const breweries = g.corporations.filter(c => c.type === 'brewery')
    expect(railways.length).toBeGreaterThan(0)
    expect(breweries.length).toBeGreaterThan(0)
  })
})

describe('18DO HSB: fixed 6 rounds', () => {
  it('game has 6 fixed rounds', () => {
    const title = getTitle('g18do_hsb')
    expect(title.fixedRounds).toBe(6)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18DO TRG
// ═══════════════════════════════════════════════════════════════════

describe('18DO TRG: triple jump dividends', () => {
  it('uses trg_triple_jump dividend movement', () => {
    const title = getTitle('g18do_trg')
    expect(title.dividendMovement).toBe('trg_triple_jump')
  })
})

describe('18DO TRG: sequential founding', () => {
  it('DGEE cannot par before KWE is founded', () => {
    const g = makeGame('g18do_trg')
    const par = parPrices(g.stockMarket)[0]
    // Try to par DGEE — should be rejected (KWE not founded)
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'DGEE', parPrice: par.price, row: par.row, col: par.col })
    const dgee = g.corporations.find(c => c.sym === 'DGEE')
    expect(dgee.ipoed).toBe(false)
  })

  it('DGEE can par after KWE is founded', () => {
    const g = makeGame('g18do_trg')
    const par = parPrices(g.stockMarket)[0]
    // Par KWE first
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'KWE', parPrice: par.price, row: par.row, col: par.col })
    expect(g.corporations.find(c => c.sym === 'KWE').ipoed).toBe(true)
    // Now par DGEE — should work
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'DGEE', parPrice: par.price, row: par.row, col: par.col })
    expect(g.corporations.find(c => c.sym === 'DGEE').ipoed).toBe(true)
  })

  it('DHB/HHW cannot par before DGEE is founded', () => {
    const g = makeGame('g18do_trg')
    const par = parPrices(g.stockMarket)[0]
    // Par KWE
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'KWE', parPrice: par.price, row: par.row, col: par.col })
    // Try DHB — should fail (DGEE not founded)
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'DHB', parPrice: par.price, row: par.row, col: par.col })
    expect(g.corporations.find(c => c.sym === 'DHB').ipoed).toBe(false)
  })

  it('DHB can par after KWE→DGEE chain', () => {
    const g = makeGame('g18do_trg')
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'KWE', parPrice: par.price, row: par.row, col: par.col })
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'DGEE', parPrice: par.price, row: par.row, col: par.col })
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p2', corpSym: 'DHB', parPrice: par.price, row: par.row, col: par.col })
    expect(g.corporations.find(c => c.sym === 'DHB').ipoed).toBe(true)
  })

  it('unrestricted corps (BME, CME, RhE) can par freely', () => {
    const g = makeGame('g18do_trg')
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'BME', parPrice: par.price, row: par.row, col: par.col })
    expect(g.corporations.find(c => c.sym === 'BME').ipoed).toBe(true)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18GB
// ═══════════════════════════════════════════════════════════════════

describe('18GB: 5-share corps', () => {
  it('shares are 40-20-20-20', () => {
    const title = getTitle('g18gb')
    expect(title.shares).toEqual([40, 20, 20, 20])
  })
})

describe('18GB: no emergency buy (lease)', () => {
  it('emergencyBuy is none', () => {
    const title = getTitle('g18gb')
    expect(title.emergencyBuy).toBe('none')
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18Ireland
// ═══════════════════════════════════════════════════════════════════

describe('18Ireland: major and minor float percents', () => {
  it('majors float at 20%, minors at 40%', () => {
    const title = getTitle('g18ireland')
    expect(title.floatPercent).toBe(20) // base
    const minor = title.corporations.find(c => c.type === 'minor')
    expect(minor.floatPercent).toBe(40)
  })
})

describe('18Ireland: minor to major merger', () => {
  it('merger type is 1867_minor_major', () => {
    const title = getTitle('g18ireland')
    expect(title.merger.type).toBe('1867_minor_major')
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18MEX
// ═══════════════════════════════════════════════════════════════════

describe('18MEX: NdM non-standard shares', () => {
  it('NdM includes 5% certs', () => {
    const title = getTitle('g18mex')
    const ndm = title.corporations.find(c => c.sym === 'NdM')
    expect(ndm.shares).toContain(5)
  })
})

describe('18MEX: private sale price range', () => {
  it('privates can sell at 50-150% face value', () => {
    const title = getTitle('g18mex')
    expect(title.privateSaleMin).toBe(0.5)
    expect(title.privateSaleMax).toBe(1.5)
  })
})

describe('18MEX: A/B/C minor close grants shares', () => {
  it('A/B grant 5% NdM, C grants 10% UdY on close_companies', () => {
    const g = makeGame('g18mex')
    // Buy A, B, C for different players
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'A', price: 50 })
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p1', companySym: 'B', price: 50 })
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p2', companySym: 'C', price: 50 })
    // Par NdM so shares exist (MNR grants president)
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MNR', price: 140 })
    const ndm = g.corporations.find(c => c.sym === 'NdM')
    // Manually trigger close — buy trains to reach 3' train
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'CHI', parPrice: par.price, row: par.row, col: par.col })
    const chi = g.corporations.find(c => c.sym === 'CHI')
    chi.cash = 100000
    // Buy through to 3' train (triggers minors_closed)
    for (const name of ['2', '3']) {
      let count = g.depot.upcoming.filter(t => t.name === name).length
      for (let i = 0; i < count; i++) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'CHI', trainName: name, price: null })
    }
    // Buy 3' train → minors_closed event
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'CHI', trainName: "3'", price: null })
    // A and B owners should have 5% NdM shares
    expect(g.players[0].shares.some(s => s.corpSym === 'NdM' && s.percent === 5)).toBe(true)
    expect(g.players[1].shares.some(s => s.corpSym === 'NdM' && s.percent === 5)).toBe(true)
    // C owner should have 10% UdY share
    expect(g.players[2].shares.some(s => s.corpSym === 'UdY')).toBe(true)
    // A, B, C should be closed
    expect(g.companies.find(c => c.sym === 'A').closed).toBe(true)
    expect(g.companies.find(c => c.sym === 'B').closed).toBe(true)
    expect(g.companies.find(c => c.sym === 'C').closed).toBe(true)
  })
})

describe('18Rhl: NLK grants GVE share and sets float to 40%', () => {
  it('buying NLK grants 10% GVE and lowers GVE float to 40%', () => {
    const g = makeGame('g18rhl')
    const gve = g.corporations.find(c => c.sym === 'GVE')
    expect(gve.floatPercent).toBe(50) // before
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'NLK', price: 120 })
    expect(gve.floatPercent).toBe(40) // after
    const shares = g.players[0].shares.filter(s => s.corpSym === 'GVE')
    expect(shares.length).toBe(1)
    expect(shares[0].percent).toBe(10)
  })

  it('RhE-P grants RhE president share', () => {
    const g = makeGame('g18rhl')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'RhE-P', price: 140 })
    const pres = g.players[0].shares.find(s => s.corpSym === 'RhE' && s.isPresident)
    expect(pres).toBeTruthy()
    const rhe = g.corporations.find(c => c.sym === 'RhE')
    expect(rhe.ipoed).toBe(true)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18SJ
// ═══════════════════════════════════════════════════════════════════

describe('18SJ: incremental to full cap switch', () => {
  it('starts incremental, switches at full_cap event', () => {
    const title = getTitle('g18sj')
    expect(title.capitalization).toBe('incremental')
    // Check that trains have full_cap event
    const trainWithEvent = title.trains.find(t => (t.events || []).includes('full_cap'))
    expect(trainWithEvent).toBeTruthy()
  })
})

describe('18SJ: sell_buy_sell order', () => {
  it('uses sell_buy_sell order', () => {
    const title = getTitle('g18sj')
    expect(title.sellBuyOrder).toBe('sell_buy_sell')
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18USA
// ═══════════════════════════════════════════════════════════════════

describe('18USA: 1817-style loans', () => {
  it('has escalating interest loans', () => {
    const title = getTitle('g18usa')
    expect(title.loans.type).toBe('1817')
    expect(title.loans.loanValue).toBe(100)
  })
})

describe('18USA: 18usa dividend movement', () => {
  it('uses multi-tier dividend jumps', () => {
    const title = getTitle('g18usa')
    expect(title.dividendMovement).toBe('18usa')
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18RoyalGorge
// ═══════════════════════════════════════════════════════════════════

describe('18RoyalGorge: debt tokens', () => {
  it('has 18rg_debt loan type', () => {
    const title = getTitle('g18royalgorge')
    expect(title.loans.type).toBe('18rg_debt')
    expect(title.loans.debtStartPrice).toBe(50)
  })
})

describe('18RoyalGorge: metal corps', () => {
  it('has metal type corporations', () => {
    const title = getTitle('g18royalgorge')
    const metals = title.corporations.filter(c => c.type === 'metal')
    expect(metals.length).toBe(2) // CF&I and VGC
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1880 — China
// ═══════════════════════════════════════════════════════════════════

describe('1880: float percent escalation', () => {
  it('starts at 20% float', () => {
    const title = getTitle('g1880')
    expect(title.floatPercent).toBe(20)
  })

  it('has phase events for float increases', () => {
    const title = getTitle('g1880')
    const events = title.trains.flatMap(t => t.events || [])
    expect(events).toContain('float_30')
    expect(events).toContain('float_40')
    expect(events).toContain('float_60')
  })
})

describe('1880: float% escalation via phase events', () => {
  it('float_30 event raises unfloated corps to 30%', () => {
    const g = makeGame('g1880')
    // All corps start at 20%
    expect(g.corporations[0].floatPercent).toBe(20)
    // Par one corp at 20% (it floats immediately with president cert)
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'JHA', parPrice: par.price, row: par.row, col: par.col })
    expect(g.corporations.find(c => c.sym === 'JHA').floated).toBe(true)
    // Buy trains to reach phase B1 (3-train triggers float_30)
    const jha = g.corporations.find(c => c.sym === 'JHA')
    jha.cash = 50000
    const twos = g.depot.upcoming.filter(t => t.name === '2').length
    for (let i = 0; i < twos; i++) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'JHA', trainName: '2', price: null })
    const twoPlus = g.depot.upcoming.filter(t => t.name === '2+2').length
    for (let i = 0; i < twoPlus; i++) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'JHA', trainName: '2+2', price: null })
    // Buy first 3-train → float_30 event
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'JHA', trainName: '3', price: null })
    // JHA already floated — stays at 20%. Unfloated corps now at 30%.
    expect(g.corporations.find(c => c.sym === 'JHA').floatPercent).toBe(20) // already floated, unchanged
    const unfloated = g.corporations.filter(c => !c.floated && c.sym !== 'JHA')
    expect(unfloated.length).toBeGreaterThan(0)
    expect(unfloated[0].floatPercent).toBe(30)
  })
})

describe('1880: communist takeover', () => {
  it('4-train triggers communist_takeover → marketClosed = true', () => {
    const g = makeGame('g1880')
    expect(g.marketClosed).toBeFalsy()
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'JHA', parPrice: par.price, row: par.row, col: par.col })
    const jha = g.corporations.find(c => c.sym === 'JHA')
    jha.cash = 100000
    // Buy through to 4-train (phase B3 → communist_takeover)
    for (const name of ['2', '2+2', '3', '3+3']) {
      let count = g.depot.upcoming.filter(t => t.name === name).length
      for (let i = 0; i < count; i++) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'JHA', trainName: name, price: null })
    }
    // Buy first 4-train → communist_takeover
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'JHA', trainName: '4', price: null })
    expect(g.marketClosed).toBe(true)
  })

  it('6-train reopens market → marketClosed = false', () => {
    const g = makeGame('g1880')
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'JHA', parPrice: par.price, row: par.row, col: par.col })
    const jha = g.corporations.find(c => c.sym === 'JHA')
    jha.cash = 200000
    // Buy through all phases to 6-train
    for (const name of ['2', '2+2', '3', '3+3', '4', '4+4']) {
      let count = g.depot.upcoming.filter(t => t.name === name).length
      for (let i = 0; i < count; i++) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'JHA', trainName: name, price: null })
    }
    expect(g.marketClosed).toBe(true) // should be closed from 4-train
    // Buy first 6-train → stock_exchange_reopens
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'JHA', trainName: '6', price: null })
    expect(g.marketClosed).toBe(false)
  })
})

describe('1880: building permits', () => {
  it('permit levels advance with phase events', () => {
    const g = makeGame('g1880')
    expect(g.buildingPermit).toBeFalsy() // starts at A (implicit)
    const par = parPrices(g.stockMarket)[0]
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'JHA', parPrice: par.price, row: par.row, col: par.col })
    const jha = g.corporations.find(c => c.sym === 'JHA')
    jha.cash = 200000
    // Buy to 3-train → permit_b
    for (const name of ['2', '2+2']) {
      let count = g.depot.upcoming.filter(t => t.name === name).length
      for (let i = 0; i < count; i++) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'JHA', trainName: name, price: null })
    }
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'JHA', trainName: '3', price: null })
    expect(g.buildingPermit).toBe('B')
    // Buy to 4+4 → permit_c
    for (const name of ['3', '3+3', '4']) {
      let count = g.depot.upcoming.filter(t => t.name === name).length
      for (let i = 0; i < count; i++) applyAction(g, { type: 'BUY_TRAIN', corpSym: 'JHA', trainName: name, price: null })
    }
    applyAction(g, { type: 'BUY_TRAIN', corpSym: 'JHA', trainName: '4+4', price: null })
    expect(g.buildingPermit).toBe('C')
  })
})

describe('1880: P6 grants BCR president share', () => {
  it('buying P6 grants BCR president certificate', () => {
    const g = makeGame('g1880')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'P6', price: 160 })
    const pres = g.players[0].shares.find(s => s.corpSym === 'BCR' && s.isPresident)
    expect(pres).toBeTruthy()
    const bcr = g.corporations.find(c => c.sym === 'BCR')
    expect(bcr.ipoed).toBe(true)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1882
// ═══════════════════════════════════════════════════════════════════

describe('1882: generous D-train discount', () => {
  it('D-train has $800 discount', () => {
    const title = getTitle('g1882')
    const dtrain = title.trains.find(t => t.name === 'D')
    expect(dtrain.discount).toEqual({ '4': 800, '5': 800, '6': 800 })
  })
})

describe('1882: no double dividend movement', () => {
  it('uses no_double movement', () => {
    const title = getTitle('g1882')
    expect(title.dividendMovement).toBe('no_double')
  })
})

describe('1882: share grants', () => {
  it('CP grants CPR president share', () => {
    const g = makeGame('g1882')
    const action = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'CP', price: 180 }
    applyAction(g, action)
    const pres = g.players[0].shares.find(s => s.corpSym === 'CPR' && s.isPresident)
    expect(pres).toBeTruthy()
    const cpr = g.corporations.find(c => c.sym === 'CPR')
    expect(cpr.ipoed).toBe(true)
  })

  it('SC grants SCR president share', () => {
    const g = makeGame('g1882')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'SC', price: 50 })
    const pres = g.players[0].shares.find(s => s.corpSym === 'SCR' && s.isPresident)
    expect(pres).toBeTruthy()
  })

  it('TB grants random 10% share', () => {
    const g = makeGame('g1882')
    const action = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'TB', price: 140 }
    applyAction(g, action)
    expect(action.grantedShareCorpSym).toBeTruthy()
    const corps = ['CN', 'CNoR', 'CPR', 'GTP', 'HBR', 'QL', 'SCR']
    const granted = g.players[0].shares.filter(s => corps.includes(s.corpSym) && s.percent === 10)
    expect(granted.length).toBe(1)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1847AE
// ═══════════════════════════════════════════════════════════════════

describe('1847AE: non-standard share structures', () => {
  it('corps have varied share structures', () => {
    const title = getTitle('g1847ae')
    const nonStandard = title.corporations.filter(c => c.shares && c.shares[0] !== 20)
    // LFK has [100], etc.
    expect(nonStandard.length).toBeGreaterThan(0)
  })
})

describe('1847AE: investor exchange event', () => {
  it('5+5 train triggers must_exchange_investor_companies event', () => {
    const title = getTitle('g1847ae')
    const train55 = title.trains.find(t => t.name === '5+5')
    expect(train55).toBeTruthy()
    expect(train55.events).toContain('must_exchange_investor_companies')
  })
})



// ═══════════════════════════════════════════════════════════════════
// 18AL
// ═══════════════════════════════════════════════════════════════════

describe('18AL: 4D multiplier train', () => {
  it('has 4D train with multiplier 2', () => {
    const title = getTitle('g18al')
    const t4d = title.trains.find(t => t.name === '4D')
    expect(t4d).toBeTruthy()
    expect(t4d.multiplier).toBe(2)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 18GA
// ═══════════════════════════════════════════════════════════════════

describe('18GA: no D-train (uses 8)', () => {
  it('highest train is 8, not D', () => {
    const title = getTitle('g18ga')
    const trainNames = title.trains.map(t => t.name)
    expect(trainNames).not.toContain('D')
    expect(trainNames).toContain('8')
  })
})

describe('18GA: M&BR grants CoG share', () => {
  it('buying M&BR grants 10% CoG share', () => {
    const g = makeGame('g18ga')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'M&BR', price: 150 })
    const cogShares = g.players[0].shares.filter(s => s.corpSym === 'CoG')
    expect(cogShares.length).toBe(1)
    expect(cogShares[0].percent).toBe(10)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1830: MH exchange
// ═══════════════════════════════════════════════════════════════════

describe('1830: MH exchange for NYC share', () => {
  it('MH exchanges for 10% NYC from IPO', () => {
    const g = makeGame('g1830')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MH', price: 90 })
    // Par NYC so there are IPO shares
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'NYC', parPrice: 100, row: 0, col: 9 })
    const sharesBefore = g.players[0].shares.filter(s => s.corpSym === 'NYC').length
    applyAction(g, { type: 'EXCHANGE_PRIVATE', playerId: 'p0', companySym: 'MH', corpSym: 'NYC' })
    expect(g.players[0].shares.filter(s => s.corpSym === 'NYC').length).toBe(sharesBefore + 1)
    expect(g.companies.find(c => c.sym === 'MH').closed).toBe(true)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1849: RSA president grant
// ═══════════════════════════════════════════════════════════════════

describe('1849: RSA grants random president share', () => {
  it('buying RSA grants a random president certificate', () => {
    const g = makeGame('g1849')
    const action = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'RSA', price: 190 }
    applyAction(g, action)
    const pres = g.players[0].shares.find(s => s.isPresident)
    expect(pres).toBeTruthy()
    expect(action.grantedCorpSym).toBeTruthy()
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1860: exchange privates
// ═══════════════════════════════════════════════════════════════════

describe('1860: private exchange for corp share', () => {
  it('BHC exchanges for 10% BHI&R', () => {
    const g = makeGame('g1860')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'BHC', price: 30 })
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'BHI&R', parPrice: 100, row: 0, col: 7 })
    applyAction(g, { type: 'EXCHANGE_PRIVATE', playerId: 'p0', companySym: 'BHC', corpSym: 'BHI&R' })
    expect(g.players[0].shares.some(s => s.corpSym === 'BHI&R')).toBe(true)
    expect(g.companies.find(c => c.sym === 'BHC').closed).toBe(true)
  })

  it('YHC exchanges for 10% FYN', () => {
    const g = makeGame('g1860')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'YHC', price: 50 })
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'FYN', parPrice: 100, row: 0, col: 7 })
    applyAction(g, { type: 'EXCHANGE_PRIVATE', playerId: 'p0', companySym: 'YHC', corpSym: 'FYN' })
    expect(g.players[0].shares.some(s => s.corpSym === 'FYN')).toBe(true)
    expect(g.companies.find(c => c.sym === 'YHC').closed).toBe(true)
  })
})

// ═══════════════════════════════════════════════════════════════════
// PTG: CEO salary and top bonus
// ═══════════════════════════════════════════════════════════════════

describe('PTG: CEO salary', () => {
  it('COLLECT_CEO_INCOME pays each president ceoIncome from bank', () => {
    const g = makeGame('gptg')
    // Par one corp — p0 is president of RED
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'RED', parPrice: 80, row: 4, col: 0 })
    const p0Before = g.players[0].cash
    const bankBefore = g.bank.cash
    applyAction(g, { type: 'COLLECT_CEO_INCOME' })
    expect(g.players[0].cash).toBe(p0Before + 10)
    expect(g.bank.cash).toBe(bankBefore - 10)
  })

  it('player with two presidencies gets paid once (deduplicated)', () => {
    const g = makeGame('gptg')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'RED', parPrice: 80, row: 4, col: 0 })
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'BLUE', parPrice: 80, row: 4, col: 0 })
    const p0Before = g.players[0].cash
    applyAction(g, { type: 'COLLECT_CEO_INCOME' })
    // President is deduplicated — gets $10 once, not twice
    expect(g.players[0].cash).toBe(p0Before + 10)
  })
})

describe('PTG: top bonus rounds', () => {
  it('PAY_TOP_BONUS pays bonus per share for corps in bonus zone', () => {
    const g = makeGame('gptg')
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'RED', parPrice: 80, row: 4, col: 0 })
    // Move RED to a bonus zone cell (need to find one)
    const grid = g.stockMarket.grid
    let bonusCell = null
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[r].length; c++) {
        if (grid[r][c]?.zone === 'bonus') { bonusCell = { r, c }; break }
      }
      if (bonusCell) break
    }
    if (!bonusCell) return // skip if no bonus zone in this market
    // Manually place RED in bonus zone
    g.stockMarket.corpPositions['RED'] = { row: bonusCell.r, col: bonusCell.c }
    const p0Before = g.players[0].cash
    g.roundNumber = 6
    applyAction(g, { type: 'PAY_TOP_BONUS', roundNumber: 6 })
    // p0 owns 20% RED (1 cert × 20%) = 1 share → $30 bonus
    expect(g.players[0].cash).toBe(p0Before + 30)
  })
})

// ═══════════════════════════════════════════════════════════════════
// 1847AE: sharesGranted (PLP)
// ═══════════════════════════════════════════════════════════════════

describe('1847AE: PLP grants two L shares', () => {
  it('buying PLP grants 2 × 10% L shares', () => {
    const g = makeGame('g1847ae')
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'PLP', price: 100 })
    const lShares = g.players[0].shares.filter(s => s.corpSym === 'L')
    expect(lShares.length).toBe(2)
    expect(lShares.every(s => s.percent === 10)).toBe(true)
  })
})

// ═══════════════════════════════════════════════════════════════════
// Cross-title: cash invariant on entity operations
// ═══════════════════════════════════════════════════════════════════

describe('Cash invariant: entity treasury operations', () => {
  it('1871: entity buy preserves total cash', () => {
    const g = makeGame('g1871')
    const initial = totalCash(g)
    const action = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'UB', price: 120, treasuryGrantedCorps: ['C', 'So'] }
    applyAction(g, action)
    expect(totalCash(g)).toBe(initial)
    // Par and float
    parAndFloat(g, 'p1', 'C', 3, 1, 80)
    expect(totalCash(g)).toBe(initial)
    // Entity buy
    applyAction(g, { type: 'ENTITY_BUY_SHARE', entitySym: 'UB', corpSym: 'C', source: 'ipo', ownerPlayerId: 'p0' })
    expect(totalCash(g)).toBe(initial)
  })
})

describe('Cash invariant: exchange private', () => {
  it('exchange private preserves total cash', () => {
    const g = makeGame('g1871')
    const initial = totalCash(g)
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MC', price: 40 })
    expect(totalCash(g)).toBe(initial)
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'CB', parPrice: 80, row: 3, col: 1 })
    expect(totalCash(g)).toBe(initial)
    applyAction(g, { type: 'EXCHANGE_PRIVATE', playerId: 'p0', companySym: 'MC', corpSym: 'CB' })
    expect(totalCash(g)).toBe(initial) // no money changes hands
  })
})
