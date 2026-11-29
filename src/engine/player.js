// Player — cash, share holdings, privates.

export function createPlayer(id, name, startingCash) {
  return {
    id,
    name,
    cash: startingCash,
    shares: [],    // [{ corpSym, percent, isPresident }]
    cards: [],     // [{ id, name, color, used }] — PTG strategy cards, player-held
  }
}

// Derive privates from company ownership — single source of truth.
export function playerPrivates(state, playerId) {
  return (state.companies || []).filter(c => c.ownerId === playerId && c.ownerType === 'player' && !c.closed)
}

// Just the syms, for backward-compat in UI code
export function playerPrivateSyms(state, playerId) {
  return playerPrivates(state, playerId).map(c => c.sym)
}

export function playerSharePercent(player, corpSym) {
  return player.shares
    .filter((s) => s.corpSym === corpSym)
    .reduce((sum, s) => sum + s.percent, 0)
}

export function playerCertCount(state, player) {
  // Each share holding = 1 cert, plus each private = 1 cert
  return player.shares.length + playerPrivates(state, player.id).length
}

export function isPresident(player, corpSym) {
  return player.shares.some((s) => s.corpSym === corpSym && s.isPresident)
}
