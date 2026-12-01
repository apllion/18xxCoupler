// Corp Conversion — resize corps (2→5→10 shares) for 1817-style games.

import { createCert, poolPercent, syncNumericFields } from './certificate.js'

// Convert a 2-share corp to 5-share.
// President's 10% becomes 40%. Other 10% shares become 20%.
// 3 new shares created in treasury/IPO.
export function convertTo5Share(state, corpSym) {
  const corp = state.corporations.find((c) => c.sym === corpSym)
  if (!corp) return false

  let certIdx = 100 // start high to avoid ID collisions with original certs

  // Update player shares: modify percent in place
  for (const player of state.players) {
    for (const s of player.shares) {
      if (s.corpSym === corpSym) {
        if (s.isPresident) {
          s.percent = 40
        } else {
          s.percent = 20
        }
      }
    }
  }

  // Update corp tracking
  corp.corpSize = '5share'
  corp.totalShares = 5

  // Create 3 new 20% certs for IPO/treasury
  corp.ipo = []
  corp.treasury = []
  for (let i = 0; i < 3; i++) {
    const cert = createCert(corpSym, certIdx++, 20, false)
    corp.ipo.push(cert)
    corp.treasury.push({ ...cert })
  }
  syncNumericFields(corp)

  return true
}

// Convert a 5-share corp to 10-share.
// President's 40% becomes 20%. Other 20% shares become 2x 10%.
// 4 new shares created in treasury/IPO.
export function convertTo10Share(state, corpSym) {
  const corp = state.corporations.find((c) => c.sym === corpSym)
  if (!corp) return false

  let certIdx = 200 // avoid ID collisions

  // Update player shares: split 20% → 2×10%, president 40% → 20%
  for (const player of state.players) {
    const newShares = []
    for (const s of player.shares) {
      if (s.corpSym === corpSym) {
        if (s.isPresident) {
          s.percent = 20
          newShares.push(s)
        } else {
          // 20% → 2× 10%: keep original (modified) + create new
          s.percent = 10
          newShares.push(s)
          newShares.push(createCert(corpSym, certIdx++, 10, false))
        }
      } else {
        newShares.push(s)
      }
    }
    player.shares = newShares
  }

  // Market certs also convert: each 20% → 2×10%
  const newMarket = []
  for (const c of (corp.market || [])) {
    if (c.corpSym === corpSym) {
      c.percent = 10
      newMarket.push(c)
      newMarket.push(createCert(corpSym, certIdx++, 10, false))
    } else {
      newMarket.push(c)
    }
  }
  corp.market = newMarket

  // Update corp tracking
  corp.corpSize = '10share'
  corp.totalShares = 10

  // Calculate remaining IPO from what players + market hold
  let heldPct = 0
  for (const player of state.players) {
    heldPct += player.shares.filter(s => s.corpSym === corpSym).reduce((sum, s) => sum + s.percent, 0)
  }
  heldPct += poolPercent(corp.market)

  const ipoPct = Math.max(0, 100 - heldPct)
  corp.ipo = []
  corp.treasury = []
  for (let i = 0; i < Math.floor(ipoPct / 10); i++) {
    const cert = createCert(corpSym, certIdx++, 10, false)
    corp.ipo.push(cert)
    corp.treasury.push({ ...cert })
  }
  syncNumericFields(corp)

  return true
}

// Convert a 2-share corp directly to 10-share (rare but possible in mergers).
export function convertTo10ShareFrom2(state, corpSym) {
  convertTo5Share(state, corpSym)
  convertTo10Share(state, corpSym)
}
