// Corporation — treasury, trains, shares, float state.

import { buildCorpCerts } from './certificate.js'

export function createCorporation(def, title) {
  const floatPercent = def.floatPercent ?? title.floatPercent ?? 60
  const shares = def.shares ?? title.shares ?? [20, 10, 10, 10, 10, 10, 10, 10, 10]

  return {
    sym: def.sym,
    name: def.name,
    color: def.color,
    textColor: def.textColor || '#fff',
    tokens: def.tokens,
    coordinates: def.coordinates,
    floatPercent,
    type: def.type || null,   // 'major' | 'minor' | 'national' | 'brewery' | etc.
    desc: def.desc || null,

    cash: 0,
    parPrice: null,
    marketPosition: null, // set by stockMarket
    floated: false,
    ipoed: false,
    trains: [],          // [{ name, id }]
    tokensPlaced: 0,

    // Certificate pools — source of truth for share ownership
    ipo: buildCorpCerts(def.sym, shares),  // all certs start in IPO
    market: [],
    treasury: [],

    // Shares this corp holds in other corps (corp-to-corp ownership)
    sharesHeld: [],  // [{ corpSym, percent }]

    // Corp sizing (1817): 2-share, 5-share, or 10-share
    totalShares: shares.length,
    corpSize: def.corpSize || null,  // '2share' | '5share' | '10share' | null (standard)

    // Float subsidy (1846 IC): 'par' = receives 1× par from bank on float
    floatSubsidy: def.floatSubsidy || null,

    // Sequential founding (18DO TRG): can only par after prerequisite corp is IPO'd
    availableAfter: def.availableAfter || null,

    // Loans (1817, 1867)
    loans: 0,

    // Per-round state
    operated: false,

    // Liquidation state
    liquidated: false,
  }
}

export function ipoSharesRemaining(corp) {
  return corp.ipo ? corp.ipo.reduce((s, c) => s + c.percent, 0) : 0
}

export function trainCount(corp) {
  return corp.trains.length
}

export function addTrain(corp, train) {
  corp.trains.push(train)
}

export function removeTrain(corp, trainId) {
  corp.trains = corp.trains.filter((t) => t.id !== trainId)
}

export function removeTrainsByName(corp, trainName) {
  const removed = corp.trains.filter((t) => t.name === trainName)
  corp.trains = corp.trains.filter((t) => t.name !== trainName)
  return removed
}

// Get the share structure for a specific corp, checking corp def then title default
export function getCorpShares(state, corpSym) {
  const def = state.title.corporations?.find((c) => c.sym === corpSym)
  return def?.shares ?? state.title.shares ?? [20, 10, 10, 10, 10, 10, 10, 10, 10]
}

// Regular (non-president) share size for a corp. Used for price calculations.
// After merger, actual shares in play may differ from title definition.
export function regularSharePercent(state, corpSym) {
  const corp = state.corporations.find(c => c.sym === corpSym)
  // If merged, shares are 10% (converted from 20%)
  if (corp?.isMerged) return 10
  const shares = getCorpShares(state, corpSym)
  return shares[1] ?? shares[0] ?? 10
}
