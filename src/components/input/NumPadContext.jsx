// NumPadContext — provides a shared numeric input pad for touch devices.
// Wraps player views so any number input can open the NumPad overlay.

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

export function NumPadProvider({ children }) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [parts, setParts] = useState([])  // accumulated + parts
  const callbackRef = useRef(null)
  const labelRef = useRef('')

  const total = parts.reduce((s, n) => s + n, 0) + (parseInt(value, 10) || 0)

  const prefilled = useRef(false)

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
      // First press after opening with a prefilled value: overwrite
      setValue(digit)
      prefilled.current = false
    } else {
      setValue(v => v + digit)
    }
  }, [])

  const addPart = useCallback(() => {
    const num = parseInt(value, 10) || 0
    if (num > 0) {
      setParts(prev => [...prev, num])
      setValue('')
      prefilled.current = false
    }
  }, [value])

  const backspace = useCallback(() => {
    setValue(v => {
      if (v.length > 0) return v.slice(0, -1)
      // If value is empty and we have parts, pop the last part back
      setParts(prev => {
        if (prev.length === 0) return prev
        const last = prev[prev.length - 1]
        setValue(String(last))
        return prev.slice(0, -1)
      })
      return ''
    })
  }, [])

  const clear = useCallback(() => {
    setValue('')
    setParts([])
    prefilled.current = false
  }, [])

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
                {parts.join(' + ')}{value ? ` + ${value}` : ''} =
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
              <button onClick={addPart}
                className="bg-blue-900 text-blue-300 text-xl font-bold py-4 rounded-xl active:bg-blue-800">+</button>
              {[4,5,6].map(d => (
                <button key={d} onClick={() => press(String(d))}
                  className="bg-broker-bg text-white text-xl font-bold py-4 rounded-xl active:bg-broker-surface-hover">{d}</button>
              ))}
              <button onClick={backspace}
                className="bg-broker-bg text-broker-text-muted text-xl font-bold py-4 rounded-xl active:bg-broker-surface-hover">⌫</button>
              {[7,8,9].map(d => (
                <button key={d} onClick={() => press(String(d))}
                  className="bg-broker-bg text-white text-xl font-bold py-4 rounded-xl active:bg-broker-surface-hover">{d}</button>
              ))}
              <button onClick={clear}
                className="bg-red-900 text-red-300 text-sm font-bold py-4 rounded-xl active:bg-red-800">CLR</button>
              <button onClick={() => press('00')}
                className="bg-broker-bg text-white text-lg font-bold py-4 rounded-xl active:bg-broker-surface-hover">00</button>
              <button onClick={() => press('0')}
                className="bg-broker-bg text-white text-xl font-bold py-4 rounded-xl active:bg-broker-surface-hover col-span-2">0</button>
              <button onClick={() => press('000')}
                className="bg-broker-bg text-white text-sm font-bold py-4 rounded-xl active:bg-broker-surface-hover">000</button>
            </div>
            <div className="flex gap-2">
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
