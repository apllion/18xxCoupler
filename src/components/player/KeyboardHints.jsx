// KeyboardHints — contextual shortcut bar shown when physical keyboard is detected.
// Adapts to SR vs OR mode and numpad mode.

import { usePhysicalKeyboard } from '../input/NumPadContext.jsx'
import { useUIStore } from '../../store/uiStore.js'

const SR_HINTS = [
  { key: 'b', label: 'Buy' },
  { key: 's', label: 'Sell' },
  { key: 'n', label: 'Par' },
  { key: 'p', label: 'Pass' },
  { key: '1-9', label: 'Corp' },
  { key: 'u', label: 'Undo' },
  { key: 'g', label: 'Browse' },
]

const SR_NUMPAD_HINTS = [
  { key: '+', label: 'Buy' },
  { key: '-', label: 'Sell' },
  { key: '0', label: 'Par' },
  { key: '*', label: 'Pass' },
  { key: '1-9', label: 'Corp' },
  { key: '/', label: 'Undo' },
  { key: '⌫', label: 'Cancel' },
]

const OR_HINTS = [
  { key: 'p', label: 'Pay' },
  { key: 'w', label: 'With' },
  { key: 'h', label: 'Half' },
  { key: 'r', label: 'Rev' },
  { key: 't', label: 'Train' },
  { key: 'k', label: 'Token' },
  { key: 'n', label: 'Next' },
  { key: '←→', label: 'Corp' },
  { key: 'u', label: 'Undo' },
]

const OR_NUMPAD_HINTS = [
  { key: '+', label: 'Pay' },
  { key: '-', label: 'With' },
  { key: '8', label: 'Half' },
  { key: '0', label: 'Rev' },
  { key: '6', label: 'Train' },
  { key: '7', label: 'Token' },
  { key: '*', label: 'Next' },
  { key: '/', label: 'Undo' },
  { key: '⌫', label: 'Cancel' },
]

export default function KeyboardHints({ mode }) {
  const { hasPhysicalKeyboard } = usePhysicalKeyboard()
  const numpadMode = useUIStore((s) => s.numpadMode)

  if (!hasPhysicalKeyboard) return null

  let hints
  if (mode === 'sr') hints = numpadMode ? SR_NUMPAD_HINTS : SR_HINTS
  else if (mode === 'or') hints = numpadMode ? OR_NUMPAD_HINTS : OR_HINTS
  else return null

  return (
    <div className="flex items-center justify-center gap-2 py-1 px-2 flex-wrap">
      {hints.map(h => (
        <span key={h.key} className="text-[9px] text-broker-text-muted">
          <kbd className="bg-broker-surface px-1 py-0.5 rounded text-white font-mono">{h.key}</kbd>
          <span className="ml-0.5">{h.label}</span>
        </span>
      ))}
      <button onClick={() => useUIStore.getState().toggleNumpadMode()}
        className={`text-[9px] px-1.5 py-0.5 rounded ${numpadMode ? 'bg-broker-gold text-broker-bg' : 'bg-broker-surface text-broker-text-muted'}`}>
        {numpadMode ? 'NUM' : 'num'}
      </button>
    </div>
  )
}
