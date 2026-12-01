import { useState, useEffect, useMemo } from 'react'
import { useGameStore } from '../../store/gameStore.js'
import { useUIStore } from '../../store/uiStore.js'
import { useDispatch } from '../../hooks/useDispatch.js'
import { formatCurrency } from '../../utils/currency.js'
import { corpPrice, parPrices } from '../../engine/stockMarket.js'
import { playerNetWorth } from '../../engine/rules/netWorth.js'
import { playerSharePercent, isPresident } from '../../engine/player.js'
import { currentPhase, trainLimit } from '../../engine/phase.js'
import { nextAvailableTrains, remainingCount } from '../../engine/depot.js'
import { getCorpShares, regularSharePercent } from '../../engine/corporation.js'
import { ipoPercent, marketPercent, ipoHasCerts, marketHasCerts } from '../../engine/certificate.js'
// PlusPlus only — advisor tips (stripped from Broker build)
const PP = !!import.meta.env.VITE_PLUSPLUS || import.meta.env.DEV
const playerAdvisorTips = PP ? (await import('../../engine/rules/advisorTips.js')).playerAdvisorTips : null
const AdvisorSection = PP ? (await import('../shared/AdvisorSection.jsx')).AdvisorSection : null

export default function PlayersTab() {
  const game = useGameStore((s) => s.game)
  const dispatch = useDispatch()
  const turnTracking = useUIStore((s) => s.turnTracking)
  const plusPlus = PP
  const isWhatIf = !!useGameStore((s) => s.whatIfSnapshot)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [assigningCard, setAssigningCard] = useState(null)

  // Navigate from CorpsTab cross-link
  const activePlayerId = useUIStore((s) => s.activePlayerId)
  useEffect(() => {
    if (activePlayerId && game) {
      const idx = game.players.findIndex(p => p.id === activePlayerId)
      if (idx >= 0) setSelectedIdx(idx)
      useUIStore.getState().setActivePlayer(null)
    }
  }, [activePlayerId])

  // In guided mode, auto-select the active turn player
  const isGuided = turnTracking === 'on' && !isWhatIf
  const turnQueue = game?.turnQueue || []
  const turnIndex = game?.turnIndex || 0
  const isSR = game?.roundTracker?.roundType === 'SR'
  const isOR = game?.roundTracker?.roundType === 'OR'
  const currentEntity = turnQueue[turnIndex]
  const guidedPlayerId = isSR ? currentEntity
    : isOR ? game?.players?.find((p) =>
        p.shares.some((s) => s.corpSym === currentEntity && s.isPresident)
      )?.id
    : null

  useEffect(() => {
    if (isGuided && guidedPlayerId && game) {
      const idx = game.players.findIndex((p) => p.id === guidedPlayerId)
      if (idx >= 0 && idx !== selectedIdx) setSelectedIdx(idx)
    }
  }, [guidedPlayerId, isGuided])

  // Advisor tips
  const tips = useMemo(() => {
    if (!game) return []
    return plusPlus ? playerAdvisorTips(game, game.players[selectedIdx]?.id) : []
  }, [game, selectedIdx, plusPlus])

  if (!game) return null

  const fmt = (n) => formatCurrency(n, game.title.currencyFormat)
  const players = game.players
  const selected = players[selectedIdx]

  if (!selected) return null

  // Corp navigation helper
  const goToCorp = (corpSym) => {
    useUIStore.getState().setActiveCorp(corpSym)
    useUIStore.getState().setActiveTab('corps')
  }

  // Compute share holdings
  const holdings = []
  const corpTotals = {}
  const shortTotals = {}
  for (const s of selected.shares) {
    if (s.isShort) {
      shortTotals[s.corpSym] = (shortTotals[s.corpSym] || 0) + 1
    } else {
      corpTotals[s.corpSym] = (corpTotals[s.corpSym] || 0) + s.percent
    }
  }
  for (const [corpSym, pct] of Object.entries(corpTotals)) {
    const corp = game.corporations.find((c) => c.sym === corpSym)
    const price = corpPrice(game.stockMarket, corpSym)
    const baseShare = regularSharePercent(game, corpSym)
    const value = price ? price * (pct / baseShare) : 0
    const isPresident = selected.shares.some((s) => s.corpSym === corpSym && s.isPresident)
    holdings.push({ corpSym, pct, price, value, isPresident, corp })
  }
  for (const [corpSym, count] of Object.entries(shortTotals)) {
    const corp = game.corporations.find((c) => c.sym === corpSym)
    const price = corpPrice(game.stockMarket, corpSym)
    holdings.push({ corpSym, pct: -(count * 10), price, value: -(price ? price * count : 0), isPresident: false, corp, isShort: true })
  }
  holdings.sort((a, b) => b.value - a.value)

  const privates = (game.companies || [])
    .filter(c => c.ownerId === selected.id && c.ownerType === 'player' && !c.closed)
    .map(c => ({ sym: c.sym, name: c.name, value: c.value, revenue: c.revenue, closed: c.closed }))

  const presidencies = holdings.filter((h) => h.isPresident)
  const totalShareValue = holdings.reduce((s, h) => s + h.value, 0)
  const totalPrivateValue = privates.reduce((s, p) => s + (p.closed ? 0 : p.value), 0)
  const netWorth = playerNetWorth(game, selected.id)

  // Corps this player's corps hold shares (PTG/21Moon)
  const corpHeldShares = []
  for (const h of presidencies) {
    const corp = game.corporations.find((c) => c.sym === h.corpSym)
    if (!corp?.sharesHeld?.length) continue
    const grouped = {}
    for (const s of corp.sharesHeld) {
      grouped[s.corpSym] = (grouped[s.corpSym] || 0) + s.percent
    }
    for (const [targetSym, pct] of Object.entries(grouped)) {
      const targetPrice = corpPrice(game.stockMarket, targetSym)
      corpHeldShares.push({
        ownerSym: h.corpSym, ownerColor: corp?.color,
        targetSym, pct, value: targetPrice ? targetPrice * (pct / regularSharePercent(game, targetSym)) : 0,
      })
    }
  }

  return (
    <div className="p-3 space-y-3">
      {/* Player selector */}
      <div className="flex gap-1 overflow-x-auto">
        {players.map((p, i) => {
          const locked = isGuided && guidedPlayerId && p.id !== guidedPlayerId
          return (
            <button
              key={p.id}
              onClick={() => !locked && setSelectedIdx(i)}
              className={`flex-shrink-0 px-3 py-2 rounded text-sm font-medium transition-colors ${
                i === selectedIdx
                  ? 'bg-broker-gold text-broker-bg'
                  : locked
                    ? 'bg-broker-surface text-broker-text-muted opacity-30'
                    : 'bg-broker-surface text-broker-text-muted hover:text-broker-text'
              }`}
            >
              {p.name}
            </button>
          )
        })}
      </div>

      {/* ======== DATA ======== */}
      <SectionHeader title="Data" />

      {/* Cash & Net Worth */}
      <div className="bg-broker-surface rounded-lg p-3">
        <div className="flex justify-between items-center mb-1">
          <span className="text-xs text-broker-text-muted font-medium uppercase">Cash</span>
          <span className="text-xl font-bold text-broker-cash">{fmt(selected.cash)}</span>
        </div>
        <div className="flex justify-between text-sm text-broker-text-muted">
          <span>Shares: <span className="text-broker-cash/70">{fmt(totalShareValue)}</span></span>
          {totalPrivateValue > 0 && <span>Privates: <span className="text-broker-cash/70">{fmt(totalPrivateValue)}</span></span>}
          <span className="font-medium">Net: <span className="text-broker-cash">{fmt(netWorth)}</span></span>
        </div>
      </div>

      {/* Share Holdings */}
      {holdings.length > 0 && (
        <div className="bg-broker-surface rounded-lg p-3">
          <div className="text-xs text-broker-text-muted mb-2 font-medium uppercase">Share Holdings</div>
          <div className="space-y-1">
            {holdings.map((h, i) => (
              <div key={`${h.corpSym}-${h.isShort ? 'short' : i}`} className={`flex items-center gap-2 ${h.isShort ? 'text-red-300' : ''}`}>
                <span
                  className="w-3 h-3 rounded-full flex-shrink-0 cursor-pointer"
                  style={h.corp?.stripeColor
                    ? { background: `linear-gradient(135deg, ${h.corp.color} 50%, ${h.corp.stripeColor} 50%)` }
                    : { backgroundColor: h.corp?.color || '#666' }
                  }
                  onClick={() => goToCorp(h.corpSym)}
                />
                <button onClick={() => goToCorp(h.corpSym)} className="text-sm font-medium w-14 text-left hover:underline">{h.corpSym}</button>
                <span className="text-sm w-10 text-right">{h.pct}%</span>
                {h.isPresident && <span className="text-xs bg-yellow-900 text-yellow-300 px-1 rounded">P</span>}
                {h.isShort && <span className="text-xs bg-red-900 text-red-300 px-1 rounded">SHORT</span>}
                <span className="text-sm text-broker-text-muted ml-auto">
                  {h.price ? `@ ${fmt(h.price)}` : '—'}
                </span>
                <span className={`text-sm font-medium w-16 text-right ${h.isShort ? 'text-red-300' : ''}`}>{fmt(h.value)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Corp-Held Shares (PTG, 21Moon) */}
      {corpHeldShares.length > 0 && (
        <div className="bg-broker-surface rounded-lg p-3">
          <div className="text-xs text-broker-text-muted mb-2 font-medium uppercase">Corp-Held Shares</div>
          <div className="space-y-1">
            {corpHeldShares.map((ch, i) => (
              <div key={i} className="flex items-center gap-2 text-sm">
                <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: ch.ownerColor || '#666' }} />
                <button onClick={() => goToCorp(ch.ownerSym)} className="font-medium w-14 hover:underline">{ch.ownerSym}</button>
                <span className="text-broker-text-muted">owns</span>
                <button onClick={() => goToCorp(ch.targetSym)} className="font-medium hover:underline">{ch.pct}% {ch.targetSym}</button>
                <span className="text-broker-text-muted ml-auto">{fmt(ch.value)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Strategy Cards (PTG) */}
      {(selected.cards?.length > 0 || game.title.strategyCards) && (
        <div className="bg-broker-surface rounded-lg p-3">
          <div className="text-xs text-broker-text-muted mb-2 font-medium uppercase">Strategy Cards</div>
          {selected.cards?.length > 0 ? (
            <div className="space-y-2">
              {selected.cards.map((card) => {
                const cardColor = { blue: '#0189d1', white: '#cccccc', green: '#237333', red: '#d81e3e', purple: '#800080', black: '#333333', yellow: '#FFF500', grey: '#808080' }[card.color] || '#888'
                const cardTextColor = card.color === 'yellow' || card.color === 'white' ? '#000' : '#fff'
                return (
                <div key={card.id} className={`text-sm rounded p-2 ${card.used ? 'opacity-40 bg-broker-bg' : 'bg-broker-surface-hover'}`}
                  style={{ borderLeft: `4px solid ${cardColor}` }}>
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full flex-shrink-0 flex items-center justify-center text-[9px] font-bold"
                      style={{ backgroundColor: cardColor, color: cardTextColor }}>{card.color[0].toUpperCase()}</span>
                    <span className="font-medium">{card.name}</span>
                    {card.used && <span className="text-xs text-red-400 ml-auto">{card.usedAs === 'unique_action' ? 'Used' : `→ ${card.assignedTo?.corpSym}`}</span>}
                  </div>
                  {!card.used && (
                    <div className="flex gap-2 mt-1">
                      <button
                        onClick={() => dispatch({ type: 'USE_CARD_ACTION', playerId: selected.id, cardId: card.id })}
                        className="text-xs bg-blue-900 hover:bg-blue-800 text-blue-200 px-2 py-1 rounded"
                      >Use Unique</button>
                      <button
                        onClick={() => setAssigningCard(assigningCard?.cardId === card.id ? null : { cardId: card.id })}
                        className="text-xs bg-yellow-900 hover:bg-yellow-800 text-yellow-200 px-2 py-1 rounded"
                      >Assign to Train</button>
                    </div>
                  )}
                  {!card.used && assigningCard?.cardId === card.id && (
                    <div className="mt-2 space-y-1">
                      <div className="text-xs text-broker-text-muted">Select train:</div>
                      {presidencies.map((h) => {
                        const corp = game.corporations.find((c) => c.sym === h.corpSym)
                        return corp?.trains.filter((t) => !t.attachment).map((t) => (
                          <button
                            key={t.id}
                            onClick={() => {
                              dispatch({ type: 'ASSIGN_CARD_TO_TRAIN', playerId: selected.id, cardId: card.id, corpSym: corp.sym, trainId: t.id })
                              setAssigningCard(null)
                            }}
                            className="text-xs bg-broker-surface hover:bg-broker-surface-hover px-2 py-1 rounded mr-1"
                          >{corp.sym} {t.name}-train</button>
                        ))
                      })}
                    </div>
                  )}
                  <div className="text-xs text-broker-text-muted mt-1">Permit: {card.permit}</div>
                </div>
                )
              })}
            </div>
          ) : (
            <div className="text-xs text-broker-text-muted">No cards yet</div>
          )}
        </div>
      )}

      {/* Private Companies */}
      {privates.length > 0 && (
        <div className="bg-broker-surface rounded-lg p-3">
          <div className="text-xs text-broker-text-muted mb-2 font-medium uppercase">Private Companies</div>
          <div className="space-y-1">
            {privates.map((p) => {
              const isConcession = p.name?.startsWith('Concession:')
              const concessionCorp = isConcession ? p.name.replace('Concession: ', '').replace('Concession:', '').trim() : null
              const targetCorp = concessionCorp ? game.corporations.find(c => c.name?.includes(concessionCorp) || c.sym === concessionCorp) : null
              return (
                <div key={p.sym} className={`flex items-center gap-2 text-sm ${p.closed ? 'opacity-40' : ''}`}>
                  <span className="font-medium w-10">{p.sym}</span>
                  <span className="flex-1 text-broker-text-muted truncate">{p.name}</span>
                  {!p.closed && p.revenue > 0 && (
                    <button onClick={() => dispatch({ type: 'COLLECT_REVENUE', companySym: p.sym })}
                      className="text-sm bg-green-800 hover:bg-green-700 text-white px-3 py-2 rounded">
                      +{fmt(p.revenue)}
                    </button>
                  )}
                  {!p.closed && isConcession && targetCorp && !targetCorp.ipoed && (
                    <button onClick={() => dispatch({ type: 'CONVERT_CONCESSION', playerId: selected.id, companySym: p.sym, corpSym: targetCorp.sym })}
                      className="text-sm bg-broker-green hover:bg-broker-green-light text-white px-3 py-2 rounded">
                      Convert
                    </button>
                  )}
                  <span className="font-medium w-14 text-right text-broker-cash/70">{fmt(p.value)}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Presidencies */}
      {presidencies.length > 0 && (
        <div className="bg-broker-surface rounded-lg p-3">
          <div className="text-xs text-broker-text-muted mb-2 font-medium uppercase">President Of</div>
          <div className="flex flex-wrap gap-2">
            {presidencies.map((h) => {
              const corp = game.corporations.find((c) => c.sym === h.corpSym)
              return (
                <button
                  key={h.corpSym}
                  onClick={() => goToCorp(h.corpSym)}
                  className="px-2 py-1 rounded text-xs font-medium hover:ring-2 hover:ring-white/50 transition-all"
                  style={corp?.stripeColor
                    ? { background: `linear-gradient(135deg, ${corp.color} 50%, ${corp.stripeColor} 50%)`, color: corp.textColor || '#fff' }
                    : { backgroundColor: corp?.color || '#666', color: corp?.textColor || '#fff' }
                  }
                >
                  {h.corpSym} — {fmt(corp?.cash || 0)} treasury
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* ======== ACTIONS ======== */}
      <SectionHeader title="Actions" />
      <PlayerActions game={game} player={selected} dispatch={dispatch} fmt={fmt} goToCorp={goToCorp} />

      {/* ======== ANALYSIS (++ only) ======== */}
      {plusPlus && tips.length > 0 && (
        <>
          <SectionHeader title="Analysis" />
          <div className="bg-broker-surface rounded-lg p-3">
            <div className="text-xs text-broker-text-muted mb-2 font-medium uppercase">Advisor</div>
            <AdvisorSection tips={tips} onCorpClick={goToCorp} />
          </div>
        </>
      )}

      {/* No holdings */}
      {holdings.length === 0 && privates.length === 0 && (selected.cards || []).length === 0 && !plusPlus && (
        <div className="text-center text-broker-text-muted text-sm py-4">No assets</div>
      )}
    </div>
  )
}

function SectionHeader({ title }) {
  return (
    <div className="text-broker-text-muted text-[10px] uppercase tracking-widest border-b border-broker-border pb-1 mt-2">
      {title}
    </div>
  )
}

function PlayerActions({ game, player, dispatch, fmt, goToCorp }) {
  const [parCorp, setParCorp] = useState(null) // corpSym being par'd
  const [payAmount, setPayAmount] = useState('') // pay to bank

  const floatedCorps = game.corporations.filter(c => c.floated)
  const unfloatedCorps = game.corporations.filter(c => !c.ipoed)
  const availablePars = parPrices(game.stockMarket)

  return (
    <div className="bg-broker-surface rounded-lg p-3 space-y-3">
      {/* Buy shares — from IPO or market */}
      {floatedCorps.length > 0 && (
        <div>
          <div className="text-xs text-broker-text-muted mb-1 font-medium uppercase">Buy / Sell Shares</div>
          <div className="space-y-1">
            {floatedCorps.map(c => {
              const price = corpPrice(game.stockMarket, c.sym) || 0
              const shares = getCorpShares(game, c.sym)
              const regPct = shares[1] ?? shares[0] ?? 10
              const presPct = shares[0] ?? 20
              const hasIPO = ipoHasCerts(c)
              const hasMarket = marketHasCerts(c)
              const canAfford = player.cash >= price
              const held = playerSharePercent(player, c.sym)
              const canSell = held > 0
              const isPres = player.shares.some(s => s.corpSym === c.sym && s.isPresident)
              // President can only sell if they'd still hold more than another player (or enough to not lose presidency)
              const canPresSell = isPres && held > presPct
              return (
                <div key={c.sym} className="flex items-center gap-1 flex-wrap">
                  <button onClick={() => goToCorp(c.sym)} className="flex items-center gap-1 w-16">
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: c.color }} />
                    <span className="text-xs font-medium hover:underline">{c.sym}</span>
                  </button>
                  <span className="text-[10px] text-broker-text-muted w-10 text-right">{fmt(price)}</span>
                  <span className="text-[10px] text-broker-text-muted w-8 text-right">{held}%</span>
                  {isPres && <span className="text-[9px] text-yellow-400">P</span>}
                  {hasIPO && (
                    <button onClick={() => canAfford && dispatch({ type: 'BUY_SHARE', playerId: player.id, corpSym: c.sym, source: 'ipo', percent: regPct })}
                      disabled={!canAfford}
                      className="text-sm bg-blue-800 hover:bg-blue-700 disabled:opacity-30 text-white px-3 py-2 rounded">
                      IPO {regPct}%
                    </button>
                  )}
                  {hasMarket && (
                    <button onClick={() => canAfford && dispatch({ type: 'BUY_SHARE', playerId: player.id, corpSym: c.sym, source: 'market', percent: regPct })}
                      disabled={!canAfford}
                      className="text-sm bg-blue-800 hover:bg-blue-700 disabled:opacity-30 text-white px-3 py-2 rounded">
                      Mkt {regPct}%
                    </button>
                  )}
                  {canSell && (!isPres || canPresSell) && (
                    <button onClick={() => dispatch({ type: 'SELL_SHARES', playerId: player.id, corpSym: c.sym, percent: regPct })}
                      className="text-sm bg-red-900/60 hover:bg-red-800 text-red-200 px-3 py-2 rounded">
                      Sell {regPct}%
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Pay to bank */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-broker-text-muted">Pay bank:</span>
        <input type="number" value={payAmount}
          onChange={e => setPayAmount(e.target.value)}
          placeholder="0"
          className="w-16 bg-broker-bg border border-broker-border rounded px-2 py-1 text-sm text-broker-text text-right" />
        <button onClick={() => {
          const v = parseInt(payAmount) || 0
          if (v > 0) { dispatch({ type: 'ADJUST_CASH', entityId: player.id, entityType: 'player', amount: -v }); setPayAmount('') }
        }}
          disabled={!(parseInt(payAmount) > 0)}
          className="text-sm bg-broker-green hover:bg-broker-green-light disabled:opacity-30 text-white px-3 py-2 rounded">
          Pay {parseInt(payAmount) > 0 ? fmt(parseInt(payAmount)) : ''}
        </button>
      </div>

      {/* Take strategy card (PTG) */}
      {game.title.strategyCards?.length > 0 && (() => {
        const allGiven = game.players.flatMap(p => (p.cards || []).map(c => c.id))
        const available = game.title.strategyCards.filter(c => !allGiven.includes(c.id))
        if (available.length === 0) return null
        const cardColors = { blue: '#0189d1', white: '#cccccc', green: '#237333', red: '#d81e3e', purple: '#800080', black: '#333333', yellow: '#FFF500', grey: '#808080' }
        return (
          <div>
            <div className="text-xs text-broker-text-muted mb-1 font-medium uppercase">Take Strategy Card</div>
            <div className="flex flex-wrap gap-1">
              {available.map(card => {
                const cc = cardColors[card.color] || '#888'
                const ct = card.color === 'yellow' || card.color === 'white' ? '#000' : '#fff'
                return (
                  <button key={card.id} onClick={() => dispatch({ type: 'GIVE_CARD', playerId: player.id, card })}
                    className="text-sm px-3 py-2 rounded font-medium hover:opacity-80"
                    style={{ backgroundColor: cc, color: ct }}
                    title={`${card.unique}\nPermit: ${card.permit}`}>
                    {card.name}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })()}

      {/* Par — clean, same for all titles */}
      {unfloatedCorps.length > 0 && availablePars.length > 0 && (
        <div>
          <div className="text-xs text-broker-text-muted mb-1 font-medium uppercase">Par New Corporation</div>
          {!parCorp ? (
            <div className="flex flex-wrap gap-1">
              {unfloatedCorps.map(c => (
                <button key={c.sym} onClick={() => setParCorp(c.sym)}
                  className="text-sm bg-broker-surface-hover hover:bg-broker-bg text-broker-text px-3 py-2 rounded flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                  {c.sym}
                </button>
              ))}
            </div>
          ) : (
            <div>
              <div className="text-xs text-broker-text mb-1">
                Par <span className="font-bold">{parCorp}</span> at:
              </div>
              <div className="flex flex-wrap gap-1">
                {availablePars.map(p => {
                  const corpShares = parCorp ? getCorpShares(game, parCorp) : [20, 10]
                  const presPct = corpShares[0] ?? 20
                  const basePct = corpShares[1] ?? corpShares[0] ?? 10
                  const cost = p.price * (presPct / basePct)
                  const canAfford = player.cash >= cost
                  return (
                    <button key={p.price} onClick={() => {
                      if (canAfford) {
                        dispatch({ type: 'PAR_SHARE', playerId: player.id, corpSym: parCorp, parPrice: p.price, row: p.row, col: p.col })
                        setParCorp(null)
                      }
                    }}
                      disabled={!canAfford}
                      className={`text-sm px-3 py-2 rounded ${canAfford
                        ? 'bg-green-800 hover:bg-green-700 text-white'
                        : 'bg-broker-bg text-broker-text-muted/40'
                      }`}>
                      {fmt(p.price)} ({fmt(cost)})
                    </button>
                  )
                })}
                <button onClick={() => setParCorp(null)} className="text-sm text-broker-text-muted hover:text-broker-text px-3 py-2">Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Short Sell / Close Short (1817) */}
      {game.title.shorts && floatedCorps.length > 0 && (
        <div>
          <div className="text-xs text-broker-text-muted mb-1 font-medium uppercase">Short Sell</div>
          <div className="space-y-1">
            {floatedCorps.map(c => {
              const price = corpPrice(game.stockMarket, c.sym) || 0
              // Check if player already has a short in this corp
              const shortCount = player.shares.filter(s => s.corpSym === c.sym && s.isShort).length
              return (
                <div key={c.sym} className="flex items-center gap-1 flex-wrap">
                  <span className="flex items-center gap-1 w-16">
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: c.color }} />
                    <span className="text-xs font-medium">{c.sym}</span>
                  </span>
                  <span className="text-[10px] text-broker-text-muted w-10 text-right">{fmt(price)}</span>
                  <button
                    onClick={() => dispatch({ type: 'SHORT_SELL', playerId: player.id, corpSym: c.sym })}
                    className="text-sm bg-red-900/60 hover:bg-red-800 text-red-200 px-3 py-2 rounded"
                  >
                    Short
                  </button>
                  {shortCount > 0 && (
                    <button
                      onClick={() => dispatch({ type: 'CLOSE_SHORT', playerId: player.id, corpSym: c.sym })}
                      className="text-sm bg-green-800 hover:bg-green-700 text-white px-3 py-2 rounded"
                    >
                      Close ({shortCount})
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {floatedCorps.length === 0 && unfloatedCorps.length === 0 && (
        <div className="text-xs text-broker-text-muted">No corporations available</div>
      )}

      {/* My Corps — OR actions for corps this player is president of */}
      {(() => {
        // Direct presidencies
        const myCorps = floatedCorps.filter(c => isPresident(player, c.sym))
        // Subsidiaries: corps owned by my corps (corp-held president shares)
        const subsidiaries = []
        for (const mc of myCorps) {
          for (const c of floatedCorps) {
            if (c.sym === mc.sym) continue
            const held = (mc.sharesHeld || []).filter(s => s.corpSym === c.sym && s.isPresident)
            if (held.length > 0 && !myCorps.some(m => m.sym === c.sym) && !subsidiaries.some(s => s.sym === c.sym)) {
              subsidiaries.push(c)
            }
          }
        }
        const allMyCorps = [...myCorps, ...subsidiaries]
        if (allMyCorps.length === 0) return null

        return (
          <div>
            <div className="text-xs text-broker-text-muted mb-1 font-medium uppercase">My Corps — Operations</div>
            {allMyCorps.map(c => (
              <CorpOps key={c.sym} game={game} corp={c} dispatch={dispatch} fmt={fmt}
                isSub={subsidiaries.includes(c)} />
            ))}
          </div>
        )
      })()}
    </div>
  )
}

// Compact corp operations panel for player view
function CorpOps({ game, corp, dispatch, fmt, isSub }) {
  const [revenue, setRevenue] = useState('')
  const [showTrains, setShowTrains] = useState(false)
  const [tokenCost, setTokenCost] = useState('')

  const price = corpPrice(game.stockMarket, corp.sym) || 0
  const tLimit = trainLimit(game.phaseManager)
  const revNum = parseInt(revenue, 10) || 0
  const regShare = regularSharePercent(game, corp.sym)
  const perShare = revNum > 0 ? Math.floor(revNum / (100 / regShare)) : 0

  return (
    <div className="bg-broker-surface rounded-lg p-3 mb-2">
      {/* Header */}
      <div className="flex items-center gap-2 mb-2">
        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: corp.color }} />
        <span className="font-bold text-broker-text">{corp.sym}</span>
        {isSub && <span className="text-[10px] text-broker-text-muted">(subsidiary)</span>}
        <span className="text-xs text-broker-text-muted">{fmt(price)}</span>
        <span className="text-xs text-broker-text-muted ml-auto">Treasury: {fmt(corp.cash)}</span>
      </div>

      {/* Trains */}
      <div className="flex items-center gap-2 mb-2 flex-wrap">
        <span className="text-xs text-broker-text-muted">Trains ({corp.trains.length}/{tLimit}):</span>
        {corp.trains.length === 0
          ? <span className="text-xs text-red-400 font-bold">NONE</span>
          : corp.trains.map(t => (
            <span key={t.id} className="text-xs bg-broker-surface-hover px-2 py-1 rounded font-medium text-broker-text">{t.name}</span>
          ))
        }
        <button onClick={() => setShowTrains(!showTrains)}
          className="text-sm bg-broker-surface-hover text-broker-text hover:text-broker-text px-3 py-2 rounded ml-auto">
          {showTrains ? 'Hide' : 'Buy Train'}
        </button>
      </div>

      {/* Buy train — expandable */}
      {showTrains && (
        <div className="mb-2 space-y-1">
          {nextAvailableTrains(game.depot).map(t => {
            const canAfford = corp.cash >= t.price
            const count = remainingCount(game.depot, t.name)
            return (
              <button key={t.name}
                onClick={() => canAfford && dispatch({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price: t.price, fromDepot: true })}
                disabled={!canAfford}
                className={`w-full flex items-center justify-between px-3 py-2 rounded text-sm ${
                  canAfford ? 'bg-broker-surface-hover text-broker-text hover:text-broker-text' : 'bg-broker-bg text-broker-text-muted/40'
                }`}>
                <span className="font-medium">{t.name}-train</span>
                <span>{fmt(t.price)} ({count} left)</span>
              </button>
            )
          })}
        </div>
      )}

      {/* Revenue + Pay/Withhold */}
      <div className="flex items-center gap-2 flex-wrap">
        <input type="number" value={revenue} onChange={e => setRevenue(e.target.value)}
          placeholder="Revenue"
          className="w-20 bg-broker-bg border border-broker-border rounded px-2 py-2 text-sm text-broker-text text-center" />
        <button onClick={() => { if (revNum > 0) { dispatch({ type: 'PAY_DIVIDEND', corpSym: corp.sym, totalRevenue: revNum }); setRevenue('') } }}
          disabled={revNum <= 0}
          className="text-sm bg-green-800 hover:bg-green-700 disabled:opacity-30 text-white px-3 py-2 rounded flex-1">
          Pay{revNum > 0 ? ` ${fmt(perShare)}/sh` : ''}
        </button>
        {game.title.halfPay && (
          <button onClick={() => { if (revNum > 0) { dispatch({ type: 'HALF_DIVIDEND', corpSym: corp.sym, totalRevenue: revNum }); setRevenue('') } }}
            disabled={revNum <= 0}
            className="text-sm bg-yellow-800 hover:bg-yellow-700 disabled:opacity-30 text-white px-3 py-2 rounded">
            Half
          </button>
        )}
        <button onClick={() => { if (revNum > 0) { dispatch({ type: 'WITHHOLD_DIVIDEND', corpSym: corp.sym, totalRevenue: revNum }); setRevenue('') } }}
          disabled={revNum <= 0}
          className="text-sm bg-orange-800 hover:bg-orange-700 disabled:opacity-30 text-white px-3 py-2 rounded">
          W/H
        </button>
      </div>

      {/* Route calc link + use saved revenue */}
      {corp.trains.length > 0 && (() => {
        const saved = useUIStore.getState().savedRoutes[corp.sym]
        const lastRev = saved ? saved.trains.reduce((s, t) => {
          let base = 0
          for (const si of (t.route || [])) {
            const st = saved.stops[si]
            if (st) base += st.value * (st.mult || 1) + (st.bonus || 0)
          }
          return s + base * (t.multiplier || 1) + (t.bonus || 0)
        }, 0) + (saved.routeBonus || 0) : 0
        return (
          <div className="flex gap-1 mt-2">
            <button onClick={() => { useUIStore.getState().setActiveCorp(corp.sym); useUIStore.getState().setActiveTab('routes') }}
              className="flex-1 text-sm bg-broker-surface-hover text-broker-text-muted hover:text-broker-text rounded px-3 py-2">
              Route Calculator →
            </button>
            {lastRev > 0 && (
              <button onClick={() => setRevenue(String(lastRev))}
                className="text-sm bg-green-900 hover:bg-green-800 text-green-200 px-3 py-2 rounded font-medium">
                Use {fmt(lastRev)}
              </button>
            )}
          </div>
        )
      })()}

      {/* Place token */}
      {corp.tokensPlaced < corp.tokens.length && (() => {
        const defaultCost = corp.tokens[corp.tokensPlaced] || 0
        const cost = tokenCost !== '' ? (parseInt(tokenCost, 10) || 0) : defaultCost
        return (
          <div className="flex gap-1 mt-1">
            <input type="number" value={tokenCost} onChange={e => setTokenCost(e.target.value)}
              placeholder={String(defaultCost)}
              className="w-16 bg-broker-bg border border-broker-border rounded px-2 py-2 text-sm text-broker-text text-center" />
            <button onClick={() => { dispatch({ type: 'PLACE_TOKEN', corpSym: corp.sym, price: cost }); setTokenCost('') }}
              disabled={corp.cash < cost}
              className="flex-1 text-sm bg-broker-surface-hover text-broker-text-muted hover:text-broker-text disabled:opacity-30 rounded px-3 py-2">
              Place Token ({fmt(cost)}) — {corp.tokensPlaced}/{corp.tokens.length}
            </button>
          </div>
        )
      })()}

      {/* Issue/Redeem (incremental cap) */}
      {game.title.capitalization === 'incremental' && (
        <div className="flex gap-2 mt-1">
          {ipoHasCerts(corp) && (
            <button onClick={() => dispatch({ type: 'ISSUE_SHARES', corpSym: corp.sym, percent: regShare })}
              className="flex-1 text-sm bg-broker-surface-hover text-broker-text-muted hover:text-broker-text rounded px-3 py-2">
              Issue {regShare}%
            </button>
          )}
          {marketHasCerts(corp) && (
            <button onClick={() => dispatch({ type: 'REDEEM_SHARES', corpSym: corp.sym, percent: regShare })}
              className="flex-1 text-sm bg-broker-surface-hover text-broker-text-muted hover:text-broker-text rounded px-3 py-2">
              Redeem {regShare}%
            </button>
          )}
        </div>
      )}

      {/* Loans (1817, etc.) */}
      {game.title.loans && corp.floated && (
        <div className="flex gap-2 mt-1">
          <button onClick={() => dispatch({ type: 'TAKE_LOAN', corpSym: corp.sym })}
            className="flex-1 text-sm bg-broker-surface-hover text-broker-text-muted hover:text-broker-text rounded px-3 py-2">
            Take Loan (+{fmt(game.title.loans.loanValue || 100)})
          </button>
          {(corp.loans || 0) > 0 && (
            <button onClick={() => dispatch({ type: 'REPAY_LOAN', corpSym: corp.sym })}
              className="flex-1 text-sm bg-broker-surface-hover text-broker-text-muted hover:text-broker-text rounded px-3 py-2">
              Repay Loan
            </button>
          )}
        </div>
      )}

      {/* Corp share trading (PTG, 21Moon, 18India) */}
      {game.title.corpCanBuyShares && corp.floated && (
        <div className="mt-1">
          <div className="text-xs text-broker-text-muted mb-1">Corp Trading:</div>
          <div className="flex gap-1 flex-wrap">
            {game.corporations.filter(c => c.ipoed && c.sym !== corp.sym).map(c => {
              const tPrice = corpPrice(game.stockMarket, c.sym) || 0
              const canBuy = corp.cash >= tPrice && (ipoHasCerts(c) || marketHasCerts(c))
              return (
                <button key={c.sym} onClick={() => canBuy && dispatch({
                  type: 'CORP_BUY_SHARE', buyerCorpSym: corp.sym, targetCorpSym: c.sym,
                  source: ipoHasCerts(c) ? 'ipo' : 'market', percent: regularSharePercent(game, c.sym)
                })} disabled={!canBuy}
                  className="text-sm bg-broker-surface-hover text-broker-text-muted hover:text-broker-text disabled:opacity-30 rounded px-3 py-2">
                  <span style={{ color: c.color }} className="font-bold">{c.sym}</span> {fmt(tPrice)}
                </button>
              )
            })}
          </div>
          {/* Start new corp */}
          {game.title.corpCanStartCorps && (() => {
            const unfloated = game.corporations.filter(c => !c.ipoed && c.sym !== corp.sym)
            if (unfloated.length === 0) return null
            const pars = parPrices(game.stockMarket)
            const ceoPercent = game.title.shares?.[0] ?? 20
            const baseShare = game.title.shares?.[1] ?? game.title.shares?.[0] ?? 10
            return (
              <div className="mt-1">
                <div className="text-xs text-broker-text-muted mb-1">Start Corp:</div>
                <div className="flex gap-1 flex-wrap">
                  {unfloated.map(c => pars.map(pp => {
                    const cost = pp.price * (ceoPercent / baseShare)
                    const ok = corp.cash >= cost
                    return (
                      <button key={`${c.sym}_${pp.price}`}
                        onClick={() => ok && dispatch({ type: 'CORP_PAR', buyerCorpSym: corp.sym, targetCorpSym: c.sym, parPrice: pp.price, row: pp.row, col: pp.col })}
                        disabled={!ok}
                        className={`text-sm rounded px-3 py-2 ${ok ? 'bg-green-800 hover:bg-green-700 text-white' : 'bg-broker-surface-hover text-broker-text-muted opacity-30'}`}>
                        <span style={{ color: c.color }} className="font-bold">{c.sym}</span> @{fmt(pp.price)}
                      </button>
                    )
                  }))}
                </div>
              </div>
            )
          })()}
        </div>
      )}

      {/* Buy train from other corps */}
      {showTrains && (() => {
        const otherCorpTrains = game.corporations.filter(c => c.sym !== corp.sym && c.floated && c.trains.length > 0)
        if (otherCorpTrains.length === 0) return null
        return (
          <div className="mt-1">
            <div className="text-xs text-broker-text-muted mb-1">Buy from corp:</div>
            <div className="flex gap-1 flex-wrap">
              {otherCorpTrains.map(c => c.trains.map(t => (
                <button key={`${c.sym}-${t.id}`}
                  onClick={() => dispatch({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price: t.price || 1, fromCorpSym: c.sym })}
                  className="text-sm bg-broker-surface-hover text-broker-text-muted hover:text-broker-text rounded px-3 py-2">
                  <span style={{ color: c.color }} className="font-bold">{c.sym}</span> {t.name}
                </button>
              )))}
            </div>
          </div>
        )
      })()}

      {/* Discard train */}
      {corp.trains.length > 0 && (
        <div className="mt-1">
          <div className="text-xs text-broker-text-muted mb-1">Discard:</div>
          <div className="flex gap-1 flex-wrap">
            {corp.trains.map(t => (
              <button key={t.id} onClick={() => dispatch({ type: 'DISCARD_TRAIN', corpSym: corp.sym, trainName: t.name })}
                className="text-sm bg-red-900/50 text-red-300 hover:bg-red-800 rounded px-3 py-2">
                {t.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Executive cars (18Dai-Han) */}
      {game.title.executiveCars && corp.trains.some(t => !t.attachment) && (
        <div className="mt-1">
          <div className="text-xs text-broker-text-muted mb-1">Executive Car:</div>
          <div className="flex gap-1 flex-wrap">
            {corp.trains.filter(t => !t.attachment).map(t => (
              <button key={t.id}
                onClick={() => dispatch({ type: 'BUY_EXECUTIVE_CAR', corpSym: corp.sym, trainId: t.id, price: game.title.executiveCars.price ?? 0 })}
                className="text-sm bg-broker-surface-hover text-broker-text-muted hover:text-broker-text rounded px-3 py-2">
                {t.name} +EC
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Train export (1817) */}
      {game.title.trainExport && game.depot?.upcoming?.[0] && (
        <button onClick={() => dispatch({ type: 'EXPORT_TRAIN' })}
          className="w-full text-sm bg-amber-900/50 text-amber-300 hover:bg-amber-800 rounded px-3 py-2 mt-1">
          Export {game.depot.upcoming[0].name}-train
        </button>
      )}

      {/* Merger (all types) */}
      {game.title.merger && corp.floated && (() => {
        const targets = game.corporations.filter(c => c.sym !== corp.sym && c.floated)
        if (targets.length === 0) return null
        return (
          <div className="mt-1">
            <div className="text-xs text-broker-text-muted mb-1">Merge:</div>
            <div className="flex gap-1 flex-wrap">
              {targets.map(t => (
                <button key={t.sym}
                  onClick={() => dispatch({ type: 'MERGE_CORPS', topCorpSym: corp.sym, bottomCorpSym: t.sym })}
                  className="text-sm bg-broker-green/30 text-broker-accent hover:bg-broker-green rounded px-3 py-2">
                  + <span style={{ color: t.color }} className="font-bold">{t.sym}</span>
                </button>
              ))}
            </div>
          </div>
        )
      })()}

      {/* Nationalize (1861, 1867, 1880) */}
      {(() => {
        const nationals = game.corporations.filter(c => c.type === 'national')
        if (nationals.length === 0 || corp.type === 'national') return null
        return (
          <div className="mt-1">
            <div className="text-xs text-broker-text-muted mb-1">Nationalize:</div>
            <div className="flex gap-1 flex-wrap">
              {nationals.map(n => (
                <button key={n.sym}
                  onClick={() => dispatch({ type: 'NATIONALIZE_CORP', corpSym: corp.sym, nationalSym: n.sym })}
                  className="text-sm bg-broker-green/30 text-broker-accent hover:bg-broker-green rounded px-3 py-2">
                  → {n.sym}
                </button>
              ))}
            </div>
          </div>
        )
      })()}

      {/* Liquidate (1817) */}
      {game.title.loans && corp.floated && (corp.loans || 0) > 0 && corp.liquidated !== true && (
        <button onClick={() => dispatch({ type: 'LIQUIDATE_CORP', corpSym: corp.sym })}
          className="w-full text-sm bg-red-900/50 text-red-300 hover:bg-red-800 rounded px-3 py-2 mt-1">
          Liquidate {corp.sym}
        </button>
      )}

      {/* Corp sizing/conversion (1817) */}
      {game.title.corpSizing?.enabled && corp.floated && (() => {
        const phase = currentPhase(game.phaseManager)
        const allowedSizes = phase.corpSizes || []
        const currentSize = corp.corpSize || '2share'
        const canTo5 = currentSize === '2share' && allowedSizes.includes('5share')
        const canTo10 = currentSize === '5share' && allowedSizes.includes('10share')
        if (!canTo5 && !canTo10) return null
        return (
          <div className="flex gap-2 mt-1">
            {canTo5 && (
              <button onClick={() => dispatch({ type: 'CONVERT_CORP', corpSym: corp.sym, targetSize: '5share' })}
                className="flex-1 text-sm bg-broker-green/30 text-broker-accent hover:bg-broker-green rounded px-3 py-2">
                → 5-share
              </button>
            )}
            {canTo10 && (
              <button onClick={() => dispatch({ type: 'CONVERT_CORP', corpSym: corp.sym, targetSize: '10share' })}
                className="flex-1 text-sm bg-broker-green/30 text-broker-accent hover:bg-broker-green rounded px-3 py-2">
                → 10-share
              </button>
            )}
          </div>
        )
      })()}

      {/* Sold-out adjust */}
      <button onClick={() => dispatch({ type: 'SOLD_OUT_ADJUST' })}
        className="w-full text-sm bg-broker-surface-hover text-broker-text-muted hover:text-broker-text rounded px-3 py-2 mt-1">
        Sold-out ↑
      </button>
    </div>
  )
}

function GiveCardPanel({ game, playerId, playerCards: _playerCards, dispatch }) {
  const allGiven = game.players.flatMap((p) => (p.cards || []).map((c) => c.id))
  const available = (game.title.strategyCards || []).filter((c) => !allGiven.includes(c.id))
  if (available.length === 0) return null

  return (
    <div className="mt-2">
      <div className="text-xs text-broker-text-muted mb-1">Give card:</div>
      <div className="flex flex-wrap gap-1">
        {available.map((card) => {
          const cc = { blue: '#0189d1', white: '#cccccc', green: '#237333', red: '#d81e3e', purple: '#800080', black: '#333333', yellow: '#FFF500', grey: '#808080' }[card.color] || '#888'
          const ct = card.color === 'yellow' || card.color === 'white' ? '#000' : '#fff'
          return (
            <button
              key={card.id}
              onClick={() => dispatch({ type: 'GIVE_CARD', playerId, card })}
              className="text-sm px-3 py-2 rounded font-medium hover:opacity-80"
              style={{ backgroundColor: cc, color: ct }}
              title={`${card.unique}\nPermit: ${card.permit}`}
            >{card.name}</button>
          )
        })}
      </div>
    </div>
  )
}
