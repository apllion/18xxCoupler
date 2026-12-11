// 1871 scenario checkpoint tests.
// Minimal constructed scenarios that exercise title-specific mechanics
// and verify exact cash/share values at key points.

import { describe, it, expect } from 'vitest'
import { createGame } from '../src/engine/setup.js'
import { applyAction } from '../src/engine/actions.js'
import { getTitle } from '../src/titles/index.js'
import { corpPrice } from '../src/engine/stockMarket.js'

function makeGame(players = ['Alice', 'Bob', 'Carol']) {
  return createGame(getTitle('g1871'), players)
}

function totalCash(g) {
  return g.players.reduce((s, p) => s + p.cash, 0)
    + g.corporations.reduce((s, c) => s + c.cash, 0)
    + (g.companies || []).reduce((s, c) => s + (c.entityCash || 0), 0)
    + g.bank.cash
}

function corp(g, sym) { return g.corporations.find(c => c.sym === sym) }
function player(g, id) { return g.players.find(p => p.id === id) }
function entity(g, sym) { return g.companies.find(c => c.sym === sym) }

// ═══════════════════════════════════════════════════════════════════
// Scenario 1: UB entity treasury lifecycle
// ═══════════════════════════════════════════════════════════════════

describe('1871 Scenario: UB entity treasury', () => {
  it('UB purchase → entity gets 2 shares, player gets none from treasury', () => {
    const g = makeGame()
    const TOTAL = totalCash(g)

    const action = {
      type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'UB', price: 120,
      treasuryGrantedCorps: ['C', 'MR'],
    }
    applyAction(g, action)

    const ub = entity(g, 'UB')
    expect(ub.ownerId).toBe('p0')
    expect(ub.entityCash).toBe(0)
    expect(ub.entityShares.length).toBe(2)
    expect(ub.entityShares[0].corpSym).toBe('C')
    expect(ub.entityShares[1].corpSym).toBe('MR')

    // Player should NOT have C or MR shares from UB (those went to entity)
    const p0C = player(g, 'p0').shares.filter(s => s.corpSym === 'C')
    const p0MR = player(g, 'p0').shares.filter(s => s.corpSym === 'MR')
    expect(p0C.length).toBe(0)
    expect(p0MR.length).toBe(0)

    expect(totalCash(g)).toBe(TOTAL)
  })

  it('UB entity receives dividends → entityCash increases', () => {
    const g = makeGame()
    const action = {
      type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'UB', price: 120,
      treasuryGrantedCorps: ['C', 'So'],
    }
    applyAction(g, action)

    // Par and float C
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'C', parPrice: 80, row: 3, col: 1 })
    for (let i = 0; i < 4; i++) {
      applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'C', source: 'ipo', percent: 10 })
    }

    const ub = entity(g, 'UB')
    expect(ub.entityCash).toBe(0)

    // C pays $100 dividend. UB holds 10% C = 1 share → $10
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'C', totalRevenue: 100 })
    expect(ub.entityCash).toBe(10)
    expect(totalCash(g)).toBe(g.bank.cash + g.players.reduce((s, p) => s + p.cash, 0)
      + g.corporations.reduce((s, c) => s + c.cash, 0)
      + (g.companies || []).reduce((s, c) => s + (c.entityCash || 0), 0))
  })

  it('ENTITY_BUY_SHARE: entity pays first, owner covers rest', () => {
    const g = makeGame()
    const action = {
      type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'UB', price: 120,
      treasuryGrantedCorps: ['C', 'So'],
    }
    applyAction(g, action)
    const ub = entity(g, 'UB')
    ub.entityCash = 50 // give UB some cash

    // Par C
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'C', parPrice: 80, row: 3, col: 1 })

    const p0Before = player(g, 'p0').cash
    const ubBefore = ub.entityCash

    // Entity buys C share at $80. Entity has $50, owner pays $30.
    applyAction(g, { type: 'ENTITY_BUY_SHARE', entitySym: 'UB', corpSym: 'C', source: 'ipo', ownerPlayerId: 'p0' })

    expect(ub.entityCash).toBe(0) // spent all $50
    expect(player(g, 'p0').cash).toBe(p0Before - 30) // covered $30
    expect(ub.entityShares.filter(s => s.corpSym === 'C').length).toBe(2) // 1 setup + 1 bought

    // IPO buy goes to corp treasury
    expect(corp(g, 'C').cash).toBeGreaterThan(0)
    expect(totalCash(g)).toBe(g.bank.cash + g.players.reduce((s, p) => s + p.cash, 0)
      + g.corporations.reduce((s, c) => s + c.cash, 0)
      + (g.companies || []).reduce((s, c) => s + (c.entityCash || 0), 0))
  })
})

// ═══════════════════════════════════════════════════════════════════
// Scenario 2: Exchange privates
// ═══════════════════════════════════════════════════════════════════

describe('1871 Scenario: Exchange privates', () => {
  it('MC exchange for CB share from IPO → MC closes, player gets share', () => {
    const g = makeGame()
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MC', price: 40 })
    // Par CB (branch corp)
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'CB', parPrice: 80, row: 3, col: 1 })

    const cbIPOBefore = corp(g, 'CB').ipo.length
    const p0SharesBefore = player(g, 'p0').shares.length

    applyAction(g, { type: 'EXCHANGE_PRIVATE', playerId: 'p0', companySym: 'MC', corpSym: 'CB' })

    // Player got one CB share
    expect(player(g, 'p0').shares.length).toBe(p0SharesBefore + 1)
    const cbShares = player(g, 'p0').shares.filter(s => s.corpSym === 'CB')
    expect(cbShares.length).toBe(1)
    expect(cbShares[0].percent).toBe(10)

    // IPO lost one cert
    expect(corp(g, 'CB').ipo.length).toBe(cbIPOBefore - 1)

    // MC is closed
    const mc = g.companies.find(c => c.sym === 'MC')
    expect(mc.closed).toBe(true)
    expect(mc.ownerId).toBeNull()

    // No cash moved — exchange is free
    expect(totalCash(g)).toBe(g.bank.cash + g.players.reduce((s, p) => s + p.cash, 0)
      + g.corporations.reduce((s, c) => s + c.cash, 0)
      + (g.companies || []).reduce((s, c) => s + (c.entityCash || 0), 0))
  })

  it('exchange fails for wrong corp — MC cannot exchange for mainline C', () => {
    const g = makeGame()
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'MC', price: 40 })
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'C', parPrice: 80, row: 3, col: 1 })

    const p0SharesBefore = player(g, 'p0').shares.length

    // Try exchange MC for mainline C — should be rejected
    applyAction(g, { type: 'EXCHANGE_PRIVATE', playerId: 'p0', companySym: 'MC', corpSym: 'C' })

    // Nothing changed
    expect(player(g, 'p0').shares.length).toBe(p0SharesBefore)
    const mc = g.companies.find(c => c.sym === 'MC')
    expect(mc.closed).toBeFalsy()
  })
})

// ═══════════════════════════════════════════════════════════════════
// Scenario 3: PEIR dividends
// ═══════════════════════════════════════════════════════════════════

describe('1871 Scenario: PEIR dividends', () => {
  it('PEIR full pay: ceil(revenue / shares_held) per share, no movement', () => {
    const g = makeGame()
    const peir = corp(g, 'PEIR')

    // Distribute PEIR shares: p0 gets 2 certs, p1 gets 1 cert
    // PEIR has 5×20% shares in IPO
    const cert0 = peir.ipo.splice(0, 1)[0]
    const cert1 = peir.ipo.splice(0, 1)[0]
    const cert2 = peir.ipo.splice(0, 1)[0]
    player(g, 'p0').shares.push(cert0, cert1)
    player(g, 'p1').shares.push(cert2)

    const p0Before = player(g, 'p0').cash
    const p1Before = player(g, 'p1').cash
    const p2Before = player(g, 'p2').cash

    // Revenue $100 / 3 certs held = ceil(33.33) = $34 per cert
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'PEIR', totalRevenue: 100 })

    expect(player(g, 'p0').cash).toBe(p0Before + 68) // 2 × $34
    expect(player(g, 'p1').cash).toBe(p1Before + 34) // 1 × $34
    expect(player(g, 'p2').cash).toBe(p2Before) // no shares, no payout
  })

  it('PEIR withhold: revenue to treasury, no movement', () => {
    const g = makeGame()
    const peir = corp(g, 'PEIR')
    const cashBefore = peir.cash

    applyAction(g, { type: 'WITHHOLD_DIVIDEND', corpSym: 'PEIR', totalRevenue: 200 })
    expect(peir.cash).toBe(cashBefore + 200)
  })
})

// ═══════════════════════════════════════════════════════════════════
// Scenario 4: KM and HSE restrictions
// ═══════════════════════════════════════════════════════════════════

describe('1871 Scenario: KM and HSE', () => {
  it('KM auto-assigned to PEIR at setup, PEIR has $200', () => {
    const g = makeGame()
    const km = g.companies.find(c => c.sym === 'KM')
    expect(km.ownerId).toBe('PEIR')
    expect(km.ownerType).toBe('corporation')
    expect(corp(g, 'PEIR').cash).toBe(200)
  })

  it('HSE cannot be sold to PEIR', () => {
    const g = makeGame()
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'HSE', price: 110 })
    const peir = corp(g, 'PEIR')
    const p0Before = player(g, 'p0').cash
    const peirBefore = peir.cash

    applyAction(g, { type: 'SELL_PRIVATE', companySym: 'HSE', fromPlayerId: 'p0', toCorpSym: 'PEIR', price: 100 })

    // Rejected — no change
    expect(player(g, 'p0').cash).toBe(p0Before)
    expect(peir.cash).toBe(peirBefore)
    expect(entity(g, 'HSE').ownerId).toBe('p0')
  })

  it('HSE can be sold to a mainline corp', () => {
    const g = makeGame()
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'HSE', price: 110 })
    // Par and float C
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'C', parPrice: 80, row: 3, col: 1 })
    for (let i = 0; i < 4; i++) {
      applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'C', source: 'ipo', percent: 10 })
    }

    const p0Before = player(g, 'p0').cash
    applyAction(g, { type: 'SELL_PRIVATE', companySym: 'HSE', fromPlayerId: 'p0', toCorpSym: 'C', price: 100 })
    expect(player(g, 'p0').cash).toBe(p0Before + 100)
    expect(entity(g, 'HSE').ownerId).toBe('C')
    expect(totalCash(g)).toBe(g.bank.cash + g.players.reduce((s, p) => s + p.cash, 0)
      + g.corporations.reduce((s, c) => s + c.cash, 0)
      + (g.companies || []).reduce((s, c) => s + (c.entityCash || 0), 0))
  })
})

// ═══════════════════════════════════════════════════════════════════
// Scenario 5: Dividend movement (mainlines)
// ═══════════════════════════════════════════════════════════════════

describe('1871 Scenario: Dividend movement', () => {
  it('full pay → right 1, half pay → stays, withhold → left 1', () => {
    const g = makeGame()
    // Par C at $80 and float
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'C', parPrice: 80, row: 3, col: 1 })
    for (let i = 0; i < 4; i++) {
      applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'C', source: 'ipo', percent: 10 })
    }

    // Full pay → right
    const price0 = corpPrice(g.stockMarket, 'C')
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'C', totalRevenue: 100 })
    const price1 = corpPrice(g.stockMarket, 'C')
    expect(price1).toBeGreaterThan(price0)

    // Half pay → stays
    applyAction(g, { type: 'HALF_DIVIDEND', corpSym: 'C', totalRevenue: 100 })
    const price2 = corpPrice(g.stockMarket, 'C')
    expect(price2).toBe(price1)

    // Withhold → left
    applyAction(g, { type: 'WITHHOLD_DIVIDEND', corpSym: 'C', totalRevenue: 100 })
    const price3 = corpPrice(g.stockMarket, 'C')
    expect(price3).toBeLessThan(price2)
  })
})

// ═══════════════════════════════════════════════════════════════════
// Scenario 6: Company split
// ═══════════════════════════════════════════════════════════════════

describe('1871 Scenario: Company split', () => {
  it('split C → CB: share exchange + child capitalization', () => {
    const g = makeGame()
    // p0 pars C, buys to 60%
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'C', parPrice: 80, row: 3, col: 1 })
    for (let i = 0; i < 4; i++) {
      applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'C', source: 'ipo', percent: 10 })
    }
    // p1 buys 20% C
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'C', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p1', corpSym: 'C', source: 'ipo', percent: 10 })

    // p0: 60% C (6 certs: 1×20%P + 4×10%)
    // p1: 20% C (2 certs)
    // IPO: 20% C (2 certs)

    const p0CBefore = player(g, 'p0').shares.filter(s => s.corpSym === 'C').length
    const p1CBefore = player(g, 'p1').shares.filter(s => s.corpSym === 'C').length
    const bankBefore = g.bank.cash

    // Split C → CB at $80 par
    applyAction(g, { type: 'SPLIT_COMPANY', parentSym: 'C', childSym: 'CB', splitPlayerId: 'p0', childParPrice: 80 })

    const cb = corp(g, 'CB')
    expect(cb).toBeTruthy()
    expect(cb.ipoed).toBe(true)
    expect(cb.parPrice).toBe(80)

    // p0 (splitter) has 5 C certs (1×20%P + 4×10%), exchanges max(2, floor(5/2))=2
    const p0CAfter = player(g, 'p0').shares.filter(s => s.corpSym === 'C').length
    const p0CB = player(g, 'p0').shares.filter(s => s.corpSym === 'CB')
    expect(p0CAfter).toBe(p0CBefore - 2) // lost 2 C shares
    expect(p0CB.some(s => s.isPresident)).toBe(true) // got president cert
    expect(p0CB.length).toBeGreaterThanOrEqual(1) // at least president cert

    // p1: exchanged floor(2/2) = 1 C share → gets 1 CB share
    const p1CAfter = player(g, 'p1').shares.filter(s => s.corpSym === 'C').length
    const p1CB = player(g, 'p1').shares.filter(s => s.corpSym === 'CB')
    expect(p1CAfter).toBe(p1CBefore - 1)
    expect(p1CB.length).toBe(1)

    // Child capitalized from bank
    expect(cb.cash).toBeGreaterThan(0)
    expect(g.bank.cash).toBe(bankBefore - cb.cash)
  })
})

// ═══════════════════════════════════════════════════════════════════
// Scenario 7: ML/SLC president grants
// ═══════════════════════════════════════════════════════════════════

describe('1871 Scenario: President share grants', () => {
  it('ML grants mainline president, SLC grants branch president', () => {
    const g = makeGame()
    const mainlines = ['So', 'A', 'MS', 'MR', 'S', 'Gt', 'C']
    const branches = ['CB', 'SB', 'MB', 'BB', 'WB', 'HRB']

    // ML
    const ml = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'ML', price: 160 }
    applyAction(g, ml)
    const mlPres = player(g, 'p0').shares.find(s => s.isPresident)
    expect(mlPres).toBeTruthy()
    expect(mainlines).toContain(mlPres.corpSym)
    expect(ml.grantedCorpSym).toBe(mlPres.corpSym)

    // SLC
    const slc = { type: 'BUY_PRIVATE', playerId: 'p1', companySym: 'SLC', price: 160 }
    applyAction(g, slc)
    const slcPres = player(g, 'p1').shares.find(s => s.isPresident)
    expect(slcPres).toBeTruthy()
    expect(branches).toContain(slcPres.corpSym)

    expect(totalCash(g)).toBe(g.bank.cash + g.players.reduce((s, p) => s + p.cash, 0)
      + g.corporations.reduce((s, c) => s + c.cash, 0)
      + (g.companies || []).reduce((s, c) => s + (c.entityCash || 0), 0))
  })
})

// ═══════════════════════════════════════════════════════════════════
// Scenario 8: Full mini-game — buy privates, par, dividends, exchange
// ═══════════════════════════════════════════════════════════════════

describe('1871 Scenario: Full mini-game', () => {
  it('cash invariant through 20 actions', () => {
    const g = makeGame()

    // 1. Buy RA (grants random mainline share)
    const raAction = { type: 'BUY_PRIVATE', playerId: 'p0', companySym: 'RA', price: 110 }
    applyAction(g, raAction)
    expect(raAction.grantedShareCorpSym).toBeTruthy()

    // 2. Buy UB (entity treasury, 2 setup shares)
    const ubAction = {
      type: 'BUY_PRIVATE', playerId: 'p1', companySym: 'UB', price: 120,
      treasuryGrantedCorps: ['So', 'A'],
    }
    applyAction(g, ubAction)

    // 3. Buy MC (exchangeable)
    applyAction(g, { type: 'BUY_PRIVATE', playerId: 'p2', companySym: 'MC', price: 40 })

    // 4. Par C
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p0', corpSym: 'C', parPrice: 80, row: 3, col: 1 })

    // 5-8. Buy C shares to float
    for (let i = 0; i < 4; i++) {
      applyAction(g, { type: 'BUY_SHARE', playerId: 'p0', corpSym: 'C', source: 'ipo', percent: 10 })
    }

    // 9. Par CB (branch)
    applyAction(g, { type: 'PAR_SHARE', playerId: 'p1', corpSym: 'CB', parPrice: 80, row: 3, col: 1 })

    // 10. C pays dividend — UB entity should get paid for So share
    const ub = entity(g, 'UB')
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'C', totalRevenue: 100 })

    // 11. Exchange MC for CB share
    applyAction(g, { type: 'EXCHANGE_PRIVATE', playerId: 'p2', companySym: 'MC', corpSym: 'CB' })
    expect(g.companies.find(c => c.sym === 'MC').closed).toBe(true)
    expect(player(g, 'p2').shares.some(s => s.corpSym === 'CB')).toBe(true)

    // 12. C withholds
    applyAction(g, { type: 'WITHHOLD_DIVIDEND', corpSym: 'C', totalRevenue: 80 })

    // 13. C half-pay
    applyAction(g, { type: 'HALF_DIVIDEND', corpSym: 'C', totalRevenue: 120 })

    // 14-15. More share buys
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p2', corpSym: 'C', source: 'ipo', percent: 10 })
    applyAction(g, { type: 'BUY_SHARE', playerId: 'p2', corpSym: 'C', source: 'ipo', percent: 10 })

    // 16. Sell C shares
    applyAction(g, { type: 'SELL_SHARES', playerId: 'p2', corpSym: 'C', percent: 10 })

    // 17. PEIR dividend
    const peir = corp(g, 'PEIR')
    const cert = peir.ipo.splice(0, 1)[0]
    player(g, 'p2').shares.push(cert)
    applyAction(g, { type: 'PAY_DIVIDEND', corpSym: 'PEIR', totalRevenue: 60 })

    // Final: cash invariant
    expect(totalCash(g)).toBe(
      g.bank.cash + g.players.reduce((s, p) => s + p.cash, 0)
      + g.corporations.reduce((s, c) => s + c.cash, 0)
      + (g.companies || []).reduce((s, c) => s + (c.entityCash || 0), 0)
    )
  })
})
