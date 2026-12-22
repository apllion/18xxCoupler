// Shared data hook for both overview skins.
// Computes all derived game state and provides action handlers.

import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { useGameStore } from '../../store/gameStore.js'
import { useUIStore } from '../../store/uiStore.js'
import { useDispatch } from '../../hooks/useDispatch.js'
import { formatCurrency } from '../../utils/currency.js'
import { corpPrice, parPrices } from '../../engine/stockMarket.js'
import { currentPhase, trainLimit } from '../../engine/phase.js'
import { playerSharePercent, playerCertCount, isPresident } from '../../engine/player.js'
import { remainingCount, nextAvailableTrains } from '../../engine/depot.js'
import { roundLabel } from '../../engine/roundTracker.js'
import { ipoHasCerts, marketHasCerts } from '../../engine/certificate.js'
import { getContextActions, groupActions } from './actionBarBuilder.js'

export { playerSharePercent, playerCertCount, isPresident, corpPrice, parPrices, nextAvailableTrains }

export function useOverviewData() {
  const game = useGameStore((s) => s.game)
  const undo = useGameStore((s) => s.undo)
  const redo = useGameStore((s) => s.redo)
  const canUndo = useGameStore((s) => s.canUndo)
  const canRedo = useGameStore((s) => s.canRedo)
  const dispatch = useDispatch()

  const fullLog = useGameStore((s) => s.fullLog)
  const enterReplay = useGameStore((s) => s.enterReplay)
  const exitReplay = useGameStore((s) => s.exitReplay)
  const replayTo = useGameStore((s) => s.replayTo)
  const enterWhatIf = useGameStore((s) => s.enterWhatIf)
  const whatIfSnapshot = useGameStore((s) => s.whatIfSnapshot)
  const isWhatIf = !!whatIfSnapshot
  const inReplay = fullLog !== null

  const [curRow, setCurRow] = useState(0)
  const [curCol, setCurCol] = useState(0)
  const selectedCorpSym = useRef(null)
  const [panel, setPanel] = useState(null)
  const [revenueInput, setRevenueInput] = useState('')
  const [trainPrice, setTrainPrice] = useState('')
  // D-pad navigation state
  const [activeRegion, setActiveRegion] = useState('matrix') // 'matrix' | 'contextbar' | 'header' | 'panel'
  const [selActionIdx, setSelActionIdx] = useState(0)
  const [headerIdx, setHeaderIdx] = useState(0)
  const [panelItemIdx, setPanelItemIdx] = useState(0)
  const [panelSubRegion, setPanelSubRegion] = useState(0)
  const [panelSelectedCorp, setPanelSelectedCorp] = useState(null) // lifted from ParPanel
  const cheatBuf = useRef('')
  const revRef = useRef(null)
  const rootRef = useRef(null)
  const cursorRef = useRef(null)
  const actionActivateRef = useRef(null)
  const headerActivateRef = useRef(null)
  const panelActivateRef = useRef(null) // (subRegion, itemIdx) => void

  const fmt = game ? (n) => formatCurrency(n, game.title.currencyFormat) : (n) => String(n)
  const phase = game ? currentPhase(game.phaseManager) : null
  const label = game?.roundTracker ? roundLabel(game.roundTracker) : ''
  const limit = game ? trainLimit(game.phaseManager) : 0

  const corps = useMemo(() => {
    if (!game) return []
    const active = game.corporations
      .filter(c => c.ipoed || c.floated)
      .map(c => ({ ...c, price: corpPrice(game.stockMarket, c.sym) || 0, pos: game.stockMarket.corpPositions[c.sym] }))
      .sort((a, b) => {
        // Sort by price descending (matches operating order and stock market tab)
        // Tiebreakers: rightmost column, top row, first placed in cell, name
        if (a.price !== b.price) return b.price - a.price
        const ac = a.pos?.col ?? -1, bc = b.pos?.col ?? -1
        if (ac !== bc) return bc - ac
        const ar = a.pos?.row ?? 99, br = b.pos?.row ?? 99
        if (ar !== br) return ar - br
        if ((a.pos?.order ?? 0) !== (b.pos?.order ?? 0)) return (a.pos?.order ?? 0) - (b.pos?.order ?? 0)
        return a.sym.localeCompare(b.sym)
      })
    const inactive = game.corporations
      .filter(c => !c.ipoed && !c.floated)
      .map(c => ({ ...c, price: 0, pos: null }))
    return [...active, ...inactive]
  }, [game?.corporations, game?.stockMarket, game?.actionLog?.length])

  const unfloated = useMemo(() =>
    game ? game.corporations.filter(c => {
      if (c.type === 'minor' || c.type === 'national') return false
      if (c.floated) return false
      // Include corps with no par price even if ipoed (e.g. 1830 B&O after BO private grant)
      if (c.ipoed && c.parPrice) return false
      return true
    }) : [],
    [game?.corporations]
  )

  const lastRevenue = useMemo(() => {
    if (!game) return {}
    const rev = {}
    for (let i = game.actionLog.length - 1; i >= 0; i--) {
      const a = game.actionLog[i].action
      if ((a.type === 'PAY_DIVIDEND' || a.type === 'WITHHOLD_DIVIDEND' || a.type === 'HALF_DIVIDEND') && !rev[a.corpSym]) {
        rev[a.corpSym] = { amount: a.totalRevenue, type: a.type }
      }
    }
    return rev
  }, [game?.actionLog])

  const corpPrivates = useMemo(() => {
    const map = {}
    for (const c of (game?.companies || [])) {
      if (c.ownerType === 'corporation' && c.ownerId && !c.closed) {
        if (!map[c.ownerId]) map[c.ownerId] = []
        map[c.ownerId].push(c.sym)
      }
    }
    return map
  }, [game?.companies])

  const playerPrivates = useMemo(() => {
    const map = {}
    for (const c of (game?.companies || [])) {
      if (c.ownerType === 'player' && c.ownerId && !c.closed) {
        if (!map[c.ownerId]) map[c.ownerId] = []
        map[c.ownerId].push(c)
      }
    }
    return map
  }, [game?.companies])

  const depotGroups = useMemo(() => {
    if (!game) return []
    const groups = []
    const seen = new Set()
    for (const t of game.depot.upcoming) {
      if (!seen.has(t.name)) {
        seen.add(t.name)
        const count = remainingCount(game.depot, t.name)
        groups.push({ name: t.name, price: t.price, count: count > 20 ? '∞' : count, rustsOn: t.rustsOn })
      }
    }
    return groups
  }, [game?.depot])

  const lastAction = game?.actionLog?.length > 0 ? game.actionLog[game.actionLog.length - 1] : null
  const cursorPlayer = game?.players?.[curRow] || game?.players?.[0]
  const selPlayer = cursorPlayer
  // Stabilize corp selection when sort order changes
  useEffect(() => {
    if (selectedCorpSym.current && corps.length > 0) {
      const newIdx = corps.findIndex(c => c.sym === selectedCorpSym.current)
      if (newIdx >= 0 && newIdx !== curCol) setCurCol(newIdx)
    }
  }, [corps])

  const selCorp = corps[curCol] || corps[0]
  useEffect(() => { selectedCorpSym.current = selCorp?.sym || null }, [selCorp?.sym])

  // Pick up route calculator revenue
  const routeRevenue = useUIStore((s) => s.routeRevenue)
  useEffect(() => {
    if (routeRevenue && corps.length > 0) {
      const idx = corps.findIndex(c => c.sym === routeRevenue.corpSym)
      if (idx >= 0) setCurCol(idx)
      setRevenueInput(String(routeRevenue.revenue))
      setPanel('revenue')
      useUIStore.setState({ routeRevenue: null })
    }
  }, [routeRevenue])

  const rt = game?.roundTracker
  const isSR = rt?.roundType === 'SR'
  const isOR = rt?.roundType === 'OR'
  const isPre = rt?.roundType === 'Pregame'

  const superUmpire = useUIStore((s) => s.autoConfig.superUmpire)
  const allActions = useMemo(() => {
    if (!game) return []
    const actions = getContextActions(game, selPlayer, selCorp, superUmpire)
    const { main, round } = groupActions(actions)
    return [...main, ...round]
  }, [game, selPlayer, selCorp, superUmpire])

  // Auto-switch region when panel opens/closes
  useEffect(() => {
    if (panel) { setActiveRegion('panel'); setPanelSubRegion(0); setPanelItemIdx(0); setPanelSelectedCorp(null) }
    else setActiveRegion('matrix')
  }, [panel])

  // Reset cursor when region changes
  useEffect(() => {
    if (activeRegion === 'contextbar') setSelActionIdx(0)
    if (activeRegion === 'header') setHeaderIdx(0)
  }, [activeRegion])

  // Header items for d-pad navigation
  const headerItems = useMemo(() => {
    const items = []
    for (const rType of ['SR', 'OR', 'MR', 'Pregame']) items.push({ id: `round-${rType}`, type: 'round', roundType: rType })
    items.push({ id: 'undo', type: 'undo' })
    items.push({ id: 'redo', type: 'redo' })
    items.push({ id: 'settings', type: 'settings' })
    return items
  }, [])

  function closePanel() { setPanel(null); setRevenueInput(''); setTrainPrice(''); rootRef.current?.focus() }
  function doAction(action) { dispatch(action); closePanel() }

  // Keyboard handler
  const onKeyDown = useCallback((e) => {
    // Cheat codes: ;word
    if (e.key === ';') { cheatBuf.current = ';'; return }
    if (cheatBuf.current.startsWith(';')) {
      if (e.key === 'Enter') {
        const code = cheatBuf.current.slice(1)
        cheatBuf.current = ''
        if (code === 'super') useUIStore.getState().setAutoConfig('superUmpire', !useUIStore.getState().autoConfig.superUmpire)
        if (code === 'strict') {
          const cur = useUIStore.getState().autoConfig.limitMode || 'warn'
          const next = cur === 'ignore' ? 'warn' : cur === 'warn' ? 'block' : 'ignore'
          useUIStore.getState().setAutoConfig('limitMode', next)
        }
        return
      }
      if (e.key.length === 1) { cheatBuf.current += e.key; return }
      cheatBuf.current = ''
    }
    if (e.target.tagName === 'INPUT') { if (e.key === 'Escape' || e.key === 'Clear' || e.key === 'NumLock') closePanel(); return }
    const key = e.key

    // === Escape / Clear ===
    if (key === 'Escape' || key === 'Clear' || key === 'NumLock') { if (panel) { closePanel(); return } if (inReplay) { exitReplay(); return } return }

    // === Arrow keys + /*/+/- always control matrix ===
    // Max row: players + up to 20 extra corp info rows (Price, Par, Treasury, etc.)
    const maxRow = (game?.players?.length || 1) + 19
    if (key === 'ArrowUp' || key === '-') { e.preventDefault(); setCurRow(r => Math.max(0, r - 1)); return }
    if (key === 'ArrowDown' || key === '+') { e.preventDefault(); setCurRow(r => Math.min(maxRow, r + 1)); return }
    if (key === 'ArrowLeft' || key === '/') { e.preventDefault(); setCurCol(c => Math.max(0, c - 1)); return }
    if (key === 'ArrowRight' || key === '*') { e.preventDefault(); setCurCol(c => Math.min(Math.max(corps.length - 1, 0), c + 1)); return }

    // === Ctrl+Z undo ===
    if (key === 'z' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (canUndo()) undo(); return }

    // === Replay controls (gated by enableReplay setting) ===
    const replayEnabled = useUIStore.getState().autoConfig.enableReplay
    if (replayEnabled) {
      if (key === '[' || key === ',') { e.preventDefault(); if (inReplay) { replayTo(Math.max(-1, (game?.actionLog?.length || 0) - 2)) } else if (game?.actionLog?.length > 0) { enterReplay(); setTimeout(() => replayTo((game?.actionLog?.length || 1) - 2), 0) }; return }
      if (key === ']' || key === '.') { e.preventDefault(); if (inReplay) { const cur = (game?.actionLog?.length || 0) - 1; if (cur < fullLog.length - 1) replayTo(cur + 1) }; return }
      if (key === '{') { e.preventDefault(); if (!inReplay && game?.actionLog?.length > 0) enterReplay(); setTimeout(() => replayTo(-1), 0); return }
      if (key === '}') { e.preventDefault(); if (inReplay) replayTo(fullLog.length - 1); return }
      if (key === 'e' && !panel && inReplay) { exitReplay(); return }
      if (key === 'w' && !panel && inReplay) { exitReplay(); enterWhatIf(); return }
      if (key === 'Enter' && !panel && !inReplay && game?.actionLog?.length > 0) { enterReplay(); return }
    }
    if (inReplay) return

    // === D-pad: 0 cycle regions, 8/2/4/6 move, 5 select ===
    if (key === '0') {
      e.preventDefault()
      if (panel) {
        // Cycle sub-regions within panel
        setPanelSubRegion(r => r + 1) // panelActivateRef will clamp
        setPanelItemIdx(0)
      } else {
        const cycle = ['matrix', 'contextbar', 'header']
        setActiveRegion(r => cycle[(cycle.indexOf(r) + 1) % cycle.length])
      }
      return
    }
    if (key === '8' || key === '2' || key === '4' || key === '6') {
      e.preventDefault()
      if (activeRegion === 'matrix') {
        if (key === '8') setCurRow(r => Math.max(0, r - 1))
        if (key === '2') setCurRow(r => Math.min((game?.players?.length || 1) - 1, r + 1))
        if (key === '4') setCurCol(c => Math.max(0, c - 1))
        if (key === '6') setCurCol(c => Math.min(Math.max(corps.length - 1, 0), c + 1))
      } else if (activeRegion === 'contextbar') {
        if (key === '4') setSelActionIdx(i => Math.max(0, i - 1))
        if (key === '6') setSelActionIdx(i => Math.min(allActions.length - 1, i + 1))
      } else if (activeRegion === 'header') {
        if (key === '4') setHeaderIdx(i => Math.max(0, i - 1))
        if (key === '6') setHeaderIdx(i => Math.min(headerItems.length - 1, i + 1))
      } else if (activeRegion === 'panel') {
        if (key === '4') setPanelItemIdx(i => Math.max(0, i - 1))
        if (key === '6') setPanelItemIdx(i => i + 1) // panels clamp in their activate ref
        if (key === '8') setPanelItemIdx(i => Math.max(0, i - 1))
        if (key === '2') setPanelItemIdx(i => i + 1)
      }
      return
    }
    if (key === '5' || (key === 'Enter' && activeRegion !== 'matrix')) {
      e.preventDefault()
      if (activeRegion === 'contextbar') {
        const action = allActions[selActionIdx]
        if (action) actionActivateRef.current?.(action.id)
      } else if (activeRegion === 'header') {
        headerActivateRef.current?.(headerItems[headerIdx])
      } else if (activeRegion === 'panel') {
        panelActivateRef.current?.(panelSubRegion, panelItemIdx)
      }
      return
    }
    // Consume other numpad digits (1/3/7/9) to prevent interference
    if (key >= '1' && key <= '9') { e.preventDefault(); return }

    // === Letter shortcuts (only when no panel open) ===
    if (!selPlayer || !selCorp) return
    const ss = game.title.shares?.[1] ?? 10
    if (key === 'u' && !panel) { if (canUndo()) undo(); return }
    if (key === 'b' && !panel) { if (!selCorp.ipoed && !selCorp.floated) { setPanel('par'); return } if (ipoHasCerts(selCorp) && marketHasCerts(selCorp)) { setPanel('buy'); return } if (ipoHasCerts(selCorp)) doAction({ type: 'BUY_SHARE', playerId: selPlayer.id, corpSym: selCorp.sym, source: 'ipo', percent: ss }); else if (marketHasCerts(selCorp)) doAction({ type: 'BUY_SHARE', playerId: selPlayer.id, corpSym: selCorp.sym, source: 'market', percent: ss }) }
    if (key === 'm' && !panel && marketHasCerts(selCorp)) doAction({ type: 'BUY_SHARE', playerId: selPlayer.id, corpSym: selCorp.sym, source: 'market', percent: ss })
    if (key === 's' && !panel && selPlayer.shares.some(s => s.corpSym === selCorp.sym && !s.isPresident && s.percent <= ss)) doAction({ type: 'SELL_SHARES', playerId: selPlayer.id, corpSym: selCorp.sym, percent: ss })
    if (key === 'r' && !panel) { setPanel('revenue'); setTimeout(() => revRef.current?.focus(), 50) }
    if (key === 't' && !panel) setPanel('train')
    if (key === 'n' && !panel && unfloated.length > 0) setPanel('par')
    if (key === 'v' && !panel) setPanel('private')
    if (key === 'p' && !panel) setPanel('buyprivate')
    if (key === 'l' && !panel && game?.title?.loans && selCorp?.floated) setPanel('loan')
    if (key === 'g' && !panel && game?.title?.corpCanBuyShares && selCorp?.floated) setPanel('corpshare')
    if (key === 'c' && !panel) doAction({ type: 'COLLECT_ALL_REVENUE' })
    if (key === 'o' && !panel) doAction({ type: 'SOLD_OUT_ADJUST' })
    if (key === 'i' && !panel && game?.title?.loans && selCorp?.floated) doAction({ type: 'PAY_INTEREST', corpSym: selCorp.sym })
    if (key === 'd' && !panel && selCorp) setPanel('corpdetail')
    if (key === 'f' && !panel) setPanel('playerdetail')
    if (key === 'x' && !panel) setPanel('settings')
  }, [game, corps, selPlayer, selCorp, panel, canUndo, undo, canRedo, redo, unfloated, inReplay, fullLog, allActions, activeRegion, selActionIdx, headerIdx, headerItems, panelSubRegion, panelItemIdx])

  useEffect(() => { rootRef.current?.focus() }, [])
  useEffect(() => {
    const el = cursorRef.current
    if (!el) return
    const container = el.closest('.overflow-auto')
    if (!container) { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return }
    // Account for sticky header when scrolling up
    const cRect = container.getBoundingClientRect()
    const eRect = el.getBoundingClientRect()
    const thead = container.querySelector('thead')
    const headerH = thead ? thead.getBoundingClientRect().height : 0
    if (eRect.top < cRect.top + headerH) {
      container.scrollTop -= (cRect.top + headerH - eRect.top)
    } else if (eRect.bottom > cRect.bottom) {
      container.scrollTop += (eRect.bottom - cRect.bottom)
    }
    // Horizontal
    if (eRect.left < cRect.left) {
      container.scrollLeft -= (cRect.left - eRect.left)
    } else if (eRect.right > cRect.right) {
      container.scrollLeft += (eRect.right - cRect.right)
    }
  }, [curRow, curCol])

  return {
    game, fmt, phase, label, limit, corps, unfloated, depotGroups,
    lastRevenue, corpPrivates, playerPrivates, lastAction,
    selPlayer, cursorPlayer, selCorp, curRow, setCurRow, curCol, setCurCol,
    panel, setPanel, revenueInput, setRevenueInput, trainPrice, setTrainPrice,
    revRef, rootRef, cursorRef, actionActivateRef, headerActivateRef, panelActivateRef, onKeyDown, closePanel, doAction,
    activeRegion, selActionIdx, headerIdx, headerItems, panelItemIdx, panelSubRegion,
    panelSelectedCorp, setPanelSelectedCorp, setPanelSubRegion, setPanelItemIdx,
    inReplay, fullLog, enterReplay, exitReplay, replayTo, enterWhatIf,
    isWhatIf, whatIfSnapshot, exitWhatIf: useGameStore.getState().exitWhatIf,
    canUndo, undo, canRedo, redo, dispatch,
    isSR, isOR, isPre, rt,
    superUmpire: useUIStore.getState().autoConfig?.superUmpire || false,
  }
}
