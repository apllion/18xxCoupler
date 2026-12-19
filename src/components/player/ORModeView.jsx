// ORModeView — Operating Round mode for the Player view.
// Corp-by-corp navigation with step guide, revenue/dividend/train/token actions.
// All actions have keyboard shortcuts.

import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { nextAvailableTrains } from '../../engine/depot.js'
import { corpPrice, parPrices } from '../../engine/stockMarket.js'
import { ipoPercent, marketPercent, ipoHasCerts, marketHasCerts } from '../../engine/certificate.js'
import CorpBadge from '../shared/CorpBadge.jsx'
import { IconExpand, IconCollapse } from '../shared/Icons.jsx'
import { useNumPad, usePhysicalKeyboard } from '../input/NumPadContext.jsx'
import PlayerTurnBar from './PlayerTurnBar.jsx'
import ORStepGuide from './ORStepGuide.jsx'
import KeyboardHints from './KeyboardHints.jsx'
import { usePlayerKeyboard } from '../../hooks/usePlayerKeyboard.js'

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

export default function ORModeView({ game, fmt, me, myPlayerId, corps, dispatch, onToggleBrowse }) {
  const { hasPhysicalKeyboard } = usePhysicalKeyboard()
  const numPad = useNumPad()

  // Operating order
  const opOrder = useMemo(() => {
    if (game.turnQueue?.length > 0) {
      return game.turnQueue.filter(sym => corps.some(c => c.sym === sym))
    }
    return corps.filter(c => c.floated).sort((a, b) => (b.price || 0) - (a.price || 0)).map(c => c.sym)
  }, [game.turnQueue, corps])

  const [corpIdx, setCorpIdx] = useState(() => {
    // Start at the current turn index if available
    const ti = game.turnIndex || 0
    return Math.min(ti, Math.max(opOrder.length - 1, 0))
  })
  const [step, setStep] = useState(game.orStep || 0)
  const [revInput, setRevInput] = useState('')
  const [touchStart, setTouchStart] = useState(null)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [trainBuyPrice, setTrainBuyPrice] = useState({})
  const [mergerStep, setMergerStep] = useState(null)
  const revRef = useRef(null)
  const shareSize = game.title.shares?.[1] ?? 10

  const safeIdx = Math.min(corpIdx, Math.max(opOrder.length - 1, 0))
  const currentSym = opOrder[safeIdx]
  const corp = corps.find(c => c.sym === currentSym)
  const isMyPres = corp && me?.shares?.some(s => s.corpSym === corp.sym && s.isPresident)
  const rev = parseInt(revInput, 10) || 0
  const recent = corp ? recentRevenues(game.actionLog, corp.sym) : []
  const price = corp ? (corp.price || corpPrice(game.stockMarket, corp.sym) || 0) : 0

  // Reset state on corp change
  useEffect(() => { setRevInput(''); setStep(game.orStep || 0); setShowAdvanced(false); setMergerStep(null); setTrainBuyPrice({}) }, [currentSym])

  // ── Keyboard callbacks ──
  const pay = useCallback(() => {
    if (!corp || rev <= 0) return
    dispatch({ type: 'PAY_DIVIDEND', corpSym: corp.sym, totalRevenue: rev })
    setRevInput('')
  }, [corp, rev, dispatch])

  const withhold = useCallback(() => {
    if (!corp) return
    dispatch({ type: 'WITHHOLD_DIVIDEND', corpSym: corp.sym, totalRevenue: rev })
    setRevInput('')
  }, [corp, rev, dispatch])

  const half = useCallback(() => {
    if (!corp || rev <= 0 || !game.title.halfPay) return
    dispatch({ type: 'HALF_DIVIDEND', corpSym: corp.sym, totalRevenue: rev })
    setRevInput('')
  }, [corp, rev, dispatch, game.title.halfPay])

  const nextCorp = useCallback(() => {
    setCorpIdx(i => Math.min(opOrder.length - 1, i + 1))
  }, [opOrder.length])

  const prevCorp = useCallback(() => {
    setCorpIdx(i => Math.max(0, i - 1))
  }, [])

  const focusRevenue = useCallback(() => {
    if (hasPhysicalKeyboard && revRef.current) {
      revRef.current.focus()
    } else if (numPad && corp) {
      numPad.openNumPad('Revenue for ' + corp.sym, revInput, (val) => setRevInput(String(val)), null, `revenue_${corp.sym}`)
    }
  }, [hasPhysicalKeyboard, numPad, corp, revInput])

  const train = useCallback(() => {
    // Buy first available depot train
    if (!corp) return
    const available = game.depot ? nextAvailableTrains(game.depot) : []
    if (available.length > 0 && corp.cash >= available[0].price) {
      dispatch({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: available[0].name, price: available[0].price })
    }
  }, [corp, game.depot, dispatch])

  const token = useCallback(() => {
    if (!corp || corp.tokensPlaced >= corp.tokens.length) return
    dispatch({ type: 'PLACE_TOKEN', corpSym: corp.sym, price: corp.tokens[corp.tokensPlaced] || 0 })
  }, [corp, dispatch])

  const cancelAction = useCallback(() => {
    if (revInput) setRevInput('')
  }, [revInput])

  const confirmAction = useCallback(() => {
    if (rev > 0) pay()
    else setStep(s => Math.min(4, s + 1))
  }, [rev, pay])

  usePlayerKeyboard({
    mode: 'or',
    game, dispatch, myPlayerId,
    or: { pay, withhold, half, nextCorp, prevCorp, focusRevenue, train, token, setStep, confirmAction, cancelAction },
    nav: { toggleBrowse: onToggleBrowse },
  })

  // Swipe handling
  function onTouchStart(e) { setTouchStart(e.touches[0].clientX) }
  function onTouchEnd(e) {
    if (touchStart === null) return
    const diff = e.changedTouches[0].clientX - touchStart
    if (diff > 60 && safeIdx > 0) setCorpIdx(safeIdx - 1)
    else if (diff < -60 && safeIdx < opOrder.length - 1) setCorpIdx(safeIdx + 1)
    setTouchStart(null)
  }

  if (!me || opOrder.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-broker-text-muted text-sm py-8">
        {!me ? 'Select a player to begin' : 'No floated corporations'}
      </div>
    )
  }

  if (!corp) return null

  const depotTrains = game.depot ? nextAvailableTrains(game.depot) : []

  return (
    <div className="space-y-2" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <PlayerTurnBar game={game} mode="or" corps={corps} />
      <ORStepGuide currentStep={step} onSetStep={setStep} />

      {/* ═══ CORP HEADER ═══ */}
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
          {/* Done indicator */}
          {(() => {
            const log = game.actionLog || []
            const lastOR = log.findLastIndex(e => (e.action.type === 'ROUND_BOUNDARY' || e.action.type === 'SET_ROUND') && (e.action.profile || e.action.roundType) === 'OR')
            return log.slice(Math.max(0, lastOR)).some(e => {
              const a = e.action
              return (a.type === 'PAY_DIVIDEND' || a.type === 'WITHHOLD_DIVIDEND' || a.type === 'HALF_DIVIDEND') && a.corpSym === corp.sym
            })
          })() && <span className="text-xs text-green-400 bg-green-900/40 px-2 py-0.5 rounded">done</span>}
        </div>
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

      {/* ═══ STEP-SPECIFIC CONTENT ═══ */}
      {isMyPres ? (
        <div className="space-y-3">
          {/* Revenue + Dividend (steps 2-3) */}
          {(step >= 2) && (
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                {hasPhysicalKeyboard ? (
                  <input ref={revRef} type="number" value={revInput} onChange={e => setRevInput(e.target.value)}
                    placeholder="Revenue"
                    onKeyDown={e => {
                      if (e.key === 'Enter' && rev > 0) { pay(); e.preventDefault() }
                    }}
                    className="w-28 bg-broker-bg border border-broker-border rounded-lg px-3 py-2.5 text-white text-center text-lg min-h-[48px]" />
                ) : (
                  <button onClick={focusRevenue}
                    className="w-28 bg-broker-bg border border-broker-border rounded-lg px-3 py-2.5 text-white text-center text-lg min-h-[48px]">
                    {revInput || '0'}
                  </button>
                )}
                {recent.map(v => (
                  <button key={v} onClick={() => setRevInput(String(v))}
                    className="text-sm bg-blue-900 text-blue-300 px-3 py-2.5 rounded-lg min-h-[48px]">{fmt(v)}</button>
                ))}
                <button onClick={() => { dispatch({ type: 'WITHHOLD_DIVIDEND', corpSym: corp.sym, totalRevenue: 0 }); setRevInput('') }}
                  className="text-sm bg-red-800 text-white px-3 py-2.5 rounded-lg min-h-[48px]">{fmt(0)}</button>
              </div>
              {rev > 0 && (
                <div className="flex gap-2 mt-2">
                  <button onClick={pay}
                    className="bg-broker-green text-white px-4 py-3 rounded-lg font-medium flex-1 min-h-[48px] text-base">
                    Pay {fmt(rev)}
                  </button>
                  <button onClick={withhold}
                    className="bg-red-700 text-white px-4 py-3 rounded-lg font-medium flex-1 min-h-[48px]">
                    Withhold
                  </button>
                  {game.title.halfPay && (
                    <button onClick={half}
                      className="bg-amber-700 text-white px-3 py-3 rounded-lg font-medium min-h-[48px]">Half</button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Trains (step 4) */}
          {step >= 4 && (
            <div>
              <div className="text-xs text-broker-text-muted mb-1">Buy Train</div>
              <div className="flex gap-2 flex-wrap">
                {depotTrains.map(t => (
                  <button key={t.name}
                    onClick={() => dispatch({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price: t.price })}
                    disabled={corp.cash < t.price}
                    className="text-sm bg-blue-800 hover:bg-blue-700 disabled:opacity-30 text-white px-3 py-2 rounded-lg min-h-[44px]">
                    {t.name} {fmt(t.price)}
                  </button>
                ))}
              </div>
              {/* Inter-corp trains */}
              {corps.filter(c => c.sym !== corp.sym && c.trains.length > 0).map(seller => (
                <div key={seller.sym} className="mt-1.5">
                  <div className="text-[10px] text-broker-text-muted mb-0.5">
                    From <CorpBadge sym={seller.sym} color={seller.color} textColor={seller.textColor} />
                  </div>
                  <div className="flex gap-1 flex-wrap">
                    {seller.trains.map((t, i) => (
                      <button key={i} onClick={() => {
                        if (numPad) {
                          numPad.openNumPad(`Price for ${t.name} from ${seller.sym}`, '', (price) => {
                            if (price > 0) dispatch({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price, fromCorpSym: seller.sym })
                          }, null, `train_${t.name}`)
                        }
                      }}
                        className="text-xs bg-broker-bg border border-broker-border text-broker-text-muted px-2 py-1 rounded min-h-[36px]">
                        {t.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Token (step 1) */}
          {step >= 1 && corp.tokensPlaced < corp.tokens.length && (
            <div>
              <div className="text-xs text-broker-text-muted mb-1">Place Token</div>
              <div className="flex gap-2 flex-wrap">
                <button onClick={token}
                  className="text-sm bg-broker-green text-white px-3 py-2 rounded-lg min-h-[44px]">
                  Place {fmt(corp.tokens[corp.tokensPlaced] || 0)}
                </button>
                {(game.title.terrainCosts || []).map(tc => (
                  <button key={tc} onClick={() => dispatch(
                    game.title.terrainCostRecipient
                      ? { type: 'PAY_TERRAIN', corpSym: corp.sym, amount: tc }
                      : { type: 'ADJUST_CASH', entityId: corp.sym, entityType: 'corporation', amount: -tc }
                  )}
                    className="text-sm bg-amber-800 text-amber-200 px-3 py-2 rounded-lg min-h-[44px]">
                    Terrain {fmt(tc)}{game.title.terrainCostRecipient ? ` → ${game.title.terrainCostRecipient}` : ''}
                  </button>
                ))}
              </div>
            </div>
          )}
          {corp.tokensPlaced > 0 && (
            <button onClick={() => dispatch({ type: 'REMOVE_TOKEN', corpSym: corp.sym })}
              className="text-xs text-broker-text-muted hover:text-red-300">Undo Token</button>
          )}

          {/* Sell Private to Corp */}
          {(game.companies || []).some(c => c.ownerId === myPlayerId && c.ownerType === 'player' && !c.closed) && (
            <div>
              <div className="text-xs text-broker-text-muted mb-1">Sell Private</div>
              <div className="flex gap-2 flex-wrap">
                {(game.companies || []).filter(c => c.ownerId === myPlayerId && c.ownerType === 'player' && !c.closed).map(company => (
                  <button key={company.sym} onClick={() => {
                    if (hasPhysicalKeyboard) dispatch({ type: 'SELL_PRIVATE', companySym: company.sym, fromPlayerId: myPlayerId, toCorpSym: corp.sym, price: company.value })
                    else if (numPad) numPad.openNumPad(`Sell ${company.sym} to ${corp.sym}`, company.value, (val) => {
                      dispatch({ type: 'SELL_PRIVATE', companySym: company.sym, fromPlayerId: myPlayerId, toCorpSym: corp.sym, price: val })
                    }, null, `private_${company.sym}`)
                  }}
                    className="text-sm bg-broker-green text-white px-3 py-2 rounded-lg min-h-[44px]">{company.sym} {fmt(company.value)}</button>
                ))}
              </div>
            </div>
          )}

          {/* Issue / Redeem */}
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

          {/* Advanced */}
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

                {/* Corp par (PTG style) */}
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

                {/* Grant train */}
                {hasPhysicalKeyboard ? (
                  <input type="text" placeholder="+train (Enter to grant)"
                    className="w-32 bg-broker-bg border border-broker-border rounded px-2 py-1 text-white text-center text-xs"
                    onKeyDown={e => { if (e.key === 'Enter' && e.target.value.trim()) { dispatch({ type: 'ADD_TRAIN_MANUAL', corpSym: corp.sym, trainName: e.target.value.trim() }); e.target.value = '' }}} />
                ) : (
                  <button onClick={() => { const name = window.prompt('Train name:'); if (name) dispatch({ type: 'ADD_TRAIN_MANUAL', corpSym: corp.sym, trainName: name.trim() }) }}
                    className="text-xs bg-broker-bg border border-broker-border text-broker-text-muted px-2 py-1 rounded min-h-[36px]">+Grant Train</button>
                )}

                {/* Nationalize (1861, 1867) */}
                {game.title.nationalCorpSym && corp.type !== 'national' && (
                  <button onClick={() => dispatch({ type: 'NATIONALIZE_CORP', corpSym: corp.sym })}
                    className="text-xs bg-red-800 text-white px-3 py-2 rounded-lg min-h-[36px]">Nationalize → {game.title.nationalCorpSym}</button>
                )}

                {/* Convert corp size (1817, 18GB) */}
                {game.title.corpSizing && (corp.corpSize === '2share' || corp.corpSize === '5share') && (
                  <button onClick={() => dispatch({ type: 'CONVERT_CORP', corpSym: corp.sym, targetSize: corp.corpSize === '2share' ? '5share' : '10share' })}
                    className="text-xs bg-blue-800 text-white px-3 py-2 rounded-lg min-h-[36px]">
                    Convert {corp.corpSize} → {corp.corpSize === '2share' ? '5share' : '10share'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Non-president: summary view */
        <NonPresView game={game} fmt={fmt} corp={corp} corps={corps} />
      )}

      {/* Corp navigation */}
      <div className="flex items-center justify-between pt-1">
        <button onClick={prevCorp} disabled={safeIdx === 0}
          className="text-broker-text-muted disabled:opacity-20 px-3 py-2 text-lg min-h-[44px]">&lsaquo; Prev</button>
        <span className="text-xs text-broker-text-muted">{safeIdx + 1} / {opOrder.length}</span>
        <button onClick={nextCorp} disabled={safeIdx >= opOrder.length - 1}
          className="text-broker-text-muted disabled:opacity-20 px-3 py-2 text-lg min-h-[44px]">Next &rsaquo;</button>
      </div>

      <KeyboardHints mode="or" />
    </div>
  )
}

function NonPresView({ game, fmt, corp, corps }) {
  const pres = game.players.find(p => p.shares.some(s => s.corpSym === corp.sym && s.isPresident))
  const holders = game.players
    .map(p => ({ name: p.name, pct: p.shares.filter(s => s.corpSym === corp.sym).reduce((s, x) => s + x.percent, 0), isPres: p.shares.some(s => s.corpSym === corp.sym && s.isPresident) }))
    .filter(h => h.pct > 0)
    .sort((a, b) => b.pct - a.pct)

  return (
    <div className="bg-broker-surface rounded-lg p-2.5 space-y-2 text-sm">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs text-broker-text-muted">President </span>
          <span className="text-white font-medium">{pres?.name || '?'}</span>
        </div>
        <div>
          <span className="text-xs text-broker-text-muted">Treasury </span>
          <span className="text-broker-cash font-bold">{fmt(corp.cash)}</span>
        </div>
      </div>
      {holders.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {holders.map(h => (
            <span key={h.name} className="text-xs bg-broker-bg px-2 py-1 rounded">
              <span className={h.isPres ? 'text-broker-gold' : 'text-white'}>{h.name}</span>
              <span className="text-broker-text-muted ml-1">{h.pct}%</span>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
