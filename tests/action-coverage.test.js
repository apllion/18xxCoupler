// Action coverage tests.
// For every title, verify that all required action types are reachable
// from both the Umpire action bar and the Player UI.
//
// The test derives "required actions" from each title's config fields,
// then checks that the actionBarBuilder gates would open for those actions
// (Umpire) and that the Player view dispatches them.
//
// This catches the case where a title has e.g. splitCompany: true but
// no split button exists in the UI.

import { describe, it, expect } from 'vitest'
import { createGame } from '../src/engine/setup.js'
import { getTitle, allTitles } from '../src/titles/index.js'
import { getContextActions } from '../src/components/overview/actionBarBuilder.js'
import { ipoHasCerts } from '../src/engine/certificate.js'

// ── Derive required actions from title config ──────────────────────
// Maps title config fields → action IDs that MUST be reachable.
// Only includes actions gated by title-specific config (not universal ones like buy/sell/par).

function requiredActions(title) {
  const actions = new Set()

  // Universal actions every title needs
  actions.add('buy')      // BUY_SHARE
  actions.add('sell')     // SELL_SHARES
  actions.add('par')      // PAR_SHARE
  actions.add('revenue')  // PAY_DIVIDEND / WITHHOLD_DIVIDEND
  actions.add('train')    // BUY_TRAIN

  // Title-gated actions
  if (title.halfPay)                                           actions.add('halfpay')
  if (title.capitalization === 'incremental')                  actions.add('issue')
  if (title.capitalization === 'incremental')                  actions.add('redeem')
  if (title.loans && title.loans.type !== '1880_player')       actions.add('loan')
  if (title.loans && title.loans.type === '1880_player')       actions.add('playerloan')
  if (title.corpCanBuyShares)                                  actions.add('corpshare')
  if (title.trainExport)                                       actions.add('export')
  if (title.executiveCars)                                     actions.add('execcar')
  if (title.strategyCards)                                     actions.add('takecard')
  if (title.shorts?.enabled)                                   actions.add('short')
  if (title.splitCompany)                                      actions.add('split')
  if (title.merger)                                            actions.add('merge')
  if (title.removeCorps)                                       actions.add('removecorp')
  if (title.family === '1822')                                 actions.add('concession')
  if ((title.terrainCosts || []).length > 0)                   actions.add('terrain')
  if (title.companies?.some(c => c.exchangeForShare))          actions.add('exchange')
  if (title.companies?.some(c => c.treasury))                  actions.add('entity')

  return actions
}

// ── Umpire action bar coverage ─────────────────────────────────────
// The Umpire (Broker) uses getContextActions with superUmpire=true,
// which bypasses all gates and shows everything. So every action ID
// in ACTIONS is always reachable in Umpire mode. The real question is:
// does the ACTIONS list include an entry for each required action?

// Get all action IDs defined in actionBarBuilder
function allActionBarIds() {
  // Create a minimal game to call getContextActions with superUmpire
  const title = getTitle('g1889')
  const game = createGame(title, ['A', 'B', 'C'])
  game.roundTracker = { roundType: 'SR' }
  const srActions = getContextActions(game, game.players[0], null, true)
  game.roundTracker = { roundType: 'OR' }
  const orActions = getContextActions(game, game.players[0], game.corporations[0], true)
  return new Set([...srActions, ...orActions].map(a => a.id))
}

describe('Umpire action bar: all title-required actions exist', () => {
  const barIds = allActionBarIds()

  for (const title of allTitles()) {
    it(`${title.titleId}: all required actions have bar entries`, () => {
      const required = requiredActions(title)
      // halfpay is handled by the revenue panel (not a separate action bar entry)
      required.delete('halfpay')

      const missing = [...required].filter(id => !barIds.has(id))
      expect(missing).toEqual([])
    })
  }
})

// ── Umpire action bar: gates open when config is present ───────────
// For each title, create a game and verify that gated actions actually
// appear (not just that the ID exists, but that the gate function passes).

describe('Umpire action bar: gates open for title-specific actions', () => {
  for (const title of allTitles()) {
    const tid = title.titleId
    const required = requiredActions(title)
    required.delete('halfpay') // revenue panel handles this

    // Skip universal actions that are always visible
    const gated = [...required].filter(id =>
      !['buy', 'sell', 'par', 'revenue', 'train'].includes(id)
    )

    if (gated.length === 0) continue

    it(`${tid}: gated actions appear in superUmpire mode`, () => {
      const minP = title.minPlayers || 2
      const game = createGame(title, Array.from({ length: minP }, (_, i) => `P${i + 1}`))

      // Test both SR and OR contexts
      game.roundTracker = { roundType: 'SR' }
      const srIds = new Set(getContextActions(game, game.players[0], null, true).map(a => a.id))
      game.roundTracker = { roundType: 'OR' }
      const corp = game.corporations.find(c => c.type !== 'minor' && c.type !== 'national') || game.corporations[0]
      const orIds = new Set(getContextActions(game, game.players[0], corp, true).map(a => a.id))
      const allIds = new Set([...srIds, ...orIds])

      const missing = gated.filter(id => !allIds.has(id))
      expect(missing).toEqual([])
    })
  }
})

// ── Player view: action type dispatch coverage ─────────────────────
// This is a static analysis: verify that the Player view files contain
// dispatch calls for all action types that a title might need.
// We read the source files and check for dispatch patterns.

import { readFileSync } from 'fs'
import { join } from 'path'

function playerViewDispatches() {
  const playerDir = join(import.meta.dirname, '../src/components/player')
  const files = ['SRView.jsx', 'ORView.jsx', 'MarketCard.jsx', 'MarketTab.jsx',
    'ChartersTab.jsx', 'PlayerShell.jsx', 'PregameCard.jsx']

  const dispatches = new Set()
  for (const file of files) {
    try {
      const src = readFileSync(join(playerDir, file), 'utf8')
      // Find all dispatch({ type: 'ACTION_TYPE' patterns
      const matches = src.matchAll(/type:\s*'([A-Z_]+)'/g)
      for (const m of matches) dispatches.add(m[1])
    } catch { /* file may not exist */ }
  }
  return dispatches
}

// Map action IDs to the engine action types they dispatch
const ACTION_TO_DISPATCH = {
  buy: ['BUY_SHARE'],
  sell: ['SELL_SHARES'],
  par: ['PAR_SHARE'],
  revenue: ['PAY_DIVIDEND', 'WITHHOLD_DIVIDEND'],
  halfpay: ['HALF_DIVIDEND'],
  train: ['BUY_TRAIN'],
  issue: ['ISSUE_SHARES'],
  redeem: ['REDEEM_SHARES'],
  loan: ['TAKE_LOAN', 'REPAY_LOAN'],
  playerloan: ['TAKE_PLAYER_LOAN', 'REPAY_PLAYER_LOAN'],
  corpshare: ['CORP_BUY_SHARE'],
  export: ['EXPORT_TRAIN'],
  execcar: ['BUY_EXECUTIVE_CAR'],
  short: ['SHORT_SELL'],
  closeshort: ['CLOSE_SHORT'],
  exchange: ['EXCHANGE_PRIVATE'],
  entity: ['ENTITY_BUY_SHARE'],
  split: ['SPLIT_COMPANY'],
  merge: ['MERGE_CORPS'],
  terrain: ['ADJUST_CASH'], // terrain costs use ADJUST_CASH
  takecard: ['GIVE_CARD'],
  sellprivate: ['SELL_PRIVATE'],
  buyprivate: ['BUY_PRIVATE'],
  removecorp: ['REMOVE_CORP'],
  concession: ['PAR_SHARE'], // concession conversion uses PAR
  token: ['PLACE_TOKEN'],
  discard: ['DISCARD_TRAIN'],
}

describe('Player view: dispatch coverage for title-required actions', () => {
  const dispatches = playerViewDispatches()

  for (const title of allTitles()) {
    // Only test Tier 2+ titles (Player view is for assisted titles)
    if (title.tier < 2) continue

    it(`${title.titleId} (tier ${title.tier}): Player view dispatches all required action types`, () => {
      const required = requiredActions(title)
      // Setup-only actions are umpire-managed, not in Player view
      required.delete('removecorp')
      const missingDispatches = []

      for (const actionId of required) {
        const dispatchTypes = ACTION_TO_DISPATCH[actionId] || []
        for (const dt of dispatchTypes) {
          if (!dispatches.has(dt)) {
            missingDispatches.push(`${actionId} → ${dt}`)
          }
        }
      }

      expect(missingDispatches).toEqual([])
    })
  }
})

// ── All titles: Umpire can reach every action type the engine handles ──
// This is the broadest check: for every action type in the engine's switch
// statement, at least one title's config enables it, and the action bar
// has an entry for it.

describe('Action bar completeness: no orphan engine actions', () => {
  // Engine action types that should be reachable from UI
  const ENGINE_ACTIONS = [
    'PAR_SHARE', 'BUY_SHARE', 'SELL_SHARES', 'PAY_DIVIDEND', 'WITHHOLD_DIVIDEND',
    'HALF_DIVIDEND', 'BUY_TRAIN', 'SELL_PRIVATE', 'BUY_PRIVATE', 'PLACE_TOKEN',
    'ISSUE_SHARES', 'REDEEM_SHARES', 'TAKE_LOAN', 'REPAY_LOAN', 'PAY_INTEREST',
    'TAKE_PLAYER_LOAN', 'REPAY_PLAYER_LOAN',
    'CORP_BUY_SHARE', 'CORP_SELL_SHARES', 'CORP_PAR',
    'SHORT_SELL', 'CLOSE_SHORT',
    'EXCHANGE_PRIVATE', 'ENTITY_BUY_SHARE', 'ENTITY_PAR_SHARE', 'SPLIT_COMPANY',
    'EXPORT_TRAIN', 'BUY_EXECUTIVE_CAR', 'GIVE_CARD',
    'MERGE_CORPS', 'ACQUIRE_MINOR', 'CONVERT_MINOR', 'MERGE_MINORS',
    'ADJUST_CASH', 'REMOVE_CORP', 'REMOVE_PRIVATE',
    'DISCARD_TRAIN', 'REMOVE_TOKEN',
    'COLLECT_ALL_REVENUE', 'SOLD_OUT_ADJUST',
  ]

  // Action types that are internal/automatic (not user-initiated from action bar)
  const INTERNAL = new Set([
    'COLLECT_ALL_REVENUE', 'SOLD_OUT_ADJUST', 'ADJUST_CASH',
    'ACQUIRE_MINOR', 'CONVERT_MINOR', 'MERGE_MINORS',
    'ENTITY_PAR_SHARE', 'REMOVE_PRIVATE', 'REMOVE_TOKEN',
    'CORP_PAR', 'CORP_SELL_SHARES',
  ])

  it('every user-initiated engine action has a bar entry or player dispatch', () => {
    const barIds = allActionBarIds()
    const dispatches = playerViewDispatches()
    const allBarDispatchTypes = new Set()

    // Collect all dispatch types reachable from action bar
    for (const id of barIds) {
      for (const dt of (ACTION_TO_DISPATCH[id] || [])) {
        allBarDispatchTypes.add(dt)
      }
    }

    const unreachable = ENGINE_ACTIONS.filter(at => {
      if (INTERNAL.has(at)) return false
      return !allBarDispatchTypes.has(at) && !dispatches.has(at)
    })

    expect(unreachable).toEqual([])
  })
})
