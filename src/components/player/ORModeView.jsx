// ORModeView — Operating Round mode for the Player view.
// Corp-by-corp navigation with step guide, revenue/dividend/train/token actions.
// All actions have keyboard shortcuts.

import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { nextAvailableTrains } from '../../engine/depot.js'
import { corpPrice } from '../../engine/stockMarket.js'
import { ipoPercent, marketPercent } from '../../engine/certificate.js'
import CorpBadge from '../shared/CorpBadge.jsx'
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
  const revRef = useRef(null)

  const safeIdx = Math.min(corpIdx, Math.max(opOrder.length - 1, 0))
  const currentSym = opOrder[safeIdx]
  const corp = corps.find(c => c.sym === currentSym)
  const isMyPres = corp && me?.shares?.some(s => s.corpSym === corp.sym && s.isPresident)
  const rev = parseInt(revInput, 10) || 0
  const recent = corp ? recentRevenues(game.actionLog, corp.sym) : []
  const price = corp ? (corp.price || corpPrice(game.stockMarket, corp.sym) || 0) : 0

  // Reset state on corp change
  useEffect(() => { setRevInput(''); setStep(game.orStep || 0) }, [currentSym])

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
            const lastOR = log.findLastIndex(e => e.action.type === 'SET_ROUND' && e.action.roundType === 'OR')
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
