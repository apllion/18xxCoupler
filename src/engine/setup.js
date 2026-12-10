// GameSetup — initialize a full game state from a title + player names.

import { createBank } from './bank.js'
import { createPlayer } from './player.js'
import { createCorporation } from './corporation.js'
import { createStockMarket } from './stockMarket.js'
import { createDepot } from './depot.js'
import { createPhaseManager } from './phase.js'
import { createPrivateCompany } from './privateCompany.js'
import { createBeerMarket } from './beerMarket.js'
import { createRoundTracker } from './roundTracker.js'
import { filterCorporations, filterCompanies, getPregameSteps, getSetupHints } from './pregame.js'
import { resolveTitle } from './variants.js'

export function createGame(baseTitle, playerNames, userVariant = null) {
  const playerCount = playerNames.length

  // Resolve variant overrides (player-count auto or user-selected)
  const title = resolveTitle(baseTitle, playerCount, userVariant)

  // Resolve player-count-dependent values
  const bankCash = typeof title.bankCash === 'number'
    ? title.bankCash
    : title.bankCash[playerCount]

  const startingCash = title.startingCash[playerCount]
  const players = playerNames.map((name, i) =>
    createPlayer(`p${i}`, name, startingCash)
  )

  // Filter corps and companies by player count
  const corpDefs = filterCorporations(title, playerCount)
  const companyDefs = filterCompanies(title, playerCount)

  const allCorps = corpDefs.map((def) => createCorporation(def, title))
  // Minors stay in corporations array (so all 38 .find() calls work)
  // but also tracked separately for operating order and display
  let corporations = allCorps
  const minorSyms = allCorps.filter(c => c.type === 'minor').map(c => c.sym)
  const companies = companyDefs.map((def) => createPrivateCompany(def))

  // Shuffle corp order for titles with sequential random founding (1849)
  if (title.corpOrder === 'sequential_random') {
    corporations = shuffleArray(corporations)
    corporations[0].nextToPar = true
  }

  const certLimit = resolveCertLimit(title.certLimit, playerCount, corporations.length)

  const bank = createBank(bankCash - (startingCash * playerCount))
  const stockMarket = createStockMarket(title.market)
  const depot = createDepot(title.trains, playerCount)
  const phaseManager = createPhaseManager(title.phases)

  // Build round tracker with pregame steps
  const pregameSteps = getPregameSteps(title)
  const roundTracker = createRoundTracker(title, pregameSteps)

  // Setup hints for the UI
  const setupHints = getSetupHints(title, playerCount)

  // Auto-assign privates to corporations at setup (1871 KM → PEIR)
  for (const company of companies) {
    if (company.autoAssignTo) {
      const corp = corporations.find(c => c.sym === company.autoAssignTo)
      if (corp) {
        company.ownerId = corp.sym
        company.ownerType = 'corporation'
      }
    }
  }

  // Title-specific corp starting cash (1871 PEIR gets $200 from KM setup)
  if (title.corpStartingCash) {
    for (const [sym, amount] of Object.entries(title.corpStartingCash)) {
      const corp = corporations.find(c => c.sym === sym)
      if (corp) {
        corp.cash = amount
        bank.cash -= amount
      }
    }
  }

  return {
    title,
    playerCount,
    certLimit,
    bank,
    players,
    playerOrder: players.map((p) => p.id),  // mutable turn order
    priorityDeal: players[0].id,            // who starts each SR
    corporations,
    minorSyms,
    companies,
    stockMarket,
    depot,
    phaseManager,
    beerMarket: createBeerMarket(title, playerCount),
    roundTracker,
    setupHints,
    originalPlayerNames: playerNames,  // immutable — for replay/save
    turnQueue: [],
    turnIndex: 0,
    srPassed: [],
    orStep: 0,  // 0=track, 1=token, 2=routes, 3=dividend, 4=trains
    pendingEvents: [],
    actionLog: [],
    createdAt: Date.now(),
  }
}

// Fisher-Yates shuffle
function shuffleArray(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function resolveCertLimit(certLimitDef, playerCount, corpCount) {
  if (typeof certLimitDef === 'number') return certLimitDef
  const val = certLimitDef[playerCount]
  if (typeof val === 'number') return val
  // Nested: { corpCount: limit } — find highest key ≤ corpCount, fallback to highest key
  if (typeof val === 'object') {
    const keys = Object.keys(val).map(Number).sort((a, b) => b - a)
    const match = keys.find(k => k <= corpCount)
    return match != null ? val[match] : val[keys[0]]
  }
  return val
}
