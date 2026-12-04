// NumPadContext — provides a shared numeric input pad for touch devices.
// Wraps player views so any number input can open the NumPad overlay.
// Includes a 4-function calculator (+, -, ×, ÷) evaluated left-to-right.

import { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react'

const NumPadContext = createContext(null)

export function useNumPad() {
  return useContext(NumPadContext)
}

// Detect physical keyboard: true once a keydown with a printable char arrives.
// Module-level so the value survives component remounts and layout changes.
let _keyboardDetected = false
const _listeners = new Set()

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', function onKey(e) {
    if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter') {
      _keyboardDetected = true
      window.removeEventListener('keydown', onKey)
      for (const cb of _listeners) cb(true)
    }
  })
}

export function usePhysicalKeyboard() {
  const [has, setHas] = useState(_keyboardDetected)
  useEffect(() => {
    if (_keyboardDetected) { setHas(true); return }
    _listeners.add(setHas)
    return () => _listeners.delete(setHas)
  }, [])
  return { hasPhysicalKeyboard: has }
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
  const callbackRef = useRef(null)
  const labelRef = useRef('')
  const prefilled = useRef(false)

  const total = evaluate(parts, value)

  const openNumPad = useCallback((label, initialValue, onConfirm) => {
    labelRef.current = label || 'Enter value'
    const v = initialValue != null ? String(initialValue) : ''
    setValue(v)
    setParts([])
    prefilled.current = v.length > 0
    callbackRef.current = onConfirm
    setOpen(true)
  }, [])

  const confirm = useCallback(() => {
    if (callbackRef.current) callbackRef.current(total)
    setOpen(false)
    setValue('')
    setParts([])
    callbackRef.current = null
  }, [total])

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
            {/* Expression line (shows parts when calculating) */}
            {parts.length > 0 && (
              <div className="text-xs text-broker-text-muted text-center mb-0.5">
                {exprStr}
              </div>
            )}
            <div className="text-3xl font-bold text-center text-white mb-4 min-h-[2.5rem]">
              {parts.length > 0 ? total : (value || '0')}
            </div>
            <div className="grid grid-cols-4 gap-2 mb-3">
              {[1,2,3].map(d => (
                <button key={d} onClick={() => press(String(d))}
                  className="bg-broker-bg text-white text-xl font-bold py-4 rounded-xl active:bg-broker-surface-hover">{d}</button>
              ))}
              <button onClick={() => addOp('+')}
                className="bg-blue-900 text-blue-300 text-xl font-bold py-4 rounded-xl active:bg-blue-800">+</button>
              {[4,5,6].map(d => (
                <button key={d} onClick={() => press(String(d))}
                  className="bg-broker-bg text-white text-xl font-bold py-4 rounded-xl active:bg-broker-surface-hover">{d}</button>
              ))}
              <button onClick={() => addOp('-')}
                className="bg-blue-900 text-blue-300 text-xl font-bold py-4 rounded-xl active:bg-blue-800">−</button>
              {[7,8,9].map(d => (
                <button key={d} onClick={() => press(String(d))}
                  className="bg-broker-bg text-white text-xl font-bold py-4 rounded-xl active:bg-broker-surface-hover">{d}</button>
              ))}
              <button onClick={() => addOp('×')}
                className="bg-blue-900 text-blue-300 text-xl font-bold py-4 rounded-xl active:bg-blue-800">×</button>
              <button onClick={() => press('00')}
                className="bg-broker-bg text-white text-lg font-bold py-4 rounded-xl active:bg-broker-surface-hover">00</button>
              <button onClick={() => press('0')}
                className="bg-broker-bg text-white text-xl font-bold py-4 rounded-xl active:bg-broker-surface-hover">0</button>
              <button onClick={backspace}
                className="bg-broker-bg text-broker-text-muted text-xl font-bold py-4 rounded-xl active:bg-broker-surface-hover">⌫</button>
              <button onClick={() => addOp('÷')}
                className="bg-blue-900 text-blue-300 text-xl font-bold py-4 rounded-xl active:bg-blue-800">÷</button>
            </div>
            <div className="flex gap-2">
              <button onClick={clear}
                className="py-3 px-4 rounded-xl bg-red-900 text-red-300 font-medium">
                CLR
              </button>
              <button onClick={cancel}
                className="flex-1 py-3 rounded-xl bg-broker-bg text-broker-text-muted font-medium">
                Cancel
              </button>
              <button onClick={confirm}
                className="flex-1 py-3 rounded-xl bg-broker-gold text-broker-bg font-bold">
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </NumPadContext.Provider>
  )
}
