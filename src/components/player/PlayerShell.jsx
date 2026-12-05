// PlayerShell — swipeable card sequence mirroring game flow.
// Cards: [Pregame?] → Market → Corp1 → Corp2 → ... → [MR?]
// Actions float on the active card based on round + context.
// Portrait: holdings strip + dots + card.
// Landscape + keyboard: left holdings, right dots + card.

import { useState, useEffect, useRef, useMemo } from 'react'
import { useGameData } from '../../hooks/useGameData.js'
import { useRoleStore } from '../../store/roleStore.js'
import { useGameStore } from '../../store/gameStore.js'
import { NumPadProvider, usePhysicalKeyboard } from '../input/NumPadContext.jsx'
import { IconBack, IconUndo } from '../shared/Icons.jsx'
import CorpBadge from '../shared/CorpBadge.jsx'
import { playerNetWorth } from '../../engine/rules/netWorth.js'
import { corpPrice } from '../../engine/stockMarket.js'
import MarketCard from './MarketCard.jsx'
import CorpCard from './CorpCard.jsx'
import TrainRoster from './TrainRoster.jsx'
import ActionSheet, { ActionButton } from './ActionSheet.jsx'

export default function PlayerShell() {
  return (
    <NumPadProvider>
      <PlayerShellInner />
    </NumPadProvider>
  )
}

// Module-level: persists across role switches and remounts
let _hiddenCards = new Set()

function PlayerShellInner() {
  const baseData = useGameData()
  const storedPlayerId = useRoleStore((s) => s.playerId)
  const [playerId, setPlayerId] = useState(storedPlayerId)
  const { hasPhysicalKeyboard } = usePhysicalKeyboard()
  const [cardIdx, setCardIdx] = useState(0)
  const [touchStart, setTouchStart] = useState(null)
  const [hiddenCards, setHiddenCards] = useState(_hiddenCards)

  const { game, fmt, corps, dispatch, isSR, isOR, rt, playerSharePercent, isPresident, certLimit } = baseData || {}
  const me = game?.players?.find(p => p.id === playerId) || null
  const data = { game, fmt, me, myPlayerId: playerId, corps: corps || [], dispatch, isSR, isOR }

  // ── Build card sequence (must run before any return — hooks below) ──
  const shareSize = game?.title?.shares?.[1] ?? 10
  const roundType = rt?.roundType

  // Corp order: operating order first (floated, in OR), then unfloated, by price
  const corpSyms = new Set((corps || []).map(c => c.sym))
  const queueHasCorps = isOR && game?.turnQueue?.length > 0 && game.turnQueue.some(sym => corpSyms.has(sym))
  const operatingCorps = queueHasCorps
    ? game.turnQueue.filter(sym => corpSyms.has(sym))
    : (corps || []).filter(c => c.floated).sort((a, b) => (b.price || 0) - (a.price || 0)).map(c => c.sym)
  // Append parred-but-unfloated corps at the end (not in operating order but still have cards)
  const operatingSet = new Set(operatingCorps)
  const unfloatedCorps = (corps || []).filter(c => (c.ipoed || c.floated) && !operatingSet.has(c.sym)).map(c => c.sym)
  const corpOrder = [...operatingCorps, ...unfloatedCorps]

  const cards = useMemo(() => {
    const list = []

    // Pregame card: show if round is Pregame or if privates haven't all been sold
    const isPregame = !roundType || roundType === 'Pregame'
    if (isPregame) {
      list.push({ id: 'pregame', label: 'Pregame', color: '#6366f1', type: 'pregame' })
    }

    // Market card: always
    list.push({ id: 'market', label: 'Market', color: '#22c55e', type: 'market' })

    // Corp cards: one per IPO'd corp
    for (const sym of corpOrder) {
      const c = corps.find(x => x.sym === sym)
      if (c) list.push({ id: `corp-${sym}`, label: sym, color: c.color, textColor: c.textColor || '#fff', type: 'corp', sym })
    }

    // Player cards: all players (current player first)
    const players = game?.players || []
    const sorted = me ? [me, ...players.filter(p => p.id !== me.id)] : players
    for (const p of sorted) {
      list.push({ id: `player-${p.id}`, label: p.name.slice(0, 4), color: p.id === me?.id ? '#1e40af' : '#475569', textColor: '#fff', type: 'player', playerId: p.id })
    }

    return list
  }, [roundType, corpOrder.join(','), corps.length, game?.players?.length, me?.id])

  // Determine which corp cards have actions for this player
  const cardHasActions = useMemo(() => {
    const set = new Set()
    for (const card of cards) {
      if (card.type !== 'corp') continue
      const corp = (corps || []).find(c => c.sym === card.sym)
      const isMyPres = me?.shares.some(s => s.corpSym === card.sym && s.isPresident)
      if (isOR && isMyPres && corp?.floated) set.add(card.id)
    }
    return set
  }, [cards, me?.shares, isOR])

  // Auto-unhide cards that now have actions
  useEffect(() => {
    setHiddenCards(prev => {
      const toUnhide = [...cardHasActions].filter(id => prev.has(id))
      if (toUnhide.length === 0) return prev
      const next = new Set(prev)
      for (const id of toUnhide) next.delete(id)
      _hiddenCards = next
      return next
    })
  }, [cardHasActions])

  // Filter visible cards
  const visibleCards = cards.filter(c => !hiddenCards.has(c.id))
  const hiddenCount = cards.length - visibleCards.length

  // Arrow key navigation between visible cards
  const visLen = visibleCards.length
  useEffect(() => {
    function onKey(e) {
      if (e.target.tagName === 'INPUT') return
      if (e.key === 'ArrowLeft') setCardIdx(i => Math.max(0, i - 1))
      else if (e.key === 'ArrowRight') setCardIdx(i => Math.min(visLen - 1, i + 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [visLen])

  const safeIdx = Math.min(cardIdx, visibleCards.length - 1)
  const activeCard = visibleCards[safeIdx]

  // Swipe handling
  function onTouchStart(e) { setTouchStart(e.touches[0].clientX) }
  function onTouchEnd(e) {
    if (touchStart === null) return
    const diff = e.changedTouches[0].clientX - touchStart
    if (diff > 60 && safeIdx > 0) setCardIdx(safeIdx - 1)
    else if (diff < -60 && safeIdx < visibleCards.length - 1) setCardIdx(safeIdx + 1)
    setTouchStart(null)
  }

  // Render active card content
  function renderCard() {
    if (!activeCard) return null
    switch (activeCard.type) {
      case 'pregame':
        return <PregameCard game={game} me={me} fmt={fmt} roundType={roundType} />
      case 'market':
        return <MarketCard {...data} />
      case 'corp': {
        const corp = corps.find(c => c.sym === activeCard.sym)
        if (!corp) return null
        const isMyPres = me?.shares?.some(s => s.corpSym === corp.sym && s.isPresident)
        const showActions = isOR && isMyPres && corp.floated
        return <CorpCard {...data} corp={corp} isMyPres={isMyPres} showActions={showActions} />
      }
      case 'player': {
        const player = game.players.find(p => p.id === activeCard.playerId)
        if (!player) return null
        const isMe = player.id === me?.id
        return <PlayerCard game={game} fmt={fmt} player={player} corps={corps} shareSize={shareSize}
          certLimit={certLimit} playerCertCount={baseData.playerCertCount}
          isMe={isMe} isSR={isSR} dispatch={isMe ? dispatch : null} />
      }
      default: return null
    }
  }

  // ── All hooks are above. Early returns safe from here ──
  if (!game) return null

  // Player selector
  if (!me) {
    return (
      <div className="min-h-screen bg-broker-bg text-white flex flex-col">
        <TopBar game={game} fmt={fmt} rt={rt} isSR={isSR} isOR={isOR} me={null} />
        <div className="flex-1 flex flex-col items-center justify-center p-6 space-y-4">
          <div className="text-lg font-medium text-broker-text-muted">Select your player</div>
          <div className="space-y-2 w-full max-w-sm">
            {game.players.map(p => (
              <button key={p.id} onClick={() => setPlayerId(p.id)}
                className="w-full bg-broker-surface hover:bg-broker-surface-hover rounded-lg px-4 py-4 text-left flex items-center justify-between min-h-[44px]">
                <span className="font-medium">{p.name}</span>
                <span className="text-broker-cash font-bold">{fmt(p.cash)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  // Round indicator
  let modeBorder, modeText, modeLabel
  if (roundType === 'SR') {
    modeBorder = 'border-broker-accent'; modeText = 'text-broker-accent'; modeLabel = 'Stock Round'
  } else if (roundType === 'OR') {
    modeBorder = 'border-amber-500'; modeText = 'text-amber-300'; modeLabel = 'Operating Round'
  } else {
    modeBorder = 'border-broker-accent'; modeText = 'text-broker-accent'; modeLabel = roundType || 'Setup'
  }

  // Hide/show toggle: one button hides all no-action cards, another shows all
  const noActionCards = cards.filter(c => c.type === 'corp' && !cardHasActions.has(c.id))
  const isFiltered = hiddenCount > 0

  function toggleFilter() {
    if (isFiltered) {
      // Show all
      _hiddenCards = new Set()
      setHiddenCards(new Set())
    } else {
      // Hide all no-action cards
      const toHide = new Set(noActionCards.map(c => c.id))
      _hiddenCards = toHide
      setHiddenCards(toHide)
      // Clamp card index to visible range
      const newVisible = cards.filter(c => !toHide.has(c.id))
      setCardIdx(i => Math.min(i, newVisible.length - 1))
    }
  }

  // Navigation dots
  const dots = (
    <div className="flex items-center justify-center gap-1 py-1.5 flex-shrink-0 flex-wrap">
      {visibleCards.map((card, i) => {
        const active = i === safeIdx
        const label = card.type === 'market' ? 'Mkt' : card.type === 'pregame' ? 'Pre' : card.label
        return (
          <button key={card.id} onClick={() => setCardIdx(i)}
            className={`rounded-full px-2 py-0.5 text-[9px] font-bold transition-all ${
              active ? 'ring-2 ring-white scale-105' : 'opacity-50'
            }`}
            style={{
              backgroundColor: card.color,
              color: card.textColor || '#fff',
              minWidth: 28,
            }}
            title={card.label}>
            {label}
          </button>
        )
      })}
      {noActionCards.length > 0 && (
        <button onClick={toggleFilter}
          className={`rounded-full px-2 py-0.5 text-[9px] font-bold transition-colors ${
            isFiltered ? 'bg-broker-accent text-white' : 'bg-broker-surface text-broker-text-muted hover:text-white'
          }`}
          title={isFiltered ? 'Show all cards' : 'Show only my corps'}>
          {isFiltered ? `+${hiddenCount}` : '⚡'}
        </button>
      )}
    </div>
  )

  // Train roster (collapsible, always available)
  const trainRoster = <TrainRoster game={game} fmt={fmt} />

  return (
    <div className="bg-broker-bg text-white flex flex-col min-h-screen">
      <TopBar game={game} fmt={fmt} rt={rt} isSR={isSR} isOR={isOR} me={me}
        onChangePlayer={() => setPlayerId(null)} />

      <div className="flex-1 overflow-y-auto p-3"
        onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div className="max-w-2xl mx-auto">
        {/* Round + dots + card */}
        <div className={`border-l-2 ${modeBorder} pl-3 mb-1`}>
          <span className={`text-xs font-bold ${modeText}`}>{modeLabel}</span>
        </div>
        {dots}
        {renderCard()}
        {/* Train roster at bottom */}
        <div className="mt-4">{trainRoster}</div>
        </div>
      </div>
    </div>
  )
}

function TopBar({ game, fmt, rt, isSR, isOR, me, onChangePlayer }) {
  const phaseName = game.phaseManager?.phases?.[game.phaseManager.currentIndex]?.name || '1'
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 bg-broker-surface border-b border-broker-border flex-shrink-0">
      <button onClick={() => useRoleStore.getState().reset()}
        className="text-broker-text-muted hover:text-white p-1 min-h-[36px] min-w-[36px] flex items-center justify-center">
        <IconBack />
      </button>
      <div className="flex items-center gap-1.5 ml-auto">
        {rt && (
          <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
            isSR ? 'bg-green-800 text-green-200' : isOR ? 'bg-amber-800 text-amber-200' : 'bg-broker-green text-white'
          }`}>{rt.roundType}</span>
        )}
        <span className="text-[10px] text-broker-text-muted">Ph{phaseName}</span>
        <button onClick={() => { const s = useGameStore.getState(); if (s.canUndo()) s.undo() }}
          className="text-broker-text-muted hover:text-white p-1 min-h-[36px] min-w-[36px] flex items-center justify-center"
          title="Undo">
          <IconUndo className="w-4 h-4" />
        </button>
        {me && onChangePlayer && (
          <button onClick={onChangePlayer}
            className="text-[10px] text-broker-text-muted hover:text-white px-1.5 py-0.5">Switch</button>
        )}
      </div>
    </div>
  )
}

function PlayerCard({ game, fmt, player, corps, shareSize, certLimit, playerCertCount, isMe, isSR, dispatch }) {
  const [actionCorpSym, setActionCorpSym] = useState(null)
  const nw = playerNetWorth(game, player.id)
  const certs = playerCertCount(game, player)

  const holdings = corps.map(c => {
    const pct = player.shares.filter(s => s.corpSym === c.sym && !s.isShort).reduce((s, x) => s + x.percent, 0)
    if (pct === 0) return null
    const pres = player.shares.some(s => s.corpSym === c.sym && s.isPresident)
    const sellable = player.shares.filter(s => s.corpSym === c.sym && !s.isPresident).reduce((s, x) => s + x.percent, 0)
    const price = c.price || corpPrice(game.stockMarket, c.sym) || 0
    return { sym: c.sym, corp: c, pct, pres, price, sellable }
  }).filter(Boolean)

  const privates = (game.companies || []).filter(c => c.ownerId === player.id && c.ownerType === 'player' && !c.closed)
  const totalShareValue = holdings.reduce((s, h) => s + h.price * (h.pct / shareSize), 0)

  const canAct = isMe && isSR && dispatch
  const actionTarget = actionCorpSym ? holdings.find(h => h.sym === actionCorpSym) : null

  return (
    <div className={`rounded-xl overflow-hidden border ${isMe ? 'border-blue-500/30' : 'border-white/10'} bg-slate-800/30`}>
      {/* Header */}
      <div className={`px-3 py-2 ${isMe ? 'bg-blue-900/40' : 'bg-slate-700/50'}`}>
        <div className="flex items-center justify-between">
          <span className="text-lg font-bold text-white">{player.name}</span>
          <div className="text-right">
            <div className="text-lg font-bold text-broker-cash">{fmt(player.cash)}</div>
            <div className="text-[10px] text-broker-text-muted">Net {fmt(nw)}</div>
          </div>
        </div>
      </div>

      {/* Holdings — tap row to sell (SR, own card) */}
      {holdings.length > 0 && (
        <div className="px-3 py-2 border-b border-white/10">
          <div className="space-y-1">
            {holdings.map(h => {
              const tappable = canAct && h.sellable > 0
              return (
                <button key={h.sym} disabled={!tappable}
                  onClick={tappable ? () => setActionCorpSym(h.sym) : undefined}
                  className={`w-full flex items-center justify-between py-0.5 ${tappable ? 'hover:bg-white/5 cursor-pointer rounded' : ''}`}>
                  <div className="flex items-center gap-2">
                    <CorpBadge sym={h.corp.sym} color={h.corp.color} textColor={h.corp.textColor}
                      stripeColor={h.corp.stripeColor} stripeTextColor={h.corp.stripeTextColor} />
                    <span className="text-xs text-white">{h.pct}%{h.pres ? '*' : ''}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-broker-text-muted">{fmt(h.price * (h.pct / shareSize))}</span>
                    {tappable && <span className="text-broker-text-muted text-xs">▸</span>}
                  </div>
                </button>
              )
            })}
          </div>
          <div className="text-[10px] text-broker-text-muted mt-1 text-right">
            Shares {fmt(totalShareValue)} · Certs {certs}/{certLimit}
          </div>
        </div>
      )}

      {/* Privates */}
      {privates.length > 0 && (
        <div className="px-3 py-2 border-b border-white/10">
          <div className="flex gap-2 flex-wrap">
            {privates.map(c => (
              <span key={c.sym} className="text-xs bg-broker-green/20 text-broker-accent px-2 py-0.5 rounded">
                {c.sym} {fmt(c.value)}
                {c.revenue > 0 && <span className="text-broker-text-muted ml-1">+{fmt(c.revenue)}</span>}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Debt */}
      {(player.debt || 0) > 0 && (
        <div className="px-3 py-2 text-xs text-red-300">Debt: {fmt(player.debt)}</div>
      )}

      {/* Sell action sheet */}
      {actionTarget && dispatch && (
        <ActionSheet
          title={<span className="flex items-center justify-center gap-2">
            <CorpBadge sym={actionTarget.corp.sym} color={actionTarget.corp.color} textColor={actionTarget.corp.textColor} />
            <span className="text-white">You hold {actionTarget.pct}%{actionTarget.pres ? ' (President)' : ''}</span>
          </span>}
          onClose={() => setActionCorpSym(null)}>
          {Array.from({ length: Math.floor(actionTarget.sellable / shareSize) }, (_, i) => {
            const pct = (i + 1) * shareSize
            return (
              <ActionButton key={pct} label={`Sell ${pct}%`} sublabel={fmt(actionTarget.price * (pct / shareSize))} variant="sell"
                onClick={() => { dispatch({ type: 'SELL_SHARES', playerId: player.id, corpSym: actionCorpSym, percent: pct }); setActionCorpSym(null) }} />
            )
          })}
        </ActionSheet>
      )}
    </div>
  )
}

function PregameCard({ game, me, fmt, roundType }) {
  const companies = (game.companies || []).filter(c => !c.closed)
  const myPrivates = companies.filter(c => c.ownerId === me?.id)
  const available = companies.filter(c => !c.ownerId)

  return (
    <div className="space-y-4">
      <div className="bg-broker-surface rounded-lg px-4 py-3 text-center">
        <div className="text-sm text-white font-medium">
          {game.title.pregame?.[0]?.label || 'Private Auction'}
        </div>
        <div className="text-xs text-broker-text-muted mt-1">
          Happening at the table. The Umpire records results.
        </div>
      </div>
      {me && (
        <div className="text-center">
          <span className="text-2xl font-bold text-broker-cash">{fmt(me.cash)}</span>
        </div>
      )}
      {myPrivates.length > 0 && (
        <div>
          <div className="text-xs text-broker-text-muted uppercase tracking-wider mb-1">Your Privates</div>
          {myPrivates.map(c => (
            <div key={c.sym} className="bg-broker-gold/10 border border-broker-gold/30 rounded-lg px-3 py-2 text-sm mb-1">
              <span className="font-bold text-broker-gold">{c.sym}</span>
              <span className="text-broker-text-muted ml-2">{fmt(c.value)}</span>
              {c.revenue > 0 && <span className="text-broker-accent ml-2">+{fmt(c.revenue)}/OR</span>}
            </div>
          ))}
        </div>
      )}
      {available.length > 0 && (
        <div>
          <div className="text-xs text-broker-text-muted uppercase tracking-wider mb-1">Available</div>
          {available.map(c => (
            <div key={c.sym} className="bg-broker-surface border border-broker-border rounded-lg px-3 py-2 text-sm mb-1">
              <span className="font-bold text-white">{c.sym}</span>
              <span className="text-broker-text-muted ml-2">{fmt(c.value)}</span>
              {c.revenue > 0 && <span className="text-broker-accent ml-2">+{fmt(c.revenue)}/OR</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
