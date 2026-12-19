// ChartersTab — Corp charters, one at a time with swipe navigation.
// Always visible. Revenue/Train/Token actions only appear during OR + president.

import { useState, useRef, useEffect, useCallback } from 'react'
import { nextAvailableTrains, remainingCount } from '../../engine/depot.js'
import { corpPrice, parPrices } from '../../engine/stockMarket.js'
import { regularSharePercent } from '../../engine/corporation.js'
import CorpBadge from '../shared/CorpBadge.jsx'
import { IconExpand, IconCollapse } from '../shared/Icons.jsx'
import { useNumPad, usePhysicalKeyboard } from '../input/NumPadContext.jsx'
import { ipoPercent, marketPercent, ipoHasCerts, marketHasCerts } from '../../engine/certificate.js'

// Last revenue values for a corp from action log
// Recent unique revenue values (for quick-select buttons — deduped)
function recentRevenues(actionLog, corpSym, max = 3) {
  const seen = new Set()
  const values = []
  for (let i = (actionLog || []).length - 1; i >= 0; i--) {
    const a = actionLog[i].action
    if ((a.type === 'PAY_DIVIDEND' || a.type === 'WITHHOLD_DIVIDEND' || a.type === 'HALF_DIVIDEND') && a.corpSym === corpSym) {
      if (!seen.has(a.totalRevenue) && a.totalRevenue > 0) {
        seen.add(a.totalRevenue)
        values.push(a.totalRevenue)
      }
      if (values.length >= max) break
    }
  }
  return values
}

// Recent revenue history (for non-president display — includes duplicates)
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

export default function ChartersTab({ game, fmt, me, myPlayerId, corps, dispatch, isSR, isOR, corpIdx: externalCorpIdx, setCorpIdx: externalSetCorpIdx }) {
  // In OR: use turnQueue (corp operating order). Otherwise: all floated sorted by price.
  // turnQueue contains player IDs during SR, so only use it when it has corp syms.
  const corpSyms = new Set(corps.map(c => c.sym))
  const queueHasCorps = isOR && game.turnQueue?.length > 0 && game.turnQueue.some(sym => corpSyms.has(sym))
  const opOrder = queueHasCorps
    ? game.turnQueue.filter(sym => corpSyms.has(sym))
    : corps.filter(c => c.floated).sort((a, b) => (b.price || 0) - (a.price || 0)).map(c => c.sym)

  // Corp index: use external state if provided (persists across tab switches)
  const [internalCorpIdx, internalSetCorpIdx] = useState(0)
  const corpIdx = externalCorpIdx ?? internalCorpIdx
  const setCorpIdx = externalSetCorpIdx ?? internalSetCorpIdx
  const [touchStart, setTouchStart] = useState(null)

  if (!me || opOrder.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-broker-text-muted text-sm py-8">
        {!me ? 'Select a player to begin' : 'No floated corporations'}
      </div>
    )
  }

  const safeIdx = Math.min(corpIdx, opOrder.length - 1)
  const currentSym = opOrder[safeIdx]
  const corp = corps.find(c => c.sym === currentSym) || corps[0]
  if (!corp) return null

  const isMyPres = me.shares.some(s => s.corpSym === corp.sym && s.isPresident)

  // Swipe handling
  function onTouchStart(e) { setTouchStart(e.touches[0].clientX) }
  function onTouchEnd(e) {
    if (touchStart === null) return
    const diff = e.changedTouches[0].clientX - touchStart
    if (diff > 60 && safeIdx > 0) setCorpIdx(safeIdx - 1)
    else if (diff < -60 && safeIdx < opOrder.length - 1) setCorpIdx(safeIdx + 1)
    setTouchStart(null)
  }

  return (
    <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {/* Navigation: corp dots + arrows */}
      <div className="flex items-center justify-between mb-2">
        <button onClick={() => setCorpIdx(Math.max(0, safeIdx - 1))}
          disabled={safeIdx === 0}
          className="text-broker-text-muted disabled:opacity-20 px-2 py-1 text-lg">&lsaquo;</button>
        <div className="flex gap-1.5 items-center">
          {opOrder.map((sym, i) => {
            const c = corps.find(x => x.sym === sym)
            return (
              <button key={sym} onClick={() => setCorpIdx(i)}
                className={`w-5 h-5 rounded-full border-2 transition-all ${
                  i === safeIdx ? 'scale-110' : 'scale-90 opacity-60'
                }`}
                style={{
                  backgroundColor: c?.color || '#666',
                  borderColor: i === safeIdx ? '#fff' : 'transparent',
                }}
                title={sym}
              />
            )
          })}
        </div>
        <button onClick={() => setCorpIdx(Math.min(opOrder.length - 1, safeIdx + 1))}
          disabled={safeIdx >= opOrder.length - 1}
          className="text-broker-text-muted disabled:opacity-20 px-2 py-1 text-lg">&rsaquo;</button>
      </div>

      {/* Company chart — actions only during OR + president */}
      <CorpChart
        game={game} fmt={fmt} me={me} myPlayerId={myPlayerId} corps={corps} dispatch={dispatch}
        corp={corp} isMyPres={isMyPres} showActions={isOR && isMyPres}
      />
    </div>
  )
}

function CorpChart({ game, fmt, me, myPlayerId, corps, dispatch, corp, isMyPres, showActions }) {
  const shareSize = game.title.shares?.[1] ?? 10
  const [revInput, setRevInput] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [mergerStep, setMergerStep] = useState(null)
  const [trainBuyPrice, setTrainBuyPrice] = useState({})
  const revRef = useRef(null)
  const numPad = useNumPad()
  const { hasPhysicalKeyboard } = usePhysicalKeyboard()

  const rev = parseInt(revInput, 10) || 0
  const recent = recentRevenues(game.actionLog, corp.sym)
  const price = corp.price || corpPrice(game.stockMarket, corp.sym) || 0

  // Reset revenue input when corp changes
  useEffect(() => { setRevInput(''); setShowAdvanced(false); setMergerStep(null) }, [corp.sym])

  // Keyboard shortcuts
  useEffect(() => {
    if (!showActions || !hasPhysicalKeyboard) return
    function onKey(e) {
      // Allow P/W/H from the revenue input — it's the main workflow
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

  return (
    <div className="space-y-3">
      {/* ═══ IDENTITY HEADER ═══ */}
      <div className="rounded-xl overflow-hidden" style={{ backgroundColor: corp.color + '20', borderLeft: `4px solid ${corp.color}` }}>
        <div className="px-3 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CorpBadge sym={corp.sym} color={corp.color} textColor={corp.textColor}
              stripeColor={corp.stripeColor} stripeTextColor={corp.stripeTextColor} />
            <div>
              <div className="text-lg font-bold text-broker-cash">{fmt(corp.cash)}</div>
              <div className="text-xs text-broker-text-muted">{fmt(price)} share price</div>
            </div>
          </div>
          {/* Show "done" only after a dividend action this OR (not just any OR action) */}
          {(() => {
            const log = game.actionLog || []
            const lastOR = log.findLastIndex(e => (e.action.type === 'ROUND_BOUNDARY' || e.action.type === 'SET_ROUND') && (e.action.profile || e.action.roundType) === 'OR')
            return log.slice(Math.max(0, lastOR)).some(e => {
              const a = e.action
              return (a.type === 'PAY_DIVIDEND' || a.type === 'WITHHOLD_DIVIDEND' || a.type === 'HALF_DIVIDEND') && a.corpSym === corp.sym
            })
          })() && <span className="text-xs text-green-400 bg-green-900/40 px-2 py-0.5 rounded">done</span>}
        </div>

        {/* Stats strip */}
        <div className="flex border-t border-white/10 text-xs">
          <div className="flex-1 px-3 py-1.5 text-center">
            <span className="text-broker-text-muted">Trains </span>
            <span className="text-white font-medium">{corp.trains.length > 0 ? corp.trains.map(t => t.name).join(', ') : 'none'}</span>
          </div>
          <div className="flex-1 px-3 py-1.5 text-center border-l border-white/10">
            <span className="text-broker-text-muted">Tokens </span>
            <span className="text-white font-medium">{corp.tokensPlaced}/{corp.tokens.length}</span>
          </div>
          <div className="flex-1 px-3 py-1.5 text-center border-l border-white/10">
            <span className="text-broker-text-muted">IPO </span>
            <span className="text-white font-medium">{ipoPercent(corp)}%</span>
            {marketPercent(corp) > 0 && <span className="text-amber-400 ml-1">Pool {marketPercent(corp)}%</span>}
          </div>
        </div>
      </div>

      {/* ═══ REVENUE + DIVIDEND (OR + president) ═══ */}
      {showActions ? (
        <div className="space-y-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              {hasPhysicalKeyboard ? (
                <input ref={revRef} type="number" value={revInput} onChange={e => setRevInput(e.target.value)}
                  placeholder="Revenue" className="w-28 bg-broker-bg border border-broker-border rounded-lg px-3 py-2.5 text-white text-center text-lg min-h-[48px]" />
              ) : (
                <button onClick={openRevNumPad}
                  className="w-28 bg-broker-bg border border-broker-border rounded-lg px-3 py-2.5 text-white text-center text-lg min-h-[48px]">
                  {revInput || '0'}
                </button>
              )}
              {recent.map(v => (
                <button key={v} onClick={() => setRevInput(String(v))}
                  className="text-sm bg-blue-900 text-blue-300 px-3 py-2.5 rounded-lg min-h-[48px]">{fmt(v)}</button>
              ))}
              <button onClick={() => dispatch({ type: 'WITHHOLD_DIVIDEND', corpSym: corp.sym, totalRevenue: 0 })}
                className="text-sm bg-red-800 text-white px-3 py-2.5 rounded-lg min-h-[48px]">{fmt(0)}</button>
            </div>
            {rev > 0 && (
              <div className="flex gap-2 mt-2">
                <button onClick={() => { dispatch({ type: 'PAY_DIVIDEND', corpSym: corp.sym, totalRevenue: rev }); setRevInput('') }}
                  className="bg-broker-green text-white px-4 py-3 rounded-lg font-medium flex-1 min-h-[48px] text-base">
                  Pay {fmt(rev)}
                </button>
                <button onClick={() => { dispatch({ type: 'WITHHOLD_DIVIDEND', corpSym: corp.sym, totalRevenue: rev }); setRevInput('') }}
                  className="bg-red-700 text-white px-4 py-3 rounded-lg font-medium flex-1 min-h-[48px]">
                  Withhold
                </button>
                {game.title.halfPay && (
                  <button onClick={() => { dispatch({ type: 'HALF_DIVIDEND', corpSym: corp.sym, totalRevenue: rev }); setRevInput('') }}
                    className="bg-amber-700 text-white px-3 py-3 rounded-lg font-medium min-h-[48px]">Half</button>
                )}
              </div>
            )}
            {hasPhysicalKeyboard && rev > 0 && (
              <div className="text-[10px] text-broker-text-muted mt-1">P=Pay W=Withhold{game.title.halfPay ? ' H=Half' : ''}</div>
            )}
          </div>

          {/* ═══ BUY TRAIN ═══ */}
          <div>
            <div className="text-xs text-broker-text-muted mb-1">Buy Train</div>
            {/* Buy button for current depot train */}
            <div className="flex gap-2 flex-wrap">
              {(game.depot ? nextAvailableTrains(game.depot) : []).map(t => {
                const remaining = game.depot ? remainingCount(game.depot, t.name) : '?'
                return (
                  <button key={t.name}
                    onClick={() => dispatch({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price: t.price })}
                    disabled={corp.cash < t.price}
                    className="text-sm bg-blue-800 hover:bg-blue-700 disabled:opacity-30 text-white px-3 py-2 rounded-lg min-h-[44px]">
                    <span className="font-bold">{t.name}</span> {fmt(t.price)}
                    <span className="text-blue-300 text-xs ml-1">({remaining})</span>
                  </button>
                )
              })}
            </div>
            {/* Depot overview: current + upcoming types */}
            {game.depot && (() => {
              const trainDefs = game.title.trains || []
              const current = game.depot.upcoming[0]
              const seen = new Set()
              if (current) seen.add(current.name)
              const upcoming = trainDefs.filter(t => !seen.has(t.name) && remainingCount(game.depot, t.name) > 0)
              if (upcoming.length === 0) return null
              return (
                <div className="flex gap-2 flex-wrap mt-1.5 text-[11px] text-broker-text-muted">
                  {upcoming.map(t => {
                    const rem = remainingCount(game.depot, t.name)
                    return (
                      <span key={t.name} className="bg-broker-bg px-1.5 py-0.5 rounded">
                        <span className="text-white font-bold">{t.name}</span> {fmt(t.price)} ×{rem}
                        {t.rustsOn && <span className="text-red-400 ml-0.5">⚡{t.rustsOn}</span>}
                      </span>
                    )
                  })}
                </div>
              )
            })()}
            {/* Inter-corp train purchase */}
            {corps.filter(c => c.sym !== corp.sym && c.trains.length > 0).map(seller => (
              <div key={seller.sym} className="mt-1.5">
                <div className="text-[10px] text-broker-text-muted mb-0.5">
                  From <CorpBadge sym={seller.sym} color={seller.color} textColor={seller.textColor} />
                </div>
                <div className="flex gap-1 flex-wrap">
                  {seller.trains.map((t, i) => {
                    const key = `${seller.sym}-${t.name}`
                    const bp = trainBuyPrice[key]
                    return (
                      <span key={i} className="inline-flex items-center gap-1">
                        {hasPhysicalKeyboard ? (
                          <input type="number" placeholder="price"
                            className="w-16 bg-broker-bg border border-broker-border rounded px-1 py-1 text-white text-center text-xs"
                            onChange={e => setTrainBuyPrice(prev => ({ ...prev, [key]: parseInt(e.target.value) || 0 }))}
                            onKeyDown={e => { if (e.key === 'Enter') { const pr = trainBuyPrice[key]; if (pr > 0) dispatch({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price: pr, fromCorpSym: seller.sym }) }}} />
                        ) : (
                          <button onClick={() => openTrainPriceNumPad(seller.sym, t.name)}
                            className="text-xs bg-broker-bg border border-broker-border text-broker-text-muted px-2 py-1 rounded min-h-[36px]">
                            {t.name} {bp ? fmt(bp) : '?'}
                          </button>
                        )}
                        {bp > 0 && (
                          <button onClick={() => dispatch({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price: bp, fromCorpSym: seller.sym })}
                            disabled={corp.cash < bp}
                            className="text-xs bg-blue-800 disabled:opacity-30 text-white px-2 py-1 rounded min-h-[36px]">{t.name} {fmt(bp)}</button>
                        )}
                      </span>
                    )
                  })}
                </div>
              </div>
            ))}
            {/* Grant train */}
            <div className="flex gap-1 items-center mt-1">
              {hasPhysicalKeyboard ? (
                <input type="text" value="" onChange={() => {}} placeholder="+train"
                  className="w-20 bg-broker-bg border border-broker-border rounded px-2 py-1 text-white text-center text-xs"
                  onKeyDown={e => { if (e.key === 'Enter' && e.target.value.trim()) { dispatch({ type: 'ADD_TRAIN_MANUAL', corpSym: corp.sym, trainName: e.target.value.trim() }); e.target.value = '' }}} />
              ) : (
                <button onClick={() => { const name = window.prompt('Train name:'); if (name) dispatch({ type: 'ADD_TRAIN_MANUAL', corpSym: corp.sym, trainName: name.trim() }) }}
                  className="text-xs bg-broker-bg border border-broker-border text-broker-text-muted px-2 py-1 rounded min-h-[36px]">+Grant</button>
              )}
            </div>
          </div>

          {/* ═══ PLACE TOKEN ═══ */}
          {corp.tokensPlaced < corp.tokens.length && (
            <div>
              <div className="text-xs text-broker-text-muted mb-1">Place Token</div>
              <div className="flex gap-2 flex-wrap">
                <button onClick={() => dispatch({ type: 'PLACE_TOKEN', corpSym: corp.sym, price: corp.tokens[corp.tokensPlaced] || 0 })}
                  className="text-sm bg-broker-green text-white px-3 py-2 rounded-lg min-h-[44px]">
                  Place {fmt(corp.tokens[corp.tokensPlaced] || 0)}
                </button>
                {(game.title.terrainCosts || []).map(tc => (
                  <button key={tc} onClick={() => dispatch({ type: 'ADJUST_CASH', entityId: corp.sym, entityType: 'corporation', amount: -tc })}
                    className="text-sm bg-amber-800 text-amber-200 px-3 py-2 rounded-lg min-h-[44px]">Terrain {fmt(tc)}</button>
                ))}
              </div>
            </div>
          )}
          {corp.tokensPlaced > 0 && (
            <button onClick={() => dispatch({ type: 'REMOVE_TOKEN', corpSym: corp.sym })}
              className="text-xs text-broker-text-muted hover:text-red-300">Undo Token</button>
          )}

          {/* ═══ SELL PRIVATE TO CORP ═══ */}
          {(game.companies || []).some(c => c.ownerId === myPlayerId && c.ownerType === 'player' && !c.closed) && (
            <div>
              <div className="text-xs text-broker-text-muted mb-1">Sell Private</div>
              <div className="flex gap-2 flex-wrap">
                {(game.companies || []).filter(c => c.ownerId === myPlayerId && c.ownerType === 'player' && !c.closed).map(company => (
                  <button key={company.sym} onClick={() => {
                    if (hasPhysicalKeyboard) dispatch({ type: 'SELL_PRIVATE', companySym: company.sym, fromPlayerId: myPlayerId, toCorpSym: corp.sym, price: company.value })
                    else openPrivatePriceNumPad(company.sym, company.value)
                  }}
                    className="text-sm bg-broker-green text-white px-3 py-2 rounded-lg min-h-[44px]">{company.sym} {fmt(company.value)}</button>
                ))}
              </div>
            </div>
          )}

          {/* ═══ ISSUE / REDEEM ═══ */}
          {(game.title.capitalization === 'incremental' || game.title.issueRedeemRule) && (ipoHasCerts(corp) || marketHasCerts(corp)) && (() => {
            const rule = game.title.issueRedeemRule || 'standard'
            const curPrice = price
            const pos = game.stockMarket.corpPositions[corp.sym]
            const leftPrice = pos && pos.col > 0 ? (game.stockMarket.grid[pos.row]?.[pos.col - 1]?.price || curPrice) : curPrice
            const rightPrice = pos ? (game.stockMarket.grid[pos.row]?.[pos.col + 1]?.price || curPrice) : curPrice
            const ip = rule === '1846' ? leftPrice : curPrice
            const rp = rule === '1846' ? rightPrice : curPrice
            const maxIssue = Math.floor(ipoPercent(corp) / shareSize)
            const maxRedeem = rp > 0 ? Math.min(Math.floor(marketPercent(corp) / shareSize), Math.floor(corp.cash / rp)) : 0
            if (maxIssue === 0 && maxRedeem === 0) return null
            return (
              <div>
                <div className="text-xs text-broker-text-muted mb-1">Issue / Redeem</div>
                <div className="flex gap-2 flex-wrap">
                  {Array.from({ length: maxIssue }, (_, i) => i + 1).map(n => (
                    <button key={`i${n}`} onClick={() => dispatch({ type: 'ISSUE_SHARES', corpSym: corp.sym, count: n })}
                      className="text-xs bg-blue-800 text-white px-2 py-1.5 rounded min-h-[36px]">Issue {n} +{fmt(ip * n)}</button>
                  ))}
                  {Array.from({ length: maxRedeem }, (_, i) => i + 1).map(n => (
                    <button key={`r${n}`} onClick={() => dispatch({ type: 'REDEEM_SHARES', corpSym: corp.sym, count: n })}
                      className="text-xs bg-broker-green text-white px-2 py-1.5 rounded min-h-[36px]">Redeem {n} -{fmt(rp * n)}</button>
                  ))}
                </div>
              </div>
            )
          })()}

          {/* ═══ ADVANCED ═══ */}
          <div>
            <button onClick={() => setShowAdvanced(v => !v)}
              className="flex items-center gap-1 text-xs text-broker-text-muted hover:text-white py-1">
              {showAdvanced ? <IconCollapse /> : <IconExpand />} Advanced
            </button>
            {showAdvanced && (
              <div className="space-y-3 mt-1">
                {/* Corp loans */}
                {game.title.loans && game.title.loans.type !== '1880_player' && (() => {
                  const lc = game.title.loans
                  if (lc.type === '18rg_debt') {
                    const dt = corp.debtTokens || 0
                    if (dt <= 0) return null
                    const dp = game.debtMarketPrice || lc.debtStartPrice || 50
                    return (
                      <div>
                        <div className="text-xs text-broker-text-muted mb-1">Debt: {dt} tokens @ {fmt(dp)}</div>
                        <button onClick={() => dispatch({ type: 'PAY_DEBT_TOKEN', corpSym: corp.sym })}
                          disabled={corp.cash < dp}
                          className="text-xs bg-broker-green disabled:opacity-30 text-white px-3 py-2 rounded-lg min-h-[36px]">Pay Token ({fmt(dp)})</button>
                      </div>
                    )
                  }
                  const label = lc.type === '1849' ? 'Bond' : 'Loan'
                  return (
                    <div className="flex gap-2">
                      <button onClick={() => dispatch({ type: 'TAKE_LOAN', corpSym: corp.sym })}
                        className="text-xs bg-red-800 text-white px-3 py-2 rounded-lg flex-1 min-h-[36px]">Take {label}</button>
                      {corp.loans > 0 && (
                        <>
                          <button onClick={() => dispatch({ type: 'REPAY_LOAN', corpSym: corp.sym })}
                            className="text-xs bg-broker-green text-white px-3 py-2 rounded-lg flex-1 min-h-[36px]">Repay</button>
                          <button onClick={() => dispatch({ type: 'PAY_INTEREST', corpSym: corp.sym })}
                            className="text-xs bg-amber-800 text-white px-3 py-2 rounded-lg flex-1 min-h-[36px]">Interest</button>
                        </>
                      )}
                    </div>
                  )
                })()}

                {/* Corp share trading */}
                {game.title.corpCanBuyShares && (
                  <div>
                    <div className="text-xs text-broker-text-muted mb-1">Corp Shares</div>
                    <div className="flex gap-1 flex-wrap">
                      {game.corporations.filter(c => c.sym !== corp.sym && c.ipoed).map(target => {
                        const tp = corpPrice(game.stockMarket, target.sym) || 0
                        return (
                          <span key={target.sym} className="inline-flex gap-1">
                            {ipoHasCerts(target) && (
                              <button onClick={() => dispatch({ type: 'CORP_BUY_SHARE', buyerCorpSym: corp.sym, targetCorpSym: target.sym, source: 'ipo', percent: shareSize })}
                                disabled={corp.cash < tp}
                                className="text-xs bg-broker-green disabled:opacity-30 text-white px-2 py-1 rounded min-h-[36px]">
                                <CorpBadge sym={target.sym} color={target.color} textColor={target.textColor} /> IPO
                              </button>
                            )}
                            {marketHasCerts(target) && (
                              <button onClick={() => dispatch({ type: 'CORP_BUY_SHARE', buyerCorpSym: corp.sym, targetCorpSym: target.sym, source: 'market', percent: shareSize })}
                                disabled={corp.cash < tp}
                                className="text-xs bg-blue-800 disabled:opacity-30 text-white px-2 py-1 rounded min-h-[36px]">
                                <CorpBadge sym={target.sym} color={target.color} textColor={target.textColor} /> Mkt
                              </button>
                            )}
                          </span>
                        )
                      })}
                    </div>
                    {(corp.sharesHeld || []).length > 0 && (
                      <div className="mt-1 flex gap-1 flex-wrap">
                        {[...new Set((corp.sharesHeld || []).map(s => s.corpSym))].map(sym => {
                          const pct = (corp.sharesHeld || []).filter(s => s.corpSym === sym).reduce((s, x) => s + x.percent, 0)
                          const target = game.corporations.find(c => c.sym === sym)
                          return (
                            <button key={sym} onClick={() => dispatch({ type: 'CORP_SELL_SHARES', sellerCorpSym: corp.sym, targetCorpSym: sym, percent: shareSize })}
                              className="text-xs bg-red-800 text-white px-2 py-1 rounded min-h-[36px]">
                              <CorpBadge sym={target?.sym || sym} color={target?.color || '#666'} textColor={target?.textColor || '#fff'} /> {pct}%
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Mergers */}
                {game.title.merger && (() => {
                  const mergerTypes = Array.isArray(game.title.merger) ? game.title.merger : [game.title.merger]
                  return (
                    <div>
                      <div className="text-xs text-broker-text-muted mb-1">Merge / Acquire</div>
                      {mergerStep ? (
                        <div className="bg-broker-bg rounded-lg p-2">
                          <div className="text-xs text-broker-text-muted mb-1">{mergerStep.type} target:</div>
                          <div className="flex gap-2 flex-wrap">
                            {corps.filter(c => c.sym !== corp.sym && c.floated).map(target => (
                              <button key={target.sym}
                                onClick={() => { dispatch({ type: 'MERGE_CORPS', acquirerCorpSym: corp.sym, targetCorpSym: target.sym, mergerType: mergerStep.type, topCorpSym: corp.sym, bottomCorpSym: target.sym, survivorSym: corp.sym, nonsurvivorSym: target.sym }); setMergerStep(null) }}
                                className="text-xs bg-broker-green text-white px-2 py-1.5 rounded min-h-[36px]">
                                <CorpBadge sym={target.sym} color={target.color} textColor={target.textColor} />
                              </button>
                            ))}
                          </div>
                          <button onClick={() => setMergerStep(null)} className="text-xs text-broker-text-muted mt-1">Cancel</button>
                        </div>
                      ) : (
                        <div className="flex gap-1 flex-wrap">
                          {mergerTypes.map(mt => {
                            const typeName = typeof mt === 'string' ? mt : mt.type || 'merge'
                            return (
                              <button key={typeName} onClick={() => setMergerStep({ type: typeName })}
                                className="text-xs bg-broker-green text-white px-3 py-2 rounded-lg min-h-[36px]">{typeName}</button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })()}

                {/* Executive cars */}
                {game.title.executiveCars && (
                  <button onClick={() => dispatch({ type: 'BUY_EXECUTIVE_CAR', corpSym: corp.sym })}
                    className="text-xs bg-amber-800 text-amber-200 px-3 py-2 rounded-lg min-h-[36px]">Buy Executive Car</button>
                )}

                {/* Train export */}
                {game.title.trainExport && (
                  <button onClick={() => dispatch({ type: 'EXPORT_TRAIN' })}
                    className="text-xs bg-amber-800 text-amber-200 px-3 py-2 rounded-lg min-h-[36px]">Export Train</button>
                )}

                {/* Discard train */}
                {corp.trains.length > 0 && (
                  <div className="flex gap-1 flex-wrap">
                    {corp.trains.map(t => (
                      <button key={t.id} onClick={() => dispatch({ type: 'DISCARD_TRAIN', corpSym: corp.sym, trainName: t.name })}
                        className="text-xs bg-red-900/40 hover:bg-red-900 text-red-300 px-2 py-1 rounded min-h-[36px]">Discard {t.name}</button>
                    ))}
                  </div>
                )}

                {/* Corp par */}
                {game.title.corpCanBuyShares && game.corporations.some(c => !c.ipoed && c.sym !== corp.sym) && (
                  <div>
                    <div className="text-xs text-broker-text-muted mb-1">Start Corp</div>
                    <div className="flex gap-1 flex-wrap">
                      {game.corporations.filter(c => !c.ipoed && c.sym !== corp.sym).map(target => (
                        <button key={target.sym}
                          onClick={() => {
                            const pars = parPrices(game.stockMarket)
                            const presPercent = game.title.shares?.[0] ?? 20
                            const affordable = pars.filter(p => corp.cash >= p.price * (presPercent / shareSize))
                            if (affordable.length > 0) {
                              const par = affordable[affordable.length - 1]
                              dispatch({ type: 'CORP_PAR', buyerCorpSym: corp.sym, targetCorpSym: target.sym, parPrice: par.price, row: par.row, col: par.col })
                            }
                          }}
                          className="text-xs bg-broker-green text-white px-2 py-1.5 rounded min-h-[36px]">
                          <CorpBadge sym={target.sym} color={target.color} textColor={target.textColor} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Non-president: show useful corp info */
        <NonPresidentView game={game} fmt={fmt} corp={corp} corps={corps} />
      )}
    </div>
  )
}

function NonPresidentView({ game, fmt, corp, corps }) {
  const pres = game.players.find(p => p.shares.some(s => s.corpSym === corp.sym && s.isPresident))
  const trainLimit = game.phases?.[game.phaseIndex || 0]?.trainLimit ?? game.title.phases?.[0]?.trainLimit ?? 4
  const history = revenueHistory(game.actionLog, corp.sym, 5)
  const shareSize = game.title.shares?.[1] ?? 10

  // Shareholders
  const holders = game.players
    .map(p => ({ name: p.name, pct: p.shares.filter(s => s.corpSym === corp.sym).reduce((s, x) => s + x.percent, 0), isPres: p.shares.some(s => s.corpSym === corp.sym && s.isPresident) }))
    .filter(h => h.pct > 0)
    .sort((a, b) => b.pct - a.pct)

  return (
    <div className="space-y-3 text-sm">
      {/* President + treasury */}
      <div className="bg-broker-surface rounded-lg p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-xs text-broker-text-muted">President </span>
            <span className="text-white font-medium">{pres?.name || '?'}</span>
            {pres && <span className="text-xs text-broker-text-muted ml-2">{fmt(pres.cash)} cash</span>}
          </div>
          <div className="text-right">
            <span className="text-xs text-broker-text-muted">Treasury </span>
            <span className="text-broker-cash font-bold">{fmt(corp.cash)}</span>
          </div>
        </div>

        {/* Trains */}
        <div className="flex items-center justify-between">
          <div>
            <span className="text-xs text-broker-text-muted">Trains </span>
            <span className="text-white">{corp.trains.length > 0 ? corp.trains.map(t => t.name).join(', ') : 'none'}</span>
            <span className="text-xs text-broker-text-muted ml-1">({corp.trains.length}/{trainLimit})</span>
          </div>
          <div>
            <span className="text-xs text-broker-text-muted">Tokens </span>
            <span className="text-white">{corp.tokensPlaced}/{corp.tokens.length}</span>
          </div>
        </div>
      </div>

      {/* Shareholders */}
      {holders.length > 0 && (
        <div>
          <div className="text-xs text-broker-text-muted mb-1">Shareholders</div>
          <div className="flex gap-2 flex-wrap">
            {holders.map(h => (
              <span key={h.name} className="text-xs bg-broker-surface px-2 py-1 rounded">
                <span className={h.isPres ? 'text-broker-gold' : 'text-white'}>{h.name}</span>
                <span className="text-broker-text-muted ml-1">{h.pct}%</span>
              </span>
            ))}
            {ipoPercent(corp) > 0 && <span className="text-xs text-broker-text-muted">IPO {ipoPercent(corp)}%</span>}
            {marketPercent(corp) > 0 && <span className="text-xs text-amber-400">Pool {marketPercent(corp)}%</span>}
          </div>
        </div>
      )}

      {/* Revenue history */}
      {history.length > 0 && (
        <div>
          <div className="text-xs text-broker-text-muted mb-1">Recent Revenue</div>
          <div className="flex gap-2">
            {history.map((h, i) => (
              <span key={i} className={`text-xs bg-broker-surface px-2 py-1 rounded ${h.type === 'W' ? 'text-red-400' : 'text-broker-cash'}`}>
                {fmt(h.revenue)}{h.type !== 'P' ? ` (${h.type})` : ''}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
