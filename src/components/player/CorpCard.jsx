// CorpCard — corporation charter card styled like the physical game piece.
// Token circles, big train names, share table. Actions are interactive
// states on existing elements, not separate buttons below the card.

import { useState, useRef, useEffect, useCallback } from 'react'
import { nextAvailableTrains, remainingCount } from '../../engine/depot.js'
import { corpPrice, parPrices } from '../../engine/stockMarket.js'
import { regularSharePercent } from '../../engine/corporation.js'
import CorpBadge from '../shared/CorpBadge.jsx'
import ActionSheet, { ActionButton } from './ActionSheet.jsx'
import { useNumPad, usePhysicalKeyboard } from '../input/NumPadContext.jsx'
import { ipoPercent, marketPercent, ipoHasCerts, marketHasCerts } from '../../engine/certificate.js'

function recentRevenues(actionLog, corpSym, max = 3) {
  const seen = new Set()
  const values = []
  for (let i = (actionLog || []).length - 1; i >= 0; i--) {
    const a = actionLog[i].action
    if ((a.type === 'PAY_DIVIDEND' || a.type === 'WITHHOLD_DIVIDEND' || a.type === 'HALF_DIVIDEND') && a.corpSym === corpSym) {
      if (!seen.has(a.totalRevenue) && a.totalRevenue > 0) { seen.add(a.totalRevenue); values.push(a.totalRevenue) }
      if (values.length >= max) break
    }
  }
  return values
}

function revenueHistory(actionLog, corpSym, max = 5) {
  const values = []
  for (let i = (actionLog || []).length - 1; i >= 0; i--) {
    const a = actionLog[i].action
    if ((a.type === 'PAY_DIVIDEND' || a.type === 'WITHHOLD_DIVIDEND' || a.type === 'HALF_DIVIDEND') && a.corpSym === corpSym) {
      values.push({ revenue: a.totalRevenue, type: a.type === 'WITHHOLD_DIVIDEND' ? 'W' : a.type === 'HALF_DIVIDEND' ? 'H' : 'P' })
      if (values.length >= max) break
    }
  }
  return values
}

function hasPaidThisOR(game, corpSym) {
  const log = game.actionLog || []
  const lastOR = log.findLastIndex(e => (e.action.type === 'ROUND_BOUNDARY' || e.action.type === 'SET_ROUND') && (e.action.profile || e.action.roundType) === 'OR')
  return log.slice(Math.max(0, lastOR)).some(e => {
    const a = e.action
    return (a.type === 'PAY_DIVIDEND' || a.type === 'WITHHOLD_DIVIDEND' || a.type === 'HALF_DIVIDEND') && a.corpSym === corpSym
  })
}

export default function CorpCard({ game, fmt, me, myPlayerId, corps, dispatch, corp, isMyPres, showActions, isOR }) {
  const shareSize = game.title.shares?.[1] ?? 10
  const [revInput, setRevInput] = useState('')
  const [showTrainSheet, setShowTrainSheet] = useState(false)
  const [trainBuyPrice, setTrainBuyPrice] = useState({})
  const revRef = useRef(null)
  const numPad = useNumPad()
  const { hasPhysicalKeyboard } = usePhysicalKeyboard()

  const rev = parseInt(revInput, 10) || 0
  const recent = recentRevenues(game.actionLog, corp.sym)
  const price = corp.price || corpPrice(game.stockMarket, corp.sym) || 0
  const history = revenueHistory(game.actionLog, corp.sym, 5)
  const done = hasPaidThisOR(game, corp.sym)

  useEffect(() => { setRevInput(''); setShowTrainSheet(false) }, [corp.sym])

  // Keyboard shortcuts
  useEffect(() => {
    if (!showActions || !hasPhysicalKeyboard) return
    function onKey(e) {
      const isRevInput = e.target === revRef.current
      if (e.target.tagName === 'INPUT' && !isRevInput) return
      const r = parseInt(revInput, 10) || 0
      if (r <= 0) return
      if (e.key === 'p' || e.key === 'P') { e.preventDefault(); dispatch({ type: 'PAY_DIVIDEND', corpSym: corp.sym, totalRevenue: r }); setRevInput(''); revRef.current?.blur() }
      else if (e.key === 'w' || e.key === 'W') { e.preventDefault(); dispatch({ type: 'WITHHOLD_DIVIDEND', corpSym: corp.sym, totalRevenue: r }); setRevInput(''); revRef.current?.blur() }
      else if ((e.key === 'h' || e.key === 'H') && game.title.halfPay) { e.preventDefault(); dispatch({ type: 'HALF_DIVIDEND', corpSym: corp.sym, totalRevenue: r }); setRevInput(''); revRef.current?.blur() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showActions, hasPhysicalKeyboard, revInput, corp.sym, dispatch, game.title.halfPay])

  const openRevNumPad = useCallback(() => {
    if (hasPhysicalKeyboard || !numPad) return
    numPad.openNumPad('Revenue for ' + corp.sym, revInput, (val) => setRevInput(String(val)), {
      pay: (r) => { dispatch({ type: 'PAY_DIVIDEND', corpSym: corp.sym, totalRevenue: r }); setRevInput('') },
      withhold: (r) => { dispatch({ type: 'WITHHOLD_DIVIDEND', corpSym: corp.sym, totalRevenue: r }); setRevInput('') },
      ...(game.title.halfPay ? { half: (r) => { dispatch({ type: 'HALF_DIVIDEND', corpSym: corp.sym, totalRevenue: r }); setRevInput('') } } : {}),
    }, `revenue_${corp.sym}`)
  }, [hasPhysicalKeyboard, numPad, corp.sym, revInput, dispatch, game.title.halfPay])

  const openTrainPriceNumPad = useCallback((sellerSym, trainName) => {
    if (!numPad) return
    numPad.openNumPad(`Price for ${trainName} from ${sellerSym}`, '', (val) => {
      setTrainBuyPrice(prev => ({ ...prev, [`${sellerSym}-${trainName}`]: val }))
    }, null, `train_${trainName}`)
  }, [numPad])

  const openPrivatePriceNumPad = useCallback((companySym, defaultPrice) => {
    if (!numPad) return
    numPad.openNumPad(`Sell ${companySym} to ${corp.sym}`, defaultPrice, (val) => {
      dispatch({ type: 'SELL_PRIVATE', companySym, fromPlayerId: myPlayerId, toCorpSym: corp.sym, price: val })
    }, null, `private_${companySym}`)
  }, [numPad, corp.sym, myPlayerId, dispatch])

  // Shareholders
  const holders = game.players
    .map(p => ({ name: p.name, pct: p.shares.filter(s => s.corpSym === corp.sym).reduce((s, x) => s + x.percent, 0), isPres: p.shares.some(s => s.corpSym === corp.sym && s.isPresident) }))
    .filter(h => h.pct > 0)
    .sort((a, b) => b.pct - a.pct)

  const pres = game.players.find(p => p.shares.some(s => s.corpSym === corp.sym && s.isPresident))
  const trainLimit = game.phaseManager?.phases?.[game.phaseManager.currentIndex]?.trainLimit ?? game.title.phases?.[0]?.trainLimit ?? 4

  return (
    <div className="rounded-xl overflow-hidden border border-white/10" style={{ backgroundColor: corp.color + '08' }}>

      {/* ═══ HEADER: color band with identity ═══ */}
      <div className="px-3 py-2" style={{ backgroundColor: corp.color, color: corp.textColor || '#fff' }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl font-black tracking-wide">{corp.sym}</span>
            {corp.name && corp.sym !== corp.name && (
              <span className="text-xs opacity-80 truncate max-w-[140px]">{corp.name}</span>
            )}
          </div>
          <div className="text-right flex items-center gap-2">
            {isOR && done && <span className="text-[9px] bg-white/20 px-1.5 py-0.5 rounded">ran</span>}
            <div>
              <div className="text-lg font-bold">{fmt(corp.cash)}</div>
              <div className="text-[10px] opacity-70">{fmt(price)} mkt</div>
            </div>
          </div>
        </div>
      </div>

      {/* ═══ TOKEN ROW: circles with costs ═══ */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-white/10">
        <span className="text-[10px] text-broker-text-muted w-10">Tokens</span>
        <div className="flex gap-1.5">
          {corp.tokens.map((cost, i) => {
            const placed = i < corp.tokensPlaced
            const isNext = i === corp.tokensPlaced
            const canPlace = showActions && isNext
            return (
              <button key={i}
                onClick={canPlace ? () => dispatch({ type: 'PLACE_TOKEN', corpSym: corp.sym, price: cost }) : undefined}
                disabled={!canPlace}
                className={`w-8 h-8 rounded-full border-2 flex items-center justify-center text-[10px] font-bold transition-all ${
                  placed ? 'border-white/30 bg-white/10 text-white/60'
                  : canPlace ? 'border-broker-green bg-broker-green/20 text-white cursor-pointer hover:bg-broker-green/30 ring-2 ring-broker-green/40'
                  : 'border-white/10 bg-white/5 text-broker-text-muted'
                }`}
                style={placed ? {} : { borderColor: canPlace ? undefined : corp.color + '40' }}
                title={placed ? 'Placed' : canPlace ? `Place (${fmt(cost)})` : fmt(cost)}>
                {placed ? '✓' : fmt(cost)}
              </button>
            )
          })}
        </div>
        {showActions && (game.title.terrainCosts || []).length > 0 && (
          <div className="flex gap-1 ml-auto">
            {(game.title.terrainCosts || []).map(tc => (
              <button key={tc} onClick={() => dispatch({ type: 'ADJUST_CASH', entityId: corp.sym, entityType: 'corporation', amount: -tc })}
                className="text-[10px] bg-amber-800/60 text-amber-200 px-1.5 py-0.5 rounded hover:bg-amber-800">⛰{fmt(tc)}</button>
            ))}
          </div>
        )}
      </div>

      {/* ═══ TRAINS: big names on the charter, tap to buy ═══ */}
      <div className={`px-3 py-2 border-b border-white/10 ${showActions && corp.trains.length < trainLimit ? 'cursor-pointer hover:bg-white/5' : ''}`}
        onClick={showActions && corp.trains.length < trainLimit ? () => setShowTrainSheet(true) : undefined}>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-broker-text-muted w-10">Trains</span>
          <div className="flex gap-1.5 flex-1 flex-wrap">
            {corp.trains.length > 0 ? corp.trains.map((t, i) => (
              <span key={t.id || i} className="inline-flex items-center bg-white/10 rounded-lg px-2.5 py-1">
                <span className="text-2xl font-black text-white leading-none">{t.name}</span>
              </span>
            )) : (
              <span className="text-sm text-broker-text-muted/40 italic">no trains</span>
            )}
          </div>
          <span className="text-[10px] text-broker-text-muted">{corp.trains.length}/{trainLimit}</span>
          {showActions && corp.trains.length < trainLimit && <span className="text-broker-text-muted text-xs">▸</span>}
        </div>
      </div>

      {/* ═══ SHARE TABLE: ownership ═══ */}
      <div className="px-3 py-2 border-b border-white/10">
        <div className="flex gap-3 flex-wrap text-xs">
          {holders.map(h => (
            <span key={h.name} className={h.isPres ? 'text-broker-gold font-medium' : 'text-white'}>
              {h.name} <span className="text-broker-text-muted">{h.pct}%{h.isPres ? '*' : ''}</span>
            </span>
          ))}
          {ipoPercent(corp) > 0 && <span className="text-broker-text-muted">IPO {ipoPercent(corp)}%</span>}
          {marketPercent(corp) > 0 && <span className="text-amber-400">Pool {marketPercent(corp)}%</span>}
        </div>
      </div>

      {/* ═══ FLOAT PROGRESS (unfloated only) ═══ */}
      {!corp.floated && corp.ipoed && (() => {
        const soldPct = 100 - ipoPercent(corp)
        const floatPct = game.title.floatPercent || 60
        return (
          <div className="px-3 py-2 border-b border-white/10 bg-amber-900/10">
            <div className="flex items-center justify-between text-xs">
              <span className="text-amber-300">Not yet floated</span>
              <span className="text-broker-text-muted">{soldPct}% / {floatPct}%</span>
            </div>
            <div className="w-full bg-white/5 rounded-full h-1.5 mt-1">
              <div className="bg-amber-500 h-1.5 rounded-full" style={{ width: `${Math.min(100, (soldPct / floatPct) * 100)}%` }} />
            </div>
          </div>
        )
      })()}

      {/* ═══ REVENUE: part of the card, not below it ═══ */}
      {showActions ? (
        <div className="px-3 py-2 border-b border-white/10">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] text-broker-text-muted w-10">Rev</span>
            {hasPhysicalKeyboard ? (
              <input ref={revRef} type="number" value={revInput} onChange={e => setRevInput(e.target.value)}
                placeholder="0" className="w-20 bg-white/10 border border-white/10 rounded-lg px-2 py-2 text-white text-center text-lg min-h-[44px] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
            ) : (
              <button onClick={openRevNumPad}
                className="w-20 bg-white/10 border border-white/10 rounded-lg px-2 py-2 text-white text-center text-lg min-h-[44px]">
                {revInput || '0'}
              </button>
            )}
            {recent.map(v => (
              <button key={v} onClick={() => setRevInput(String(v))}
                className="text-xs bg-blue-900/40 text-blue-300 px-2 py-1.5 rounded min-h-[36px]">{fmt(v)}</button>
            ))}
          </div>
          {rev > 0 && (
            <div className="flex gap-2 mt-1.5">
              <button onClick={() => { dispatch({ type: 'PAY_DIVIDEND', corpSym: corp.sym, totalRevenue: rev }); setRevInput('') }}
                className="bg-green-700 hover:bg-green-600 text-white px-3 py-2 rounded-lg font-medium flex-1 min-h-[44px]">
                Pay {fmt(rev)}
              </button>
              <button onClick={() => { dispatch({ type: 'WITHHOLD_DIVIDEND', corpSym: corp.sym, totalRevenue: rev }); setRevInput('') }}
                className="bg-red-700 hover:bg-red-600 text-white px-3 py-2 rounded-lg font-medium flex-1 min-h-[44px]">
                Withhold
              </button>
              {game.title.halfPay && (
                <button onClick={() => { dispatch({ type: 'HALF_DIVIDEND', corpSym: corp.sym, totalRevenue: rev }); setRevInput('') }}
                  className="bg-amber-700 text-white px-2 py-2 rounded-lg font-medium min-h-[44px]">Half</button>
              )}
            </div>
          )}
          {hasPhysicalKeyboard && rev > 0 && (
            <div className="text-[9px] text-broker-text-muted mt-0.5">P=Pay W=Withhold{game.title.halfPay ? ' H=Half' : ''}</div>
          )}
        </div>
      ) : (
        /* Revenue history — read-only view */
        history.length > 0 && (
          <div className="px-3 py-2 border-b border-white/10">
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-broker-text-muted w-10">Rev</span>
              <div className="flex gap-1.5">
                {history.map((h, i) => (
                  <span key={i} className={`text-xs px-1.5 py-0.5 rounded ${h.type === 'W' ? 'bg-red-900/30 text-red-400' : 'bg-green-900/30 text-green-400'}`}>
                    {fmt(h.revenue)}{h.type !== 'P' ? ` ${h.type}` : ''}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )
      )}

      {/* ═══ SELL PRIVATE (inline) ═══ */}
      {showActions && (game.companies || []).some(c => c.ownerId === myPlayerId && c.ownerType === 'player' && !c.closed) && (
        <div className="px-3 py-2 border-b border-white/10">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] text-broker-text-muted w-10">Priv</span>
            {(game.companies || []).filter(c => c.ownerId === myPlayerId && c.ownerType === 'player' && !c.closed).map(company => (
              <button key={company.sym} onClick={() => {
                if (hasPhysicalKeyboard) dispatch({ type: 'SELL_PRIVATE', companySym: company.sym, fromPlayerId: myPlayerId, toCorpSym: corp.sym, price: company.value })
                else openPrivatePriceNumPad(company.sym, company.value)
              }}
                className="text-xs bg-broker-green/20 hover:bg-broker-green/30 text-broker-green border border-broker-green/30 px-2 py-1 rounded min-h-[32px]">
                {company.sym} {fmt(company.value)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ═══ ISSUE / REDEEM (incremental cap) ═══ */}
      {showActions && (game.title.capitalization === 'incremental' || game.title.issueRedeemRule) && (ipoHasCerts(corp) || marketHasCerts(corp)) && (() => {
        const rule = game.title.issueRedeemRule || 'standard'
        const curPrice = price
        const pos = game.stockMarket.corpPositions[corp.sym]
        const leftPrice = pos && pos.col > 0 ? (game.stockMarket.grid[pos.row]?.[pos.col - 1]?.price || curPrice) : curPrice
        const rightPrice = pos ? (game.stockMarket.grid[pos.row]?.[pos.col + 1]?.price || curPrice) : curPrice
        const ip = rule === '1846' ? leftPrice : curPrice
        const rp = rule === '1846' ? rightPrice : curPrice
        // Issue limit: shares in IPO, but for 1846-rule titles, capped at president's shares minus pool
        let maxIssue = Math.floor(ipoPercent(corp) / shareSize)
        if (rule === '1846') {
          const presHolding = me?.shares.filter(s => s.corpSym === corp.sym).reduce((s, x) => s + x.percent, 0) || 0
          const poolShares = Math.floor(marketPercent(corp) / shareSize)
          const presLimit = Math.max(0, Math.floor(presHolding / shareSize) - poolShares)
          maxIssue = Math.min(maxIssue, presLimit)
        }
        const maxRedeem = rp > 0 ? Math.min(Math.floor(marketPercent(corp) / shareSize), Math.floor(corp.cash / rp)) : 0
        if (maxIssue === 0 && maxRedeem === 0) return null
        return (
          <div className="px-3 py-2 border-b border-white/10">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] text-broker-text-muted w-10">I/R</span>
              {Array.from({ length: maxIssue }, (_, i) => i + 1).map(n => (
                <button key={`i${n}`} onClick={() => dispatch({ type: 'ISSUE_SHARES', corpSym: corp.sym, count: n })}
                  className="text-xs bg-blue-800/40 text-blue-300 border border-blue-700/30 px-2 py-1 rounded min-h-[32px]">Issue {n} +{fmt(ip * n)}</button>
              ))}
              {Array.from({ length: maxRedeem }, (_, i) => i + 1).map(n => (
                <button key={`r${n}`} onClick={() => dispatch({ type: 'REDEEM_SHARES', corpSym: corp.sym, count: n })}
                  className="text-xs bg-green-800/40 text-green-300 border border-green-700/30 px-2 py-1 rounded min-h-[32px]">Redeem {n} -{fmt(rp * n)}</button>
              ))}
            </div>
          </div>
        )
      })()}

      {/* ═══ LOANS (title-specific, inline) ═══ */}
      {showActions && game.title.loans && game.title.loans.type !== '1880_player' && (() => {
        const lc = game.title.loans
        if (lc.type === '18rg_debt') {
          const dt = corp.debtTokens || 0
          if (dt <= 0) return null
          const dp = game.debtMarketPrice || lc.debtStartPrice || 50
          return (
            <div className="px-3 py-2 border-b border-white/10 flex items-center gap-2">
              <span className="text-[10px] text-broker-text-muted w-10">Debt</span>
              <span className="text-xs text-broker-text-muted">{dt}×{fmt(dp)}</span>
              <button onClick={() => dispatch({ type: 'PAY_DEBT_TOKEN', corpSym: corp.sym })}
                disabled={corp.cash < dp}
                className="text-[10px] bg-green-800/40 disabled:opacity-20 text-green-300 px-2 py-0.5 rounded">Pay</button>
            </div>
          )
        }
        const label = lc.type === '1849' ? 'Bond' : 'Loan'
        return (
          <div className="px-3 py-2 border-b border-white/10 flex items-center gap-2">
            <span className="text-[10px] text-broker-text-muted w-10">Loan</span>
            <button onClick={() => dispatch({ type: 'TAKE_LOAN', corpSym: corp.sym })}
              className="text-[10px] bg-red-800/40 text-red-300 px-2 py-0.5 rounded">Take {label}</button>
            {corp.loans > 0 && (
              <>
                <button onClick={() => dispatch({ type: 'REPAY_LOAN', corpSym: corp.sym })}
                  className="text-[10px] bg-green-800/40 text-green-300 px-2 py-0.5 rounded">Repay</button>
                <button onClick={() => dispatch({ type: 'PAY_INTEREST', corpSym: corp.sym })}
                  className="text-[10px] bg-amber-800/40 text-amber-300 px-2 py-0.5 rounded">Interest</button>
              </>
            )}
          </div>
        )
      })()}

      {/* ═══ CORRECTIONS (tiny, bottom of card) ═══ */}
      {showActions && (corp.tokensPlaced > 0) && (
        <div className="px-3 py-1 flex gap-2">
          <button onClick={() => dispatch({ type: 'REMOVE_TOKEN', corpSym: corp.sym })}
            className="text-[9px] text-broker-text-muted/50 hover:text-red-300">undo token</button>
        </div>
      )}

      {/* ═══ TRAIN ACTION SHEET ═══ */}
      {showTrainSheet && (
        <ActionSheet title={`Buy train for ${corp.sym}`} onClose={() => setShowTrainSheet(false)}>
          {/* Depot trains + variants */}
          {(game.depot ? nextAvailableTrains(game.depot) : []).flatMap(t => {
            const remaining = game.depot ? remainingCount(game.depot, t.name) : '?'
            const trainDef = (game.title.trains || []).find(td => td.name === t.name)
            const variants = trainDef?.variants || []
            const discounts = trainDef?.discount || {}
            const tradeIns = Object.entries(discounts)
              .filter(([tradeName]) => corp.trains.some(ct => ct.name === tradeName))
              .map(([tradeName, amount]) => ({ tradeName, discountedPrice: t.price - amount }))
            return [
              <ActionButton key={t.name} label={`${t.name}-train from depot`}
                sublabel={`${fmt(t.price)} · ${remaining > 20 ? '∞' : remaining} left`}
                variant="buy" disabled={corp.cash < t.price}
                onClick={() => { dispatch({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price: t.price }); setShowTrainSheet(false) }} />,
              ...tradeIns.map(ti => (
                <ActionButton key={`${t.name}-trade-${ti.tradeName}`}
                  label={`${t.name}-train (trade in ${ti.tradeName})`}
                  sublabel={`${fmt(ti.discountedPrice)} · saves ${fmt(t.price - ti.discountedPrice)}`}
                  variant="buy" disabled={corp.cash < ti.discountedPrice}
                  onClick={() => {
                    dispatch({ type: 'DISCARD_TRAIN', corpSym: corp.sym, trainName: ti.tradeName })
                    dispatch({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price: ti.discountedPrice })
                    setShowTrainSheet(false)
                  }} />
              )),
              ...variants.map(v => (
                <ActionButton key={v.name} label={`${v.name}-train from depot`}
                  sublabel={`${fmt(v.price)} · variant of ${t.name}`}
                  variant="buy" disabled={corp.cash < v.price}
                  onClick={() => { dispatch({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price: v.price, displayName: v.name }); setShowTrainSheet(false) }} />
              ))
            ]
          })}
          {/* Upcoming info */}
          {game.depot && (() => {
            const trainDefs = game.title.trains || []
            const current = game.depot.upcoming[0]
            const seen = new Set(); if (current) seen.add(current.name)
            const upcoming = trainDefs.filter(t => !seen.has(t.name) && remainingCount(game.depot, t.name) > 0)
            if (upcoming.length === 0) return null
            return (
              <div className="flex gap-2 flex-wrap px-1 py-1 text-[10px] text-broker-text-muted">
                {upcoming.map(t => (
                  <span key={t.name} className="bg-broker-bg px-1.5 py-0.5 rounded">
                    <span className="font-bold">{t.name}</span> {fmt(t.price)} {(() => { const r = remainingCount(game.depot, t.name); return r > 20 ? '∞' : `×${r}` })()}
                    {t.rustsOn && <span className="text-red-400 ml-0.5">⚡{t.rustsOn}</span>}
                  </span>
                ))}
              </div>
            )
          })()}
          {/* Inter-corp trains */}
          {corps.filter(c => c.sym !== corp.sym && c.trains.length > 0).map(seller => (
            seller.trains.map((t, i) => {
              const key = `${seller.sym}-${t.name}`
              return (
                <ActionButton key={`${seller.sym}-${i}`}
                  label={`${t.name}-train from ${seller.sym}`}
                  sublabel="enter price"
                  onClick={() => {
                    setShowTrainSheet(false)
                    if (hasPhysicalKeyboard) {
                      const price = parseInt(window.prompt(`Price for ${t.name} from ${seller.sym}:`), 10)
                      if (price > 0) dispatch({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price, fromCorpSym: seller.sym })
                    } else if (numPad) {
                      numPad.openNumPad(`Price for ${t.name} from ${seller.sym}`, '', (price) => {
                        if (price > 0) dispatch({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price, fromCorpSym: seller.sym })
                      }, null, `train_${t.name}`)
                    }
                  }} />
              )
            })
          ))}
          {/* Discard existing trains */}
          {corp.trains.length > 0 && (
            <>
              <div className="text-[10px] text-broker-text-muted mt-2 mb-1">Discard</div>
              {corp.trains.map(t => (
                <ActionButton key={t.id} label={`Discard ${t.name}-train`} variant="danger"
                  onClick={() => { dispatch({ type: 'DISCARD_TRAIN', corpSym: corp.sym, trainName: t.name }); setShowTrainSheet(false) }} />
              ))}
            </>
          )}
        </ActionSheet>
      )}
    </div>
  )
}
