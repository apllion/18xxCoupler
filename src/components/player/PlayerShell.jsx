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
import MarketCard from './MarketCard.jsx'
import CorpCard from './CorpCard.jsx'
import TrainRoster from './TrainRoster.jsx'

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
  const [isLandscape, setIsLandscape] = useState(false)
  const [cardIdx, setCardIdx] = useState(0)
  const [touchStart, setTouchStart] = useState(null)
  const [hiddenCards, setHiddenCards] = useState(_hiddenCards)

  useEffect(() => {
    const mq = window.matchMedia('(orientation: landscape)')
    setIsLandscape(mq.matches)
    function onChange(e) { setIsLandscape(e.matches) }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const { game, fmt, corps, dispatch, isSR, isOR, rt, playerSharePercent, isPresident, certLimit } = baseData || {}
  const me = game?.players?.find(p => p.id === playerId) || null
  const data = { game, fmt, me, myPlayerId: playerId, corps: corps || [], dispatch, isSR, isOR }

  // ── Build card sequence (must run before any return — hooks below) ──
  const shareSize = game?.title?.shares?.[1] ?? 10
  const holdings = (me && corps) ? corps.map(c => {
    const pct = playerSharePercent(me, c.sym)
    if (pct === 0) return null
    const pres = isPresident(me, c.sym)
    return { sym: c.sym, corp: c, pct, pres }
  }).filter(Boolean) : []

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

    // Corp cards: one per floated corp
    for (const sym of corpOrder) {
      const c = corps.find(x => x.sym === sym)
      if (c) list.push({ id: `corp-${sym}`, label: sym, color: c.color, textColor: c.textColor || '#fff', type: 'corp', sym })
    }

    return list
  }, [roundType, corpOrder.join(','), corps.length])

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

  const twoPanel = isLandscape && hasPhysicalKeyboard

  // Round indicator
  let modeBorder, modeText, modeLabel
  if (roundType === 'SR') {
    modeBorder = 'border-broker-accent'; modeText = 'text-broker-accent'; modeLabel = 'Stock Round'
  } else if (roundType === 'OR') {
    modeBorder = 'border-amber-500'; modeText = 'text-amber-300'; modeLabel = 'Operating Round'
  } else {
    modeBorder = 'border-broker-accent'; modeText = 'text-broker-accent'; modeLabel = roundType || 'Setup'
  }

  // Hide/show helpers
  function hideCard(cardId) {
    const next = new Set(hiddenCards).add(cardId)
    _hiddenCards = next
    setHiddenCards(next)
    // Move to next card (or previous if at end)
    if (visibleCards[safeIdx]?.id === cardId) {
      const nextVisible = visibleCards.filter(c => c.id !== cardId)
      const newIdx = Math.min(safeIdx, nextVisible.length - 1)
      setCardIdx(Math.max(0, newIdx))
    }
  }
  function showAllCards() {
    _hiddenCards = new Set()
    setHiddenCards(new Set())
  }

  // Navigation dots
  const dots = (
    <div className="flex items-center justify-center gap-1 py-2 flex-shrink-0 flex-wrap">
      {visibleCards.map((card, i) => {
        const active = i === safeIdx
        const label = card.type === 'market' ? 'Mkt' : card.type === 'pregame' ? 'Pre' : card.label
        const canHide = card.type === 'corp' && !cardHasActions.has(card.id)
        return (
          <span key={card.id} className="relative inline-flex">
            <button onClick={() => setCardIdx(i)}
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
            {canHide && active && (
              <button onClick={(e) => { e.stopPropagation(); hideCard(card.id) }}
                className="absolute -top-2 -right-2 w-3.5 h-3.5 rounded-full bg-red-900 text-red-300 text-[7px] leading-none flex items-center justify-center hover:bg-red-700"
                title="Hide">×</button>
            )}
          </span>
        )
      })}
      {hiddenCount > 0 && (
        <button onClick={showAllCards}
          className="rounded-full px-2 py-0.5 text-[9px] font-bold bg-broker-surface text-broker-text-muted hover:text-white transition-colors"
          title="Show all cards">
          +{hiddenCount}
        </button>
      )}
    </div>
  )

  // Train roster (collapsible, always available)
  const trainRoster = <TrainRoster game={game} fmt={fmt} />

  return (
    <div className={`bg-broker-bg text-white flex flex-col ${twoPanel ? 'h-screen' : 'min-h-screen'}`}>
      <TopBar game={game} fmt={fmt} rt={rt} isSR={isSR} isOR={isOR} me={me}
        onChangePlayer={() => setPlayerId(null)} />

      {twoPanel ? (
        <div className="flex-1 flex min-h-0">
          {/* Left panel: holdings */}
          <div className="w-[40%] border-r border-broker-border overflow-y-auto p-3">
            <PlayerHoldings game={game} me={me} fmt={fmt} holdings={holdings} corps={corps} shareSize={shareSize}
              certLimit={certLimit} playerCertCount={baseData.playerCertCount} />
            <div className="mt-3">{trainRoster}</div>
          </div>
          {/* Right panel: card sequence */}
          <div className="w-[60%] overflow-y-auto p-3"
            onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            <div className={`border-l-2 ${modeBorder} pl-3 mb-1`}>
              <span className={`text-xs font-bold ${modeText}`}>{modeLabel}</span>
            </div>
            {dots}
            {renderCard()}
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3"
          onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <PlayerHoldings game={game} me={me} fmt={fmt} holdings={holdings} corps={corps} shareSize={shareSize}
            certLimit={certLimit} playerCertCount={baseData.playerCertCount} compact />
          <div className={`border-l-2 ${modeBorder} pl-3 mb-1 mt-2`}>
            <span className={`text-xs font-bold ${modeText}`}>{modeLabel}</span>
          </div>
          {dots}
          {renderCard()}
          <div className="mt-4">{trainRoster}</div>
        </div>
      )}
    </div>
  )
}

function TopBar({ game, fmt, rt, isSR, isOR, me, onChangePlayer }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5 bg-broker-surface border-b border-broker-border flex-shrink-0">
      <button onClick={() => useRoleStore.getState().reset()}
        className="text-broker-text-muted hover:text-white p-1 min-h-[36px] min-w-[36px] flex items-center justify-center">
        <IconBack />
      </button>
      <span className="text-sm font-bold">{game.title.title}</span>
      {game.title.tier <= 1 && (
        <span className="text-[10px] bg-amber-900/60 text-amber-200 px-1.5 py-0.5 rounded">Open</span>
      )}
      {rt && (
        <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${
          isSR ? 'bg-green-800 text-green-200' : isOR ? 'bg-amber-800 text-amber-200' : 'bg-broker-green text-white'
        }`}>{rt.roundType}</span>
      )}
      <span className="text-xs text-broker-text-muted whitespace-nowrap">Ph{game.phaseManager?.phases?.[game.phaseManager.currentIndex]?.name || '1'}</span>
      {me && <span className="text-xs text-broker-cash font-bold whitespace-nowrap">{fmt(me.cash)}</span>}
      <div className="flex items-center gap-1 ml-auto">
        <button onClick={() => { const s = useGameStore.getState(); if (s.canUndo()) s.undo() }}
          className="text-broker-text-muted hover:text-white p-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center"
          title="Undo">
          <IconUndo className="w-4 h-4" />
        </button>
        {me && onChangePlayer && (
          <button onClick={onChangePlayer}
            className="text-xs text-broker-text-muted hover:text-white px-2 py-1 min-h-[36px]">Switch</button>
        )}
      </div>
    </div>
  )
}

function PlayerHoldings({ game, me, fmt, holdings, corps, shareSize, certLimit, playerCertCount, compact }) {
  const totalShareValue = holdings.reduce((s, h) => {
    const price = h.corp.price || 0
    return s + price * (h.pct / shareSize)
  }, 0)
  const certs = playerCertCount(game, me)

  if (compact) {
    return (
      <div className="space-y-1">
        <div className="flex items-center gap-3">
          <span className="text-lg font-bold">{me.name}</span>
          <span className="text-broker-cash font-bold">{fmt(me.cash)}</span>
          <span className="text-xs text-broker-text-muted">Net <span className="text-broker-cash">{fmt(playerNetWorth(game, me.id))}</span></span>
          <span className="text-xs text-broker-text-muted">Certs {certs}/{certLimit}</span>
        </div>
        {holdings.length > 0 && (
          <div className="flex gap-1 flex-wrap">
            {holdings.map(h => (
              <span key={h.sym} className="inline-flex items-center gap-0.5 text-xs">
                <CorpBadge sym={h.corp.sym} color={h.corp.color} textColor={h.corp.textColor}
                  stripeColor={h.corp.stripeColor} stripeTextColor={h.corp.stripeTextColor} />
                <span className="text-broker-text-muted">{h.pct}%{h.pres ? 'P' : ''}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div>
        <div className="text-lg font-bold">{me.name}</div>
        <div className="flex items-center gap-3 mt-1">
          <span className="text-2xl font-bold text-broker-cash">{fmt(me.cash)}</span>
          <div className="text-xs text-broker-text-muted space-y-0.5">
            <div>Shares: <span className="text-broker-cash/70">{fmt(totalShareValue)}</span></div>
            <div>Net: <span className="text-broker-cash">{fmt(playerNetWorth(game, me.id))}</span></div>
            <div>Certs: {certs}/{certLimit}</div>
          </div>
        </div>
      </div>
      {holdings.length > 0 && (
        <div className="space-y-1">
          {holdings.map(h => (
            <div key={h.sym} className="flex items-center justify-between bg-broker-bg rounded-lg px-2 py-1.5">
              <div className="flex items-center gap-2">
                <CorpBadge sym={h.corp.sym} color={h.corp.color} textColor={h.corp.textColor}
                  stripeColor={h.corp.stripeColor} stripeTextColor={h.corp.stripeTextColor} />
                <span className="text-sm">{h.pct}%{h.pres ? ' P' : ''}</span>
              </div>
              <span className="text-xs text-broker-text-muted">{fmt(h.corp.price)}</span>
            </div>
          ))}
        </div>
      )}
      {(game.companies || []).some(c => c.ownerId === me.id && c.ownerType === 'player' && !c.closed) && (
        <div>
          <div className="text-xs text-broker-text-muted mb-1">Privates</div>
          <div className="flex gap-1 flex-wrap">
            {(game.companies || []).filter(c => c.ownerId === me.id && c.ownerType === 'player' && !c.closed).map(c => (
              <span key={c.sym} className="text-xs bg-broker-green/30 text-broker-accent px-2 py-0.5 rounded">{c.sym}</span>
            ))}
          </div>
        </div>
      )}
      {(me.debt || 0) > 0 && (
        <div className="text-sm text-red-300">Debt: {fmt(me.debt)}</div>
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
