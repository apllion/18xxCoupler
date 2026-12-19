// Actions — every user input is an action appended to the log.
// applyAction mutates state and returns a log entry.

import { buyShareFromIPO, buyShareFromMarket, sellShares, corpBuyShareFromIPO, corpBuyShareFromMarket, corpSellShares } from './sharePool.js'
import { placeCorpOnMarket, moveDividend, moveSell, moveRight, moveLeft, moveDown, moveSoldOutCorps, corpPrice } from './stockMarket.js'
import { buyAvailableTrain, rustTrains, obsoleteTrains } from './depot.js'
import { addTrain, getCorpShares, regularSharePercent } from './corporation.js'
import { takeCert, takeCertsForPercent, poolPercent, createCert } from './certificate.js'
import { advanceToPhase, phaseForTrain } from './phase.js'
import { collectRevenue, collectAllRevenue, closeAllCompanies, assignPrivate } from './privateCompany.js'
import { deliverToSegment, deliverToExport, advanceBeerMarket, removeNoDemand, placeNoDemand } from './beerMarket.js'
import { advanceRound, setRoundType, roundLabel } from './roundTracker.js'
import { ptgMerge, merge1862, merge1817, acquireMinor1822, convertMinor1867, mergeMinors1867, rlaMerge } from './merger.js'
import { takeLoan, repayLoan, payInterest, interestDue, takePlayerLoan, repayPlayerLoan, compoundPlayerInterest, payDebtToken, advanceDebtPrice, autoRepayPlayerDebt } from './loans.js'
import { convertTo5Share, convertTo10Share } from './corpConversion.js'
import { shortSell, closeShort, settleAllShorts } from './shorts.js'

let actionSeq = 0

// Pay dividends to entity treasuries (privates with shares, e.g. 1871 UB)
function payEntityTreasuries(state, corpSym, perShare, regShare) {
  for (const company of (state.companies || [])) {
    if (!company.entityShares || company.entityShares.length === 0) continue
    const pct = company.entityShares
      .filter(s => s.corpSym === corpSym)
      .reduce((sum, s) => sum + s.percent, 0)
    if (pct > 0) {
      const payout = perShare * (pct / regShare)
      company.entityCash += payout
      state.bank.cash -= payout
    }
  }
}

// Get all entity treasuries that hold shares (for sold-out checks, etc.)
export function getEntityShareholders(state) {
  return (state.companies || []).filter(c => c.entityShares && c.entityShares.length > 0)
}

// Build operating order for OR turn queue.
// Default: highest price → rightmost col → top row → first placed in cell → name
// Title overrides: '1846_first_reverse', 'minors_first'
function buildOperatingOrder(state) {
  const positions = state.stockMarket.corpPositions || {}
  const opOrder = state.title.operatingOrder
  const isFirstOR = (state.orCount || 0) === 0

  let corps = state.corporations.filter(c => c.floated)

  // Separate minors from majors if title uses minors-first ordering (1861, 1867, 1846)
  let minors = []
  if (opOrder === 'minors_first' || opOrder === '1846') {
    minors = corps.filter(c => c.type === 'minor')
    corps = corps.filter(c => c.type !== 'minor' && c.type !== 'national')
  }

  // Sort function: match 18xx.games default sort_order_key
  const sortKey = (c) => {
    const pos = positions[c.sym]
    const price = corpPrice(state.stockMarket, c.sym) || 0
    const col = pos?.col ?? 0
    const row = pos?.row ?? 0
    const order = pos?.order ?? 0
    return { price, col, row, order, name: c.sym }
  }

  const compare = (a, b) => {
    const ka = sortKey(a)
    const kb = sortKey(b)
    // Highest price first
    if (ka.price !== kb.price) return kb.price - ka.price
    // Rightmost column first (higher col = further right)
    if (ka.col !== kb.col) return kb.col - ka.col
    // Top row first (lower row = higher up)
    if (ka.row !== kb.row) return ka.row - kb.row
    // First placed in cell first (lower order)
    if (ka.order !== kb.order) return ka.order - kb.order
    // Alphabetical
    return ka.name.localeCompare(kb.name)
  }

  const reverseCompare = (a, b) => -compare(a, b)

  // 1846: first OR is reverse (lowest price first)
  if (opOrder === '1846' && isFirstOR) {
    corps.sort(reverseCompare)
    minors.sort(reverseCompare)
  } else {
    corps.sort(compare)
    minors.sort(compare)
  }

  // Minors operate before majors
  const ordered = [...minors, ...corps]

  // Nationals operate last (1861/1867)
  const nationals = state.corporations.filter(c => c.type === 'national' && c.floated)
  return [...ordered, ...nationals].map(c => c.sym)
}

// Actions that mutate state but shouldn't be logged (turn navigation)
const SILENT_ACTIONS = new Set(['NEXT_TURN', 'PREV_TURN', 'SR_PASS', 'SR_ACTED', 'SET_TURN_QUEUE', 'SET_OR_STEP', 'OR_NEXT_CORP'])

export function applyAction(state, action) {
  const silent = SILENT_ACTIONS.has(action.type)
  const entry = silent ? null : {
    id: actionSeq++,
    timestamp: Date.now(),
    action,
    description: describeAction(state, action),
    source: action._source || null, // device/view that dispatched
  }

  switch (action.type) {
    case 'PAR_SHARE':
      handlePar(state, action)
      break
    case 'BUY_SHARE':
      handleBuyShare(state, action)
      break
    case 'SELL_SHARES':
      handleSellShares(state, action)
      break
    case 'CORP_BUY_SHARE':
      handleCorpBuyShare(state, action)
      break
    case 'CORP_PAR':
      handleCorpPar(state, action)
      break
    case 'CORP_SELL_SHARES':
      handleCorpSellShares(state, action)
      break
    case 'PAY_DIVIDEND':
      handlePayDividend(state, action)
      break
    case 'WITHHOLD_DIVIDEND':
      handleWithholdDividend(state, action)
      break
    case 'HALF_DIVIDEND':
      handleHalfDividend(state, action)
      break
    case 'BUY_TRAIN':
      handleBuyTrain(state, action)
      break
    case 'BUY_PRIVATE':
      handleBuyPrivate(state, action)
      break
    case 'SELL_PRIVATE':
      handleSellPrivate(state, action)
      break
    case 'RETURN_PRIVATE': {
      const company = state.companies.find((c) => c.sym === action.companySym)
      if (!company || !company.ownerId) break
      company.ownerId = null
      company.ownerType = null
      break
    }
    case 'CLOSE_PRIVATE': {
      const company = state.companies.find((c) => c.sym === action.companySym)
      if (!company) break
      company.ownerId = null
      company.ownerType = null
      company.closed = true
      break
    }
    case 'ASSIGN_PRIVATE': {
      const company = state.companies.find((c) => c.sym === action.companySym)
      if (!company) break
      if (action.toType === 'player') {
        assignPrivate(company, action.toId, 'player')
      } else if (action.toType === 'corporation') {
        assignPrivate(company, action.toId, 'corporation')
      }
      break
    }
    case 'COLLECT_REVENUE':
      handleCollectRevenue(state, action)
      break
    case 'COLLECT_ALL_REVENUE':
      handleCollectAllRevenue(state, action)
      break
    case 'SOLD_OUT_ADJUST':
      handleSoldOutAdjust(state, action)
      break
    case 'COLLECT_CEO_INCOME': {
      // PTG: each CEO share earns ceoIncome — paid to holder (player or corp treasury)
      const income = state.title.ceoIncome || 0
      if (income > 0) {
        // Player-held president certs
        for (const p of state.players) {
          const count = p.shares.filter(s => s.isPresident && state.corporations.some(c => c.sym === s.corpSym && c.floated)).length
          if (count > 0) { p.cash += income * count; state.bank.cash -= income * count }
        }
        // Corp-held president certs (PTG: corp can hold another corp's CEO share)
        for (const corp of state.corporations) {
          const count = (corp.sharesHeld || []).filter(s => s.isPresident && state.corporations.some(c => c.sym === s.corpSym && c.floated)).length
          if (count > 0) { corp.cash += income * count; state.bank.cash -= income * count }
        }
      }
      break
    }
    case 'PAY_TOP_BONUS': {
      // PTG: extra dividend per share for corps in top market zone
      const bonusMap = state.title.topBonusRounds || {}
      const roundNum = action.roundNumber || state.roundNumber || 0
      const bonus = bonusMap[roundNum] || 0
      if (bonus > 0) {
        for (const corp of state.corporations) {
          if (!corp.floated) continue
          // Check if corp is in a bonus zone (zone includes 'bonus' in marker)
          const pos = state.stockMarket.corpPositions[corp.sym]
          if (!pos) continue
          const cell = state.stockMarket.grid[pos.row]?.[pos.col]
          if (!cell || cell.zone !== 'bonus') continue
          // Pay bonus per share to holders
          for (const p of state.players) {
            const count = p.shares.filter(s => s.corpSym === corp.sym).reduce((sum, s) => sum + s.percent, 0)
            if (count > 0) {
              const regShare = 100 / corp.totalShares
              const payout = bonus * (count / regShare)
              p.cash += payout
              state.bank.cash -= payout
            }
          }
        }
      }
      break
    }
    case 'EXCHANGE_PRIVATE':
      handleExchangePrivate(state, action)
      break
    case 'ENTITY_BUY_SHARE':
      handleEntityBuyShare(state, action)
      break
    case 'ENTITY_PAR_SHARE':
      handleEntityPar(state, action)
      break
    case 'SPLIT_COMPANY':
      handleSplitCompany(state, action)
      break
    case 'ADJUST_CASH':
      handleAdjustCash(state, action)
      break
    case 'REMOVE_CORP': {
      // Remove a corporation from the game (1846 setup)
      state.corporations = state.corporations.filter(c => c.sym !== action.corpSym)
      break
    }
    case 'PAY_TERRAIN': {
      // Terrain cost: corp pays for mountain/river. Money goes to recipient corp (18Mag SIK) or bank.
      const terrainCorp = state.corporations.find(c => c.sym === action.corpSym)
      if (terrainCorp && action.amount > 0) {
        terrainCorp.cash -= action.amount
        const terrainRecipient = state.title.terrainCostRecipient
        if (terrainRecipient) {
          const recipient = state.corporations.find(c => c.sym === terrainRecipient)
          if (recipient) {
            recipient.cash += action.amount
          } else {
            state.bank.cash += action.amount
          }
        } else {
          state.bank.cash += action.amount
        }
      }
      break
    }
    case 'PAY_RAIL_CAR': {
      // 18Mag: minor pays major for rail car service (RÁBA/G&C/SNW)
      const payerCorp = state.corporations.find(c => c.sym === action.payerSym)
      const receiverCorp = state.corporations.find(c => c.sym === action.receiverSym)
      if (payerCorp && receiverCorp && action.amount > 0) {
        payerCorp.cash -= action.amount
        receiverCorp.cash += action.amount
      }
      break
    }
    case 'PLACE_NO_TRAIN_SOLD': {
      // 18Mag: place "no train sold" token on a train stack
      if (!state.noTrainSoldTokens) state.noTrainSoldTokens = {}
      const stack = action.trainType
      state.noTrainSoldTokens[stack] = (state.noTrainSoldTokens[stack] || 0) + 1
      // If 3 tokens on a stack → advance phase, reset all tokens
      if (state.noTrainSoldTokens[stack] >= 3) {
        state.noTrainSoldTokens = {} // reset all tokens
        // Phase advance is handled by the umpire via round tracker
        state.pendingEvents = (state.pendingEvents || []).concat(['no_train_sold_phase_advance'])
      }
      break
    }
    case 'REMOVE_NO_TRAIN_SOLD': {
      // 18Mag: remove all "no train sold" tokens (when a train is bought from a stack)
      if (state.noTrainSoldTokens) {
        state.noTrainSoldTokens = {}
      }
      break
    }
    case 'REMOVE_PRIVATE': {
      // Remove a private company from the game (1846 draft setup)
      const co = state.companies.find(c => c.sym === action.companySym)
      if (co) { co.closed = true; co.ownerId = null; co.ownerType = null }
      break
    }
    case 'SET_PRIORITY': {
      // Give priority deal marker to a player
      state.priorityDeal = action.playerId
      break
    }
    // Super-umpire direct edit actions
    case 'SET_PLAYER_NAME': {
      const p = state.players.find(pl => pl.id === action.playerId)
      if (p && action.name) p.name = action.name
      break
    }
    case 'SET_CASH': {
      if (action.entityType === 'player') {
        const p = state.players.find(pl => pl.id === action.entityId)
        if (p) p.cash = action.value
      } else if (action.entityType === 'corporation') {
        const c = state.corporations.find(co => co.sym === action.entityId)
        if (c) c.cash = action.value
      } else if (action.entityType === 'bank') {
        state.bank.cash = action.value
      }
      break
    }
    // Force-set presidency (super-umpire — no cert exchange, just flag flip)
    case 'FORCE_PRESIDENT': {
      const fpCorp = action.corpSym
      for (const pl of state.players) {
        for (const s of pl.shares) {
          if (s.corpSym === fpCorp) s.isPresident = false
        }
      }
      const fpPlayer = state.players.find(p => p.id === action.playerId)
      if (fpPlayer) {
        const cert = fpPlayer.shares.find(s => s.corpSym === fpCorp)
        if (cert) cert.isPresident = true
      }
      break
    }
    case 'MOVE_CERT': {
      // Move one specific certificate between players (or to/from IPO/pool)
      const mcFrom = action.fromPlayerId ? state.players.find(p => p.id === action.fromPlayerId) : null
      const mcTo = action.toPlayerId ? state.players.find(p => p.id === action.toPlayerId) : null
      const mcCorp = state.corporations.find(c => c.sym === action.corpSym)
      if (!mcCorp) break

      // Move the cert first, then strip isPresident from all OTHER holders
      if (action.fromSource === 'ipo') {
        // From IPO to player
        if (mcTo) {
          const cert = takeCert(mcCorp.ipo, action.corpSym, { percent: action.percent })
          if (cert) { if (action.isPresident) cert.isPresident = true; mcTo.shares.push(cert) }
        }
      } else if (action.fromSource === 'pool') {
        // From market pool to player
        if (mcTo) {
          const cert = takeCert(mcCorp.market, action.corpSym, { percent: action.percent })
          if (cert) { if (action.isPresident) cert.isPresident = true; mcTo.shares.push(cert) }
        }
      } else if (action.toSource === 'ipo') {
        // From player to IPO
        if (mcFrom) {
          const idx = mcFrom.shares.findIndex(s => s.corpSym === action.corpSym && s.percent === action.percent && s.isPresident === !!action.isPresident)
          if (idx !== -1) { mcCorp.ipo.push(mcFrom.shares.splice(idx, 1)[0]) }
        }
      } else if (action.toSource === 'pool') {
        // From player to market pool
        if (mcFrom) {
          const idx = mcFrom.shares.findIndex(s => s.corpSym === action.corpSym && s.percent === action.percent && s.isPresident === !!action.isPresident)
          if (idx !== -1) { mcCorp.market.push(mcFrom.shares.splice(idx, 1)[0]) }
        }
      } else if (mcFrom && mcTo) {
        // Player to player
        const idx = mcFrom.shares.findIndex(s => s.corpSym === action.corpSym && s.percent === action.percent && s.isPresident === !!action.isPresident)
        if (idx !== -1) {
          const cert = mcFrom.shares.splice(idx, 1)[0]
          mcTo.shares.push(cert)
        }
      }
      // After move: if moving a president cert, strip isPresident from all OTHER holders
      if (action.isPresident) {
        for (const p of state.players) {
          for (const s of p.shares) {
            if (s.corpSym === action.corpSym && s.isPresident && s !== (mcTo ? mcTo.shares[mcTo.shares.length - 1] : null)) s.isPresident = false
          }
        }
        for (const c of state.corporations) {
          for (const s of (c.sharesHeld || [])) { if (s.corpSym === action.corpSym && s.isPresident) s.isPresident = false }
          for (const s of (c.ipo || [])) { if (s.corpSym === action.corpSym && s.isPresident) s.isPresident = false }
          for (const s of (c.market || [])) { if (s.corpSym === action.corpSym && s.isPresident) s.isPresident = false }
        }
      }
      break
    }
    case 'SET_SHARES': {
      const sp = state.players.find(pl => pl.id === action.playerId)
      const sc = state.corporations.find(co => co.sym === action.corpSym)
      if (!sp || !sc) break
      const newPct = action.percent
      const wasPres = sp.shares.some(s => s.corpSym === action.corpSym && s.isPresident)
      // Remove all existing shares of this corp
      sp.shares = sp.shares.filter(s => s.corpSym !== action.corpSym)
      // Add new shares
      if (newPct > 0) {
        const shareSize = state.title.shares?.[1] ?? 10
        const presSize = state.title.shares?.[0] ?? 20
        // Only grant president cert if this player had it, or nobody else does
        const otherHasPres = state.players.some(p => p.id !== sp.id && p.shares.some(s => s.corpSym === action.corpSym && s.isPresident))
          || state.corporations.some(c => (c.sharesHeld || []).some(s => s.corpSym === action.corpSym && s.isPresident))
        if ((wasPres || newPct >= presSize) && !otherHasPres) {
          sp.shares.push({ corpSym: action.corpSym, percent: presSize, isPresident: true })
          let remaining = newPct - presSize
          while (remaining >= shareSize) { sp.shares.push({ corpSym: action.corpSym, percent: shareSize, isPresident: false }); remaining -= shareSize }
        } else {
          let remaining = newPct
          while (remaining >= shareSize) { sp.shares.push({ corpSym: action.corpSym, percent: shareSize, isPresident: false }); remaining -= shareSize }
        }
      }
      // Adjust IPO to compensate — rebuild cert arrays from scratch
      const totalPlayerShares = state.players.reduce((sum, p) => sum + p.shares.filter(s => s.corpSym === action.corpSym).reduce((s2, sh) => s2 + sh.percent, 0), 0)
      const targetIpoPct = 100 - totalPlayerShares - poolPercent(sc.market)
      // Rebuild IPO certs to match target
      const shareSize = state.title.shares?.[1] ?? 10
      sc.ipo = sc.ipo.filter(c => c.corpSym !== action.corpSym)
      let rem = targetIpoPct
      let idx = 100
      while (rem >= shareSize) { sc.ipo.push(createCert(action.corpSym, idx++, shareSize, false)); rem -= shareSize }

      break
    }
    case 'SET_CORP_FIELD': {
      const fc = state.corporations.find(co => co.sym === action.corpSym)
      if (!fc) break
      if (action.field === 'ipoShares') {
        // Super-umpire edit: rebuild IPO cert array to match target percent
        const shareSize = getCorpShares(state, action.corpSym)[1] ?? 10
        fc.ipo = []
        let rem = action.value; let idx = 200
        while (rem >= shareSize) { fc.ipo.push(createCert(action.corpSym, idx++, shareSize, false)); rem -= shareSize }
      } else if (action.field === 'marketShares') {
        const shareSize = getCorpShares(state, action.corpSym)[1] ?? 10
        fc.market = []
        let rem = action.value; let idx = 300
        while (rem >= shareSize) { fc.market.push(createCert(action.corpSym, idx++, shareSize, false)); rem -= shareSize }
      } else if (action.field in fc) {
        fc[action.field] = action.value
      }
      break
    }
    case 'SET_MARKET_POSITION': {
      const mp = state.stockMarket.corpPositions[action.corpSym]
      if (mp) { mp.row = action.row; mp.col = action.col }
      else { state.stockMarket.corpPositions[action.corpSym] = { row: action.row, col: action.col } }
      break
    }
    case 'REORDER_CORP_AT_PRICE': {
      // Move corp up or down within its cell (same row,col). direction: -1 = up (left in game terms), +1 = down (right)
      const positions = state.stockMarket.corpPositions
      const target = positions[action.corpSym]
      if (!target) break
      // Find all corps at same cell
      const atSame = Object.entries(positions)
        .filter(([, p]) => p.row === target.row && p.col === target.col)
        .sort((a, b) => (a[1].order ?? 0) - (b[1].order ?? 0))
      // Assign sequential orders if not set
      atSame.forEach(([, p], i) => { p.order = i })
      const idx = atSame.findIndex(([sym]) => sym === action.corpSym)
      const swapIdx = idx + action.direction
      if (swapIdx >= 0 && swapIdx < atSame.length) {
        const myOrder = atSame[idx][1].order
        atSame[idx][1].order = atSame[swapIdx][1].order
        atSame[swapIdx][1].order = myOrder
      }
      break
    }
    case 'ADD_TRAIN_MANUAL': {
      const atc = state.corporations.find(co => co.sym === action.corpSym)
      if (atc) { atc.trains.push({ name: action.trainName, id: `manual_${Date.now()}`, distance: 0, price: 0 }) }
      break
    }
    case 'REMOVE_TRAIN_MANUAL': {
      const rtc = state.corporations.find(co => co.sym === action.corpSym)
      if (rtc) { const idx = rtc.trains.findIndex(t => t.name === action.trainName); if (idx !== -1) rtc.trains.splice(idx, 1) }
      break
    }
    case 'ADVANCE_ROUND':
      if (state.roundTracker) {
        advanceRound(state.roundTracker)
      }
      break
    case 'SET_ROUND':
      if (state.roundTracker) {
        setRoundType(state.roundTracker, action.roundType)
        // Reset operated flags when entering OR
        if (action.roundType === 'OR') {
          for (const c of state.corporations) c.operated = false
        }
        // Build turn queue for the new round
        if (action.roundType === 'SR') {
          const ids = state.players.map((p) => p.id)
          const prioIdx = ids.indexOf(state.priorityDeal)
          state.turnQueue = prioIdx > 0 ? [...ids.slice(prioIdx), ...ids.slice(0, prioIdx)] : [...ids]
          state.turnIndex = 0
          state.srPassed = []
        } else if (action.roundType === 'OR') {
          state.turnQueue = buildOperatingOrder(state)
          state.orCount = (state.orCount || 0) + 1  // increment AFTER building queue
          state.turnIndex = 0
          state.orStep = 0
        }
      }
      break
    // Beer market actions (HSB)
    case 'DELIVER_BEER':
      handleDeliverBeer(state, action)
      break
    case 'DELIVER_EXPORT':
      handleDeliverExport(state, action)
      break
    case 'BREWERY_INCOME':
      handleBreweryIncome(state, action)
      break
    case 'ADVANCE_BEER_MARKET':
      handleAdvanceBeerMarket(state, action)
      break
    case 'REMOVE_NO_DEMAND':
      handleRemoveNoDemand(state, action)
      break
    case 'PLACE_NO_DEMAND':
      handlePlaceNoDemand(state, action)
      break
    case 'SET_PLAYER_ORDER':
      if (action.order && Array.isArray(action.order)) {
        const ordered = action.order
          .map((id) => state.players.find((p) => p.id === id))
          .filter(Boolean)
        if (ordered.length === state.players.length) {
          state.players = ordered
          state.playerOrder = action.order
        }
      }
      break
    case 'DISMISS_EVENT':
      if (state.pendingEvents?.length > 0) {
        state.pendingEvents = state.pendingEvents.filter((e) => e !== action.event)
      }
      break
    case 'REMOVE_CORPORATION':
      if (action.corpSym) {
        state.corporations = state.corporations.filter((c) => c.sym !== action.corpSym)
      }
      break
    // Merger actions
    case 'MERGE_CORPS':
      handleMerge(state, action)
      break
    case 'ACQUIRE_MINOR':
      handleAcquireMinor(state, action)
      break
    case 'CONVERT_MINOR':
      handleConvertMinor(state, action)
      break
    case 'MERGE_MINORS':
      handleMergeMinors(state, action)
      break
    // Train attachment actions (strategy cards, executive cars)
    case 'GIVE_CARD':
      handleGiveCard(state, action)
      break
    case 'ASSIGN_CARD_TO_TRAIN':
      handleAssignCardToTrain(state, action)
      break
    case 'USE_CARD_ACTION':
      handleUseCardAction(state, action)
      break
    case 'RETURN_CARD':
      handleReturnCard(state, action)
      break
    case 'BUY_EXECUTIVE_CAR':
      handleBuyExecutiveCar(state, action)
      break
    // Loan actions (1817, 1861/1867, 1849)
    case 'TAKE_LOAN':
      takeLoan(state, action.corpSym)
      break
    case 'REPAY_LOAN':
      repayLoan(state, action.corpSym)
      break
    case 'PAY_INTEREST': {
      const result = payInterest(state, action.corpSym)
      if (result < 0) {
        // Corp can't pay — mark for warning (1817: liquidation, 1861: nationalization)
        const c = state.corporations.find((co) => co.sym === action.corpSym)
        if (c) c.interestDefault = true
        state.pendingEvents = (state.pendingEvents || []).concat([`${action.corpSym}_interest_default`])
      }
      break
    }
    // Player loan actions (1880)
    case 'TAKE_PLAYER_LOAN':
      takePlayerLoan(state, action.playerId, action.amount)
      break
    case 'REPAY_PLAYER_LOAN':
      repayPlayerLoan(state, action.playerId, action.amount)
      break
    case 'COMPOUND_PLAYER_INTEREST': {
      // Compound interest on all player debts (1880: at SDR start)
      for (const p of state.players) {
        if (p.debt > 0) compoundPlayerInterest(p, state.title)
      }
      break
    }
    // Debt token payment (18RoyalGorge)
    case 'PAY_DEBT_TOKEN':
      payDebtToken(state, action.corpSym)
      break
    case 'ADVANCE_DEBT_PRICE':
      advanceDebtPrice(state)
      break
    // Corp conversion (1817: 2→5→10)
    case 'CONVERT_CORP':
      if (action.targetSize === '5share') convertTo5Share(state, action.corpSym)
      else if (action.targetSize === '10share') convertTo10Share(state, action.corpSym)
      break
    // Short selling (1817)
    case 'SHORT_SELL':
      shortSell(state, action.playerId, action.corpSym)
      break
    case 'CLOSE_SHORT':
      closeShort(state, action.playerId, action.corpSym)
      break
    case 'SETTLE_SHORTS':
      settleAllShorts(state)
      break
    // Train export
    case 'EXPORT_TRAIN': {
      const exported = state.depot?.upcoming?.[0]
      if (exported) {
        state.depot.upcoming.shift()
        state.depot.discarded.push(exported)
        // Check phase advancement
        const newPhase = phaseForTrain(state.phaseManager, exported.name)
        if (newPhase && state.phaseManager.currentIndex < state.phaseManager.phases.indexOf(newPhase)) {
          advanceToPhase(state.phaseManager, newPhase.name)
          rustTrains(state, exported.name)
        }
      }
      break
    }
    // Liquidation
    case 'LIQUIDATE_CORP': {
      const lc = state.corporations.find((co) => co.sym === action.corpSym)
      if (lc) lc.liquidated = true
      break
    }
    // Acquisition (simplified: corp buys another corp)
    case 'ACQUIRE_CORP': {
      const acquirer = state.corporations.find((co) => co.sym === action.acquirerSym)
      const target = state.corporations.find((co) => co.sym === action.targetSym)
      if (acquirer && target) {
        const price = action.price || 0
        acquirer.cash -= price
        // Transfer assets
        acquirer.cash += target.cash
        acquirer.trains.push(...target.trains)
        acquirer.loans = (acquirer.loans || 0) + (target.loans || 0)
        // Pay shareholders
        if (price > 0 && target.totalShares) {
          const perShare = Math.floor(price / target.totalShares)
          const baseShare = regularSharePercent(state, action.targetSym)
          for (const player of state.players) {
            const pct = player.shares
              .filter((s) => s.corpSym === action.targetSym && !s.isShort)
              .reduce((sum, s) => sum + s.percent, 0)
            if (pct > 0) {
              const payout = Math.floor(perShare * pct / baseShare)
              player.cash += payout
            }
          }
        }
        // Remove target from game (inline — can't dynamic import in action handler)
        state.corporations = state.corporations.filter((co) => co.sym !== action.targetSym)
        if (state.stockMarket?.corpPositions?.[action.targetSym]) {
          delete state.stockMarket.corpPositions[action.targetSym]
        }
        for (const player of state.players) {
          player.shares = player.shares.filter((s) => s.corpSym !== action.targetSym)
        }
        if (state.turnQueue) {
          state.turnQueue = state.turnQueue.filter((s) => s !== action.targetSym)
        }
      }
      break
    }
    // Discard train: forced discard when over train limit after phase change
    case 'DISCARD_TRAIN': {
      const dc = state.corporations.find(co => co.sym === action.corpSym)
      if (dc) {
        const idx = dc.trains.findIndex(t => t.name === action.trainName)
        if (idx !== -1) {
          const discarded = dc.trains.splice(idx, 1)[0]
          state.depot.discarded.push(discarded)
        }
      }
      break
    }
    // Remove token: undo a station token placement
    case 'REMOVE_TOKEN': {
      const rc = state.corporations.find(co => co.sym === action.corpSym)
      if (rc && rc.tokensPlaced > 0) {
        rc.tokensPlaced--
      }
      break
    }
    // Place token: corp pays token cost, increments tokensPlaced
    case 'PLACE_TOKEN': {
      const tc = state.corporations.find(co => co.sym === action.corpSym)
      if (tc && tc.tokensPlaced < tc.tokens.length) {
        const cost = action.price ?? tc.tokens[tc.tokensPlaced] ?? 0
        tc.cash -= cost
        // Token cost split: half to recipient corp, half to bank (18Mag SzKÉV)
        const tokenRecipient = state.title.tokenCostRecipient
        if (tokenRecipient) {
          const halfCost = Math.floor(cost / 2)
          const recipient = state.corporations.find(c => c.sym === tokenRecipient)
          if (recipient) {
            recipient.cash += halfCost
            state.bank.cash += cost - halfCost
          } else {
            state.bank.cash += cost
          }
        } else {
          state.bank.cash += cost
        }
        tc.tokensPlaced++
      }
      break
    }
    // Issue shares: corp sells shares from IPO to raise cash (incremental cap)
    case 'ISSUE_SHARES': {
      const ic = state.corporations.find(co => co.sym === action.corpSym)
      const issueCount = action.count || 1
      if (ic && poolPercent(ic.ipo) > 0) {
        const shareSize = getCorpShares(state, action.corpSym)[1] ?? 10
        const marketLimit = state.title.marketShareLimit ?? 50
        const maxByLimit = Math.max(0, Math.floor((marketLimit - poolPercent(ic.market)) / shareSize))
        const shares = Math.min(issueCount, Math.floor(poolPercent(ic.ipo) / shareSize), maxByLimit)
        // Issue pricing: title-configurable
        // '1846': price at one step left (no price movement)
        // 'standard': all shares issued at current price, then price drops per share
        const issueRule = state.title.issueRedeemRule || 'standard'
        const currentPrice = corpPrice(state.stockMarket, action.corpSym) || ic.parPrice || 0
        let perShareRevenue
        if (issueRule === '1846') {
          const pos = state.stockMarket.corpPositions[action.corpSym]
          perShareRevenue = pos && pos.col > 0
            ? (state.stockMarket.grid[pos.row]?.[pos.col - 1]?.price || currentPrice)
            : currentPrice
        } else {
          perShareRevenue = currentPrice
        }
        // Move certs from IPO to market
        for (let i = 0; i < shares; i++) {
          const cert = takeCert(ic.ipo, action.corpSym, { percent: shareSize })
          if (cert) ic.market.push(cert)
        }
        ic.cash += perShareRevenue * shares
        state.bank.cash -= perShareRevenue * shares
        // Price movement after all shares issued
        if (issueRule !== '1846') {
          const issueMove = state.title.issueMovement || 'down'
          for (let i = 0; i < shares; i++) {
            if (issueMove === 'left') moveLeft(state.stockMarket, action.corpSym, 1)
            else moveDown(state.stockMarket, action.corpSym, 1)
          }
        }
      }
      break
    }
    // Redeem shares: corp buys shares from market pool back to IPO
    case 'REDEEM_SHARES': {
      const rc = state.corporations.find(co => co.sym === action.corpSym)
      const redeemCount = action.count || 1
      if (rc && poolPercent(rc.market) > 0) {
        const shareSize = getCorpShares(state, action.corpSym)[1] ?? 10
        const shares = Math.min(redeemCount, Math.floor(poolPercent(rc.market) / shareSize))
        const issueRule = state.title.issueRedeemRule || 'standard'
        const currentPrice = corpPrice(state.stockMarket, action.corpSym) || rc.parPrice || 0
        let perShareCost
        if (issueRule === '1846') {
          const pos = state.stockMarket.corpPositions[action.corpSym]
          const rightCol = pos ? pos.col + 1 : 0
          perShareCost = state.stockMarket.grid[pos?.row]?.[rightCol]?.price || currentPrice
        } else {
          perShareCost = currentPrice
        }
        const totalCost = perShareCost * shares
        if (rc.cash >= totalCost) {
          for (let i = 0; i < shares; i++) {
            const cert = takeCert(rc.market, action.corpSym, { percent: shareSize })
            if (cert) rc.ipo.push(cert)
          }
          rc.cash -= totalCost
          state.bank.cash += totalCost
          // Price movement after all shares redeemed
          if (issueRule !== '1846') {
            for (let i = 0; i < shares; i++) {
              moveRight(state.stockMarket, action.corpSym, 1)
            }
          }
        }
      }
      break
    }
    // Nationalization: close a corp and transfer assets to national entity
    // Change float percent (1880: event-driven 20→30→40→60)
    case 'SET_FLOAT_PERCENT': {
      const newFloat = action.percent
      if (newFloat) {
        for (const c of state.corporations) {
          if (!c.floated) c.floatPercent = newFloat
        }
      }
      break
    }
    // Concession conversion: private concession → president cert of matching corp
    case 'CONVERT_CONCESSION': {
      const player = state.players.find((p) => p.id === action.playerId)
      const company = state.companies?.find((c) => c.sym === action.companySym)
      const corp = state.corporations.find((c) => c.sym === action.corpSym)
      if (player && company && corp) {
        // Close concession (removes ownership via company state)
        company.ownerId = null
        company.ownerType = null
        company.closed = true
        // Take president cert from IPO
        const presPercent = getCorpShares(state, action.corpSym)[0] ?? 20
        const cert = takeCert(corp.ipo, action.corpSym, { isPresident: true })
          || takeCert(corp.ipo, action.corpSym, { percent: presPercent })
        if (cert) { cert.isPresident = true; player.shares.push(cert) }

        corp.ipoed = true
        // Set par if provided
        if (action.parPrice != null) {
          corp.parPrice = action.parPrice
          if (action.row != null && action.col != null) {
            placeCorpOnMarket(state.stockMarket, action.corpSym, action.row, action.col)
          }
        }
      }
      break
    }
    case 'NATIONALIZE_CORP': {
      const nc = state.corporations.find((co) => co.sym === action.corpSym)
      const nationalSym = action.nationalSym || state.title.nationalCorpSym
      const national = nationalSym ? state.corporations.find((co) => co.sym === nationalSym) : null
      if (nc && national) {
        // Transfer assets
        national.cash += nc.cash
        national.trains.push(...nc.trains)
        national.tokensPlaced = (national.tokensPlaced || 0) + (nc.tokensPlaced || 0)
        nc.cash = 0
        nc.trains = []
        // Compensate shareholders at current price
        const price = corpPrice(state.stockMarket, action.corpSym) || 0
        const natBaseShare = regularSharePercent(state, action.corpSym)
        for (const player of state.players) {
          const pct = player.shares
            .filter((s) => s.corpSym === action.corpSym && !s.isShort)
            .reduce((sum, s) => sum + s.percent, 0)
          if (pct > 0) {
            const compensation = Math.floor(price * pct / natBaseShare)
            player.cash += compensation
            state.bank.cash -= compensation
          }
        }
        // Remove nationalized corp
        state.corporations = state.corporations.filter((co) => co.sym !== action.corpSym)
        if (state.stockMarket?.corpPositions?.[action.corpSym]) {
          delete state.stockMarket.corpPositions[action.corpSym]
        }
        for (const player of state.players) {
          player.shares = player.shares.filter((s) => s.corpSym !== action.corpSym)
        }
        if (state.turnQueue) {
          state.turnQueue = state.turnQueue.filter((s) => s !== action.corpSym)
        }
      }
      break
    }
    // Player bankruptcy
    case 'PLAYER_BANKRUPT': {
      const bp = state.players.find((p) => p.id === action.playerId)
      if (bp) {
        bp.bankrupt = true
        bp.cash = 0
        // Return all shares to market pool
        for (const s of bp.shares) {
          const corp = state.corporations.find(c => c.sym === s.corpSym)
          if (corp) {
            corp.market.push(s)
    
          }
        }
        bp.shares = []
        // Close all privates owned by bankrupt player
        for (const company of (state.companies || [])) {
          if (company.ownerId === action.playerId && company.ownerType === 'player') {
            company.ownerId = null
            company.ownerType = null
          }
        }
        if (state.turnQueue) {
          state.turnQueue = state.turnQueue.filter((s) => s !== action.playerId)
        }
      }
      break
    }
    case 'SWAP_PRESIDENT': {
      // Exchange president cert (e.g. 20%) for N regular certs (e.g. 2×10%)
      const fromPlayer = state.players.find(p => p.shares.some(s => s.corpSym === action.corpSym && s.isPresident))
      const toPlayer = state.players.find(p => p.id === action.playerId)
      if (fromPlayer && toPlayer && fromPlayer.id !== toPlayer.id) {
        const presCert = fromPlayer.shares.find(s => s.corpSym === action.corpSym && s.isPresident)
        if (!presCert) break
        const presPercent = presCert.percent // e.g. 20%
        const shareSize = state.title.shares?.[1] ?? 10 // e.g. 10%
        const certsNeeded = Math.floor(presPercent / shareSize) // e.g. 2

        // New president needs enough regular certs to exchange
        const newPlayerCerts = toPlayer.shares.filter(s => s.corpSym === action.corpSym && !s.isPresident)
        if (newPlayerCerts.length < certsNeeded) break

        // Remove president cert from old president
        fromPlayer.shares = fromPlayer.shares.filter(s => s !== presCert)

        // Remove N regular certs from new president
        let removed = 0
        toPlayer.shares = toPlayer.shares.filter(s => {
          if (removed >= certsNeeded) return true
          if (s.corpSym === action.corpSym && !s.isPresident) { removed++; return false }
          return true
        })

        // Give old president N regular certs
        for (let i = 0; i < certsNeeded; i++) {
          fromPlayer.shares.push({ corpSym: action.corpSym, percent: shareSize, isPresident: false })
        }

        // Give new president the president cert
        toPlayer.shares.push({ corpSym: action.corpSym, percent: presPercent, isPresident: true })
      }
      break
    }
    case 'SET_CORP_ORDER':
      if (action.order && Array.isArray(action.order)) {
        state.corpOrder = action.order
      }
      break
    case 'SET_TURN_QUEUE':
      state.turnQueue = action.queue || []
      state.turnIndex = action.turnIndex ?? 0
      state.srPassed = action.srPassed ?? []
      break
    case 'NEXT_TURN': {
      if (state.turnQueue.length === 0) break
      let next = (state.turnIndex + 1) % state.turnQueue.length
      let attempts = 0
      while (state.srPassed.includes(state.turnQueue[next]) && attempts < state.turnQueue.length) {
        next = (next + 1) % state.turnQueue.length
        attempts++
      }
      state.turnIndex = next
      break
    }
    case 'PREV_TURN':
      state.turnIndex = state.turnIndex > 0 ? state.turnIndex - 1 : state.turnQueue.length - 1
      break
    case 'SR_PASS': {
      const passId = action.playerId
      if (!state.srPassed.includes(passId)) {
        state.srPassed = [...state.srPassed, passId]
      }
      let nextIdx = (state.turnIndex + 1) % state.turnQueue.length
      let att = 0
      while (state.srPassed.includes(state.turnQueue[nextIdx]) && att < state.turnQueue.length) {
        nextIdx = (nextIdx + 1) % state.turnQueue.length
        att++
      }
      state.turnIndex = nextIdx
      break
    }
    case 'SR_ACTED':
      state.srPassed = []
      state.turnIndex = (state.turnIndex + 1) % (state.turnQueue.length || 1)
      break
    case 'SET_OR_STEP':
      state.orStep = action.step ?? 0
      break
    case 'OR_NEXT_CORP':
      // Advance to next corp and reset OR step
      state.turnIndex = Math.min((state.turnIndex + 1), (state.turnQueue.length || 1) - 1)
      state.orStep = 0
      break
    case 'REORDER_BY_CASH': {
      const dir = action.direction || 'desc' // 'desc' = most cash first, 'asc' = least first
      const sorted = [...state.players].sort((a, b) =>
        dir === 'desc' ? b.cash - a.cash : a.cash - b.cash
      )
      state.players = sorted
      state.playerOrder = sorted.map((p) => p.id)
      state.priorityDeal = sorted[0].id
      break
    }
    default:
      break
  }

  // Mark corp as operated when it takes an OR action
  const OR_ACTIONS = new Set(['PAY_DIVIDEND', 'WITHHOLD_DIVIDEND', 'HALF_DIVIDEND', 'BUY_TRAIN', 'ISSUE_SHARES', 'REDEEM_SHARES', 'TAKE_LOAN', 'REPAY_LOAN', 'PAY_INTEREST', 'PAY_DEBT_TOKEN', 'CORP_BUY_SHARE', 'CORP_PAR', 'CORP_SELL_SHARES'])
  if (OR_ACTIONS.has(action.type) && action.corpSym) {
    const oc = state.corporations.find((c) => c.sym === action.corpSym)
    if (oc) oc.operated = true
  }
  // Also handle buyer/seller corp actions
  if (action.buyerCorpSym) {
    const oc = state.corporations.find((c) => c.sym === action.buyerCorpSym)
    if (oc) oc.operated = true
  }
  if (action.sellerCorpSym) {
    const oc = state.corporations.find((c) => c.sym === action.sellerCorpSym)
    if (oc) oc.operated = true
  }
  // Newly parred corp in OR should not operate this round
  if (action.type === 'CORP_PAR' && action.targetCorpSym) {
    const tc = state.corporations.find((c) => c.sym === action.targetCorpSym)
    if (tc) tc.operated = true
  }

  if (entry) state.actionLog.push(entry)
  return entry
}

function handlePar(state, { playerId, corpSym, parPrice, row, col }) {
  const corp = state.corporations.find((c) => c.sym === corpSym)
  const player = state.players.find((p) => p.id === playerId)
  if (!corp || !player) return

  // Sequential founding: reject if prerequisite corp hasn't been IPO'd yet (18DO TRG)
  if (corp.availableAfter) {
    const prereq = state.corporations.find(c => c.sym === corp.availableAfter)
    if (!prereq || !prereq.ipoed) return
  }

  corp.parPrice = parPrice
  corp.ipoed = true
  placeCorpOnMarket(state.stockMarket, corpSym, row, col)

  // If president cert is already held (e.g. 1830 BO private granted it),
  // just set the par price and market position — don't take cert or charge money.
  const presAlreadyHeld = state.players.some(p => p.shares.some(s => s.corpSym === corpSym && s.isPresident))
  if (presAlreadyHeld) {
    // Check float
    const soldPercent = 100 - poolPercent(corp.ipo)
    if (soldPercent >= corp.floatPercent) {
      corp.floated = true
      if (state.title.capitalization !== 'incremental' || state.fullCapitalisation) {
        const shares = getCorpShares(state, corpSym)
        const totalShares = shares.reduce((s, p) => s + p, 0) / (shares[1] ?? shares[0] ?? 10)
        const capitalization = parPrice * totalShares
        corp.cash += capitalization
        state.bank.cash -= capitalization
      }
    }
    return
  }

  const corpShares = getCorpShares(state, corpSym)
  const presPercent = corpShares[0] ?? 20
  const baseShare = corpShares[1] ?? corpShares[0] ?? 10
  const cost = parPrice * (presPercent / baseShare)

  // Take president cert from IPO
  const cert = takeCert(corp.ipo, corpSym, { isPresident: true })
    || takeCert(corp.ipo, corpSym, { percent: presPercent })
  if (!cert) return

  player.cash -= cost
  cert.isPresident = true
  player.shares.push(cert)


  if (state.title.capitalization === 'incremental') {
    corp.cash += cost
  } else {
    state.bank.cash += cost
  }

  const soldPercent = 100 - poolPercent(corp.ipo)
  if (soldPercent >= corp.floatPercent) {
    corp.floated = true
    if (state.title.capitalization !== 'incremental' || state.fullCapitalisation) {
      // Full cap: corp receives par × totalShares from bank on float
      const shares = getCorpShares(state, corpSym)
      const sharePercent = Math.min(...shares.filter((_, i) => i > 0)) || shares[0] || 10
      const totalShares = Math.round(100 / sharePercent)
      const capitalization = parPrice * totalShares
      corp.cash += capitalization
      state.bank.cash -= capitalization
    }
    // Incremental: no lump sum — corp already received the share payment
    // Float subsidy: corp receives extra cash from bank (1846 IC)
    if (corp.floatSubsidy === 'par') {
      corp.cash += parPrice
      state.bank.cash -= parPrice
    }
  }

  // Sequential founding: advance nextToPar to next corp (1849)
  if (state.title.corpOrder === 'sequential_random') {
    corp.nextToPar = false
    const idx = state.corporations.indexOf(corp)
    const next = state.corporations[idx + 1]
    if (next && !next.ipoed) next.nextToPar = true
  }
}

function handleCorpPar(state, { buyerCorpSym, targetCorpSym, parPrice, row, col }) {
  const buyer = state.corporations.find((c) => c.sym === buyerCorpSym)
  const target = state.corporations.find((c) => c.sym === targetCorpSym)
  if (!buyer || !target || target.ipoed) return

  target.parPrice = parPrice
  target.ipoed = true
  placeCorpOnMarket(state.stockMarket, targetCorpSym, row, col)

  const corpShares = getCorpShares(state, targetCorpSym)
  const presPercent = corpShares[0] ?? 20
  const baseShare = corpShares[1] ?? corpShares[0] ?? 10
  const cost = parPrice * (presPercent / baseShare)

  const cert = takeCert(target.ipo, targetCorpSym, { isPresident: true })
    || takeCert(target.ipo, targetCorpSym, { percent: presPercent })
  if (!cert) return

  buyer.cash -= cost
  cert.isPresident = true
  buyer.sharesHeld.push(cert)


  if (state.title.capitalization === 'incremental') {
    target.cash += cost
  } else {
    state.bank.cash += cost
  }

  const soldPercent = 100 - poolPercent(target.ipo)
  if (soldPercent >= target.floatPercent) {
    target.floated = true
    if (state.title.capitalization !== 'incremental' || state.fullCapitalisation) {
      target.cash += parPrice * 10
      state.bank.cash -= parPrice * 10
    }
  }
}

function handleBuyShare(state, { playerId, corpSym, source, percent = 10 }) {
  if (source === 'ipo') {
    buyShareFromIPO(state, playerId, corpSym, percent)
  } else if (source === 'market') {
    buyShareFromMarket(state, playerId, corpSym, percent)
  }
}

function handleCorpBuyShare(state, { buyerCorpSym, targetCorpSym, source, percent = 10 }) {
  if (source === 'ipo') {
    corpBuyShareFromIPO(state, buyerCorpSym, targetCorpSym, percent)
  } else if (source === 'market') {
    corpBuyShareFromMarket(state, buyerCorpSym, targetCorpSym, percent)
  }
}

function handleCorpSellShares(state, { sellerCorpSym, targetCorpSym, percent = 10 }) {
  corpSellShares(state, sellerCorpSym, targetCorpSym, percent)
  const sellMovement = state.title.sellMovement || 'down_share'
  const baseShare = regularSharePercent(state, targetCorpSym)
  moveSell(state.stockMarket, targetCorpSym, percent, sellMovement, baseShare)
}

function handleSellShares(state, { playerId, corpSym, percent = 10 }) {
  const corp = state.corporations.find(c => c.sym === corpSym)
  const marketBefore = corp ? corp.market.length : 0
  sellShares(state, playerId, corpSym, percent)
  // Only move price if certs actually moved to market
  if (corp && corp.market.length > marketBefore) {
    const actualSold = corp.market.slice(marketBefore).reduce((s, c) => s + c.percent, 0)
    const sellMovement = state.title.sellMovement || 'down_share'
    const baseShare = regularSharePercent(state, corpSym)
    moveSell(state.stockMarket, corpSym, actualSold, sellMovement, baseShare)
  }
  // Auto-swap presidency if seller dropped below another player
  autoSwapPresident(state, corpSym)
}

function autoSwapPresident(state, corpSym) {
  const shareSize = state.title.shares?.[1] ?? 10
  const presPercent = state.title.shares?.[0] ?? 20
  const certsNeeded = Math.floor(presPercent / shareSize)

  // Find current president
  const currentPres = state.players.find(p => p.shares.some(s => s.corpSym === corpSym && s.isPresident))
  if (!currentPres) return

  const currentHolding = currentPres.shares.filter(s => s.corpSym === corpSym).reduce((s, x) => s + x.percent, 0)

  // Find the player with the most shares who could take over
  let bestCandidate = null
  let bestHolding = 0
  for (const p of state.players) {
    if (p.id === currentPres.id) continue
    const holding = p.shares.filter(s => s.corpSym === corpSym).reduce((s, x) => s + x.percent, 0)
    const regularCerts = p.shares.filter(s => s.corpSym === corpSym && !s.isPresident).length
    if (holding > bestHolding && holding > currentHolding && regularCerts >= certsNeeded) {
      bestCandidate = p
      bestHolding = holding
    }
  }

  if (!bestCandidate) return

  // Swap: take president cert from current, give regular certs; give president cert to new, take regular certs
  const presCert = currentPres.shares.find(s => s.corpSym === corpSym && s.isPresident)
  if (!presCert) return

  // Remove president cert from old president
  currentPres.shares = currentPres.shares.filter(s => s !== presCert)

  // Remove certsNeeded regular certs from new president
  let removed = 0
  const removedCerts = []
  bestCandidate.shares = bestCandidate.shares.filter(s => {
    if (removed >= certsNeeded) return true
    if (s.corpSym === corpSym && !s.isPresident) { removed++; removedCerts.push(s); return false }
    return true
  })

  // Give president cert to new president
  bestCandidate.shares.push(presCert)

  // Give removed regular certs to old president
  for (const cert of removedCerts) currentPres.shares.push(cert)
}

function handlePayDividend(state, { corpSym, totalRevenue }) {
  const corp = state.corporations.find((c) => c.sym === corpSym)
  if (!corp) return

  // Minors: split 50/50 (half to owner, half to treasury). No stock movement.
  if (corp.type === 'minor') {
    const ownerHalf = Math.floor(totalRevenue / 2)
    const treasuryHalf = totalRevenue - ownerHalf
    // Find owner — the player who owns the corresponding private company
    const company = (state.companies || []).find(c => c.controlsMinor === corpSym)
    const owner = company ? state.players.find(p => p.id === company.ownerId) : null
    if (owner) {
      owner.cash += ownerHalf
      state.bank.cash -= ownerHalf
    }
    corp.cash += treasuryHalf
    state.bank.cash -= treasuryHalf
    return
  }

  // PEIR / nationals with peirDividend style: divide by shares in player hands (rounded up per share)
  if (corp.type === 'national' && state.title.dividendMovement === '1871') {
    const holders = []
    for (const player of state.players) {
      const count = player.shares.filter(s => s.corpSym === corpSym).length
      if (count > 0) holders.push({ player, count })
    }
    const totalSharesHeld = holders.reduce((s, h) => s + h.count, 0)
    if (totalSharesHeld > 0) {
      const perShare = Math.ceil(totalRevenue / totalSharesHeld)
      for (const { player, count } of holders) {
        const payout = perShare * count
        player.cash += payout
        state.bank.cash -= payout
      }
    }
    // No stock price movement for PEIR
    return
  }

  const regShare = regularSharePercent(state, corpSym)
  const numShares = 100 / regShare // e.g., 5 for 20% shares, 10 for 10%
  const perShare = Math.floor(totalRevenue / numShares)

  // Pay each player for their shares
  for (const player of state.players) {
    const pct = player.shares
      .filter((s) => s.corpSym === corpSym)
      .reduce((sum, s) => sum + s.percent, 0)
    if (pct > 0) {
      const payout = perShare * (pct / regShare)
      player.cash += payout
      state.bank.cash -= payout
      // Auto-repay player debt (18MS: debts repaid when player receives money)
      autoRepayPlayerDebt(state, player.id)
    }
  }

  // Pay corps that hold shares in this corp
  for (const holder of state.corporations) {
    if (holder.sharesHeld.length === 0) continue
    const pct = holder.sharesHeld
      .filter((s) => s.corpSym === corpSym)
      .reduce((sum, s) => sum + s.percent, 0)
    if (pct > 0) {
      const payout = perShare * (pct / regShare)
      holder.cash += payout
      state.bank.cash -= payout
    }
  }

  // Pay entity treasuries (1871 UB, 1880 Foreign Investors, etc.)
  payEntityTreasuries(state, corpSym, perShare, regShare)

  // Unsold share dividends: title-configurable
  const unsoldRule = state.title.unsoldShareDividends || 'market'
  const ipoPct = poolPercent(corp.ipo)
  const mktPct = poolPercent(corp.market)
  if ((unsoldRule === 'ipo' || unsoldRule === 'both') && ipoPct > 0) {
    const ipoPayout = perShare * (ipoPct / regShare)
    corp.cash += ipoPayout
    state.bank.cash -= ipoPayout
  }
  if ((unsoldRule === 'market' || unsoldRule === 'both') && mktPct > 0) {
    const mktPayout = perShare * (mktPct / regShare)
    corp.cash += mktPayout
    state.bank.cash -= mktPayout
  }

  // Price movement: title-aware
  // perShare is per actual share, totalRevenue passed for PTG-style comparison
  moveDividend(state.stockMarket, corpSym, perShare, state.title.dividendMovement, totalRevenue)
}

function handleWithholdDividend(state, { corpSym, totalRevenue }) {
  const corp = state.corporations.find((c) => c.sym === corpSym)
  if (!corp) return

  corp.cash += totalRevenue
  state.bank.cash -= totalRevenue

  // PEIR/nationals: no stock price movement
  if (corp.type === 'national') return

  // Price movement: use title-specific rules (perShare=0 triggers withhold path)
  moveDividend(state.stockMarket, corpSym, 0, state.title.dividendMovement, totalRevenue)
}

function handleHalfDividend(state, { corpSym, totalRevenue }) {
  // Half to shareholders, half to treasury
  const corp = state.corporations.find((c) => c.sym === corpSym)
  if (!corp) return

  // PEIR half-pay: half to treasury (rounded up), other half split among PEIR shareholders (rounded up)
  if (corp.type === 'national' && state.title.dividendMovement === '1871') {
    const treasuryHalf = Math.ceil(totalRevenue / 2)
    const playerHalf = totalRevenue - treasuryHalf
    corp.cash += treasuryHalf
    state.bank.cash -= treasuryHalf
    if (playerHalf > 0) {
      const holders = []
      for (const player of state.players) {
        const count = player.shares.filter(s => s.corpSym === corpSym).length
        if (count > 0) holders.push({ player, count })
      }
      const totalSharesHeld = holders.reduce((s, h) => s + h.count, 0)
      if (totalSharesHeld > 0) {
        const perShare = Math.ceil(playerHalf / totalSharesHeld)
        for (const { player, count } of holders) {
          player.cash += perShare * count
          state.bank.cash -= perShare * count
        }
      }
    }
    // No stock price movement for PEIR
    return
  }

  const regShare = regularSharePercent(state, corpSym)
  const numShares = 100 / regShare
  const halfRevenue = Math.floor(totalRevenue / 2)
  const perShare = Math.floor(halfRevenue / numShares)

  // Pay shareholders their half
  for (const player of state.players) {
    const pct = player.shares
      .filter((s) => s.corpSym === corpSym)
      .reduce((sum, s) => sum + s.percent, 0)
    if (pct > 0) {
      const payout = perShare * (pct / regShare)
      player.cash += payout
      state.bank.cash -= payout
    }
  }

  // Pay corps that hold shares in this corp
  for (const holder of state.corporations) {
    if (holder.sharesHeld.length === 0) continue
    const pct = holder.sharesHeld
      .filter((s) => s.corpSym === corpSym)
      .reduce((sum, s) => sum + s.percent, 0)
    if (pct > 0) {
      const payout = perShare * (pct / regShare)
      holder.cash += payout
      state.bank.cash -= payout
    }
  }

  // Pay entity treasuries (half-pay shares)
  payEntityTreasuries(state, corpSym, perShare, regShare)

  // Unsold share dividends (same logic as full pay — IPO/market shares)
  const unsoldRule = state.title.unsoldShareDividends || 'market'
  const ipoPct = poolPercent(corp.ipo)
  const mktPct = poolPercent(corp.market)
  if ((unsoldRule === 'ipo' || unsoldRule === 'both') && ipoPct > 0) {
    const ipoPayout = perShare * (ipoPct / regShare)
    corp.cash += ipoPayout
    state.bank.cash -= ipoPayout
  }
  if ((unsoldRule === 'market' || unsoldRule === 'both') && mktPct > 0) {
    const mktPayout = perShare * (mktPct / regShare)
    corp.cash += mktPayout
    state.bank.cash -= mktPayout
  }

  // Other half to corp treasury
  const treasuryHalf = totalRevenue - halfRevenue
  corp.cash += treasuryHalf
  state.bank.cash -= treasuryHalf

  // Half pay price movement: use the half-pay perShare for the movement strategy.
  moveDividend(state.stockMarket, corpSym, perShare, state.title.dividendMovement, totalRevenue, true)
}

function handleBuyTrain(state, { corpSym, trainName, price, fromCorpSym, displayName }) {
  const corp = state.corporations.find((c) => c.sym === corpSym)
  if (!corp) return

  let train
  if (fromCorpSym) {
    const fromCorp = state.corporations.find((c) => c.sym === fromCorpSym)
    if (!fromCorp) return
    const idx = fromCorp.trains.findIndex((t) => t.name === trainName)
    if (idx === -1) return
    train = fromCorp.trains.splice(idx, 1)[0]
    corp.cash -= price
    fromCorp.cash += price
  } else {
    train = buyAvailableTrain(state.depot, trainName)
    if (!train) return
    const actualPrice = price ?? train.price
    corp.cash -= actualPrice

    // Train price split: half to bank, half to train company (18Mag)
    const recipients = state.title.trainPriceRecipients
    const recipientSym = recipients?.[trainName]
    if (recipientSym) {
      const halfPrice = Math.floor(actualPrice / 2)
      const recipientCorp = state.corporations.find(c => c.sym === recipientSym)
      if (recipientCorp) {
        recipientCorp.cash += halfPrice
        state.bank.cash += actualPrice - halfPrice
      } else {
        state.bank.cash += actualPrice
      }
    } else {
      state.bank.cash += actualPrice
    }
  }

  addTrain(corp, train)

  // Store variant display name (e.g. "3/5" instead of "4")
  if (displayName && train) train.name = displayName

  // Check phase advancement
  const newPhase = phaseForTrain(state.phaseManager, trainName)
  if (newPhase && state.phaseManager.currentIndex < state.phaseManager.phases.indexOf(newPhase)) {
    advanceToPhase(state.phaseManager, newPhase.name)

    // Handle train rusting and obsolescence
    rustTrains(state, trainName)
    obsoleteTrains(state, trainName)

    // Close privates that close on this phase (1871 KM closes on 4+)
    const phaseName = newPhase.name
    for (const co of (state.companies || [])) {
      if (co.closesOnPhase === phaseName && !co.closed) {
        co.closed = true
        co.ownerId = null
        co.ownerType = null
      }
    }

    // Handle events
    const triggered = []
    for (const event of (train.events || [])) {
      if (event === 'close_companies' || event === 'nationalize_companies' || event === 'minors_closed') {
        closeAllCompanies(state)
      }
      // Float percent changes (1880: 20→30→40→60)
      if (event === 'float_30' || event === 'float_40' || event === 'float_60') {
        const newFloat = parseInt(event.split('_')[1], 10)
        for (const c of state.corporations) {
          if (!c.floated) c.floatPercent = newFloat
        }
      }
      // Communist takeover: close the stock market (1880 phase B3)
      if (event === 'communist_takeover') {
        state.marketClosed = true
      }
      // Stock exchange reopens (1880 phase C2)
      if (event === 'stock_exchange_reopens') {
        state.marketClosed = false
      }
      // Building permits — track active permit level for UI
      if (event === 'permit_b') state.buildingPermit = 'B'
      if (event === 'permit_c') state.buildingPermit = 'C'
      if (event === 'permit_d') state.buildingPermit = 'D'
      // Token cost doubled (1880 phase D1)
      if (event === 'token_cost_doubled') state.tokenCostDoubled = true
      // Trainless nationalization check (1861/1867: flag trainless majors)
      if (event === 'trainless_nationalization') {
        const natSym = state.title.nationalCorpSym
        if (natSym) {
          for (const c of state.corporations) {
            if (c.type === 'major' && c.floated && c.trains.length === 0) {
              c.trainlessNationalize = true
            }
          }
        }
      }
      // Minors nationalized (1861/1867 phase 8: all minors → national)
      if (event === 'minors_nationalized') {
        const natSym = state.title.nationalCorpSym
        const national = natSym ? state.corporations.find(c => c.sym === natSym) : null
        if (national) {
          const minors = state.corporations.filter(c => c.type === 'minor' && c.floated)
          for (const minor of minors) {
            national.cash += minor.cash
            national.trains.push(...minor.trains)
            national.tokensPlaced = (national.tokensPlaced || 0) + (minor.tokensPlaced || 0)
            minor.cash = 0
            minor.trains = []
            // Compensate minor owner
            const price = corpPrice(state.stockMarket, minor.sym) || 0
            for (const player of state.players) {
              const pct = player.shares.filter(s => s.corpSym === minor.sym).reduce((sum, s) => sum + s.percent, 0)
              if (pct > 0) {
                const baseShare = minor.shares?.[0] || 100
                const compensation = Math.floor(price * pct / baseShare)
                player.cash += compensation
                state.bank.cash -= compensation
              }
              player.shares = player.shares.filter(s => s.corpSym !== minor.sym)
            }
            // Remove from game
            if (state.stockMarket?.corpPositions?.[minor.sym]) delete state.stockMarket.corpPositions[minor.sym]
            if (state.turnQueue) state.turnQueue = state.turnQueue.filter(s => s !== minor.sym)
          }
          state.corporations = state.corporations.filter(c => c.type !== 'minor' || !c.floated)
        }
      }
      // NdM merger (18MEX phase 5: all non-NdM/UdY corps merge into NdM)
      if (event === 'ndm_merger') {
        const ndm = state.corporations.find(c => c.sym === 'NdM')
        if (ndm) {
          const targets = state.corporations.filter(c =>
            c.sym !== 'NdM' && c.sym !== 'UdY' && c.floated
          )
          for (const target of targets) {
            ndm.cash += target.cash
            ndm.trains.push(...target.trains)
            ndm.tokensPlaced = (ndm.tokensPlaced || 0) + (target.tokensPlaced || 0)
            target.cash = 0
            target.trains = []
            // Compensate shareholders
            const price = corpPrice(state.stockMarket, target.sym) || 0
            const baseShare = state.title.shares?.[1] ?? 10
            for (const player of state.players) {
              const pct = player.shares.filter(s => s.corpSym === target.sym && !s.isShort).reduce((sum, s) => sum + s.percent, 0)
              if (pct > 0) {
                const compensation = Math.floor(price * pct / baseShare)
                player.cash += compensation
                state.bank.cash -= compensation
              }
              player.shares = player.shares.filter(s => s.corpSym !== target.sym)
            }
            if (state.stockMarket?.corpPositions?.[target.sym]) delete state.stockMarket.corpPositions[target.sym]
            if (state.turnQueue) state.turnQueue = state.turnQueue.filter(s => s !== target.sym)
          }
          state.corporations = state.corporations.filter(c =>
            c.sym === 'NdM' || c.sym === 'UdY' || !c.floated
          )
        }
      }
      // Remove unstarted corps (18GB: 6X train)
      if (event === 'remove_unstarted') {
        state.corporations = state.corporations.filter(c => {
          if (!c.ipoed && !c.floated && c.type !== 'national') {
            if (state.stockMarket?.corpPositions?.[c.sym]) delete state.stockMarket.corpPositions[c.sym]
            return false
          }
          return true
        })
      }
      // Close concessions (1822 family: phase 5)
      if (event === 'close_concessions') {
        for (const c of (state.companies || [])) {
          if (c.sym.startsWith('C') && !c.closed) {
            c.closed = true
            c.ownerId = null
            c.ownerType = null
          }
        }
      }
      // Full capitalisation (1822 family: phase 6)
      if (event === 'full_capitalisation') {
        state.fullCapitalisation = true
      }
      triggered.push(event)
    }
    // Store triggered events for UI prompts
    if (triggered.length > 0) {
      state.pendingEvents = (state.pendingEvents || []).concat(triggered)
    }

    // Make trains available that were gated on this train name
    for (const t of state.depot.upcoming) {
      if (t.availableOn === trainName) {
        t.availableOn = null
      }
    }
  }
}

function handleBuyPrivate(state, action) {
  const { playerId, companySym, price } = action
  const player = state.players.find((p) => p.id === playerId)
  const company = state.companies.find((c) => c.sym === companySym)
  if (!player || !company) return

  player.cash -= price
  state.bank.cash += price
  assignPrivate(company, playerId, 'player')

  // Special: private controls a minor (e.g. 1846 MS, BIG4)
  // Only activate once — if already floated, just update owner
  if (company.controlsMinor) {
    const minor = state.corporations.find(c => c.sym === company.controlsMinor && c.type === 'minor')
    if (minor) {
      minor.owner = playerId
      if (!minor.floated) {
        minor.floated = true
        minor.ipoed = true
        minor.cash = company.value
        state.bank.cash -= company.value
        const train = state.depot?.upcoming?.find(t => t.name === '2')
        if (train) {
          const idx = state.depot.upcoming.indexOf(train)
          state.depot.upcoming.splice(idx, 1)
          minor.trains.push(train)
        }
        minor.tokensPlaced = 1
      }
    }
  }

  // Special: buying this private changes a corp's float percent (18Rhl NLK → GVE 40%)
  if (company.setsFloatPercent) {
    const { corpSym: fSym, percent: fPct } = company.setsFloatPercent
    const fCorp = state.corporations.find(c => c.sym === fSym)
    if (fCorp && !fCorp.floated) fCorp.floatPercent = fPct
  }

  // Special: private grants a president's share (e.g. 1830 BO → B&O)
  if (company.grantsPresidentShare) {
    const corpSym = company.grantsPresidentShare
    const corp = state.corporations.find(c => c.sym === corpSym)
    if (corp) {
      const cert = takeCert(corp.ipo, corpSym, { isPresident: true })
      if (cert) {
        player.shares.push(cert)
        if (!corp.ipoed) corp.ipoed = true
      }
    }
  }

  // Special: private grants a regular share (e.g. 1830 CA → 10% PRR)
  if (company.grantsShare) {
    const { corpSym, percent } = company.grantsShare
    const corp = state.corporations.find(c => c.sym === corpSym)
    if (corp) {
      const cert = takeCert(corp.ipo, corpSym, { percent })
        || takeCert(corp.ipo, corpSym, { isPresident: false })
        || takeCert(corp.ipo, corpSym)
      if (cert) {
        player.shares.push(cert)
      }
    }
  }

  // Special: private grants multiple shares (1847AE PLP, 18MEX MIR, 18RG B4)
  if (company.sharesGranted) {
    for (const grant of company.sharesGranted) {
      const corp = state.corporations.find(c => c.sym === grant.corpSym)
      if (corp) {
        const cert = takeCert(corp.ipo, grant.corpSym, { percent: grant.percent })
          || takeCert(corp.ipo, grant.corpSym, { isPresident: false })
          || takeCert(corp.ipo, grant.corpSym)
        if (cert) player.shares.push(cert)
      }
    }
  }

  // Special: private grants a random president's share (18Chesapeake CV)
  // The choice is saved in the action so replays are deterministic.
  if (company.grantsRandomPresidentShare) {
    let corpSym = action.grantedCorpSym // saved from first dispatch
    if (!corpSym) {
      const filter = company.presidentCorpFilter
      const eligible = state.corporations.filter(c =>
        !c.ipoed && !c.floated && c.type !== 'minor' && c.type !== 'national'
        && (!filter || filter.includes(c.sym))
      )
      if (eligible.length > 0) {
        corpSym = eligible[Math.floor(Math.random() * eligible.length)].sym
        action.grantedCorpSym = corpSym // saved to action log for replay
      }
    }
    if (corpSym) {
      const corp = state.corporations.find(c => c.sym === corpSym)
      if (corp) {
        const cert = takeCert(corp.ipo, corpSym, { isPresident: true })
        if (cert) {
          player.shares.push(cert)
          corp.ipoed = true
        }
      }
    }
  }

  // Special: private grants a random share from a specified group (1871 RA, RF)
  // Deterministic: saved in action.grantedShareCorpSym
  if (company.grantsRandomShare) {
    const { fromCorps, percent } = company.grantsRandomShare
    let corpSym = action.grantedShareCorpSym
    if (!corpSym) {
      const eligible = fromCorps.filter(sym => {
        const c = state.corporations.find(x => x.sym === sym)
        return c && c.ipo && c.ipo.length > 0
      })
      if (eligible.length > 0) {
        corpSym = eligible[Math.floor(Math.random() * eligible.length)]
        action.grantedShareCorpSym = corpSym
      }
    }
    if (corpSym) {
      const corp = state.corporations.find(c => c.sym === corpSym)
      if (corp) {
        const cert = takeCert(corp.ipo, corpSym, { percent })
          || takeCert(corp.ipo, corpSym, { isPresident: false })
          || takeCert(corp.ipo, corpSym)
        if (cert) player.shares.push(cert)
      }
    }
  }

  // Special: second random share (1871 UB — 1 mainline + 1 random)
  if (company.grantsSecondRandomShare) {
    const { fromCorps: fc2, percent: pct2 } = company.grantsSecondRandomShare
    let sym2 = action.grantedSecondShareCorpSym
    if (!sym2) {
      const eligible2 = fc2.filter(sym => {
        const c = state.corporations.find(x => x.sym === sym)
        return c && c.ipo && c.ipo.length > 0
      })
      if (eligible2.length > 0) {
        sym2 = eligible2[Math.floor(Math.random() * eligible2.length)]
        action.grantedSecondShareCorpSym = sym2
      }
    }
    if (sym2) {
      const corp2 = state.corporations.find(c => c.sym === sym2)
      if (corp2) {
        const cert2 = takeCert(corp2.ipo, sym2, { percent: pct2 })
          || takeCert(corp2.ipo, sym2, { isPresident: false })
          || takeCert(corp2.ipo, sym2)
        if (cert2) player.shares.push(cert2)
      }
    }
  }

  // Special: entity treasury setup shares (1871 UB — shares go to entity, not player)
  // Deterministic: saved in action.treasuryGrantedCorps
  if (company.treasurySetupShares && company.entityShares) {
    const saved = action.treasuryGrantedCorps || []
    const grants = []
    company.treasurySetupShares.forEach((grant, idx) => {
      let corpSym = saved[idx]
      if (!corpSym) {
        const eligible = grant.fromCorps.filter(sym => {
          const c = state.corporations.find(x => x.sym === sym)
          return c && c.ipo && c.ipo.length > 0
        })
        if (eligible.length > 0) {
          corpSym = eligible[Math.floor(Math.random() * eligible.length)]
        }
      }
      grants.push(corpSym || null)
      if (corpSym) {
        const corp = state.corporations.find(c => c.sym === corpSym)
        if (corp) {
          const cert = takeCert(corp.ipo, corpSym, { percent: grant.percent })
            || takeCert(corp.ipo, corpSym, { isPresident: false })
            || takeCert(corp.ipo, corpSym)
          if (cert) company.entityShares.push(cert)
        }
      }
    })
    action.treasuryGrantedCorps = grants
  }
}

function handleSellPrivate(state, { companySym, fromPlayerId, toCorpSym, price }) {
  const company = state.companies.find((c) => c.sym === companySym)
  const fromPlayer = state.players.find((p) => p.id === fromPlayerId)
  const toCorp = state.corporations.find((c) => c.sym === toCorpSym)
  if (!company || !fromPlayer || !toCorp) return
  if (company.canSellToCorp === false) return // cannot sell to corp
  if (company.cantBuyCorps && company.cantBuyCorps.includes(toCorpSym)) return

  fromPlayer.cash += price
  toCorp.cash -= price
  assignPrivate(company, toCorpSym, 'corporation')

  // Special: private grants a permanent train to the acquiring corp (1822 P3/P4/P19)
  if (company.grantsTrain) {
    const gt = company.grantsTrain
    toCorp.trains.push({ id: `${companySym}-perm`, name: gt.name, distance: gt.distance, price: 0, permanent: true })
    company.closed = true
  }

  // Special: corp acquires a minor by buying its private (1846 MS/BIG4)
  if (company.controlsMinor) {
    const minor = state.corporations.find(c => c.sym === company.controlsMinor && c.type === 'minor')
    if (minor && minor.floated) {
      // Transfer minor's cash to buyer
      toCorp.cash += minor.cash
      minor.cash = 0
      // Transfer minor's trains to buyer
      for (const train of minor.trains) toCorp.trains.push(train)
      minor.trains = []
      // Remove minor from the game entirely
      state.corporations = state.corporations.filter(c => c.sym !== minor.sym)
    }
  }
}

function handleCollectRevenue(state, { companySym }) {
  collectRevenue(state, companySym)
}

function handleCollectAllRevenue(state) {
  collectAllRevenue(state)
}

function handleSoldOutAdjust(state) {
  // Move all sold-out corps up one space (called at end of OR set)
  moveSoldOutCorps(state.stockMarket, state.corporations)
}

// --- Exchange private for share (1871 MC/VR/SB/IB) ---

function handleExchangePrivate(state, { playerId, companySym, corpSym }) {
  const player = state.players.find(p => p.id === playerId)
  const company = state.companies.find(c => c.sym === companySym)
  if (!player || !company || company.closed) return
  if (company.ownerId !== playerId) return

  const exchange = company.exchangeForShare
  if (!exchange) return
  if (!exchange.fromCorps.includes(corpSym)) return

  const corp = state.corporations.find(c => c.sym === corpSym)
  if (!corp) return

  // Take cert from source (IPO or market)
  const pool = exchange.source === 'ipo' ? corp.ipo : corp.market
  const cert = takeCert(pool, corpSym, { percent: exchange.percent, isPresident: false })
    || takeCert(pool, corpSym, { percent: exchange.percent })
  if (!cert) return

  player.shares.push(cert)

  // Close the private (exchange consumes it)
  company.closed = true
  company.ownerId = null
  company.ownerType = null
}

// --- Entity treasury actions (1871 UB, 1880 Foreign Investors) ---

function handleEntityBuyShare(state, { entitySym, corpSym, source, ownerPlayerId }) {
  const entity = state.companies.find(c => c.sym === entitySym)
  const corp = state.corporations.find(c => c.sym === corpSym)
  const owner = state.players.find(p => p.id === ownerPlayerId)
  if (!entity || !corp || !owner || !entity.entityShares) return

  const price = corpPrice(state.stockMarket, corpSym) || 0
  if (price <= 0) return

  // Take cert from source
  const pool = source === 'ipo' ? corp.ipo : corp.market
  const cert = takeCert(pool, corpSym, { isPresident: false })
    || takeCert(pool, corpSym)
  if (!cert) return

  // Entity pays what it can, owner covers the rest
  const entityPays = Math.min(entity.entityCash, price)
  const ownerPays = price - entityPays
  entity.entityCash -= entityPays
  owner.cash -= ownerPays

  // Money goes to bank (market buy) or corp treasury (IPO buy)
  if (source === 'ipo') {
    corp.cash += price
  } else {
    state.bank.cash += price
  }

  entity.entityShares.push(cert)
}

function handleEntityPar(state, action) {
  const { entitySym, corpSym, parPrice, ownerPlayerId } = action
  const entity = state.companies.find(c => c.sym === entitySym)
  const corp = state.corporations.find(c => c.sym === corpSym)
  const owner = state.players.find(p => p.id === ownerPlayerId)
  if (!entity || !corp || !owner || !entity.entityShares) return
  if (corp.ipoed || corp.floated) return

  // Par and take president cert
  const presidentCert = takeCert(corp.ipo, corpSym, { isPresident: true })
  if (!presidentCert) return

  const cost = presidentCert.percent / 10 * parPrice  // e.g. 20% at $80 = $160
  const entityPays = Math.min(entity.entityCash, cost)
  const ownerPays = cost - entityPays
  entity.entityCash -= entityPays
  owner.cash -= ownerPays
  state.bank.cash += cost

  entity.entityShares.push(presidentCert)
  corp.ipoed = true

  // Place on market
  placeCorpOnMarket(state.stockMarket, corpSym, parPrice, state.title.market)
}

// --- Beer market handlers (HSB) ---

function handleDeliverBeer(state, { brewerySym: _brewerySym, segmentId, count = 1 }) {
  if (!state.beerMarket) return
  const delivered = deliverToSegment(state.beerMarket, segmentId, count)
  // Income is tracked when BREWERY_INCOME action is dispatched
  return delivered
}

function handleDeliverExport(state, { brewerySym: _brewerySym, count = 1 }) {
  if (!state.beerMarket) return
  deliverToExport(state.beerMarket, count)
}

function handleBreweryIncome(state, { brewerySym, ownerType, ownerId, income }) {
  // Pay brewery income to owner (player for small brewery, shareholders for corp)
  if (ownerType === 'player') {
    const player = state.players.find((p) => p.id === ownerId)
    if (player) {
      player.cash += income
      state.bank.cash -= income
    }
  } else if (ownerType === 'corporation') {
    // For brewery corps: income goes to corp treasury (withhold) or paid as dividend
    const corp = state.corporations.find((c) => c.sym === brewerySym)
    if (corp) {
      corp.cash += income
      state.bank.cash -= income
    }
  }
}

function handleAdvanceBeerMarket(state) {
  if (!state.beerMarket) return
  advanceBeerMarket(state.beerMarket)
}

function handleRemoveNoDemand(state, { segmentId }) {
  if (!state.beerMarket) return
  removeNoDemand(state.beerMarket, segmentId)
}

function handlePlaceNoDemand(state, { segmentId }) {
  if (!state.beerMarket) return
  placeNoDemand(state.beerMarket, segmentId)
}

// --- Company split (1871 §6.7.4) ---
// Parent corp splits into child branch. All holders exchange half parent shares for child shares.
// The splitting player's exchange always includes the 20%P child cert.

function handleSplitCompany(state, action) {
  const { parentSym, childSym, splitPlayerId, childParPrice } = action
  const parent = state.corporations.find(c => c.sym === parentSym)
  const child = state.corporations.find(c => c.sym === childSym)
  if (!parent || !child) return

  // Child starts on market
  placeCorpOnMarket(state.stockMarket, childSym, childParPrice, state.title.market)
  child.ipoed = true
  child.parPrice = childParPrice

  const regShare = 10 // 10% per share in 1871
  const presPercent = 20 // child president cert is 20%

  // Build list of all holders and their parent share count
  const holders = []

  // Player holders
  for (const player of state.players) {
    const parentShares = player.shares.filter(s => s.corpSym === parentSym)
    if (parentShares.length > 0) {
      holders.push({ type: 'player', entity: player, shares: parentShares })
    }
  }

  // Entity (UB) holders
  for (const company of (state.companies || [])) {
    if (company.entityShares) {
      const parentShares = company.entityShares.filter(s => s.corpSym === parentSym)
      if (parentShares.length > 0) {
        holders.push({ type: 'entity', entity: company, shares: parentShares })
      }
    }
  }

  // Process each holder: exchange floor(count/2) parent shares → child shares
  // Splitting player: always exchanges 2 shares (gets president cert)
  for (const holder of holders) {
    const isSplitter = holder.type === 'player' && holder.entity.id === splitPlayerId
    const shareCount = holder.shares.length
    const exchangeCount = isSplitter ? Math.max(2, Math.floor(shareCount / 2)) : Math.floor(shareCount / 2)
    if (exchangeCount === 0) continue

    // Remove exchangeCount parent shares from holder, return to parent treasury
    let removed = 0
    const sharesArray = holder.type === 'player' ? holder.entity.shares : holder.entity.entityShares
    const toRemove = []

    // Splitter gets president cert — take non-president shares first for other holders
    if (isSplitter) {
      // Take 2 shares (will get president cert for child)
      for (let i = sharesArray.length - 1; i >= 0 && removed < exchangeCount; i--) {
        if (sharesArray[i].corpSym === parentSym) {
          toRemove.push(sharesArray.splice(i, 1)[0])
          removed++
        }
      }
      // Give splitter the 20%P child cert
      const presChildCert = takeCert(child.ipo, childSym, { isPresident: true })
      if (presChildCert) sharesArray.push(presChildCert)
      // Give remaining child certs for extra shares beyond the 2
      for (let i = 2; i < exchangeCount; i++) {
        const childCert = takeCert(child.ipo, childSym, { isPresident: false })
        if (childCert) sharesArray.push(childCert)
      }
    } else {
      // Non-splitter: take floor(count/2) parent shares
      for (let i = sharesArray.length - 1; i >= 0 && removed < exchangeCount; i--) {
        if (sharesArray[i].corpSym === parentSym && !sharesArray[i].isPresident) {
          toRemove.push(sharesArray.splice(i, 1)[0])
          removed++
        }
      }
      // Give equal number of child certs
      for (let i = 0; i < removed; i++) {
        const childCert = takeCert(child.ipo, childSym, { isPresident: false })
        if (childCert) sharesArray.push(childCert)
      }
    }

    // Return removed parent shares to parent treasury (sharesHeld)
    for (const cert of toRemove) {
      cert.isPresident = false
      parent.sharesHeld.push(cert)
    }
  }

  // Half of bank (pool) parent shares → parent treasury
  const poolShares = [...parent.market]
  const poolToTransfer = Math.floor(poolShares.length / 2)
  for (let i = 0; i < poolToTransfer; i++) {
    const cert = takeCert(parent.market, parentSym)
    if (cert) { cert.isPresident = false; parent.sharesHeld.push(cert) }
  }

  // Capitalize child: count child shares remaining in bank (IPO) × starting price
  const childIPOCount = child.ipo.filter(s => !s.isPresident).length
  const childCapitalization = childIPOCount * childParPrice
  child.cash = childCapitalization
  state.bank.cash -= childCapitalization

  // Child is not floated until 60% leaves the bank (IPO)
  // Check float condition
  const childIPOPct = child.ipo.reduce((s, c) => s + c.percent, 0)
  if (childIPOPct <= 40) { // 60%+ sold (out of 100%)
    child.floated = true
  }
}

// --- Merger handlers ---

function handleMerge(state, action) {
  const mergerType = action.mergerType || state.title.merger?.type
  if (mergerType === '1817_merge') {
    merge1817(state, action.acquirerCorpSym, action.targetCorpSym)
  } else if (mergerType === 'ptg_combine') {
    ptgMerge(state, action.topCorpSym, action.bottomCorpSym)
  } else if (mergerType === '1862_peer') {
    merge1862(state, action.survivorSym, action.nonsurvivorSym)
  } else if (mergerType === 'rla_merge') {
    rlaMerge(state, action.minorSymA, action.minorSymB, action.majorCorpSym, action.chosenIdentity)
  }
}

function handleAcquireMinor(state, { majorSym, minorSym, paymentShares, cashDifference }) {
  acquireMinor1822(state, majorSym, minorSym, paymentShares, cashDifference)
}

function handleConvertMinor(state, { minorSym, majorSym }) {
  convertMinor1867(state, minorSym, majorSym)
}

function handleMergeMinors(state, { minorSyms, majorSym }) {
  mergeMinors1867(state, minorSyms, majorSym)
}

// --- Train attachment handlers (cards, executive cars) ---

function handleGiveCard(state, { playerId, card }) {
  const player = state.players.find((p) => p.id === playerId)
  if (!player || !card) return
  player.cards.push({ ...card, used: false })
}

function handleAssignCardToTrain(state, { playerId, cardId, corpSym, trainId }) {
  const player = state.players.find((p) => p.id === playerId)
  const corp = state.corporations.find((c) => c.sym === corpSym)
  if (!player || !corp) return

  const cardIdx = player.cards.findIndex((c) => c.id === cardId && !c.used)
  const train = corp.trains.find((t) => t.id === trainId)
  if (cardIdx < 0 || !train) return

  const card = player.cards[cardIdx]
  train.attachment = { type: 'card', id: card.id, name: card.name, color: card.color, permit: card.permit }
  player.cards[cardIdx].used = true
  player.cards[cardIdx].assignedTo = { corpSym, trainId }
}

function handleUseCardAction(state, { playerId, cardId }) {
  const player = state.players.find((p) => p.id === playerId)
  if (!player) return

  const cardIdx = player.cards.findIndex((c) => c.id === cardId && !c.used)
  if (cardIdx < 0) return

  // Mark as used (unique action consumed — actual effect is tracked on the board, not in engine)
  player.cards[cardIdx].used = true
  player.cards[cardIdx].usedAs = 'unique_action'
}

function handleReturnCard(state, { playerId, cardId }) {
  const player = state.players.find((p) => p.id === playerId)
  if (!player) return

  const cardIdx = player.cards.findIndex((c) => c.id === cardId)
  if (cardIdx < 0) return

  const card = player.cards[cardIdx]

  // If assigned to a train, remove the attachment
  if (card.assignedTo) {
    const corp = state.corporations.find((c) => c.sym === card.assignedTo.corpSym)
    if (corp) {
      const train = corp.trains.find((t) => t.id === card.assignedTo.trainId)
      if (train && train.attachment?.id === cardId) {
        train.attachment = null
      }
    }
  }

  // Remove card from player entirely
  player.cards.splice(cardIdx, 1)
}

function handleBuyExecutiveCar(state, { corpSym, trainId, price }) {
  const corp = state.corporations.find((c) => c.sym === corpSym)
  if (!corp) return

  const train = corp.trains.find((t) => t.id === trainId)
  if (!train || train.attachment) return // already has attachment

  const cost = price ?? 0
  corp.cash -= cost
  state.bank.cash += cost

  train.attachment = { type: 'executive_car', name: 'Executive Car' }

  // Track remaining supply
  if (!state.executiveCarSupply) state.executiveCarSupply = state.title.executiveCars?.count ?? 0
  if (typeof state.executiveCarSupply === 'number') state.executiveCarSupply--
}

function handleAdjustCash(state, { entityId, entityType, amount }) {
  if (entityType === 'player') {
    const player = state.players.find((p) => p.id === entityId)
    if (player) player.cash += amount
  } else if (entityType === 'corporation') {
    const corp = state.corporations.find((c) => c.sym === entityId)
    if (corp) corp.cash += amount
  } else if (entityType === 'bank') {
    state.bank.cash += amount
  }
}

// Summarize dividend payouts per player for action descriptions
function dividendPayoutSummary(state, corpSym, totalRevenue, mode) {
  const regShare = regularSharePercent(state, corpSym)
  const numShares = 100 / regShare
  const fullPerShare = Math.floor(totalRevenue / numShares)
  const perShare = mode === 'half' ? Math.floor(fullPerShare / 2) : fullPerShare
  if (perShare === 0) return ''
  const fmt = (n) => state.title.currencyFormat ? state.title.currencyFormat.replace('{0}', n) : `$${n}`
  const parts = []
  for (const player of state.players) {
    const pct = player.shares.filter(s => s.corpSym === corpSym).reduce((sum, s) => sum + s.percent, 0)
    if (pct > 0) {
      const payout = perShare * (pct / regShare)
      parts.push(`${player.name} +${fmt(payout)}`)
    }
  }
  if (mode === 'half') {
    const treasuryHalf = totalRevenue - (fullPerShare * numShares) + Math.ceil(fullPerShare / 2) * numShares - perShare * numShares
    // Simpler: treasury gets totalRevenue minus what players+pools get
    const corp = state.corporations.find(c => c.sym === corpSym)
    if (corp) parts.push(`treasury +${fmt(Math.ceil(totalRevenue / 2))}`)
  }
  return parts.length > 0 ? ' → ' + parts.join(', ') : ''
}

// Generate human-readable description
function describeAction(state, action) {
  const playerName = (id) => state.players.find((p) => p.id === id)?.name ?? id
  const fmt = (n) => `${state.title.currencyFormat}${n}`

  switch (action.type) {
    case 'PAR_SHARE':
      return `${playerName(action.playerId)} pars ${action.corpSym} at ${fmt(action.parPrice)}`
    case 'BUY_SHARE':
      return `${playerName(action.playerId)} buys ${action.percent ?? 10}% ${action.corpSym} from ${action.source}`
    case 'SELL_SHARES':
      return `${playerName(action.playerId)} sells ${action.percent ?? 10}% ${action.corpSym}`
    case 'CORP_BUY_SHARE':
      return `${action.buyerCorpSym} buys ${action.percent ?? 10}% ${action.targetCorpSym} from ${action.source}`
    case 'CORP_PAR':
      return `${action.buyerCorpSym} starts ${action.targetCorpSym} @ ${fmt(action.parPrice)}`
    case 'CORP_SELL_SHARES':
      return `${action.sellerCorpSym} sells ${action.percent ?? 10}% ${action.targetCorpSym}`
    case 'PAY_DIVIDEND': {
      const descRegShare = regularSharePercent(state, action.corpSym)
      const ps = Math.floor(action.totalRevenue / (100 / descRegShare))
      const price = corpPrice(state.stockMarket, action.corpSym)
      const jumps = price && ps >= price ? ' (double jump)' : ''
      const payouts = dividendPayoutSummary(state, action.corpSym, action.totalRevenue, 'pay')
      return `${action.corpSym} pays ${fmt(action.totalRevenue)} (${fmt(ps)}/${descRegShare}% share)${jumps}${payouts}`
    }
    case 'WITHHOLD_DIVIDEND':
      return `${action.corpSym} withholds ${fmt(action.totalRevenue)} → treasury`
    case 'HALF_DIVIDEND': {
      const halfPayouts = dividendPayoutSummary(state, action.corpSym, action.totalRevenue, 'half')
      return `${action.corpSym} half-pays ${fmt(action.totalRevenue)}${halfPayouts}`
    }
    case 'BUY_TRAIN':
      return `${action.corpSym} buys ${action.trainName}-train${action.fromCorpSym ? ` from ${action.fromCorpSym}` : ''} for ${fmt(action.price ?? 0)}`
    case 'BUY_PRIVATE': {
      let desc = `${playerName(action.playerId)} buys ${action.companySym} for ${fmt(action.price)}`
      const grants = []
      if (action.grantedCorpSym) grants.push(`20%P ${action.grantedCorpSym}`)
      if (action.grantedShareCorpSym) grants.push(`10% ${action.grantedShareCorpSym}`)
      if (action.grantedSecondShareCorpSym) grants.push(`10% ${action.grantedSecondShareCorpSym}`)
      if (action.treasuryGrantedCorps) {
        for (const sym of action.treasuryGrantedCorps) {
          if (sym) grants.push(`10% ${sym} → ${action.companySym}`)
        }
      }
      if (grants.length) desc += ` → ${grants.join(', ')}`
      return desc
    }
    case 'SELL_PRIVATE':
      return `${playerName(action.fromPlayerId)} sells ${action.companySym} to ${action.toCorpSym} for ${fmt(action.price)}`
    case 'RETURN_PRIVATE':
      return `${action.companySym} returned to bank`
    case 'CLOSE_PRIVATE':
      return `${action.companySym} closed`
    case 'ASSIGN_PRIVATE':
      return `${action.companySym} assigned to ${action.toType === 'player' ? playerName(action.toId) : action.toId}`
    case 'COLLECT_REVENUE':
      return `${action.companySym} collects revenue`
    case 'COLLECT_ALL_REVENUE': {
      const parts = []
      if ((state?.companies || []).some(c => !c.closed && c.revenue > 0)) parts.push('private revenue')
      if (state?.title?.ceoIncome) {
        const ceoPayouts = state.players.map(p => {
          const n = p.shares.filter(s => s.isPresident).length
          return n > 0 ? `${p.name} +${fmt(state.title.ceoIncome * n)}` : null
        }).filter(Boolean)
        parts.push(`CEO salary${ceoPayouts.length ? ': ' + ceoPayouts.join(', ') : ''}`)
      }
      return parts.length > 0 ? `Collected: ${parts.join(' + ')}` : 'Nothing to collect'
    }
    case 'SOLD_OUT_ADJUST':
      return 'Sold-out corporations move up'
    case 'COLLECT_CEO_INCOME': {
      const ceoAmt = state?.title?.ceoIncome || 0
      const ceoParts = []
      for (const p of state.players) {
        const n = p.shares.filter(s => s.isPresident && state.corporations.some(c => c.sym === s.corpSym && c.floated)).length
        if (n > 0) ceoParts.push(`${p.name} +${fmt(ceoAmt * n)}`)
      }
      for (const c of state.corporations) {
        const n = (c.sharesHeld || []).filter(s => s.isPresident && state.corporations.some(co => co.sym === s.corpSym && co.floated)).length
        if (n > 0) ceoParts.push(`${c.sym} +${fmt(ceoAmt * n)}`)
      }
      return `CEO salary: ${ceoParts.join(', ') || fmt(ceoAmt) + ' each'}`
    }
    case 'PAY_TOP_BONUS':
      return `Top bonus paid (round ${action.roundNumber})`
    case 'EXCHANGE_PRIVATE':
      return `${playerName(action.playerId)} exchanges ${action.companySym} for 10% ${action.corpSym}`
    case 'ENTITY_BUY_SHARE':
      return `${action.entitySym} buys ${action.percent ?? 10}% ${action.corpSym} from ${action.source}${action.ownerPlayerId ? ` (${playerName(action.ownerPlayerId)} acts)` : ''}`
    case 'ENTITY_PAR_SHARE':
      return `${action.entitySym} starts ${action.corpSym} at ${fmt(action.parPrice)} (${playerName(action.ownerPlayerId)} acts)`
    case 'SPLIT_COMPANY':
      return `${action.parentSym} splits → ${action.childSym} at ${fmt(action.childParPrice)} (${playerName(action.splitPlayerId)})`
    case 'MERGE_CORPS':
      return `${action.topCorpSym || action.survivorSym} merges with ${action.bottomCorpSym || action.nonsurvivorSym}`
    case 'ACQUIRE_MINOR':
      return `${action.majorSym} acquires ${action.minorSym} (${action.paymentShares} shares + ${fmt(action.cashDifference)})`
    case 'CONVERT_MINOR':
      return `${action.minorSym} converts to ${action.majorSym}`
    case 'MERGE_MINORS':
      return `${(action.minorSyms || []).join(', ')} merge into ${action.majorSym}`
    case 'GIVE_CARD':
      return `${playerName(action.playerId)} receives ${action.card?.name ?? 'card'}`
    case 'ASSIGN_CARD_TO_TRAIN':
      return `${playerName(action.playerId)} assigns ${action.cardId} to ${action.corpSym} ${action.trainId}`
    case 'USE_CARD_ACTION':
      return `${playerName(action.playerId)} uses ${action.cardId} unique action`
    case 'RETURN_CARD':
      return `${playerName(action.playerId)} returns ${action.cardId}`
    case 'BUY_EXECUTIVE_CAR':
      return `${action.corpSym} buys executive car for ${action.trainId}${action.price ? ` (${fmt(action.price)})` : ''}`
    case 'TAKE_LOAN': {
      const ltype = state.title.loans?.type
      const lval = state.title.loans?.loanValue || 100
      const lrecv = ltype === '1861' ? lval - (state.title.loans?.originationFee || 5) : lval
      return `${action.corpSym} takes ${ltype === '1849' ? 'bond' : 'loan'} (+${fmt(lrecv)})`
    }
    case 'REPAY_LOAN':
      return `${action.corpSym} repays ${state.title.loans?.type === '1849' ? 'bond' : 'loan'} (-${fmt(state.title.loans?.loanValue || 100)})`
    case 'PAY_INTEREST':
      return `${action.corpSym} pays ${fmt(interestDue(state, action.corpSym))} interest`
    case 'TAKE_PLAYER_LOAN':
      return `${playerName(action.playerId)} takes loan (+${fmt(action.amount)})`
    case 'REPAY_PLAYER_LOAN':
      return `${playerName(action.playerId)} repays ${fmt(action.amount)} debt`
    case 'COMPOUND_PLAYER_INTEREST':
      return 'Player loan interest compounded'
    case 'PAY_DEBT_TOKEN':
      return `${action.corpSym} pays debt token (${fmt(state.debtMarketPrice || state.title.loans?.debtStartPrice || 50)})`
    case 'ADVANCE_DEBT_PRICE':
      return `Debt price advances to ${fmt((state.debtMarketPrice || state.title.loans?.debtStartPrice || 50) + (state.title.loans?.debtPriceStep || 10))}`
    case 'CONVERT_CORP':
      return `${action.corpSym} converts to ${action.targetSize}`
    case 'SHORT_SELL':
      return `${playerName(action.playerId)} shorts ${action.corpSym}`
    case 'CLOSE_SHORT':
      return `${playerName(action.playerId)} closes short on ${action.corpSym}`
    case 'SETTLE_SHORTS':
      return 'All open shorts settled at game end'
    case 'EXPORT_TRAIN':
      return `Train exported from depot`
    case 'LIQUIDATE_CORP':
      return `${action.corpSym} liquidated`
    case 'ACQUIRE_CORP':
      return `${action.acquirerSym} acquires ${action.targetSym} for ${fmt(action.price || 0)}`
    case 'SET_FLOAT_PERCENT':
      return `Float requirement changed to ${action.percent}%`
    case 'CONVERT_CONCESSION':
      return `${playerName(action.playerId)} converts ${action.companySym} to ${action.corpSym} president`
    case 'NATIONALIZE_CORP':
      return `${action.corpSym} nationalized into ${action.nationalSym}`
    case 'PLAYER_BANKRUPT':
      return `${playerName(action.playerId)} declares bankruptcy`
    case 'DELIVER_BEER':
      return `${action.brewerySym} delivers ${action.count ?? 1} beer to segment ${action.segmentId}`
    case 'DELIVER_EXPORT':
      return `${action.brewerySym} delivers ${action.count ?? 1} beer to export market`
    case 'BREWERY_INCOME':
      return `${action.brewerySym} earns ${fmt(action.income)} brewery income`
    case 'ADVANCE_BEER_MARKET':
      return 'Beer market advanced'
    case 'REMOVE_NO_DEMAND':
      return `No Demand removed from segment ${action.segmentId}`
    case 'PLACE_NO_DEMAND':
      return `No Demand placed on segment ${action.segmentId}`
    case 'ADJUST_CASH':
      return `Manual adjustment: ${action.entityId} ${action.amount >= 0 ? '+' : ''}${fmt(action.amount)}${action.reason ? ` (${action.reason})` : ''}`
    case 'FORCE_PRESIDENT':
      return `Force ${playerName(action.playerId)} as president of ${action.corpSym}`
    case 'MOVE_CERT': {
      const from = action.fromSource || playerName(action.fromPlayerId)
      const to = action.toSource || playerName(action.toPlayerId)
      return `Move ${action.percent}%${action.isPresident ? 'P' : ''} ${action.corpSym} from ${from} to ${to}`
    }
    case 'SET_PRIORITY': {
      const pp = state.players.find(p => p.id === action.playerId)
      return `Priority deal → ${pp?.name || action.playerId}`
    }
    case 'SET_PLAYER_NAME':
      return `Rename ${action.playerId} to ${action.name}`
    case 'SET_CASH':
      return `Set ${action.entityId} cash to ${fmt(action.value)}`
    case 'SET_SHARES':
      return `Set ${playerName(action.playerId)} ${action.corpSym} to ${action.percent}%`
    case 'SET_CORP_FIELD':
      return `Set ${action.corpSym} ${action.field} to ${action.value}`
    case 'SET_MARKET_POSITION':
      return `Move ${action.corpSym} to [${action.row},${action.col}]`
    case 'ADD_TRAIN_MANUAL':
      return `Add ${action.trainName}-train to ${action.corpSym} (manual)`
    case 'REMOVE_TRAIN_MANUAL':
      return `Remove ${action.trainName}-train from ${action.corpSym} (manual)`
    case 'ADVANCE_ROUND':
      return `→ ${state.roundTracker ? roundLabel(state.roundTracker) : 'next round'}`
    case 'SET_ROUND':
      return `→ ${action.roundType}`
    case 'SET_PLAYER_ORDER': {
      const names = (action.order || []).map((id) => playerName(id))
      return `Player order set: ${names.join(', ')}`
    }
    case 'DISMISS_EVENT':
      return `Event acknowledged: ${action.event}`
    case 'PAY_TERRAIN': {
      const terrRec = state?.title?.terrainCostRecipient
      return `${action.corpSym} pays ${fmt(action.amount)} terrain cost${terrRec ? ` to ${terrRec}` : ''}`
    }
    case 'PAY_RAIL_CAR':
      return `${action.payerSym} pays ${fmt(action.amount)} to ${action.receiverSym} for rail car`
    case 'PLACE_NO_TRAIN_SOLD':
      return `No train sold token placed on ${action.trainType}-train stack`
    case 'REMOVE_NO_TRAIN_SOLD':
      return 'No train sold tokens cleared'
    case 'REMOVE_CORPORATION':
      return `${action.corpSym} removed from game`
    case 'DISCARD_TRAIN':
      return `${action.corpSym} discards ${action.trainName}-train`
    case 'REMOVE_TOKEN':
      return `${action.corpSym} removes a station token`
    case 'PLACE_TOKEN':
      return `${action.corpSym} places token (${fmt(action.price ?? 0)})`
    case 'ISSUE_SHARES':
      return `${action.corpSym} issues shares (IPO → market)`
    case 'REDEEM_SHARES':
      return `${action.corpSym} redeems shares (market → IPO)`
    case 'SWAP_PRESIDENT':
      return `${playerName(action.playerId)} becomes president of ${action.corpSym}`
    case 'SET_CORP_ORDER':
      return `Corporation order set: ${(action.order || []).join(', ')}`
    case 'SET_TURN_QUEUE':
      return `Turn order set`
    case 'NEXT_TURN':
    case 'PREV_TURN':
    case 'SR_PASS':
    case 'SR_ACTED':
      return null // silent — no log entry for turn navigation
    case 'REORDER_BY_CASH':
      return `Players reordered by ${action.direction === 'asc' ? 'least' : 'most'} cash`
    default:
      return JSON.stringify(action)
  }
}
