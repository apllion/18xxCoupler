// Merger — shared utilities for corp mergers/acquisitions across titles.

import { corpPrice } from './stockMarket.js'
import { createCert, buildCorpCerts, poolPercent, takeCert } from './certificate.js'
import { convertTo5Share, convertTo10Share } from './corpConversion.js'

// Transfer cash, trains, privates, and held shares from one corp to another.
export function transferAssets(state, fromCorpSym, toCorpSym) {
  const from = state.corporations.find((c) => c.sym === fromCorpSym)
  const to = state.corporations.find((c) => c.sym === toCorpSym)
  if (!from || !to) return

  // Cash
  to.cash += from.cash
  from.cash = 0

  // Trains (enforce train limit later at caller level)
  to.trains.push(...from.trains)
  from.trains = []

  // Shares held in other corps
  to.sharesHeld.push(...(from.sharesHeld || []))
  from.sharesHeld = []

  // Privates (if the title tracks them on corps)
  if (state.companies) {
    for (const company of state.companies) {
      if (company.ownerId === fromCorpSym && company.ownerType === 'corporation') {
        company.ownerId = toCorpSym
      }
    }
  }
}

// Remove a corp from the game entirely.
export function removeCorpFromGame(state, corpSym) {
  state.corporations = state.corporations.filter((c) => c.sym !== corpSym)

  if (state.stockMarket?.corpPositions?.[corpSym]) {
    delete state.stockMarket.corpPositions[corpSym]
  }

  for (const player of state.players) {
    player.shares = player.shares.filter((s) => s.corpSym !== corpSym)
  }

  for (const corp of state.corporations) {
    if (corp.sharesHeld) {
      corp.sharesHeld = corp.sharesHeld.filter((s) => s.corpSym !== corpSym)
    }
  }

  if (state.turnQueue) {
    state.turnQueue = state.turnQueue.filter((s) => s !== corpSym)
  }
}

// Enforce train limit: remove cheapest excess trains (returned to depot).
export function enforceTrainLimit(state, corpSym, limit) {
  const corp = state.corporations.find((c) => c.sym === corpSym)
  if (!corp || corp.trains.length <= limit) return []

  const sorted = [...corp.trains].sort((a, b) => (a.price || 0) - (b.price || 0))
  const removed = []
  while (sorted.length > limit) {
    removed.push(sorted.shift())
  }
  corp.trains = sorted
  return removed
}

// Calculate merged share price: average of two prices, rounded down to nearest market price.
export function averagePrice(state, corpSymA, corpSymB) {
  const priceA = corpPrice(state.stockMarket, corpSymA) || 0
  const priceB = corpPrice(state.stockMarket, corpSymB) || 0
  return Math.floor((priceA + priceB) / 2)
}

// Calculate 1862-style price: first + (second / 2), find nearest valid price at or below.
export function mergedPrice1862(state, survivorSym, nonsurvivorSym) {
  let survivorPrice = corpPrice(state.stockMarket, survivorSym) || 0
  let nonsurvivorPrice = corpPrice(state.stockMarket, nonsurvivorSym) || 0

  const survivor = state.corporations.find((c) => c.sym === survivorSym)
  const nonsurvivor = state.corporations.find((c) => c.sym === nonsurvivorSym)
  if (survivor?.trains.length === 0) survivorPrice = Math.floor(survivorPrice / 2)
  if (nonsurvivor?.trains.length === 0) nonsurvivorPrice = Math.floor(nonsurvivorPrice / 2)

  return Math.floor(survivorPrice + nonsurvivorPrice / 2)
}

// Find the closest market position for a target price (at or below).
export function findNearestMarketPosition(stockMarket, targetPrice) {
  let best = null
  let bestDiff = Infinity

  for (let row = 0; row < stockMarket.grid.length; row++) {
    for (let col = 0; col < stockMarket.grid[row].length; col++) {
      const cell = stockMarket.grid[row][col]
      if (!cell) continue
      const diff = targetPrice - cell.price
      if (diff >= 0 && diff < bestDiff) {
        bestDiff = diff
        best = { row, col, price: cell.price }
      }
    }
  }
  return best
}

// Move a corp's stock market token to a new position.
export function moveCorpToPosition(stockMarket, corpSym, row, col) {
  stockMarket.corpPositions[corpSym] = { row, col }
}

// 1817 merger: two same-size corps merge. Acquirer absorbs target and converts up.
// 2-share + 2-share → 5-share. 5-share + 5-share → 10-share.
// Target's shareholders receive equivalent shares in acquirer.
// Acquirer placed at average price of the two corps.
export function merge1817(state, acquirerSym, targetSym) {
  const acquirer = state.corporations.find(c => c.sym === acquirerSym)
  const target = state.corporations.find(c => c.sym === targetSym)
  if (!acquirer || !target) return null

  // Validate same size
  const acqSize = acquirer.corpSize || '2share'
  const tgtSize = target.corpSize || '2share'
  if (acqSize !== tgtSize) return null

  const newPrice = averagePrice(state, acquirerSym, targetSym)

  // Transfer assets (cash, trains, privates, held shares)
  transferAssets(state, targetSym, acquirerSym)

  // Convert target shareholders' shares to acquirer shares.
  // In 1817, each share of the target becomes an equivalent share of the acquirer.
  // The share structure changes after conversion, so we first assign shares,
  // then convert the corp size up.
  for (const player of state.players) {
    for (const s of player.shares) {
      if (s.corpSym === targetSym) {
        s.corpSym = acquirerSym
        s.isPresident = false
      }
    }
  }

  // Market shares from target → acquirer
  for (const c of (target.market || [])) {
    c.corpSym = acquirerSym
    acquirer.market.push(c)
  }

  // Combine tokens
  acquirer.tokens = [...acquirer.tokens, ...target.tokens]
  acquirer.tokensPlaced = (acquirer.tokensPlaced || 0) + (target.tokensPlaced || 0)

  // Remove target from game
  removeCorpFromGame(state, targetSym)

  // Move acquirer to averaged price
  const pos = findNearestMarketPosition(state.stockMarket, newPrice)
  if (pos) {
    moveCorpToPosition(state.stockMarket, acquirerSym, pos.row, pos.col)
  }

  // Convert up: 2→5 or 5→10
  if (acqSize === '2share') {
    convertTo5Share(state, acquirerSym)
  } else if (acqSize === '5share') {
    convertTo10Share(state, acquirerSym)
  }

  // Determine president: player with most shares
  let maxPct = 0
  let presId = null
  for (const player of state.players) {
    for (const s of player.shares) {
      if (s.corpSym === acquirerSym) s.isPresident = false
    }
    const pct = player.shares
      .filter(s => s.corpSym === acquirerSym)
      .reduce((sum, s) => sum + s.percent, 0)
    if (pct > maxPct) {
      maxPct = pct
      presId = player.id
    }
  }
  if (presId) {
    const pres = state.players.find(p => p.id === presId)
    const cert = pres.shares.find(s => s.corpSym === acquirerSym)
    if (cert) cert.isPresident = true
  }

  // Enforce train limit based on new size
  const phase = state.phaseManager?.phases?.[state.phaseManager.currentIndex]
  const trainLimit = phase?.trainLimit || 4
  enforceTrainLimit(state, acquirerSym, trainLimit)

  acquirer.isMerged = true
  acquirer.mergedWith = targetSym

  return acquirer
}

// PTG merger: create a composite corp from two equal companies.
export function ptgMerge(state, topCorpSym, bottomCorpSym) {
  const top = state.corporations.find((c) => c.sym === topCorpSym)
  const bottom = state.corporations.find((c) => c.sym === bottomCorpSym)
  if (!top || !bottom) return null

  const newPrice = averagePrice(state, topCorpSym, bottomCorpSym)

  // Transfer assets from bottom to top
  transferAssets(state, bottomCorpSym, topCorpSym)

  // Create composite identity with stripe colors
  const newSym = `${topCorpSym}-${bottomCorpSym}`
  top.name = `${top.name} / ${bottom.name}`
  top.mergedWith = bottomCorpSym
  top.isMerged = true
  top.stripeColor = bottom.color
  top.stripeTextColor = bottom.textColor

  // Rename sym and update all references
  const oldSym = top.sym
  top.sym = newSym

  // Update stock market position key
  if (state.stockMarket.corpPositions[oldSym]) {
    state.stockMarket.corpPositions[newSym] = state.stockMarket.corpPositions[oldSym]
    delete state.stockMarket.corpPositions[oldSym]
  }

  // Update player shares to new sym
  for (const player of state.players) {
    for (const s of player.shares) {
      if (s.corpSym === oldSym) s.corpSym = newSym
    }
  }

  // Update corp-held share references to new sym
  for (const corp of state.corporations) {
    for (const s of (corp.sharesHeld || [])) {
      if (s.corpSym === oldSym) s.corpSym = newSym
    }
  }

  // Update turn queue
  if (state.turnQueue) {
    state.turnQueue = state.turnQueue.map((s) => s === oldSym ? newSym : s)
  }

  // Combine tokens
  top.tokens = [...top.tokens, ...bottom.tokens]
  top.tokensPlaced = (top.tokensPlaced || 0) + (bottom.tokensPlaced || 0)

  // Convert shares: each 20% share of either corp → one 10% share of merged corp.
  // Count how many player/corp-held certs exist, build fresh merged certs
  let certIdx = 0
  for (const player of state.players) {
    const newShares = []
    for (const share of player.shares) {
      if (share.corpSym === newSym || share.corpSym === bottomCorpSym) {
        newShares.push(createCert(newSym, certIdx++, 10, false))
      } else {
        newShares.push(share)
      }
    }
    player.shares = newShares
  }

  // Corp-held shares: convert to 10% of merged corp
  for (const corp of state.corporations) {
    if (!corp.sharesHeld) continue
    const newHeld = []
    for (const share of corp.sharesHeld) {
      if (share.corpSym === newSym || share.corpSym === bottomCorpSym) {
        if (corp.sym === newSym || corp.sym === bottomCorpSym) continue // return to IPO
        newHeld.push(createCert(newSym, certIdx++, 10, false))
      } else {
        newHeld.push(share)
      }
    }
    corp.sharesHeld = newHeld
  }

  // Determine president: player with most shares
  let maxShares = 0
  let presidentId = null
  for (const player of state.players) {
    const pct = player.shares
      .filter((s) => s.corpSym === newSym)
      .reduce((sum, s) => sum + s.percent, 0)
    if (pct > maxShares) {
      maxShares = pct
      presidentId = player.id
    }
  }
  if (presidentId) {
    const player = state.players.find((p) => p.id === presidentId)
    const presCert = player.shares.find((s) => s.corpSym === newSym)
    if (presCert) presCert.isPresident = true
  }

  // Build market certs for merged corp
  const oldMarketPct = (poolPercent(top.market) + poolPercent(bottom.market || [])) / 2
  const marketCerts = Math.floor(oldMarketPct / 10)
  top.market = []
  for (let i = 0; i < marketCerts; i++) {
    top.market.push(createCert(newSym, certIdx++, 10, false))
  }

  // Count held shares
  let heldPct = 0
  for (const player of state.players) {
    heldPct += player.shares.filter(s => s.corpSym === newSym).reduce((sum, s) => sum + s.percent, 0)
  }
  for (const corp of state.corporations) {
    heldPct += (corp.sharesHeld || []).filter(s => s.corpSym === newSym).reduce((sum, s) => sum + s.percent, 0)
  }

  // Build IPO certs
  const ipoPct = 100 - heldPct - poolPercent(top.market)
  top.ipo = []
  for (let i = 0; i < Math.floor(ipoPct / 10); i++) {
    top.ipo.push(createCert(newSym, certIdx++, 10, false))
  }
  top.treasury = []
  top.totalShares = 10


  // Bottom CEO share no longer generates income (PTG-specific)
  top.bottomCeoNoIncome = true

  // Place on market at averaged price
  const pos = findNearestMarketPosition(state.stockMarket, newPrice)
  if (pos) {
    moveCorpToPosition(state.stockMarket, newSym, pos.row, pos.col)
  }

  // Remove bottom corp from game
  removeCorpFromGame(state, bottomCorpSym)

  // Enforce train limit
  enforceTrainLimit(state, newSym, 2)

  return top
}

// RLA merger: two minors merge into a chosen Major Corporation.
export function rlaMerge(state, minorSymA, minorSymB, majorCorpSym, chosenIdentity) {
  const minorA = state.corporations.find((c) => c.sym === minorSymA)
  const minorB = state.corporations.find((c) => c.sym === minorSymB)
  const major = state.corporations.find((c) => c.sym === majorCorpSym)
  if (!minorA || !minorB || !major) return null

  const newPrice = averagePrice(state, minorSymA, minorSymB)

  if (chosenIdentity) {
    major.name = chosenIdentity
  }

  transferAssets(state, minorSymA, majorCorpSym)
  transferAssets(state, minorSymB, majorCorpSym)

  major.abilities = [
    ...(minorA.desc ? [{ from: minorA.sym, desc: minorA.desc }] : []),
    ...(minorB.desc ? [{ from: minorB.sym, desc: minorB.desc }] : []),
  ]

  // Determine new president
  let maxPct = 0
  let presId = null
  for (const player of state.players) {
    const pct = player.shares
      .filter((s) => s.corpSym === minorSymA || s.corpSym === minorSymB)
      .reduce((sum, s) => sum + s.percent, 0)
    if (pct > maxPct) {
      maxPct = pct
      presId = player.id
    }
  }

  // Replace minor shares with major shares
  let certIdx = 0
  for (const player of state.players) {
    const minorShares = player.shares.filter(
      (s) => s.corpSym === minorSymA || s.corpSym === minorSymB
    )
    player.shares = player.shares.filter(
      (s) => s.corpSym !== minorSymA && s.corpSym !== minorSymB
    )
    for (const s of minorShares) {
      player.shares.push(createCert(majorCorpSym, certIdx++, s.percent, false))
    }
  }

  // Set president
  if (presId) {
    const pres = state.players.find((p) => p.id === presId)
    const cert = pres?.shares.find((s) => s.corpSym === majorCorpSym)
    if (cert) cert.isPresident = true
  }

  // Combine IPO/market certs from both minors
  major.ipo = [
    ...(minorA.ipo || []).map(c => createCert(majorCorpSym, certIdx++, c.percent, false)),
    ...(minorB.ipo || []).map(c => createCert(majorCorpSym, certIdx++, c.percent, false)),
  ]
  major.market = [
    ...(minorA.market || []).map(c => createCert(majorCorpSym, certIdx++, c.percent, false)),
    ...(minorB.market || []).map(c => createCert(majorCorpSym, certIdx++, c.percent, false)),
  ]
  major.treasury = []


  major.tokensPlaced = (minorA.tokensPlaced || 0) + (minorB.tokensPlaced || 0)

  major.ipoed = true
  major.floated = true
  const pos = findNearestMarketPosition(state.stockMarket, newPrice)
  if (pos) {
    moveCorpToPosition(state.stockMarket, majorCorpSym, pos.row, pos.col)
  }

  const majorTrainLimit = state.title.merger?.trainLimit?.major ?? 4
  enforceTrainLimit(state, majorCorpSym, majorTrainLimit)

  removeCorpFromGame(state, minorSymA)
  removeCorpFromGame(state, minorSymB)

  return major
}

// 1862 merger: two peer corps, pick survivor.
export function merge1862(state, survivorSym, nonsurvivorSym) {
  const survivor = state.corporations.find((c) => c.sym === survivorSym)
  const nonsurvivor = state.corporations.find((c) => c.sym === nonsurvivorSym)
  if (!survivor || !nonsurvivor) return null

  const newPrice = mergedPrice1862(state, survivorSym, nonsurvivorSym)

  transferAssets(state, nonsurvivorSym, survivorSym)

  survivor.isMerged = true
  survivor.mergedWith = nonsurvivorSym

  // Share handling: swap nonsurvivor shares → survivor, return half to market
  for (const player of state.players) {
    const nonSurvivorShares = player.shares.filter((s) => s.corpSym === nonsurvivorSym)
    player.shares = player.shares.filter((s) => s.corpSym !== nonsurvivorSym)

    for (const sh of nonSurvivorShares) {
      sh.corpSym = survivorSym
      sh.isPresident = false
      player.shares.push(sh)
    }

    // Return half to market
    const currentPct = player.shares
      .filter((s) => s.corpSym === survivorSym)
      .reduce((sum, s) => sum + s.percent, 0)
    const toReturn = Math.floor(currentPct / 2 / 10) * 10
    let returned = 0
    player.shares = player.shares.filter((s) => {
      if (s.corpSym === survivorSym && !s.isPresident && returned < toReturn) {
        survivor.market.push(s)
        returned += s.percent
        return false
      }
      return true
    })
  }


  // Determine new president: majority holder ≥ 30%
  let maxPct = 0
  let presId = null
  for (const player of state.players) {
    const pct = player.shares
      .filter((s) => s.corpSym === survivorSym)
      .reduce((sum, s) => sum + s.percent, 0)
    if (pct > maxPct) {
      maxPct = pct
      presId = player.id
    }
  }
  for (const player of state.players) {
    for (const s of player.shares) {
      if (s.corpSym === survivorSym) s.isPresident = false
    }
  }
  if (presId && maxPct >= 30) {
    const pres = state.players.find((p) => p.id === presId)
    const cert = pres.shares.find((s) => s.corpSym === survivorSym)
    if (cert) cert.isPresident = true
  }

  // Combine IPO certs
  for (const c of (nonsurvivor.ipo || [])) {
    c.corpSym = survivorSym
    survivor.ipo.push(c)
  }


  const pos = findNearestMarketPosition(state.stockMarket, newPrice)
  if (pos) {
    moveCorpToPosition(state.stockMarket, survivorSym, pos.row, pos.col)
  }

  removeCorpFromGame(state, nonsurvivorSym)

  return survivor
}

// 1822/MX minor acquisition: major absorbs minor.
export function acquireMinor1822(state, majorSym, minorSym, paymentShares, cashDifference) {
  const major = state.corporations.find((c) => c.sym === majorSym)
  const minor = state.corporations.find((c) => c.sym === minorSym)
  if (!major || !minor) return null

  const minorOwner = state.players.find((p) =>
    p.shares.some((s) => s.corpSym === minorSym)
  )

  transferAssets(state, minorSym, majorSym)

  // Payment to minor's owner: give shares from major's IPO
  if (minorOwner) {
    for (let i = 0; i < paymentShares; i++) {
      const cert = takeCert(major.ipo, majorSym)
      if (cert) {
        minorOwner.shares.push(cert)
      }
    }
  

    if (cashDifference > 0) {
      major.cash -= cashDifference
      minorOwner.cash += cashDifference
    } else if (cashDifference < 0) {
      minorOwner.cash += cashDifference
      major.cash -= cashDifference
    }
  }

  removeCorpFromGame(state, minorSym)

  return major
}

// 1867 minor→major conversion: minor converts to major at convert range price.
export function convertMinor1867(state, minorSym, majorSym) {
  const minor = state.corporations.find((c) => c.sym === minorSym)
  const major = state.corporations.find((c) => c.sym === majorSym)
  if (!minor || !major) return null

  const minorOwner = state.players.find((p) =>
    p.shares.some((s) => s.corpSym === minorSym)
  )

  transferAssets(state, minorSym, majorSym)

  // Minor owner gets one share of the major from IPO
  if (minorOwner) {
    const cert = takeCert(major.ipo, majorSym)
    if (cert) {
      minorOwner.shares.push(cert)
    }
  
  }

  // Set major's par price based on minor's current share price
  const minorPrice = corpPrice(state.stockMarket, minorSym) || 0
  const parPrices = []
  for (let row = 0; row < state.stockMarket.grid.length; row++) {
    for (let col = 0; col < state.stockMarket.grid[row].length; col++) {
      const cell = state.stockMarket.grid[row][col]
      if (cell?.par) {
        parPrices.push({ row, col, price: cell.price })
      }
    }
  }
  parPrices.sort((a, b) => b.price - a.price)
  const parPos = parPrices.find((p) => p.price <= minorPrice)

  if (parPos && !major.ipoed) {
    major.parPrice = parPos.price
    major.ipoed = true
    major.floated = true
    moveCorpToPosition(state.stockMarket, majorSym, parPos.row, parPos.col)
  }

  // Determine president: majority holder
  let maxPct = 0
  let presId = null
  for (const player of state.players) {
    const pct = player.shares
      .filter((s) => s.corpSym === majorSym)
      .reduce((sum, s) => sum + s.percent, 0)
    if (pct > maxPct) {
      maxPct = pct
      presId = player.id
    }
  }
  if (presId) {
    const pres = state.players.find((p) => p.id === presId)
    const cert = pres.shares.find((s) => s.corpSym === majorSym)
    if (cert) cert.isPresident = true
  }

  removeCorpFromGame(state, minorSym)

  return major
}

// 1867 multi-minor merge: merge multiple minors then convert to major.
export function mergeMinors1867(state, minorSyms, majorSym) {
  const major = state.corporations.find((c) => c.sym === majorSym)
  if (!major || minorSyms.length === 0) return null

  const prices = minorSyms.map((sym) => corpPrice(state.stockMarket, sym) || 0)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  let newPrice = Math.max(100, Math.min(200, Math.floor((min + max) / 2)))

  const parPrices = []
  for (let row = 0; row < state.stockMarket.grid.length; row++) {
    for (let col = 0; col < state.stockMarket.grid[row].length; col++) {
      const cell = state.stockMarket.grid[row][col]
      if (cell?.par) {
        parPrices.push({ row, col, price: cell.price })
      }
    }
  }
  parPrices.sort((a, b) => b.price - a.price)
  const parPos = parPrices.find((p) => p.price <= newPrice)

  // Process each minor
  for (const minorSym of minorSyms) {
    const minorOwner = state.players.find((p) =>
      p.shares.some((s) => s.corpSym === minorSym)
    )

    transferAssets(state, minorSym, majorSym)

    if (minorOwner) {
      const cert = takeCert(major.ipo, majorSym)
      if (cert) {
        minorOwner.shares.push(cert)
      }
    
    }

    removeCorpFromGame(state, minorSym)
  }

  if (parPos && !major.ipoed) {
    major.parPrice = parPos.price
    major.ipoed = true
    major.floated = true
    moveCorpToPosition(state.stockMarket, majorSym, parPos.row, parPos.col)
  }

  // Determine president: majority holder
  let maxPct = 0
  let presId = null
  for (const player of state.players) {
    const pct = player.shares
      .filter((s) => s.corpSym === majorSym)
      .reduce((sum, s) => sum + s.percent, 0)
    if (pct > maxPct) {
      maxPct = pct
      presId = player.id
    }
  }
  if (presId) {
    const pres = state.players.find((p) => p.id === presId)
    const cert = pres.shares.find((s) => s.corpSym === majorSym)
    if (cert) cert.isPresident = true
  }

  return major
}
