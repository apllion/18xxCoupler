// BrokerOverview — Modern slim overview. Broker theme colors, clean typography.

import { useState } from 'react'
import { useOverviewData, playerSharePercent, playerCertCount, isPresident } from './useOverviewData.js'
import { playerNetWorth } from '../../engine/rules/netWorth.js'
import { checkReminders } from '../../engine/reminders.js'
import { useUIStore } from '../../store/uiStore.js'
import { useRoleStore } from '../../store/roleStore.js'
import { ActionPanel } from './ActionPanel.jsx'
import { ContextBar } from './ContextBar.jsx'
import { InlineEdit } from './InlineEdit.jsx'
import { IconUndo, IconRedo } from '../shared/Icons.jsx'
import { CorpBadge } from '../shared/CorpBadge.jsx'
import { ipoPercent, marketPercent, ipoHasCerts, marketHasCerts } from '../../engine/certificate.js'

const PHASE_COLORS = {
  yellow: '#FFF500', green: '#237333', brown: '#8B4513', grey: '#808080', gray: '#808080',
  black: '#333', red: '#d81e3e', blue: '#0189d1', purple: '#800080', white: '#ccc',
  orange: '#e67e22', renovated: '#2ecc71',
}
function phaseColor(name) {
  const lower = (name || '').toLowerCase()
  return PHASE_COLORS[lower] || Object.entries(PHASE_COLORS).find(([k]) => lower.includes(k))?.[1] || '#ccc'
}

export default function BrokerOverview() {
  const d = useOverviewData()
  const [activeReminder, setActiveReminder] = useState(null) // { id, message, severity, action?, targetRound }

  if (!d.game) return null
  const { game, fmt, phase, label: _label, limit, corps, unfloated, depotGroups, lastRevenue, corpPrivates, playerPrivates, lastAction, selPlayer, selCorp, curRow, setCurRow, curCol, setCurCol, panel, setPanel, revenueInput, setRevenueInput, revRef, rootRef, cursorRef, actionActivateRef, headerActivateRef, panelActivateRef, onKeyDown, closePanel, doAction, activeRegion, selActionIdx, headerIdx, headerItems, panelItemIdx, panelSubRegion, panelSelectedCorp, setPanelSelectedCorp, setPanelSubRegion, setPanelItemIdx, inReplay, fullLog, enterReplay, exitReplay, replayTo, enterWhatIf, isWhatIf, exitWhatIf, canUndo, undo, canRedo, redo, isSR, isOR, isPre, superUmpire } = d
  const su = superUmpire
  const limitMode = useUIStore((s) => s.autoConfig.limitMode)
  const enabledReminders = useUIStore((s) => s.reminders)
  const showRoleSwitches = useRoleStore((s) => s.showRoleSwitches)

  const curIdx = game.actionLog.length - 1

  function handleRoundChange(rType) {
    const fromRound = game.roundTracker?.roundType || 'SR'
    if (limitMode === 'ignore') {
      setActiveReminder(null)
      doAction({ type: 'ROUND_BOUNDARY', profile: rType })
      return
    }
    const reminders = !activeReminder ? checkReminders(game, fromRound, rType, enabledReminders) : []
    if (reminders.length > 0) {
      setActiveReminder({ ...reminders[0], targetRound: rType })
      if (limitMode === 'block') return  // block: show reminder, don't dispatch
      // warn: show reminder and dispatch
    } else {
      setActiveReminder(null)
    }
    doAction({ type: 'ROUND_BOUNDARY', profile: rType })
  }

  function dismissReminder() {
    setActiveReminder(null)
  }

  // Register header d-pad activation callback
  headerActivateRef.current = (item) => {
    if (item?.type === 'round') handleRoundChange(item.roundType)
    if (item?.type === 'undo') { if (canUndo()) undo() }
    if (item?.type === 'redo') { if (canRedo()) redo() }
    if (item?.type === 'settings') setPanel(panel === 'settings' ? null : 'settings')
  }

  const isHeaderActive = activeRegion === 'header'

  return (
    <div ref={rootRef} tabIndex={0} onKeyDown={onKeyDown}
      onClick={(e) => { if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT') rootRef.current?.focus() }}
      className={`text-sm select-none h-full flex flex-col bg-broker-bg outline-none ${su ? 'ring-2 ring-orange-500/50' : ''}`}>

      {/* Header */}
      <div className={`px-3 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 flex-shrink-0 border-b ${
        isSR ? 'bg-green-900/20 border-green-800/30' : isOR ? 'bg-amber-900/20 border-amber-800/30' : game.roundTracker?.roundType === 'MR' ? 'bg-purple-900/20 border-purple-800/30' : 'bg-broker-surface border-broker-border'
      }`}>
        <span className="font-bold text-base text-white">{game.title.title}</span>
        {game.title.tier <= 1 && (
          <span className="text-[10px] bg-amber-900/60 text-amber-200 px-1.5 py-0.5 rounded">Open</span>
        )}
        {(() => {
          const counts = {}
          for (const e of (game.actionLog || [])) {
            if (e.action.type === 'ROUND_BOUNDARY' || e.action.type === 'SET_ROUND') {
              const rt = e.action.profile || e.action.roundType
              counts[rt] = (counts[rt] || 0) + 1
            }
          }
          const floatedCorps = game.corporations.filter(c => c.floated)
          const allOperated = floatedCorps.length === 0 || floatedCorps.every(c => c.operated)
          const orIncomplete = isOR && !allOperated && !su
          return (
          <div className="flex">
            {(game.roundTracker?.roundTypes || ['SR', 'OR']).map((rType, ri) => {
              const count = counts[rType] || 0
              const active = rType === game.roundTracker?.roundType
              const hl = isHeaderActive && headerIdx === ri
              const blocked = orIncomplete && limitMode === 'block'
              const colors = blocked && !active
                ? 'bg-broker-surface text-broker-text-muted/40 cursor-not-allowed'
                : active
                ? rType === 'SR' ? 'bg-green-800 text-green-200'
                  : rType === 'OR' ? 'bg-amber-800 text-amber-200'
                  : rType === 'MR' ? 'bg-purple-800 text-purple-200'
                  : rType === 'Pregame' ? 'bg-broker-green text-white'
                  : 'bg-blue-800 text-blue-200'
                : 'bg-broker-surface-hover text-broker-text-muted hover:text-white'
              return (
                <button key={rType}
                  onClick={() => {
                    if (blocked) return
                    if (active && rType !== 'OR') return
                    if (active && !allOperated) return
                    handleRoundChange(rType)
                  }}
                  className={`text-sm font-medium px-2 py-1 min-h-[32px] first:rounded-l last:rounded-r border-r border-broker-border last:border-r-0 transition-colors ${colors} ${hl ? 'outline outline-2 outline-broker-gold -outline-offset-2' : ''}`}
                >{rType}{count > 0 && <span className="text-[9px] opacity-60 ml-0.5">{count}</span>}</button>
              )
            })}
          </div>
          )})()}
        <span className="text-xs text-broker-text-muted whitespace-nowrap">Ph<span style={{ color: phaseColor(phase.name) }} className="font-medium">{phase.name}</span> L{limit}</span>
        <span className={`text-xs font-medium whitespace-nowrap ${game.bank.cash <= 0 ? 'text-red-400' : 'text-broker-cash'}`}>Bank <InlineEdit value={game.bank.cash} enabled={su} onSave={v => doAction({ type: 'SET_CASH', entityId: 'bank', entityType: 'bank', value: v })}>{fmt(game.bank.cash)}</InlineEdit></span>
        {inReplay && <span className="text-[10px] font-medium text-amber-300 bg-amber-900/40 px-1.5 py-0.5 rounded whitespace-nowrap">{curIdx + 1}/{fullLog.length}</span>}
        <div className="flex items-center gap-1 ml-auto">
          {(() => { const rLen = (game.roundTracker?.roundTypes || ['SR', 'OR']).length; return (<>
          <button onClick={() => canUndo() && undo()} className={`text-broker-text-muted hover:text-white p-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center ${isHeaderActive && headerIdx === rLen ? 'outline outline-2 outline-broker-gold -outline-offset-2 rounded' : ''}`} title="Undo"><IconUndo className="w-4 h-4" /></button>
          <button onClick={() => canRedo() && redo()} className={`text-broker-text-muted hover:text-white p-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center ${isHeaderActive && headerIdx === rLen + 1 ? 'outline outline-2 outline-broker-gold -outline-offset-2 rounded' : ''}`} title="Redo"><IconRedo className="w-4 h-4" /></button>
          <button onClick={() => setPanel(panel === 'settings' ? null : 'settings')} className={`text-xs text-broker-text-muted hover:text-white bg-broker-surface-hover px-2 py-1 rounded min-h-[36px] flex items-center ${isHeaderActive && headerIdx === rLen + 2 ? 'outline outline-2 outline-broker-gold -outline-offset-2' : ''}`}>Settings</button>
          </>)})()}
          {showRoleSwitches && (
            <>
              <span className="text-broker-border">│</span>
              {game.players.map(p => (
                <button key={p.id} onClick={() => { useRoleStore.getState().setRole('player'); useRoleStore.getState().setPlayerId(p.id) }}
                  className="text-[10px] text-broker-text-muted hover:text-white px-1 py-0.5 min-h-[28px]" title={`Switch to ${p.name}`}>
                  {p.name.slice(0, 4)}
                </button>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Reminder banner */}
      {activeReminder && (
        <div className={`border-b px-3 py-1.5 flex items-center justify-between flex-shrink-0 ${
          activeReminder.severity === 'critical' ? 'bg-red-900/80 border-red-600' :
          activeReminder.severity === 'warning' ? 'bg-yellow-900/80 border-yellow-600' :
          'bg-blue-900/80 border-blue-600'
        }`}>
          <span className={`text-sm ${
            activeReminder.severity === 'critical' ? 'text-red-200' :
            activeReminder.severity === 'warning' ? 'text-yellow-200' : 'text-blue-200'
          }`}>{activeReminder.message}</span>
          <div className="flex gap-2">
            {activeReminder.action && (
              <button onClick={(e) => { e.stopPropagation(); doAction({ type: activeReminder.action.type }); dismissReminder() }}
                className="text-xs bg-white/20 hover:bg-white/30 text-white px-2 py-1 rounded font-medium min-h-[28px]">
                {activeReminder.action.label}
              </button>
            )}
            <button onClick={(e) => { e.stopPropagation(); e.preventDefault(); dismissReminder() }} className="text-xs text-white/60 hover:text-white px-1 min-w-[28px] min-h-[28px]">&times;</button>
          </div>
        </div>
      )}

      {/* Mode indicator banners */}
      {isWhatIf && (
        <div className="bg-amber-900 border-b border-amber-600 px-3 py-1.5 flex items-center justify-between flex-shrink-0">
          <span className="text-amber-200 text-sm font-bold">WHAT-IF — exploring, nothing saved</span>
          <div className="flex gap-2">
            <button onClick={() => exitWhatIf(true)} className="text-xs bg-amber-700 hover:bg-amber-600 text-white px-2 py-0.5 rounded">Discard</button>
            <button onClick={() => exitWhatIf(false)} className="text-xs text-amber-300 hover:text-white px-2">Keep</button>
          </div>
        </div>
      )}
      {inReplay && !isWhatIf && (
        <div className="bg-blue-900 border-b border-blue-600 px-3 py-1.5 flex items-center justify-between flex-shrink-0">
          <span className="text-blue-200 text-sm font-bold">REPLAY {curIdx + 1}/{fullLog.length} — {lastAction?.description || 'Game start'}</span>
          <div className="flex gap-2">
            <button onClick={() => { exitReplay(); enterWhatIf() }} className="text-xs bg-amber-700 hover:bg-amber-600 text-white px-2 py-0.5 rounded">What-if</button>
            <button onClick={() => exitReplay()} className="text-xs bg-blue-700 hover:bg-blue-600 text-white px-2 py-0.5 rounded">Exit</button>
          </div>
        </div>
      )}

      {/* Pregame: show available privates */}
      {isPre && (game.companies || []).some(c => !c.closed) && (
        <div className="bg-broker-surface border-b border-broker-border px-3 py-2 flex-shrink-0">
          <div className="text-[10px] text-broker-text-muted uppercase tracking-widest mb-1.5">
            {game.title.pregame?.[0]?.label || 'Private Companies'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(game.companies || []).filter(c => !c.closed).map(c => {
              const owned = !!c.ownerId
              const owner = owned ? game.players.find(p => p.id === c.ownerId)?.name : null
              return (
                <button key={c.sym}
                  onClick={() => !owned && setPanel('buyprivate')}
                  className={`text-xs rounded px-2 py-1.5 text-left transition-colors ${
                    owned
                      ? 'bg-broker-gold/10 border border-broker-gold/30 text-broker-gold cursor-default'
                      : 'bg-broker-surface-hover border border-broker-border hover:border-broker-gold/40 text-white cursor-pointer'
                  }`}>
                  <span className="font-bold">{c.sym}</span>
                  <span className="text-broker-text-muted ml-1">{fmt(c.value)}</span>
                  {c.revenue > 0 && <span className="text-broker-accent ml-1">+{fmt(c.revenue)}</span>}
                  {owner && <span className="text-broker-gold ml-1">{owner}</span>}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Matrix */}
      <div className="flex-1 overflow-auto relative">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-20">
            <tr className="bg-broker-surface text-broker-text-muted">
              <th className="text-left px-2 py-1 sticky left-0 bg-broker-surface z-30 min-w-[90px] font-medium">Player</th>
              <th className="px-2 text-right min-w-[50px] font-bold text-broker-cash">Cash</th>
              <th className="px-2 text-right min-w-[50px] font-medium text-broker-cash/60">Liq</th>
              <th className="px-2 text-center min-w-[36px] font-medium">Cert</th>
              {game.title.taxThresholds && <th className="px-1 text-center text-[10px] font-medium text-red-400">Tax</th>}
              {corps.map((c, ci) => (
                <th key={c.sym} className={`px-1 py-1 text-center min-w-[48px] cursor-pointer bg-broker-surface ${ci === curCol ? '!bg-broker-surface-hover' : ''} ${!c.ipoed ? 'opacity-30' : ''} ${c.operated ? 'border-b-2 border-green-500' : ''}`}
                  onClick={() => setCurCol(ci)}>
                  <CorpBadge sym={c.sym} color={c.color} textColor={c.textColor} stripeColor={c.stripeColor} stripeTextColor={c.stripeTextColor} size="xs" />{(() => {
                    if (!c.ipoed) return null
                    const shareSize = game.title.shares?.[1] ?? 10
                    const avail = ipoPercent(c) + marketPercent(c)
                    if (avail === 0) return <span className="text-[8px] ml-0.5" title="Sold out">&#x25B2;</span>
                    if (avail <= shareSize) return <span className="text-[8px] ml-0.5 opacity-70" title="One share from sold out">&#x25AA;</span>
                    return null
                  })()}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {game.players.map((p, pi) => {
              const isRow = pi === curRow
              return (
                <tr key={p.id} className={`border-t border-broker-border/30 ${isRow ? 'bg-broker-surface-hover/50' : ''} hover:bg-broker-surface-hover/30`}>
                  <td className={`px-2 py-1 sticky left-0 z-10 cursor-pointer ${isRow ? 'bg-broker-surface-hover/50' : 'bg-broker-bg'} ${p.id === game.priorityDeal ? 'text-broker-gold font-bold' : 'text-broker-text font-medium'}`}
                    onClick={() => setCurRow(pi)}>
                    <div>{game.title.priorityOrder === 'full'
                      ? <><span className="text-broker-text-muted text-[10px] mr-1">{pi + 1}</span>{p.name}</>
                      : p.name}{p.id === game.priorityDeal && game.title.priorityOrder !== 'full' && ' ★'}</div>
                    {/* Player-owned privates */}
                    {playerPrivates[p.id]?.length > 0 && (
                      <div className="text-[9px] text-broker-gold leading-tight">{playerPrivates[p.id].map(c => c.sym).join(' ')}</div>
                    )}
                    {/* Player-held strategy cards */}
                    {p.cards?.length > 0 && (
                      <div className="flex gap-0.5 mt-0.5">{p.cards.map(c => (
                        <span key={c.id} className={`w-2 h-2 rounded-full inline-block ${c.used ? 'opacity-30' : ''}`}
                          style={{ backgroundColor: c.color === 'white' ? '#e5e5e5' : c.color }}
                          title={`${c.name}${c.used ? ' (used)' : ''}`} />
                      ))}</div>
                    )}
                  </td>
                  <td className="px-2 text-right font-bold text-broker-cash">
                    <InlineEdit value={p.cash} enabled={su}                      onSave={v => doAction({ type: 'SET_CASH', entityId: p.id, entityType: 'player', value: v })}>
                      {fmt(p.cash)}
                    </InlineEdit>
                    {p.debt > 0 && <div className="text-red-400 text-[10px] font-bold">debt {fmt(p.debt)}</div>}
                  </td>
                  <td className="px-2 text-right text-broker-cash/60 text-xs">{fmt(playerNetWorth(game, p.id))}</td>
                  <td className={`px-2 text-center ${playerCertCount(game, p) > game.certLimit ? 'text-red-400 font-bold' : 'text-broker-text-muted'}`}>{playerCertCount(game, p)}/{game.certLimit}</td>
                  {game.title.taxThresholds && (() => {
                    let totalTax = 0
                    for (const c of corps) {
                      const pct = playerSharePercent(p, c.sym)
                      for (const t of game.title.taxThresholds) {
                        if (pct >= t.minPercent && pct <= t.maxPercent) { totalTax += t.tax; break }
                      }
                    }
                    return totalTax > 0 ? (
                      <td className="px-1 text-red-400 text-[10px] font-bold">T{totalTax}</td>
                    ) : <td className="px-1" />
                  })()}
                  {corps.map((c, ci) => {
                    const pct = playerSharePercent(p, c.sym)
                    const pres = isPresident(p, c.sym)
                    // Check if player indirectly controls this corp via a corp they preside
                    const indirectPres = !pres && pct === 0 && game.corporations.some(h =>
                      isPresident(p, h.sym) && (h.sharesHeld || []).some(s => s.corpSym === c.sym && s.isPresident)
                    )
                    const isCursor = pi === curRow && ci === curCol
                    return (
                      <td key={c.sym} ref={isCursor ? cursorRef : undefined}
                        className={`px-2 text-center cursor-pointer ${isCursor ? 'bg-broker-surface-hover outline outline-2 outline-broker-gold -outline-offset-2' : ci === curCol ? 'bg-broker-surface-hover/20' : ''} ${su && pct > 0 ? 'hover:ring-1 hover:ring-orange-400/50' : ''}`}
                        onClick={() => {
                          setCurRow(pi); setCurCol(ci)
                          if (su) setPanel('movecert')
                        }}>
                        {indirectPres ? <span className="text-cyan-400/60 text-[10px]">P</span>
                          : pct === 0 ? <span className="text-broker-text-muted/20">·</span>
                          : <span className={pres ? 'text-white font-bold' : 'text-broker-text'}>{pct}%{pres && 'P'}</span>}
                      </td>
                    )
                  })}
                </tr>
              )
            })}

            {/* Entity treasury rows (1871 UB, 1880 Foreign Investors) */}
            {(game.companies || []).filter(c => c.entityShares && !c.closed && c.ownerId).map(entity => {
              const eOwner = game.players.find(p => p.id === entity.ownerId)
              return (
                <tr key={`entity-${entity.sym}`} className="border-t border-broker-border/30 bg-amber-900/10">
                  <td className="px-2 py-1 sticky left-0 z-10 bg-broker-bg">
                    <div className="text-xs font-bold text-amber-400">{entity.sym}</div>
                    <div className="text-[9px] text-broker-text-muted">{eOwner?.name}</div>
                  </td>
                  <td className="px-2 text-right font-bold text-amber-400 text-xs">{fmt(entity.entityCash)}</td>
                  <td className="px-2" />
                  <td className="px-2" />
                  {game.title.taxThresholds && <td />}
                  {corps.map((c, ci) => {
                    const epct = entity.entityShares
                      .filter(s => s.corpSym === c.sym)
                      .reduce((sum, s) => sum + s.percent, 0)
                    const ePres = entity.entityShares.some(s => s.corpSym === c.sym && s.isPresident)
                    return (
                      <td key={ci} className={`px-2 text-center text-xs ${ci === curCol ? 'bg-broker-surface-hover/30' : ''}`}>
                        {epct > 0 && <span className={`font-bold ${ePres ? 'text-amber-300' : 'text-amber-400/70'}`}>{ePres ? 'P' : ''}{epct}%</span>}
                      </td>
                    )
                  })}
                </tr>
              )
            })}

            {/* Separator */}
            <tr><td colSpan={4 + (game.title.taxThresholds ? 1 : 0) + corps.length} className="h-px bg-broker-border"></td></tr>

            {/* Corp rows — extra rows navigable via numpad */}
            {(() => { let _ri = game.players.length; return (<>
            <BRow extraCols={game.title.taxThresholds ? 1 : 0} l="Price" corps={corps} cc={curCol} cr={curRow} ri={_ri++} cursorRef={cursorRef} r={c => !c.ipoed ? '' :
              <InlineEdit value={`${c.pos?.row ?? 0},${c.pos?.col ?? 0}`} type="text" enabled={su}                onSave={v => { const [r, cl] = v.split(',').map(Number); if (!isNaN(r) && !isNaN(cl)) doAction({ type: 'SET_MARKET_POSITION', corpSym: c.sym, row: r, col: cl }) }}>
                <span className="text-white font-medium">{fmt(c.price)}</span>
              </InlineEdit>} />
            <BRow extraCols={game.title.taxThresholds ? 1 : 0} l="Par" corps={corps} cc={curCol} cr={curRow} ri={_ri++} cursorRef={cursorRef} r={c => !c.ipoed ? '' :
              <InlineEdit value={c.parPrice} enabled={su}                onSave={v => doAction({ type: 'SET_CORP_FIELD', corpSym: c.sym, field: 'parPrice', value: v })}>
                <span className="text-broker-text-muted">{fmt(c.parPrice)}</span>
              </InlineEdit>} />
            <BRow extraCols={game.title.taxThresholds ? 1 : 0} l="Treasury" highlight corps={corps} cc={curCol} cr={curRow} ri={_ri++} cursorRef={cursorRef} r={c => !c.ipoed ? '' :
              <InlineEdit value={c.cash} enabled={su}                onSave={v => doAction({ type: 'SET_CASH', entityId: c.sym, entityType: 'corporation', value: v })}>
                <span className={c.cash < 0 ? 'text-red-400' : 'text-broker-cash font-bold'}>{fmt(c.cash)}</span>
              </InlineEdit>} />
            <BRow extraCols={game.title.taxThresholds ? 1 : 0} l="IPO" corps={corps} cc={curCol} cr={curRow} ri={_ri++} cursorRef={cursorRef} r={c => ipoPercent(c) < 100 ?
              <InlineEdit value={ipoPercent(c)} enabled={su}                onSave={v => doAction({ type: 'SET_CORP_FIELD', corpSym: c.sym, field: 'ipoShares', value: v })}>
                {ipoPercent(c)}%
              </InlineEdit> : ''} />
            <BRow extraCols={game.title.taxThresholds ? 1 : 0} l="Pool" corps={corps} cc={curCol} cr={curRow} ri={_ri++} cursorRef={cursorRef} r={c => marketHasCerts(c) ?
              <InlineEdit value={marketPercent(c)} enabled={su}                onSave={v => doAction({ type: 'SET_CORP_FIELD', corpSym: c.sym, field: 'marketShares', value: v })}>
                <span className="text-amber-400">{marketPercent(c)}%</span>
              </InlineEdit> : ''} />
            <BRow extraCols={game.title.taxThresholds ? 1 : 0} l="Trains" corps={corps} cc={curCol} cr={curRow} ri={_ri++} cursorRef={cursorRef} onClick={(sym, ci) => { setCurCol(ci); setPanel('train') }} r={c => {
              if (!c.floated) return ''
              if (c.trains.length === 0) return <span className="text-red-400 font-bold">none</span>
              return <span className="font-medium text-white">{c.trains.map(t => t.name).join(' ')}</span>
            }} />
            <BRow extraCols={game.title.taxThresholds ? 1 : 0} l="Revenue" corps={corps} cc={curCol} cr={curRow} ri={_ri++} cursorRef={cursorRef} onClick={(sym, ci) => { setCurCol(ci); setPanel(panel === 'revenue' ? null : 'revenue'); if (panel !== 'revenue') setTimeout(() => revRef.current?.focus(), 50) }} r={c => {
              if (!c.floated) return ''
              const rev = lastRevenue[c.sym]
              if (!rev) return ''
              const color = rev.type === 'WITHHOLD_DIVIDEND' ? 'text-red-400' : 'text-green-400'
              return <span className={color}>{rev.type === 'WITHHOLD_DIVIDEND' ? 'W' : rev.type === 'HALF_DIVIDEND' ? 'H' : ''} {fmt(rev.amount)}</span>
            }} />
            <BRow extraCols={game.title.taxThresholds ? 1 : 0} l="Tokens" corps={corps} cc={curCol} cr={curRow} ri={_ri++} cursorRef={cursorRef}
              onClick={(sym, ci) => { setCurCol(ci); setPanel(panel === 'token' ? null : 'token') }}
              r={c => !c.floated ? '' :
              <InlineEdit value={c.tokensPlaced} enabled={su}                onSave={v => doAction({ type: 'SET_CORP_FIELD', corpSym: c.sym, field: 'tokensPlaced', value: v })}>
                {c.tokensPlaced}/{c.tokens.length}
              </InlineEdit>} />
            {game.title.loans && game.title.loans.type !== '1880_player' && (
              <BRow extraCols={game.title.taxThresholds ? 1 : 0}
                l={game.title.loans.type === '1849' ? 'Bonds' : game.title.loans.type === '18rg_debt' ? 'Debt' : 'Loans'}
                corps={corps} cc={curCol} cr={curRow} ri={_ri++} cursorRef={cursorRef}
                r={c => {
                  if (!c.floated) return ''
                  if (game.title.loans.type === '18rg_debt') {
                    const dt = c.debtTokens || 0
                    return dt > 0 ? <span className="text-red-400 font-bold">{dt}</span> : ''
                  }
                  return c.loans ? <span className="text-red-400 font-bold">{c.loans}</span> : '0'
                }} />
            )}
            {/* Privates owned by corps */}
            {game.companies?.some(co => co.ownerType === 'corporation' && !co.closed) && (
              <BRow extraCols={game.title.taxThresholds ? 1 : 0} l="Privates" corps={corps} cc={curCol} cr={curRow} ri={_ri++} cursorRef={cursorRef} r={c => {
                const owned = (corpPrivates[c.sym] || [])
                return owned.length > 0 ? <span className="text-broker-gold text-[9px]">{owned.join(' ')}</span> : ''
              }} />
            )}
            {/* Cards attached to corp trains */}
            {game.title.strategyCards?.length > 0 && corps.some(c => c.floated && c.trains.some(t => t.attachment)) && (
              <BRow extraCols={game.title.taxThresholds ? 1 : 0} l="Cards" corps={corps} cc={curCol} cr={curRow} ri={_ri++} cursorRef={cursorRef} r={c => {
                if (!c.floated) return ''
                const attached = c.trains.filter(t => t.attachment).map(t => t.attachment)
                return attached.length > 0
                  ? <span className="flex gap-0.5 justify-center">{attached.map((a, i) => (
                      <span key={i} className="w-2 h-2 rounded-full inline-block"
                        style={{ backgroundColor: a.color === 'white' ? '#e5e5e5' : a.color }}
                        title={a.name} />
                    ))}</span>
                  : ''
              }} />
            )}
            {/* Corp-to-corp holdings: one row per target corp, percentages in buyer columns */}
            {(() => {
              const targets = corps.filter(c => game.corporations.some(h => (h.sharesHeld || []).some(s => s.corpSym === c.sym)))
              if (targets.length === 0) return null
              return targets.map(target => (
                <BRow key={`ch_${target.sym}`} extraCols={game.title.taxThresholds ? 1 : 0}
                  l={<CorpBadge sym={target.sym} color={target.color} textColor={target.textColor} stripeColor={target.stripeColor} stripeTextColor={target.stripeTextColor} size="xs" />}
                  corps={corps} cc={curCol} cr={curRow} ri={_ri++} cursorRef={cursorRef}
                  r={c => {
                    const held = (c.sharesHeld || []).filter(s => s.corpSym === target.sym)
                    const pct = held.reduce((sum, s) => sum + s.percent, 0)
                    const hasPres = held.some(s => s.isPresident)
                    return pct > 0 ? <span className="text-cyan-400">{pct}%{hasPres && <span className="text-white font-bold">P</span>}</span> : ''
                  }} />
              ))
            })()}
            </>); })()}
          </tbody>
        </table>
      </div>

      {/* Depot strip */}
      <div className="bg-broker-surface border-t border-broker-border px-3 py-1.5 flex items-center gap-3 flex-wrap flex-shrink-0 text-xs">
        <span className="text-broker-text-muted font-medium">Depot</span>
        {depotGroups.map(g => (
          <span key={g.name} className="flex items-center gap-1">
            <span className="font-bold text-white">{g.name}</span>
            <span className="text-broker-text-muted">{g.count}x</span>
            <span className="text-broker-text">{fmt(g.price)}</span>
            {g.rustsOn && <span className="text-red-400/70">r{g.rustsOn}</span>}
          </span>
        ))}
      </div>

      {/* Action bar */}
      {panel ? (
        <ActionPanel panel={panel} game={game} player={selPlayer} corp={selCorp} unfloated={unfloated}
          fmt={fmt} revenueInput={revenueInput} setRevenueInput={setRevenueInput}
          revRef={revRef} onClose={closePanel} doAction={doAction}
          panelItemIdx={panelItemIdx} panelSubRegion={panelSubRegion} isActive={activeRegion === 'panel'}
          panelActivateRef={panelActivateRef} panelSelectedCorp={panelSelectedCorp} setPanelSelectedCorp={setPanelSelectedCorp}
          setPanelSubRegion={setPanelSubRegion} setPanelItemIdx={setPanelItemIdx} />
      ) : inReplay ? (
        <div className="bg-broker-surface border-t border-broker-border px-3 py-2 flex-shrink-0 flex items-center gap-2 flex-wrap">
          <Bb t="Prev" o={() => replayTo(Math.max(-1, curIdx - 1))} />
          <Bb t="Next" o={() => curIdx < fullLog.length - 1 && replayTo(curIdx + 1)} />
          <Bb t="Start" o={() => replayTo(-1)} />
          <Bb t="End" o={() => replayTo(fullLog.length - 1)} />
          <Bb t="What-if" v="amber" o={() => { exitReplay(); enterWhatIf() }} />
          <Bb t="Exit" v="red" o={() => exitReplay()} />
          <span className="text-broker-text-muted text-xs truncate ml-1 flex-1">{curIdx < 0 ? 'Game start' : `${curIdx + 1}/${fullLog.length} — ${lastAction?.description || ''}`}</span>
        </div>
      ) : (
        <ContextBar game={game} selPlayer={selPlayer} selCorp={selCorp}
          setPanel={setPanel} doAction={doAction} revRef={revRef} canUndo={canUndo} undo={undo}
          enterReplay={enterReplay} lastAction={lastAction}
          actionActivateRef={actionActivateRef}
          highlightIdx={selActionIdx} isActive={activeRegion === 'contextbar'} />
      )}
    </div>
  )
}

function BRow({ l, corps, cc, cr, ri, cursorRef: cRef, r, onClick, extraCols = 0, highlight, labelStyle }) {
  const isRow = ri != null && cr === ri
  return (
    <tr className={`border-t border-broker-border/20 ${isRow ? 'bg-broker-surface-hover/50' : highlight ? 'bg-broker-surface-hover/10' : ''}`}>
      <td colSpan={4 + extraCols} className={`px-2 py-0.5 sticky left-0 z-10 text-xs ${isRow ? 'bg-broker-surface-hover/50' : 'bg-broker-bg'} ${highlight ? 'text-broker-cash font-medium' : 'text-broker-text-muted'}`}>
        {labelStyle ? <span className="px-1 rounded font-bold" style={labelStyle}>{l}</span> : l}
      </td>
      {corps.map((c, ci) => {
        const isCursor = isRow && ci === cc
        return (
          <td key={c.sym} ref={isCursor && cRef ? cRef : undefined}
            className={`px-2 text-center py-0.5 text-xs ${isCursor ? 'bg-broker-surface-hover outline outline-2 outline-broker-gold -outline-offset-2' : ci === cc ? 'bg-broker-surface-hover/20' : ''} ${onClick ? 'cursor-pointer hover:bg-broker-surface-hover/30' : ''}`}
            onClick={onClick ? () => onClick(c.sym, ci) : undefined}>
            {r(c)}
          </td>
        )
      })}
    </tr>
  )
}

function Bb({ t, v, o }) {
  const styles = {
    undefined: 'bg-broker-surface-hover text-white hover:bg-broker-border',
    red: 'bg-red-900/50 text-red-300 hover:bg-red-800',
    amber: 'bg-amber-900/50 text-amber-300 hover:bg-amber-800',
    muted: 'bg-broker-surface-hover/50 text-broker-text-muted hover:text-white hover:bg-broker-surface-hover',
  }
  return <button onClick={o} className={`px-2 py-1 rounded text-xs font-medium ${styles[v] || styles[undefined]}`}>{t}</button>
}
