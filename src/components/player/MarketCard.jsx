// MarketCard — Stock market standings. Clean read-only view.
// Tap a corp row during SR to open an action sheet with Buy/Sell/Par.

import { useState } from 'react'
import { corpPrice, parPrices } from '../../engine/stockMarket.js'
import { regularSharePercent } from '../../engine/corporation.js'
import CorpBadge from '../shared/CorpBadge.jsx'
import { ipoHasCerts, marketHasCerts, ipoPercent, marketPercent } from '../../engine/certificate.js'
import { playerNetWorth } from '../../engine/rules/netWorth.js'
import ActionSheet, { ActionButton } from './ActionSheet.jsx'

function lastRun(actionLog, corpSym) {
  for (let i = (actionLog || []).length - 1; i >= 0; i--) {
    const a = actionLog[i].action
    if ((a.type === 'PAY_DIVIDEND' || a.type === 'WITHHOLD_DIVIDEND' || a.type === 'HALF_DIVIDEND') && a.corpSym === corpSym) {
      return { revenue: a.totalRevenue, type: a.type === 'PAY_DIVIDEND' ? 'P' : a.type === 'HALF_DIVIDEND' ? 'H' : 'W' }
    }
  }
  return null
}

export default function MarketCard({ game, fmt, me, myPlayerId, corps, dispatch, isSR, isOR }) {
  const [actionCorpSym, setActionCorpSym] = useState(null) // which corp's action sheet is open
  const [parCorpSym, setParCorpSym] = useState(null) // par price picker

  if (!me) {
    return <div className="text-broker-text-muted text-sm text-center py-8">Select a player to begin</div>
  }

  const shareSize = game.title.shares?.[1] ?? 10
  const allParPricesArr = parPrices(game.stockMarket)
  const unfloated = game.corporations.filter(c => !c.ipoed && !c.floated && c.type !== 'minor' && c.type !== 'national')

  // Show ALL corps (floated + unfloated) in the market list
  const allCorps = game.corporations.filter(c => c.type !== 'minor' && c.type !== 'national')
  const marketList = allCorps
    .map(c => {
      const price = corpPrice(game.stockMarket, c.sym) || 0
      const pct = me.shares.filter(s => s.corpSym === c.sym && !s.isShort).reduce((s, x) => s + x.percent, 0)
      const pres = me.shares.some(s => s.corpSym === c.sym && s.isPresident)
      const run = lastRun(game.actionLog, c.sym)
      const regShare = regularSharePercent(game, c.sym)
      const perShare = run ? Math.floor(run.revenue / (100 / regShare)) : null
      const canBuyIPO = c.ipo ? ipoHasCerts(c) : false
      const canBuyMkt = c.market ? marketHasCerts(c) : false
      const sellable = me.shares.filter(s => s.corpSym === c.sym && !s.isPresident).reduce((s, x) => s + x.percent, 0)
      return { corp: c, price, pct, pres, run, perShare, canBuyIPO, canBuyMkt, sellable }
    })
    .sort((a, b) => b.price - a.price)

  // Action sheet target
  const actionTarget = actionCorpSym ? marketList.find(m => m.corp.sym === actionCorpSym) : null

  // Can this row be tapped for actions?
  function hasActions(m) {
    if (!isSR) return false
    // Unfloated corps can be parred
    if (!m.corp.ipoed && !m.corp.floated) return true
    return m.canBuyIPO || m.canBuyMkt || m.sellable > 0
  }

  return (
    <div className="space-y-2">
      {/* Player standings */}
      <div className="space-y-1.5">
        {game.players.map(p => {
          const isMe = p.id === me.id
          const nw = playerNetWorth(game, p.id)
          const pCash = p.cash
          const pShares = corps.reduce((s, c) => {
            const pct = p.shares.filter(sh => sh.corpSym === c.sym && !sh.isShort).reduce((s2, x) => s2 + x.percent, 0)
            return s + (pct > 0 ? (c.price || 0) * (pct / shareSize) : 0)
          }, 0)
          const pCorps = p.shares.filter(s => s.isPresident).map(s => s.corpSym)
          return (
            <div key={p.id} className={`flex items-center gap-2 px-2 py-1.5 rounded-lg ${isMe ? 'bg-broker-surface ring-1 ring-broker-accent/30' : 'bg-broker-surface/30'}`}>
              <span className={`text-sm font-medium w-20 truncate ${isMe ? 'text-white' : 'text-broker-text-muted'}`}>{p.name}</span>
              <span className="text-sm font-bold text-broker-cash w-14 text-right">{fmt(pCash)}</span>
              <span className="text-xs text-broker-text-muted w-14 text-right">{fmt(pShares)}</span>
              <span className="text-xs font-bold text-white w-16 text-right">{fmt(nw)}</span>
              <div className="flex gap-0.5 flex-1 min-w-0 overflow-hidden">
                {pCorps.map(sym => {
                  const c = corps.find(x => x.sym === sym)
                  return c ? <CorpBadge key={sym} sym={c.sym} color={c.color} textColor={c.textColor} /> : null
                })}
              </div>
            </div>
          )
        })}
        <div className="flex gap-4 text-[10px] text-broker-text-muted px-2">
          <span className="w-20" />
          <span className="w-14 text-right">Cash</span>
          <span className="w-14 text-right">Shares</span>
          <span className="w-16 text-right">Net</span>
        </div>
      </div>

      {/* Corp list — clean rows, tappable during SR */}
      <div className="space-y-px">
        {marketList.map(m => {
          const { corp: c, price, pct, pres, run, perShare } = m
          const held = pct > 0
          const tappable = hasActions(m)
          return (
            <button key={c.sym}
              onClick={tappable ? () => setActionCorpSym(c.sym) : undefined}
              disabled={!tappable}
              className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-colors ${
                held ? 'bg-broker-surface' : 'bg-broker-surface/40'
              } ${tappable ? 'hover:bg-broker-surface-hover cursor-pointer' : ''}`}>
              <CorpBadge sym={c.sym} color={c.color} textColor={c.textColor}
                stripeColor={c.stripeColor} stripeTextColor={c.stripeTextColor} />
              <span className="text-sm font-bold text-white w-12 text-right">{price > 0 ? fmt(price) : '—'}</span>
              <span className="text-xs text-broker-text-muted flex-1 min-w-0 truncate">
                {run
                  ? <>{fmt(run.revenue)} <span className={run.type === 'W' ? 'text-red-400' : run.type === 'H' ? 'text-amber-400' : 'text-green-400'}>({run.type})</span>{run.type !== 'W' && perShare > 0 && <span className="text-broker-text-muted/60"> {fmt(perShare)}/sh</span>}</>
                  : <span className="text-broker-text-muted/40">—</span>
                }
              </span>
              {held ? (
                <span className="text-xs font-medium text-white w-10 text-right">{pct}%{pres ? 'P' : ''}</span>
              ) : (
                <span className="w-10" />
              )}
              {c.market && marketPercent(c) > 0 && (
                <span className="text-[9px] text-amber-400 w-8 text-right">{marketPercent(c)}%</span>
              )}
              {tappable && <span className="text-broker-text-muted text-xs">▸</span>}
            </button>
          )
        })}
      </div>

      {/* Unfloated corps par section removed — they're in the main list now */}

      {/* ═══ ACTION SHEET — opens on corp row tap ═══ */}
      {actionTarget && (
        <ActionSheet
          title={<span className="flex items-center justify-center gap-2">
            <CorpBadge sym={actionTarget.corp.sym} color={actionTarget.corp.color} textColor={actionTarget.corp.textColor} />
            <span className="text-white font-bold">{fmt(actionTarget.price)}</span>
            {actionTarget.pct > 0 && <span className="text-broker-text-muted">You hold {actionTarget.pct}%{actionTarget.pres ? 'P' : ''}</span>}
          </span>}
          onClose={() => setActionCorpSym(null)}>

          {/* Par — for unfloated corps */}
          {!actionTarget.corp.ipoed && !actionTarget.corp.floated && (
            <ActionButton label="Par this corporation" sublabel="Pick a par price" variant="buy"
              onClick={() => { setActionCorpSym(null); setParCorpSym(actionTarget.corp.sym) }} />
          )}

          {/* Buy — only if corp is parred (has a par price) */}
          {actionTarget.canBuyIPO && actionTarget.corp.parPrice > 0 && (
            <ActionButton label={`Buy from IPO`} sublabel={fmt(actionTarget.corp.parPrice || actionTarget.price)} variant="buy"
              disabled={me.cash < (actionTarget.corp.parPrice || actionTarget.price)}
              onClick={() => { dispatch({ type: 'BUY_SHARE', playerId: myPlayerId, corpSym: actionCorpSym, source: 'ipo', percent: shareSize }); setActionCorpSym(null) }} />
          )}
          {actionTarget.canBuyMkt && (
            <ActionButton label={`Buy from Market`} sublabel={fmt(actionTarget.price)} variant="buy"
              disabled={me.cash < actionTarget.price}
              onClick={() => { dispatch({ type: 'BUY_SHARE', playerId: myPlayerId, corpSym: actionCorpSym, source: 'market', percent: shareSize }); setActionCorpSym(null) }} />
          )}

          {/* Sell — every increment */}
          {actionTarget.sellable > 0 && (() => {
            const steps = Math.floor(actionTarget.sellable / shareSize)
            return Array.from({ length: steps }, (_, i) => {
              const pct = (i + 1) * shareSize
              return (
                <ActionButton key={pct} label={`Sell ${pct}%`} sublabel={`at ${fmt(actionTarget.price)}/share`} variant="sell"
                  onClick={() => { dispatch({ type: 'SELL_SHARES', playerId: myPlayerId, corpSym: actionCorpSym, percent: pct }); setActionCorpSym(null) }} />
              )
            })
          })()}
        </ActionSheet>
      )}

      {/* ═══ PAR PICKER SHEET ═══ */}
      {parCorpSym && (() => {
        const parCorp = game.corporations.find(c => c.sym === parCorpSym)
        if (!parCorp) return null
        return (
          <ActionSheet
            title={<span className="flex items-center justify-center gap-2">
              Par <CorpBadge sym={parCorp.sym} color={parCorp.color} textColor={parCorp.textColor} />
            </span>}
            onClose={() => setParCorpSym(null)}>
            <div className="flex gap-2 flex-wrap justify-center">
              {allParPricesArr.map(p => {
                const presPercent = game.title.shares?.[0] ?? 20
                const cost = p.price * (presPercent / shareSize)
                const canAfford = me.cash >= cost
                return (
                  <button key={`${p.row}-${p.col}`}
                    onClick={() => { dispatch({ type: 'PAR_SHARE', playerId: myPlayerId, corpSym: parCorpSym, parPrice: p.price, row: p.row, col: p.col }); setParCorpSym(null) }}
                    disabled={!canAfford}
                    className={`text-sm px-4 py-3 rounded-xl font-medium min-h-[48px] ${
                      canAfford ? 'bg-broker-green hover:bg-broker-green-light text-white' : 'bg-broker-surface-hover text-broker-text-muted opacity-30'
                    }`}>
                    {fmt(p.price)}
                    <span className="block text-[10px] opacity-70">{fmt(cost)}</span>
                  </button>
                )
              })}
            </div>
          </ActionSheet>
        )
      })()}
    </div>
  )
}
