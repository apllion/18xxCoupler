// Dividend — calculate payouts (advisory).

import { regularSharePercent } from '../corporation.js'

export function calculateDividend(state, corpSym, totalRevenue) {
  const regShare = regularSharePercent(state, corpSym)
  const numShares = 100 / regShare
  const perShare = Math.floor(totalRevenue / numShares)

  const payouts = []
  for (const player of state.players) {
    const pct = player.shares
      .filter((s) => s.corpSym === corpSym)
      .reduce((sum, s) => sum + s.percent, 0)
    if (pct > 0) {
      payouts.push({
        playerId: player.id,
        name: player.name,
        percent: pct,
        amount: perShare * (pct / regShare),
      })
    }
  }

  return { perShare, payouts, totalRevenue }
}
