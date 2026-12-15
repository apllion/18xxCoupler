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
import { currentPhase, trainLimit } from '../../engine/phase.js'
import MarketCard from './MarketCard.jsx'
import CorpCard from './CorpCard.jsx'
import TrainRoster from './TrainRoster.jsx'
import ActionSheet, { ActionButton } from './ActionSheet.jsx'
import SRModeView from './SRModeView.jsx'
import ORModeView from './ORModeView.jsx'

export default function PlayerShell() {
  return (
    <NumPadProvider>
      <PlayerShellInner />
    </NumPadProvider>
  )
}

function PlayerShellInner() {
  const baseData = useGameData()
  const storedPlayerId = useRoleStore((s) => s.playerId)
  const [playerId, setPlayerId] = useState(storedPlayerId)
  const { hasPhysicalKeyboard } = usePhysicalKeyboard()
  const [cardIdx, setCardIdx] = useState(0)
  const [touchStart, setTouchStart] = useState(null)
  const [viewMode, setViewMode] = useState('auto') // 'auto' | 'browse'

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

    // Game card: always first — the anchor
    list.push({ id: 'game', label: 'Game', color: '#6366f1', type: 'game' })

    // Pregame card: auction, privates. Disappears after pregame.
    const isPregame = !roundType || roundType === 'Pregame'
    if (isPregame) {
      list.push({ id: 'pregame', label: 'Pre', color: '#a855f7', type: 'pregame' })
    }

    // Market card: always
    list.push({ id: 'market', label: 'Mkt', color: '#22c55e', type: 'market' })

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

  // Arrow key navigation + g to toggle back to mode-aware
  const cardsLen = cards.length
  useEffect(() => {
    function onKey(e) {
      if (e.target.tagName === 'INPUT') return
      if (e.key === 'ArrowLeft') setCardIdx(i => Math.max(0, i - 1))
      else if (e.key === 'ArrowRight') setCardIdx(i => Math.min(cardsLen - 1, i + 1))
      else if (e.key === 'g') setViewMode('auto')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cardsLen])

  const safeIdx = Math.min(cardIdx, cards.length - 1)
  const activeCard = cards[safeIdx]

  // Swipe handling
  function onTouchStart(e) { setTouchStart(e.touches[0].clientX) }
  function onTouchEnd(e) {
    if (touchStart === null) return
    const diff = e.changedTouches[0].clientX - touchStart
    if (diff > 60 && safeIdx > 0) setCardIdx(safeIdx - 1)
    else if (diff < -60 && safeIdx < cards.length - 1) setCardIdx(safeIdx + 1)
    setTouchStart(null)
  }

  // Render active card content
  function renderCard() {
    if (!activeCard) return null
    switch (activeCard.type) {
      case 'game':
        return <GameCard game={game} fmt={fmt} roundType={roundType} me={me} />
      case 'pregame':
        return <PregameCard game={game} fmt={fmt} me={me} />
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

  // ── Mode-aware routing ──
  const toggleBrowse = () => setViewMode(v => v === 'auto' ? 'browse' : 'auto')
  const modeData = { game, fmt, me, myPlayerId: playerId, corps: corps || [], dispatch, onToggleBrowse: toggleBrowse }

  if (viewMode === 'auto' && isSR) {
    return (
      <div className="bg-broker-bg text-white flex flex-col min-h-screen">
        <TopBar game={game} fmt={fmt} rt={rt} isSR={isSR} isOR={isOR} me={me}
          onChangePlayer={() => setPlayerId(null)} />
        <div className="flex-1 overflow-y-auto p-3">
          <div className="max-w-2xl mx-auto">
            <SRModeView {...modeData} />
          </div>
        </div>
      </div>
    )
  }

  if (viewMode === 'auto' && isOR) {
    return (
      <div className="bg-broker-bg text-white flex flex-col min-h-screen">
        <TopBar game={game} fmt={fmt} rt={rt} isSR={isSR} isOR={isOR} me={me}
          onChangePlayer={() => setPlayerId(null)} />
        <div className="flex-1 overflow-y-auto p-3">
          <div className="max-w-2xl mx-auto">
            <ORModeView {...modeData} />
          </div>
        </div>
      </div>
    )
  }

  // Navigation dots
  const dots = (
    <div className="flex items-center justify-center gap-1 py-1.5 flex-shrink-0 flex-wrap">
      {cards.map((card, i) => {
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
    </div>
  )

  // Train roster (collapsible, always available)
  // Train roster moved into GameCard

  return (
    <div className="bg-broker-bg text-white flex flex-col min-h-screen">
      <TopBar game={game} fmt={fmt} rt={rt} isSR={isSR} isOR={isOR} me={me}
        onChangePlayer={() => setPlayerId(null)} />

      <div className="flex-1 overflow-y-auto p-3"
        onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div className="max-w-2xl mx-auto">
        {/* Round + dots + card */}
        {dots}
        {renderCard()}
        {/* Train roster at bottom */}
        </div>
      </div>
    </div>
  )
}

function TopBar({ game, fmt, rt, isSR, isOR, me, onChangePlayer }) {
  const showSwitches = useRoleStore((s) => s.showRoleSwitches)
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
            isSR ? 'bg-green-800 text-green-200' : isOR ? 'bg-amber-800 text-amber-200' : rt.roundType === 'MR' ? 'bg-purple-800 text-purple-200' : 'bg-broker-green text-white'
          }`}>{rt.roundType}</span>
        )}
        <span className="text-[10px] text-broker-text-muted">Ph{phaseName}</span>
        <button onClick={() => { const s = useGameStore.getState(); if (s.canUndo()) s.undo() }}
          className="text-broker-text-muted hover:text-white p-1 min-h-[36px] min-w-[36px] flex items-center justify-center"
          title="Undo">
          <IconUndo className="w-4 h-4" />
        </button>
        {showSwitches && me && onChangePlayer && (
          <button onClick={onChangePlayer}
            className="text-[10px] text-broker-text-muted hover:text-white px-1.5 py-0.5">Switch</button>
        )}
        {showSwitches && (
          <button onClick={() => useRoleStore.getState().setRole('umpire')}
            className="text-[10px] text-broker-text-muted hover:text-white px-1.5 py-0.5">Umpire</button>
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
      {holdings.length === 0 && (
        <div className="px-3 py-2 border-b border-white/10">
          <div className="text-[10px] text-broker-text-muted">Certs {certs}/{certLimit}</div>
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
              <ActionButton key={pct} label={`Sell ${pct}%`} sublabel={`at ${fmt(actionTarget.price)}/share`} variant="sell"
                onClick={() => { dispatch({ type: 'SELL_SHARES', playerId: player.id, corpSym: actionCorpSym, percent: pct }); setActionCorpSym(null) }} />
            )
          })}
        </ActionSheet>
      )}
    </div>
  )
}

function GameCard({ game, fmt, roundType, me }) {
  const pm = game.phaseManager
  const phase = pm ? currentPhase(pm) : (game.title.phases || [])[0]
  const phaseName = phase?.name || '1'
  const limit = pm ? trainLimit(pm) : (phase?.trainLimit || 4)
  const tiles = phase?.tiles || ['yellow']
  const ors = phase?.operatingRounds || 1
  const bankCash = game.bank?.cash ?? 0

  const isPregame = !roundType || roundType === 'Pregame'

  return (
    <div className="rounded-xl overflow-hidden border border-white/10 bg-indigo-900/20">
      {/* Header */}
      <div className="px-3 py-2 bg-indigo-900/40">
        <div className="flex items-center justify-between">
          <span className="text-lg font-bold text-white">{game.title.title}</span>
          {game.title.tier <= 1 && (
            <span className="text-[10px] bg-amber-900/60 text-amber-200 px-1.5 py-0.5 rounded">Open</span>
          )}
        </div>
      </div>

      {/* Round + Phase */}
      <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between">
        <div>
          <span className="text-xs text-broker-text-muted">Round </span>
          <span className={`text-sm font-bold ${
            roundType === 'SR' ? 'text-green-400' : roundType === 'OR' ? 'text-amber-300' : 'text-white'
          }`}>{roundType || 'Pregame'}</span>
        </div>
        <div className="text-right">
          <span className="text-xs text-broker-text-muted">Phase </span>
          <span className="text-sm font-bold text-white">{phaseName}</span>
        </div>
      </div>

      {/* Phase details */}
      <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between">
        <div className="flex gap-1">
          {['yellow', 'green', 'brown', 'gray'].map(color => {
            const active = tiles.includes(color)
            const bg = { yellow: 'bg-yellow-500', green: 'bg-green-600', brown: 'bg-amber-800', gray: 'bg-gray-500' }[color]
            return (
              <span key={color}
                className={`text-[9px] px-1.5 py-0.5 rounded font-medium ${active ? `${bg} text-white` : 'bg-white/5 text-white/20'}`}>
                {color}
              </span>
            )
          })}
        </div>
        <div className="flex gap-3 text-xs text-broker-text-muted">
          <span>Limit <span className="text-white font-medium">{limit}</span></span>
          <span>{ors} OR{ors > 1 ? 's' : ''}</span>
        </div>
      </div>

      {/* Bank */}
      <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between">
        <span className="text-xs text-broker-text-muted">Bank</span>
        <span className="text-sm font-bold text-broker-cash">{fmt(bankCash)}</span>
      </div>

      {/* Setup notes (player-count specific) */}
      {game.title.setupNotes?.[game.players?.length] && (
        <div className="px-3 py-2 border-b border-white/10">
          <span className="text-[10px] text-amber-300">{game.title.setupNotes[game.players.length]}</span>
        </div>
      )}

      {/* Variant advice (shown when a variant is active) */}
      {game.title.activeVariant?.id && game.title.variants?.[game.title.activeVariant.id]?.advice && (
        <div className="px-3 py-2 border-b border-purple-500/30 bg-purple-900/20">
          <span className="text-[10px] text-purple-300">{game.title.activeVariant.label}: {game.title.variants[game.title.activeVariant.id].advice}</span>
        </div>
      )}

      {/* Train roster — always expanded on Game card */}
      <TrainRoster game={game} fmt={fmt} startExpanded />

      {/* Quick switch to Umpire (only if role switches enabled) */}
      {useRoleStore.getState().showRoleSwitches && (
        <div className="px-3 py-2 border-t border-white/10">
          <button onClick={() => useRoleStore.getState().setRole('umpire')}
            className="w-full text-xs text-broker-text-muted hover:text-white bg-broker-surface hover:bg-broker-surface-hover rounded-lg py-2">
            Umpire view
          </button>
        </div>
      )}
    </div>
  )
}

function PregameCard({ game, fmt, me }) {
  const companies = (game.companies || []).filter(c => !c.closed)
  const owned = companies.filter(c => c.ownerId)
  const available = companies.filter(c => !c.ownerId)

  return (
    <div className="rounded-xl overflow-hidden border border-white/10 bg-purple-900/20">
      {/* Header */}
      <div className="px-3 py-2 bg-purple-900/40">
        <span className="text-sm font-bold text-white">
          {game.title.pregame?.[0]?.label || 'Private Auction'}
        </span>
      </div>

      {/* Available privates */}
      {available.length > 0 && (
        <div className="px-3 py-2 border-b border-white/10">
          <div className="text-[10px] text-broker-text-muted mb-1">Available</div>
          <div className="space-y-1">
            {available.map(c => (
              <div key={c.sym} className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">{c.sym}</span>
                <div className="flex items-center gap-2">
                  <span className="text-broker-cash">{fmt(c.value)}</span>
                  {c.revenue > 0 && <span className="text-broker-text-muted">+{fmt(c.revenue)}/OR</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sold privates */}
      {owned.length > 0 && (
        <div className="px-3 py-2">
          <div className="text-[10px] text-broker-text-muted mb-1">Sold</div>
          <div className="space-y-1">
            {owned.map(c => {
              const owner = game.players.find(p => p.id === c.ownerId)
              // Find actual purchase price from action log
              const buyAction = (game.actionLog || []).find(e =>
                e.action.type === 'BUY_PRIVATE' && e.action.companySym === c.sym
              )
              const paidPrice = buyAction?.action?.price || c.value
              const ba = buyAction?.action
              const grants = []
              if (ba?.grantedCorpSym) grants.push(`20%P ${ba.grantedCorpSym}`)
              if (ba?.grantedShareCorpSym) grants.push(`10% ${ba.grantedShareCorpSym}`)
              if (ba?.grantedSecondShareCorpSym) grants.push(`10% ${ba.grantedSecondShareCorpSym}`)
              if (ba?.treasuryGrantedCorps) {
                for (const sym of ba.treasuryGrantedCorps) {
                  if (sym) grants.push(`10% ${sym} → ${c.sym}`)
                }
              }
              // Entity treasury summary
              const hasEntity = c.entityShares && c.entityShares.length > 0
              return (
                <div key={c.sym} className="text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-white/60">{c.sym}</span>
                    <span className="text-broker-text-muted">
                      {owner?.name || c.ownerId} · {fmt(paidPrice)}
                    </span>
                  </div>
                  {grants.length > 0 && (
                    <div className="text-[10px] text-broker-cash pl-2">→ {grants.join(', ')}</div>
                  )}
                  {hasEntity && (
                    <div className="text-[10px] text-amber-400 pl-2">
                      Treasury: {fmt(c.entityCash)} · {c.entityShares.map(s => `${s.percent}% ${s.corpSym}`).join(', ')}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {available.length === 0 && owned.length > 0 && (
        <div className="px-3 py-2 text-center text-xs text-broker-text-muted">
          All privates sold
        </div>
      )}
    </div>
  )
}
