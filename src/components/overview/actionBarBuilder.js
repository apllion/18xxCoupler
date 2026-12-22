// actionBarBuilder — determines which actions to show based on context.
// Returns a list of action descriptors for the bottom bar.

import { ipoHasCerts, marketHasCerts } from '../../engine/certificate.js'

// Action definitions with context rules
const ACTIONS = [
  // Share actions — SR context
  { id: 'priority', label: 'Priority', round: 'sr' },
  { id: 'buy', label: 'Buy', key: 'b', round: 'sr' },
  { id: 'sell', label: 'Sell', key: 's', round: 'sr',
    gate: (g, rt, player, corp) => player && corp && player.shares.some(s => s.corpSym === corp.sym && !s.isPresident) },
  { id: 'par', label: 'Par', key: 'n', round: 'sr', gate: (g) => g.corporations.some(c => !c.ipoed && !c.floated) },
  { id: 'president', label: 'President', round: 'any', always: true,
    gate: (g, rt, player, corp) => {
      if (!player || !corp || !corp.ipoed) return false
      const certs = player.shares.filter(s => s.corpSym === corp.sym && !s.isPresident)
      const isPres = player.shares.some(s => s.corpSym === corp.sym && s.isPresident)
      if (isPres || certs.length === 0) return false
      // Need enough regular certs to exchange for president cert
      const presPercent = g.title.shares?.[0] ?? 20
      const shareSize = g.title.shares?.[1] ?? 10
      const certsNeeded = Math.floor(presPercent / shareSize)
      return certs.length >= certsNeeded
    }
  },
  { id: 'short', label: 'Short', key: 'o', round: 'sr', gate: (g) => !!g.title.shorts },
  { id: 'closeshort', label: 'Close Short', key: 'j', round: 'sr', gate: (g) => !!g.title.shorts },
  { id: 'entity', label: 'Entity', key: 'e', round: 'sr',
    gate: (g) => (g.companies || []).some(c => c.entityShares && !c.closed) },
  { id: 'exchange', label: 'Exchange', key: 'x', round: 'sr',
    gate: (g, rt, player) => {
      if (!player) return false
      return (g.companies || []).some(c => c.exchangeForShare && !c.closed && c.ownerId === player.id)
    }
  },

  // Private actions — context-dependent
  { id: 'buyprivate', label: 'Priv Buy', key: 'p', round: 'any',
    gate: (g, rt) => {
      if (!(g.companies || []).some(c => !c.ownerId && !c.closed)) return false
      // If title uses draft pregame, only show during Pregame
      if (g.title.pregame?.some(s => s.type === 'draft') && rt?.roundType !== 'Pregame') return false
      return true
    }
  },
  { id: 'sellprivate', label: 'Priv Sell', key: 'v', round: 'or',
    gate: (g, rt, player) => {
      if (!player) return false
      return (g.companies || []).some(c => c.ownerType === 'player' && c.ownerId === player.id && !c.closed && c.canSellToCorp !== false)
    }
  },

  // Corp OR actions
  { id: 'revenue', label: 'Revenue', key: 'r', round: 'or' },
  { id: 'train', label: 'Train', key: 't', round: 'or' },
  { id: 'token', label: 'Token', key: 'k', round: 'or',
    gate: (g, rt, player, corp) => corp?.floated && corp?.tokensPlaced < corp?.tokens?.length
  },
  { id: 'issue', label: 'Issue', key: 'i', round: 'or',
    gate: (g, rt, player, corp) => g.title.capitalization === 'incremental' && corp && !corp.isMerged && ipoHasCerts(corp)
  },
  { id: 'redeem', label: 'Redeem', key: 'q', round: 'or',
    gate: (g, rt, player, corp) => g.title.capitalization === 'incremental' && !g.title.noRedeem && corp && marketHasCerts(corp)
  },
  { id: 'loan', label: 'Loan', key: 'l', round: 'or', gate: (g) => !!g.title.loans && g.title.loans.type !== '1880_player' },
  { id: 'interest', label: 'Interest', round: 'or', gate: (g) => !!g.title.loans && g.title.loans.type !== '1880_player' && g.title.loans.type !== '18rg_debt' },
  { id: 'corpshare', label: 'Corp Trade', key: 'g', round: 'or', gate: (g) => !!g.title.corpCanBuyShares },
  { id: 'execcar', label: 'Exec Car', round: 'or', gate: (g) => !!g.title.executiveCars },
  { id: 'export', label: 'Export', round: 'or', gate: (g) => !!g.title.trainExport },
  { id: 'discard', label: 'Discard', round: 'or',
    gate: (g, rt, player, corp) => corp?.floated && corp?.trains?.length > 0
  },
  { id: 'removetoken', label: 'Rm Token', round: 'or',
    gate: (g, rt, player, corp) => corp?.floated && corp?.tokensPlaced > 0
  },

  // Terrain costs — tile lay costs deducted from corp treasury
  { id: 'terrain', label: 'Terrain', round: 'or',
    gate: (g) => (g.title.terrainCosts || []).length > 0
  },

  // Player loan — 1822, 18MS, 1880, 18Rhl
  { id: 'playerloan', label: 'Player Loan', round: 'any',
    gate: (g) => !!g.title.loans && g.title.loans.type === '1880_player'
  },

  // Pay to bank — auctions, fees, any cash-to-bank transfer
  { id: 'paybank', label: 'Pay', round: 'any', always: true },
  // Strategy cards — PTG
  { id: 'takecard', label: 'Card', round: 'any', gate: (g) => !!g.title.strategyCards },

  // Setup removal — 1846 and others with removeCorps config
  { id: 'removecorp', label: 'Remove', round: 'any',
    gate: (g) => {
      if (!g.title.removeCorps) return false
      const removal = g.title.removeCorps[g.playerCount]
      if (!removal?.from || !removal.count) return false
      // Count how many from the group are already gone
      const remaining = removal.from.filter(sym => g.corporations.some(c => c.sym === sym))
      const removed = removal.from.length - remaining.length
      return removed < removal.count && remaining.length > 0
    },
    category: 'round'
  },

  // Player order
  { id: 'reorder', label: 'Reorder', round: 'any', always: true, category: 'round' },

  // Tax (PTG)
  { id: 'paytax', label: 'Tax', round: 'sr',
    gate: (g, rt, player) => !!g.title.taxThresholds && !!player,
    category: 'round'
  },

  // Concessions — 1822 family
  { id: 'concession', label: 'Concession', round: 'sr',
    gate: (g, rt, player) => {
      if (!player || g.title.family !== '1822') return false
      return (g.companies || []).some(c => c.ownerType === 'player' && c.ownerId === player.id && !c.closed && c.sym.startsWith('C'))
    }
  },

  // Merger actions — title and round specific
  { id: 'merge', label: 'Merge', round: 'any', gate: (g) => !!g.title.merger },
  { id: 'split', label: 'Split', round: 'sr',
    gate: (g, rt, player) => {
      if (!g.title.splitCompany) return false
      if (!player) return false
      // Player must be president of a floated mainline with ≥4 shares held and ≥2 stations
      return g.corporations.some(c =>
        c.type !== 'branch' && c.type !== 'national' && c.floated &&
        player.shares.some(s => s.corpSym === c.sym && s.isPresident)
      ) && g.corporations.some(c => c.type === 'branch' && !c.ipoed)
    }
  },

  // 18Mag: rail car bonus payment (minor → major)
  { id: 'railcar', label: 'Rail Car', round: 'or',
    gate: (g) => !!g.title.trainPriceRecipients },

  // 18Mag: no train sold token
  { id: 'notrainsold', label: 'No Sale', round: 'or', category: 'round',
    gate: (g) => !!g.title.trainPriceRecipients },

  // Liquidate corp — 1817 interest failure
  { id: 'liquidate', label: 'Liquidate', key: 'z', round: 'or',
    gate: (g, rt, player, corp) => !!g.title.loans && corp && (corp.loans || 0) > 0 && corp.liquidated !== true
  },
  // Nationalize corp — 1861, 1867
  { id: 'nationalize', label: 'National.', round: 'or',
    gate: (g) => !!g.title.nationalCorpSym && g.corporations.some(c => c.type === 'national')
  },
  // Convert corp size — 1817, 18GB
  { id: 'convertcorp', label: 'Convert', round: 'any',
    gate: (g) => !!g.title.corpSizing
  },
  // Settle all shorts — 1817, 18USA
  { id: 'settleshorts', label: 'Settle $', round: 'any',
    gate: (g) => !!g.title.shorts && g.players.some(p => p.shares.some(s => s.isShort))
  },

  // Round management — always
  { id: 'collect', label: 'Collect', key: 'c', round: 'or', category: 'round' },
  { id: 'ceoincome', label: 'CEO $', key: 'c', round: 'sr', category: 'round',
    gate: (g) => !!g.title.ceoIncome
  },
  { id: 'soldout', label: 'Sold-out', round: 'or', category: 'round' },
  // Undo is in the title bar, not the action bar
  // Replay is in Settings, not the action bar
]

export function getContextActions(game, selPlayer, selCorp, superUmpire) {
  if (!game) return []

  const rt = game.roundTracker
  const roundType = rt?.roundType || 'SR'
  const ROUND_GATE = { SR: 'sr', OR: 'or', CR: 'or', MR: 'any' }
  const currentRound = ROUND_GATE[roundType] || 'any'
  const isOR = currentRound === 'or'

  return ACTIONS.filter(action => {
    // Super-umpire: show everything
    if (superUmpire) return true

    // Check round context
    if (action.round !== 'any' && action.round !== currentRound) {
      // SR actions also show during 'any' (pregame)
      if (!(action.round === 'sr' && !isOR)) return false
    }

    // Check title/state gate
    if (action.gate && !action.gate(game, rt, selPlayer, selCorp)) return false

    return true
  })
}

// Group actions for display
export function groupActions(actions) {
  const main = actions.filter(a => a.category !== 'round')
  const round = actions.filter(a => a.category === 'round')
  return { main, round }
}
