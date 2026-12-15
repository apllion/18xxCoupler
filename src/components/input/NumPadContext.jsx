// NumPadContext — provides a shared numeric input pad for touch devices.
// Wraps player views so any number input can open the NumPad overlay.
// Includes a 4-function calculator (+, -, ×, ÷) evaluated left-to-right.

import { createContext, useContext, useState, useCallback, useRef } from 'react'
import { useRecentValues } from '../../hooks/useRecentValues.js'

export { usePhysicalKeyboard } from '../../hooks/usePhysicalKeyboard.js'

const NumPadContext = createContext(null)

export function useNumPad() {
  return useContext(NumPadContext)
}

// Evaluate expression left-to-right (no precedence — calculator style)
function evaluate(parts, currentValue) {
  let result = parts.length > 0 ? parts[0].value : 0
  for (let i = 0; i < parts.length - 1; i++) {
    const op = parts[i].op
    const next = parts[i + 1].value
    if (op === '+') result += next
    else if (op === '-') result -= next
    else if (op === '×') result *= next
    else if (op === '÷' && next !== 0) result = Math.floor(result / next)
  }
  // Apply last operator to current value
  if (parts.length > 0) {
    const lastOp = parts[parts.length - 1].op
    const cur = parseInt(currentValue, 10) || 0
    if (lastOp === '+') result += cur
    else if (lastOp === '-') result -= cur
    else if (lastOp === '×') result *= cur
    else if (lastOp === '÷' && cur !== 0) result = Math.floor(result / cur)
    else if (lastOp === null) result = cur // no pending op — just the current value
  } else {
    result = parseInt(currentValue, 10) || 0
  }
  return result
}

// Format expression for display
function formatExpr(parts, currentValue) {
  if (parts.length === 0) return ''
  let s = parts.map(p => `${p.value} ${p.op || ''}`).join(' ').trim()
  if (currentValue) s += ` ${currentValue} =`
  else s += s.endsWith('=') ? '' : ''
  return s
}

export function NumPadProvider({ children }) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [parts, setParts] = useState([]) // [{value: number, op: string|null}]
  const [contextKey, setContextKey] = useState(null)
  const callbackRef = useRef(null)
  const labelRef = useRef('')
  const prefilled = useRef(false)

  const total = evaluate(parts, value)

  const actionsRef = useRef(null) // optional: { pay, withhold, half, prev, next }
  const { recents, addRecent } = useRecentValues(contextKey)

  const openNumPad = useCallback((label, initialValue, onConfirm, actions, recentsKey) => {
    labelRef.current = label || 'Enter value'
    const v = initialValue != null ? String(initialValue) : ''
    setValue(v)
    setParts([])
    prefilled.current = v.length > 0
    callbackRef.current = onConfirm
    actionsRef.current = actions || null
    setContextKey(recentsKey || null)
    setOpen(true)
  }, [])

  const confirm = useCallback(() => {
    if (callbackRef.current) callbackRef.current(total)
    if (total > 0) addRecent(total)
    setOpen(false)
    setValue('')
    setParts([])
    callbackRef.current = null
  }, [total, addRecent])

  const cancel = useCallback(() => {
    setOpen(false)
    setValue('')
    setParts([])
    callbackRef.current = null
  }, [])

  const press = useCallback((digit) => {
    if (prefilled.current) {
      setValue(digit)
      prefilled.current = false
    } else {
      setValue(v => v + digit)
    }
  }, [])

  const addOp = useCallback((op) => {
    const num = parseInt(value, 10) || 0
    if (num > 0 || parts.length > 0) {
      if (value === '' && parts.length > 0) {
        // Change the last operator
        setParts(prev => prev.map((p, i) => i === prev.length - 1 ? { ...p, op } : p))
      } else {
        setParts(prev => [...prev, { value: num, op }])
        setValue('')
      }
      prefilled.current = false
    }
  }, [value, parts])

  const backspace = useCallback(() => {
    if (value.length > 0) {
      setValue(value.slice(0, -1))
    } else if (parts.length > 0) {
      const last = parts[parts.length - 1]
      setValue(String(last.value))
      setParts(parts.slice(0, -1))
    }
  }, [value, parts])

  const clear = useCallback(() => {
    setValue('')
    setParts([])
    prefilled.current = false
  }, [])

  // Expression display string
  const exprStr = parts.length > 0
    ? parts.map(p => `${p.value} ${p.op}`).join(' ') + (value ? ` ${value} =` : '')
    : ''

  return (
    <NumPadContext.Provider value={{ openNumPad }}>
      {children}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={cancel}>
          <div className="w-full max-w-sm bg-broker-surface rounded-t-2xl p-4 pb-6" onClick={e => e.stopPropagation()}>
            <div className="text-sm text-broker-text-muted text-center mb-2">{labelRef.current}</div>
            {/* Recent values chips */}
            {recents.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5 mb-2">
                {recents.map(v => (
                  <button key={v} onClick={() => { setValue(String(v)); setParts([]); prefilled.current = true }}
                    className="px-2.5 py-1 rounded-lg bg-broker-bg text-broker-text-muted text-sm font-medium active:bg-broker-surface-hover">{v}</button>
                ))}
              </div>
            )}
            {/* Expression line (shows parts when calculating) */}
            {parts.length > 0 && (
              <div className="text-xs text-broker-text-muted text-center mb-0.5">
                {exprStr}
              </div>
            )}
            <div className="text-3xl font-bold text-center text-white mb-4 min-h-[2.5rem]">
              {parts.length > 0 ? total : (value || '0')}
            </div>
            {/* Keychron-matched layout: M-keys left, numpad right */}
            <div className="flex gap-2 mb-3">
              {/* Left column: action keys (M1-M5) */}
              {actionsRef.current && (
                <div className="flex flex-col gap-2 w-12">
                  {actionsRef.current.pay && (
                    <button onClick={() => { const r = total; if (r > 0) { actionsRef.current.pay(r); setOpen(false); setValue(''); setParts([]) } }}
                      className="bg-green-800 text-green-200 text-xs font-bold py-3 rounded-xl active:bg-green-700 flex-1">P</button>
                  )}
                  {actionsRef.current.withhold && (
                    <button onClick={() => { const r = total; actionsRef.current.withhold(r); setOpen(false); setValue(''); setParts([]) }}
                      className="bg-red-800 text-red-200 text-xs font-bold py-3 rounded-xl active:bg-red-700 flex-1">W</button>
                  )}
                  {actionsRef.current.half && (
                    <button onClick={() => { const r = total; if (r > 0) { actionsRef.current.half(r); setOpen(false); setValue(''); setParts([]) } }}
                      className="bg-amber-800 text-amber-200 text-xs font-bold py-3 rounded-xl active:bg-amber-700 flex-1">H</button>
                  )}
                  {actionsRef.current.prev && (
                    <button onClick={() => actionsRef.current.prev()}
                      className="bg-broker-bg text-broker-text-muted text-xs font-bold py-3 rounded-xl active:bg-broker-surface-hover flex-1">◂</button>
                  )}
                  {actionsRef.current.next && (
                    <button onClick={() => actionsRef.current.next()}
                      className="bg-broker-bg text-broker-text-muted text-xs font-bold py-3 rounded-xl active:bg-broker-surface-hover flex-1">▸</button>
                  )}
                </div>
              )}
              {/* Right: numpad grid matching Keychron layout */}
              <div className="flex-1 grid grid-cols-4 gap-2">
                {/* Row 1: CLR  ÷  ×  − */}
                <button onClick={clear}
                  className="bg-red-900 text-red-300 text-sm font-bold py-3.5 rounded-xl active:bg-red-800">CLR</button>
                <button onClick={() => addOp('÷')}
                  className="bg-blue-900 text-blue-300 text-xl font-bold py-3.5 rounded-xl active:bg-blue-800">÷</button>
                <button onClick={() => addOp('×')}
                  className="bg-blue-900 text-blue-300 text-xl font-bold py-3.5 rounded-xl active:bg-blue-800">×</button>
                <button onClick={() => addOp('-')}
                  className="bg-blue-900 text-blue-300 text-xl font-bold py-3.5 rounded-xl active:bg-blue-800">−</button>
                {/* Row 2: 7 8 9 + (tall) */}
                {[7,8,9].map(d => (
                  <button key={d} onClick={() => press(String(d))}
                    className="bg-broker-bg text-white text-xl font-bold py-3.5 rounded-xl active:bg-broker-surface-hover">{d}</button>
                ))}
                <button onClick={() => addOp('+')}
                  className="bg-blue-900 text-blue-300 text-xl font-bold py-3.5 rounded-xl active:bg-blue-800 row-span-2">+</button>
                {/* Row 3: 4 5 6 (+ continues) */}
                {[4,5,6].map(d => (
                  <button key={d} onClick={() => press(String(d))}
                    className="bg-broker-bg text-white text-xl font-bold py-3.5 rounded-xl active:bg-broker-surface-hover">{d}</button>
                ))}
                {/* Row 4: 1 2 3 Enter (tall) */}
                {[1,2,3].map(d => (
                  <button key={d} onClick={() => press(String(d))}
                    className="bg-broker-bg text-white text-xl font-bold py-3.5 rounded-xl active:bg-broker-surface-hover">{d}</button>
                ))}
                <button onClick={confirm}
                  className="bg-broker-gold text-broker-bg text-sm font-bold py-3.5 rounded-xl active:bg-broker-gold-dim row-span-2">OK</button>
                {/* Row 5: 0 (wide) . ⌫ (OK continues) */}
                <button onClick={() => press('0')}
                  className="bg-broker-bg text-white text-xl font-bold py-3.5 rounded-xl active:bg-broker-surface-hover col-span-2">0</button>
                <button onClick={backspace}
                  className="bg-broker-bg text-broker-text-muted text-xl font-bold py-3.5 rounded-xl active:bg-broker-surface-hover">⌫</button>
              </div>
            </div>
            <button onClick={cancel}
              className="w-full py-2.5 rounded-xl bg-broker-bg text-broker-text-muted font-medium text-sm">
              Cancel
            </button>
          </div>
        </div>
      )}
    </NumPadContext.Provider>
  )
}
