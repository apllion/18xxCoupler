// PlayerShell — mode-aware player view with SR/OR routing, orientation detection,
// and landscape two-panel layout. Wraps SRView and ORView.

import { useState, useEffect } from 'react'
import { useGameData } from '../../hooks/useGameData.js'
import { useRoleStore } from '../../store/roleStore.js'
import { useGameStore } from '../../store/gameStore.js'
import { NumPadProvider, usePhysicalKeyboard } from '../input/NumPadContext.jsx'
import { IconBack, IconUndo } from '../shared/Icons.jsx'
import CorpBadge from '../shared/CorpBadge.jsx'
import { playerNetWorth } from '../../engine/rules/netWorth.js'
import SRView from './SRView.jsx'
import ORView from './ORView.jsx'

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
  const [isLandscape, setIsLandscape] = useState(false)

  // Orientation detection
  useEffect(() => {
    const mq = window.matchMedia('(orientation: landscape)')
    setIsLandscape(mq.matches)
    function onChange(e) { setIsLandscape(e.matches) }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  if (!baseData.game) return null

  const { game, fmt, corps, dispatch, isSR, isOR, rt, playerSharePercent, isPresident, certLimit } = baseData
  const me = game.players.find(p => p.id === playerId) || null

  const data = { game, fmt, me, myPlayerId: playerId, corps, dispatch }

  // Player selector if no player chosen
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

  // Compute holdings summary for compact panel
  const shareSize = game.title.shares?.[1] ?? 10
  const holdings = corps.map(c => {
    const pct = playerSharePercent(me, c.sym)
    if (pct === 0) return null
    const pres = isPresident(me, c.sym)
    return { sym: c.sym, corp: c, pct, pres }
  }).filter(Boolean)

  const twoPanel = isLandscape && hasPhysicalKeyboard

  // Active view based on round type
  const roundType = rt?.roundType
  let activeView, modeBorder, modeText, modeLabel

  if (roundType === 'SR') {
    activeView = <SRView {...data} />
    modeBorder = 'border-broker-accent'
    modeText = 'text-broker-accent'
    modeLabel = 'Stock Round'
  } else if (roundType === 'OR') {
    activeView = <ORView {...data} />
    modeBorder = 'border-amber-500'
    modeText = 'text-amber-300'
    modeLabel = 'Operating Round'
  } else {
    // Pregame, MR, CR, or unknown — show pregame view as default
    activeView = <PregameView game={game} me={me} fmt={fmt} roundType={roundType} />
    modeBorder = 'border-broker-accent'
    modeText = 'text-broker-accent'
    modeLabel = roundType || 'Setup'
  }

  return (
    <div className={`bg-broker-bg text-white flex flex-col ${twoPanel ? 'h-screen' : 'min-h-screen'}`}>
      <TopBar game={game} fmt={fmt} rt={rt} isSR={isSR} isOR={isOR} me={me}
        onChangePlayer={() => setPlayerId(null)} />

      {twoPanel ? (
        /* Landscape + keyboard: two-panel layout — fixed height, panels scroll independently */
        <div className="flex-1 flex min-h-0">
          {/* Left panel: compact holdings */}
          <div className="w-[40%] border-r border-broker-border overflow-y-auto p-3">
            <PlayerHoldings game={game} me={me} fmt={fmt} holdings={holdings} corps={corps} shareSize={shareSize}
              certLimit={certLimit} playerCertCount={baseData.playerCertCount} />
          </div>
          {/* Right panel: active input area */}
          <div className="w-[60%] overflow-y-auto p-4">
            <div className={`border-l-2 ${modeBorder} pl-3 mb-2`}>
              <span className={`text-xs font-bold ${modeText}`}>{modeLabel}</span>
            </div>
            {activeView}
          </div>
        </div>
      ) : (
        /* Portrait: stacked layout */
        <div className="flex-1 overflow-y-auto p-4">
          {/* Compact holdings at top */}
          <PlayerHoldings game={game} me={me} fmt={fmt} holdings={holdings} corps={corps} shareSize={shareSize}
            certLimit={certLimit} playerCertCount={baseData.playerCertCount} compact />
          {/* Mode indicator */}
          <div className={`border-l-2 ${modeBorder} pl-3 mb-3 mt-3`}>
            <span className={`text-xs font-bold ${modeText}`}>{modeLabel}</span>
          </div>
          {activeView}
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
        <span className="text-[10px] bg-amber-900/60 text-amber-200 px-1.5 py-0.5 rounded">Math Mode</span>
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

  // Full holdings for landscape left panel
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

function PregameView({ game, me, fmt, roundType }) {
  const companies = (game.companies || []).filter(c => !c.closed)
  const myPrivates = companies.filter(c => c.ownerId === me?.id)
  const available = companies.filter(c => !c.ownerId)
  const isPregame = !roundType || roundType === 'Pregame'

  return (
    <div className="space-y-4">
      {/* Status message */}
      <div className="bg-broker-surface rounded-lg px-4 py-3 text-center">
        <div className="text-sm text-white font-medium">
          {isPregame
            ? (game.title.pregame?.[0]?.label || 'Private Auction')
            : roundType === 'MR' ? 'Merger Round'
            : roundType === 'CR' ? 'Corporate Round'
            : roundType
          }
        </div>
        <div className="text-xs text-broker-text-muted mt-1">
          {isPregame
            ? 'Happening at the table. The Umpire records results.'
            : 'This round type is managed at the table.'
          }
        </div>
      </div>

      {/* Player summary: cash + holdings */}
      {me && (
        <div className="text-center">
          <span className="text-2xl font-bold text-broker-cash">{fmt(me.cash)}</span>
          {me.shares.length > 0 && (
            <span className="text-xs text-broker-text-muted ml-3">{me.shares.length} certs</span>
          )}
        </div>
      )}

      {/* Privates */}
      {myPrivates.length > 0 && (
        <div>
          <div className="text-xs text-broker-text-muted uppercase tracking-wider mb-1">Your Privates</div>
          <div className="space-y-1">
            {myPrivates.map(c => (
              <div key={c.sym} className="bg-broker-gold/10 border border-broker-gold/30 rounded-lg px-3 py-2 text-sm">
                <span className="font-bold text-broker-gold">{c.sym}</span>
                <span className="text-broker-text-muted ml-2">{fmt(c.value)}</span>
                {c.revenue > 0 && <span className="text-broker-accent ml-2">+{fmt(c.revenue)}/OR</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {available.length > 0 && (
        <div>
          <div className="text-xs text-broker-text-muted uppercase tracking-wider mb-1">Available</div>
          <div className="space-y-1">
            {available.map(c => (
              <div key={c.sym} className="bg-broker-surface border border-broker-border rounded-lg px-3 py-2 text-sm">
                <span className="font-bold text-white">{c.sym}</span>
                <span className="text-broker-text-muted ml-2">{fmt(c.value)}</span>
                {c.revenue > 0 && <span className="text-broker-accent ml-2">+{fmt(c.revenue)}/OR</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
