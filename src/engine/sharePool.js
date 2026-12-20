// SharePool — buy/sell shares between players, IPO, and market pool.
// Advisory only — never blocks actions.
import { regularSharePercent, getCorpShares } from './corporation.js'
import { takeCert, takeCertsForPercent, poolPercent } from './certificate.js'

export function buyShareFromIPO(state, playerId, corpSym, percent = 10) {
  const player = state.players.find((p) => p.id === playerId)
  const corp = state.corporations.find((c) => c.sym === corpSym)
  const price = state.title.ipoBuyPrice === 'market'
    ? (priceForCorp(state, corpSym) || corp.parPrice)
    : (corp.parPrice || priceForCorp(state, corpSym))

  if (!player || !corp || !price) return

  const baseShare = regularSharePercent(state, corpSym)

  // Take cert from IPO — prefer president if this is the president-sized purchase
  const presPercent = getCorpShares(state, corpSym)[0] ?? 20
  const presExists = state.players.some(p => p.shares.some(s => s.corpSym === corpSym && s.isPresident))
    || state.corporations.some(c => (c.sharesHeld || []).some(s => s.corpSym === corpSym && s.isPresident))
  const wantPresident = !presExists && (percent === presPercent)

  let cert
  if (wantPresident) {
    cert = takeCert(corp.ipo, corpSym, { isPresident: true })
  }
  if (!cert) {
    cert = takeCert(corp.ipo, corpSym, { percent })
      || takeCert(corp.ipo, corpSym, { isPresident: false })
      || takeCert(corp.ipo, corpSym)
  }
  if (!cert) return

  const cost = price * (cert.percent / baseShare)
  player.cash -= cost


  if (state.title.capitalization === 'incremental') {
    corp.cash += cost
  } else {
    state.bank.cash += cost
  }

  player.shares.push(cert)

  // Check float
  const soldPercent = 100 - poolPercent(corp.ipo)
  if (!corp.floated && soldPercent >= corp.floatPercent) {
    corp.floated = true
    if (state.title.capitalization !== 'incremental') {
      const shares = getCorpShares(state, corpSym)
      const sharePercent = Math.min(...shares.filter((_, i) => i > 0)) || shares[0] || 10
      const totalShares = Math.round(100 / sharePercent)
      const capitalization = corp.parPrice * totalShares
      corp.cash += capitalization
      state.bank.cash -= capitalization
    }
    // Float subsidy: corp receives extra cash from bank (1846 IC)
    if (corp.floatSubsidy === 'par') {
      corp.cash += corp.parPrice
      state.bank.cash -= corp.parPrice
    }
  }
}

export function buyShareFromMarket(state, playerId, corpSym, percent = 10) {
  const player = state.players.find((p) => p.id === playerId)
  const corp = state.corporations.find((c) => c.sym === corpSym)
  const price = priceForCorp(state, corpSym)

  if (!player || !corp || !price) return

  const baseShare = regularSharePercent(state, corpSym)

  // Take cert from market pool
  const cert = takeCert(corp.market, corpSym, { percent })
    || takeCert(corp.market, corpSym)
  if (!cert) return

  const cost = price * (cert.percent / baseShare)
  player.cash -= cost

  state.bank.cash += cost

  player.shares.push(cert)
}

export function sellShares(state, playerId, corpSym, percent = 10) {
  const player = state.players.find((p) => p.id === playerId)
  const corp = state.corporations.find((c) => c.sym === corpSym)
  const price = priceForCorp(state, corpSym)

  if (!player || !corp || !price) return

  // Remove certs from player — prefer non-president first
  const taken = takeCertsForPercent(player.shares, corpSym, percent)
  const actualSold = taken.reduce((s, c) => s + c.percent, 0)
  if (actualSold <= 0) return

  const baseShare = regularSharePercent(state, corpSym)
  const revenue = price * (actualSold / baseShare)
  player.cash += revenue
  state.bank.cash -= revenue

  // Move sold certs to market pool
  for (const cert of taken) {
    corp.market.push(cert)
  }

}

// --- Corp-to-corp share operations ---

export function corpBuyShareFromIPO(state, buyerCorpSym, targetCorpSym, percent = 10) {
  const buyer = state.corporations.find((c) => c.sym === buyerCorpSym)
  const target = state.corporations.find((c) => c.sym === targetCorpSym)
  const price = state.stockMarket.corpPositions[targetCorpSym]
    ? priceForCorp(state, targetCorpSym)
    : target.parPrice

  if (!buyer || !target || !price) return

  const baseShare = regularSharePercent(state, targetCorpSym)

  const cert = takeCert(target.ipo, targetCorpSym, { percent })
    || takeCert(target.ipo, targetCorpSym, { isPresident: false })
    || takeCert(target.ipo, targetCorpSym)
  if (!cert) return

  const cost = price * (cert.percent / baseShare)
  buyer.cash -= cost


  if (state.title.capitalization === 'incremental') {
    target.cash += cost
  } else {
    state.bank.cash += cost
  }

  buyer.sharesHeld.push(cert)

  // Check float
  const soldPercent = 100 - poolPercent(target.ipo)
  if (!target.floated && soldPercent >= target.floatPercent) {
    target.floated = true
    if (state.title.capitalization !== 'incremental') {
      const tShares = getCorpShares(state, targetCorpSym)
      const tSharePct = Math.min(...tShares.filter((_, i) => i > 0)) || tShares[0] || 10
      const totalShares = Math.round(100 / tSharePct)
      const capitalization = target.parPrice * totalShares
      target.cash += capitalization
      state.bank.cash -= capitalization
    }
  }
}

export function corpBuyShareFromMarket(state, buyerCorpSym, targetCorpSym, percent = 10) {
  const buyer = state.corporations.find((c) => c.sym === buyerCorpSym)
  const target = state.corporations.find((c) => c.sym === targetCorpSym)
  const price = priceForCorp(state, targetCorpSym)

  if (!buyer || !target || !price) return

  const baseShare = regularSharePercent(state, targetCorpSym)

  const cert = takeCert(target.market, targetCorpSym, { percent })
    || takeCert(target.market, targetCorpSym)
  if (!cert) return

  const cost = price * (cert.percent / baseShare)
  buyer.cash -= cost

  state.bank.cash += cost

  buyer.sharesHeld.push(cert)
}

export function corpSellShares(state, sellerCorpSym, targetCorpSym, percent = 10) {
  const seller = state.corporations.find((c) => c.sym === sellerCorpSym)
  const target = state.corporations.find((c) => c.sym === targetCorpSym)
  const price = priceForCorp(state, targetCorpSym)

  if (!seller || !target || !price) return

  // Remove shares from corp's holdings
  const taken = takeCertsForPercent(seller.sharesHeld, targetCorpSym, percent)
  const actualSold = taken.reduce((s, c) => s + c.percent, 0)
  if (actualSold <= 0) return

  const baseShare = regularSharePercent(state, targetCorpSym)
  const revenue = price * (actualSold / baseShare)
  seller.cash += revenue
  state.bank.cash -= revenue

  for (const cert of taken) {
    target.market.push(cert)
  }

}

function priceForCorp(state, corpSym) {
  const pos = state.stockMarket.corpPositions[corpSym]
  if (!pos) return null
  const cell = state.stockMarket.grid[pos.row]?.[pos.col]
  return cell ? cell.price : null
}
