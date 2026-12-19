// Round state derived from action log (event sourcing).
// Replaces mutable SET_ROUND side effects with pure derivation.

export const OR_ACTIONS = new Set([
  'PAY_DIVIDEND', 'WITHHOLD_DIVIDEND', 'HALF_DIVIDEND',
  'BUY_TRAIN', 'ISSUE_SHARES', 'REDEEM_SHARES',
  'TAKE_LOAN', 'REPAY_LOAN', 'PAY_INTEREST', 'PAY_DEBT_TOKEN',
  'CORP_BUY_SHARE', 'CORP_PAR', 'CORP_SELL_SHARES',
])

export function isRoundBoundary(action) {
  return action.type === 'ROUND_BOUNDARY' || action.type === 'SET_ROUND'
}

export function boundaryProfile(action) {
  return action.profile || action.roundType
}

export function deriveRoundState(actionLog) {
  let profile = 'Pregame'
  let srCount = 0
  let orCount = 0
  const operatedCorps = new Set()

  for (const entry of actionLog) {
    const a = entry.action
    if (isRoundBoundary(a)) {
      profile = boundaryProfile(a)
      if (profile === 'OR') {
        orCount++
        operatedCorps.clear()
      } else if (profile === 'SR') {
        srCount++
      }
    }
    if (OR_ACTIONS.has(a.type) && a.corpSym) operatedCorps.add(a.corpSym)
    if (a.buyerCorpSym) operatedCorps.add(a.buyerCorpSym)
    if (a.sellerCorpSym) operatedCorps.add(a.sellerCorpSym)
    if (a.type === 'CORP_PAR' && a.targetCorpSym) operatedCorps.add(a.targetCorpSym)
  }

  return { profile, srCount, orCount, operatedCorps }
}
