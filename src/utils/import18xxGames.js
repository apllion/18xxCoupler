// Import a game from 18xx.games JSON format.
// Translates the action log and replays through our engine to produce
// a Laytrack game state at any point in the game.

import { createGame } from '../engine/setup.js'
import { applyAction } from '../engine/actions.js'
import { getTitle } from '../titles/index.js'

const TITLE_MAP = {
  '1830': 'g1830', '1889': 'g1889', '18Chesapeake': 'g18chesapeake',
  '1846': 'g1846', '18MS': 'g18ms', '1849': 'g1849',
  '1861': 'g1861', '1867': 'g1867', '1880': 'g1880',
  '18MEX': 'g18mex', '1817': 'g1817', '21Moon': 'g21moon',
  'The Old Prince 1871': 'g1871',
  '18GA': 'g18ga', '18AL': 'g18al', '18 India': 'g18india',
}

function buildVariantToBaseMap(title) {
  const map = {}
  for (const t of (title.trains || [])) {
    map[t.name] = t.name
    for (const v of (t.variants || [])) map[v.name] = t.name
  }
  return map
}

function parseShareId(shareId) {
  const i = shareId.lastIndexOf('_')
  return { corpSym: shareId.substring(0, i), index: parseInt(shareId.substring(i + 1), 10) }
}

// Convert 18xx.games actions to Laytrack actions and replay.
// Returns { game, errors, actionCount } where game is the final state.
// If stopAtAction is set, stops replaying after that many actions.
export function import18xxGame(gameJson, stopAtAction = Infinity) {
  const titleId = TITLE_MAP[gameJson.title]
  if (!titleId) throw new Error(`Unknown title: ${gameJson.title}`)

  const title = getTitle(titleId)
  const state = createGame(title, gameJson.players.map(p => p.name))
  const playerMap = {}
  gameJson.players.forEach((p, i) => { playerMap[p.id] = `p${i}` })
  const variantToBase = buildVariantToBaseMap(title)

  // Strip undo/redo, flatten auto_actions
  let actions = []
  for (const a of gameJson.actions) {
    if (a.type === 'undo') { actions.pop() }
    else if (a.type === 'redo' || a.type.startsWith('program_') || a.type === 'message') {}
    else {
      const { auto_actions, ...main } = a
      actions.push(main)
      if (auto_actions) for (const aa of auto_actions) actions.push({ ...aa, id: main.id + 0.5 })
    }
  }

  // Build revenue map (run_routes → dividend)
  const revenueMap = {}
  for (let i = 0; i < actions.length; i++) {
    const a = actions[i]
    if (a.type === 'run_routes') {
      const rev = (a.routes || []).reduce((s, r) => s + (r.revenue || 0), 0) + (a.subsidy || 0) + (a.extra_revenue || 0)
      for (let j = i + 1; j < actions.length; j++) {
        if ((actions[j].type === 'dividend' || actions[j].type === 'split') && actions[j].entity === a.entity) { revenueMap[actions[j].id] = rev; break }
        if (actions[j].type === 'run_routes' && actions[j].entity === a.entity) break
      }
    }
  }

  const errors = []
  const limit = Math.min(actions.length, stopAtAction)

  for (let i = 0; i < limit; i++) {
    const a = actions[i]
    let converted = null

    try {
      switch (a.type) {
        case 'par': {
          const [price, row, col] = a.share_price.split(',').map(Number)
          converted = { type: 'PAR_SHARE', playerId: playerMap[a.entity], corpSym: a.corporation, parPrice: price, row, col }
          break
        }
        case 'buy_shares': {
          const shares = a.shares || []
          for (const sid of shares) {
            const { corpSym } = parseShareId(sid)
            const corp = state.corporations.find(c => c.sym === corpSym)
            const source = (corp?.ipo?.length > 0) ? 'ipo' : 'market'
            const pct = shares.length === 1 ? (a.percent || 10) : 10
            applyAction(state, { type: 'BUY_SHARE', playerId: playerMap[a.entity], corpSym, source, percent: pct })
          }
          converted = null
          break
        }
        case 'sell_shares': {
          if (!a.shares?.length) break
          const { corpSym } = parseShareId(a.shares[0])
          converted = { type: 'SELL_SHARES', playerId: playerMap[a.entity], corpSym, percent: a.percent || a.shares.length * 10 }
          break
        }
        case 'dividend': {
          const rev = revenueMap[a.id] ?? 0
          if (a.kind === 'withhold') converted = { type: 'WITHHOLD_DIVIDEND', corpSym: a.entity, totalRevenue: rev }
          else if (a.kind === 'half') converted = { type: 'HALF_DIVIDEND', corpSym: a.entity, totalRevenue: rev }
          else converted = { type: 'PAY_DIVIDEND', corpSym: a.entity, totalRevenue: rev }
          break
        }
        case 'buy_train': {
          const vn = a.variant || a.train.split('-')[0]
          const tn = variantToBase[vn] || vn
          // Prefer depot. Only look at other corps if depot doesn't have this train.
          let fromCorpSym = null
          const inDepot = state.depot.upcoming.some(t => t.name === tn)
          if (!inDepot) {
            // Inter-corp purchase — find a corp that has this train
            for (const c of state.corporations) {
              if (c.sym !== a.entity && c.trains.some(t => t.name === tn)) {
                fromCorpSym = c.sym; break
              }
            }
          }
          converted = { type: 'BUY_TRAIN', corpSym: a.entity, trainName: tn, price: a.price, ...(fromCorpSym ? { fromCorpSym } : {}), ...(vn !== tn ? { displayName: vn } : {}) }
          break
        }
        case 'buy_company': {
          const co = state.companies.find(c => c.sym === a.company)
          if (co && a.entity_type === 'corporation') {
            converted = { type: 'SELL_PRIVATE', companySym: a.company, fromPlayerId: co.ownerId, toCorpSym: a.entity, price: a.price }
          } else if (co) {
            converted = { type: 'BUY_PRIVATE', playerId: playerMap[a.entity], companySym: a.company, price: a.price }
          }
          break
        }
        case 'bid': {
          // Only process the WINNING bid — check if the next bid/offer action is for a different company
          const isWinning = !actions.slice(i + 1).some((next, idx) => {
            if (idx > 20) return false // don't look too far ahead
            if (next.type === 'bid' && next.company === a.company) return true // outbid
            return false
          })
          if (!isWinning) break // skip losing bids
          converted = { type: 'BUY_PRIVATE', playerId: playerMap[a.entity], companySym: a.company, price: a.price }
          break
        }
        case 'place_token': {
          const corp = state.corporations.find(c => c.sym === a.entity)
          if (corp && corp.tokensPlaced < corp.tokens.length) {
            const cost = a.cost ?? corp.tokens[corp.tokensPlaced] ?? 0
            converted = { type: 'PLACE_TOKEN', corpSym: a.entity, price: cost }
          }
          break
        }
        case 'discard_train': {
          const dn = a.variant || a.train.split('-')[0]
          converted = { type: 'DISCARD_TRAIN', corpSym: a.entity, trainName: variantToBase[dn] || dn }
          break
        }
        case 'bankrupt':
          converted = { type: 'PLAYER_BANKRUPT', playerId: playerMap[a.entity] }
          break
        case 'merge': {
          const target = a.corporation || a.target
          if (target && a.entity) {
            converted = { type: 'MERGE_CORPS', acquirerCorpSym: a.entity, targetCorpSym: target,
              mergerType: 'merge', topCorpSym: a.entity, bottomCorpSym: target,
              survivorSym: a.entity, nonsurvivorSym: target }
          }
          break
        }
        case 'convert':
          converted = { type: 'CONVERT_CORP', corpSym: a.entity }
          break
        case 'take_loan':
          if (typeof a.entity === 'string' || a.entity_type === 'corporation') {
            converted = { type: 'TAKE_LOAN', corpSym: a.entity }
          } else {
            converted = { type: 'TAKE_PLAYER_LOAN', playerId: playerMap[a.entity], amount: a.loan?.amount || 100 }
          }
          break
        case 'payoff_loan':
          converted = { type: 'REPAY_LOAN', corpSym: a.entity }
          break
        case 'short': {
          const shares = a.shares || []
          const sym = shares[0]?.split('_')[0] || a.corporation
          if (sym) converted = { type: 'SHORT_SELL', playerId: playerMap[a.entity], corpSym: sym, percent: 10 }
          break
        }
        case 'split': {
          const rev2 = revenueMap[a.id] ?? 0
          converted = { type: 'HALF_DIVIDEND', corpSym: a.entity, totalRevenue: rev2 }
          break
        }
        case 'purchase_train': {
          const vn2 = a.variant || (a.train ? a.train.split('-')[0] : null)
          if (vn2) {
            const tn2 = variantToBase[vn2] || vn2
            converted = { type: 'BUY_TRAIN', corpSym: a.entity, trainName: tn2, price: a.price ?? 0 }
          }
          break
        }
        case 'offer': break
        default:
          break
      }
    } catch (err) {
      errors.push({ step: i, type: a.type, error: err.message })
      continue
    }

    if (!converted) continue

    try {
      applyAction(state, converted)
    } catch (err) {
      errors.push({ step: i, type: a.type, error: err.message })
    }
  }

  // Detect round type from the last actions: if we saw pars/buys → SR, if dividends/trains → OR
  const lastTypes = actions.slice(Math.max(0, limit - 20), limit).map(a => a.type)
  const hasOR = lastTypes.some(t => ['dividend', 'split', 'buy_train', 'purchase_train', 'run_routes'].includes(t))
  const hasSR = lastTypes.some(t => ['par', 'buy_shares', 'sell_shares'].includes(t))
  if (hasOR && !hasSR) {
    try { applyAction(state, { type: 'SET_ROUND', roundType: 'OR' }) } catch {}
  } else if (hasSR || limit > 0) {
    try { applyAction(state, { type: 'SET_ROUND', roundType: 'SR' }) } catch {}
  }

  return { game: state, errors, actionCount: limit, totalActions: actions.length }
}

export { TITLE_MAP }
