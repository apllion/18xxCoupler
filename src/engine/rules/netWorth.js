// NetWorth — calculate player valuations (advisory).

import { corpPrice } from '../stockMarket.js'
import { playerPrivates } from '../player.js'
import { regularSharePercent } from '../corporation.js'

export function playerNetWorth(state, playerId) {
  const player = state.players.find((p) => p.id === playerId)
  if (!player) return 0

  let shareValue = 0
  for (const holding of player.shares) {
    const price = corpPrice(state.stockMarket, holding.corpSym)
    if (price) {
      const baseShare = regularSharePercent(state, holding.corpSym)
      shareValue += price * (holding.percent / baseShare)
    }
  }

  let privateValue = 0
  for (const company of playerPrivates(state, playerId)) {
    privateValue += company.value
  }

  // Subtract player debt (1822, 18MS, 1880, 18Rhl)
  const debt = player.debt || 0
  const debtMultiplier = state.title.loans?.endgameMultiplier || 1
  const debtPenalty = debt * debtMultiplier

  return player.cash + shareValue + privateValue - debtPenalty
}

export function allNetWorths(state) {
  return state.players.map((p) => ({
    playerId: p.id,
    name: p.name,
    cash: p.cash,
    shareValue: playerNetWorth(state, p.id) - p.cash - privateValueFor(state, p.id),
    privateValue: privateValueFor(state, p.id),
    total: playerNetWorth(state, p.id),
  })).sort((a, b) => b.total - a.total)
}

function privateValueFor(state, playerId) {
  return playerPrivates(state, playerId).reduce((sum, c) => sum + c.value, 0)
}
