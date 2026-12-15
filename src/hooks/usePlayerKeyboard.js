// usePlayerKeyboard — centralized keyboard handler for the Player view.
// Two layers:
//   1. Letter keys (always active): b=buy, s=sell, p=pay/pass, etc.
//      These are what users program onto a programmable numpad.
//   2. Numpad mode (togglable): raw numpad +/-/*/0-9 map to actions.
//
// Mode-aware: different bindings for SR vs OR.
// Toggle numpad mode: F9 keystroke or uiStore.numpadMode setting.

import { useCallback, useEffect } from 'react'
import { useUIStore } from '../store/uiStore.js'
import { useGameStore } from '../store/gameStore.js'

/**
 * @param {object} opts
 * @param {'sr'|'or'|'browse'} opts.mode - current view mode
 * @param {object} opts.game - game state
 * @param {function} opts.dispatch - action dispatcher
 * @param {string} opts.myPlayerId - current player id
 * @param {object} opts.sr - SR-specific callbacks: { selectCorp, buy, sell, par, pass, confirmAction, cancelAction }
 * @param {object} opts.or - OR-specific callbacks: { pay, withhold, half, nextCorp, prevCorp, focusRevenue, train, token, setStep, confirmAction, cancelAction }
 * @param {object} opts.nav - navigation callbacks: { toggleBrowse }
 */
export function usePlayerKeyboard({ mode, game, dispatch, myPlayerId, sr, or, nav }) {
  const numpadMode = useUIStore((s) => s.numpadMode)
  const toggleNumpadMode = useUIStore((s) => s.toggleNumpadMode)

  const onKeyDown = useCallback((e) => {
    // Never capture when typing in an input (except Escape/Backspace)
    if (e.target.tagName === 'INPUT') {
      if (e.key === 'Escape') { e.preventDefault(); (mode === 'sr' ? sr : or)?.cancelAction?.() }
      return
    }

    const key = e.key

    // ── Global keys (all modes) ──

    // F9 = toggle numpad mode
    if (key === 'F9') { e.preventDefault(); toggleNumpadMode(); return }

    // g = toggle browse mode
    if (key === 'g') { e.preventDefault(); nav?.toggleBrowse?.(); return }

    // u = undo
    if (key === 'u') {
      e.preventDefault()
      const s = useGameStore.getState()
      if (s.canUndo()) s.undo()
      return
    }

    // Ctrl/Cmd+Z = undo
    if (key === 'z' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      const s = useGameStore.getState()
      if (s.canUndo()) s.undo()
      return
    }

    // Escape = cancel
    if (key === 'Escape') {
      e.preventDefault()
      ;(mode === 'sr' ? sr : or)?.cancelAction?.()
      return
    }

    // Enter = confirm
    if (key === 'Enter') {
      e.preventDefault()
      ;(mode === 'sr' ? sr : or)?.confirmAction?.()
      return
    }

    // ── Numpad mode mappings ──
    if (numpadMode) {
      if (mode === 'sr') {
        if (key === '+') { e.preventDefault(); sr?.buy?.(); return }
        if (key === '-') { e.preventDefault(); sr?.sell?.(); return }
        if (key === '*') { e.preventDefault(); sr?.pass?.(); return }
        if (key === '/' || key === 'Divide') { e.preventDefault(); const s = useGameStore.getState(); if (s.canUndo()) s.undo(); return }
        if (key === '0') { e.preventDefault(); sr?.par?.(); return }
        if (key === 'Backspace') { e.preventDefault(); sr?.cancelAction?.(); return }
        if (key >= '1' && key <= '9') { e.preventDefault(); sr?.selectCorp?.(parseInt(key) - 1); return }
      }
      if (mode === 'or') {
        if (key === '+') { e.preventDefault(); or?.pay?.(); return }
        if (key === '-') { e.preventDefault(); or?.withhold?.(); return }
        if (key === '*') { e.preventDefault(); or?.nextCorp?.(); return }
        if (key === '/' || key === 'Divide') { e.preventDefault(); const s = useGameStore.getState(); if (s.canUndo()) s.undo(); return }
        if (key === '0') { e.preventDefault(); or?.focusRevenue?.(); return }
        if (key === '8') { e.preventDefault(); or?.half?.(); return }
        if (key === '6') { e.preventDefault(); or?.train?.(); return }
        if (key === '7') { e.preventDefault(); or?.token?.(); return }
        if (key === 'Backspace') { e.preventDefault(); or?.cancelAction?.(); return }
        if (key >= '1' && key <= '5') { e.preventDefault(); or?.setStep?.(parseInt(key) - 1); return }
        if (key === '9') { e.preventDefault(); or?.prevCorp?.(); return }
      }
      // In numpad mode, don't fall through to letter keys for digit/operator keys
      if ('0123456789+-*/'.includes(key) || key === 'Backspace') return
    }

    // ── Letter keys (always active) ──

    if (mode === 'sr') {
      if (key === 'b') { e.preventDefault(); sr?.buy?.(); return }
      if (key === 's') { e.preventDefault(); sr?.sell?.(); return }
      if (key === 'p') { e.preventDefault(); sr?.pass?.(); return }
      if (key === 'n') { e.preventDefault(); sr?.par?.(); return }
      if (key >= '1' && key <= '9') { e.preventDefault(); sr?.selectCorp?.(parseInt(key) - 1); return }
      if (key === 'ArrowUp') { e.preventDefault(); sr?.selectCorp?.('prev'); return }
      if (key === 'ArrowDown') { e.preventDefault(); sr?.selectCorp?.('next'); return }
    }

    if (mode === 'or') {
      if (key === 'p') { e.preventDefault(); or?.pay?.(); return }
      if (key === 'w') { e.preventDefault(); or?.withhold?.(); return }
      if (key === 'h') { e.preventDefault(); or?.half?.(); return }
      if (key === 'n') { e.preventDefault(); or?.nextCorp?.(); return }
      if (key === 'r') { e.preventDefault(); or?.focusRevenue?.(); return }
      if (key === 't') { e.preventDefault(); or?.train?.(); return }
      if (key === 'k') { e.preventDefault(); or?.token?.(); return }
      if (key === 'ArrowLeft') { e.preventDefault(); or?.prevCorp?.(); return }
      if (key === 'ArrowRight') { e.preventDefault(); or?.nextCorp?.(); return }
    }

    // Browse mode: arrow keys for card navigation
    if (mode === 'browse') {
      if (key === 'ArrowLeft') { e.preventDefault(); nav?.prevCard?.(); return }
      if (key === 'ArrowRight') { e.preventDefault(); nav?.nextCard?.(); return }
    }
  }, [mode, numpadMode, sr, or, nav, toggleNumpadMode])

  // Attach to window
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onKeyDown])

  return { numpadMode }
}
