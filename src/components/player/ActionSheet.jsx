// ActionSheet — bottom sheet modal for player actions.
// Cards show game state cleanly. Tap to open this sheet with available actions.

import { useEffect } from 'react'

export default function ActionSheet({ title, children, onClose }) {
  // Close on Escape
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50" onClick={onClose}>
      <div className="w-full max-w-lg bg-broker-surface rounded-t-2xl p-4 pb-6 animate-slide-up"
        onClick={e => e.stopPropagation()}>
        {title && (
          <div className="text-sm font-medium text-broker-text-muted text-center mb-3">{title}</div>
        )}
        <div className="space-y-2">
          {children}
        </div>
        <button onClick={onClose}
          className="w-full mt-3 py-2.5 rounded-xl bg-broker-bg text-broker-text-muted font-medium text-sm">
          Cancel
        </button>
      </div>
    </div>
  )
}

// Reusable action button for inside the sheet
export function ActionButton({ label, sublabel, onClick, variant = 'default', disabled }) {
  const styles = {
    buy: 'bg-broker-green hover:bg-broker-green-light text-white',
    sell: 'bg-red-700 hover:bg-red-600 text-white',
    default: 'bg-broker-bg hover:bg-broker-surface-hover text-white',
    danger: 'bg-red-900/60 hover:bg-red-800 text-red-200',
  }

  return (
    <button onClick={onClick} disabled={disabled}
      className={`w-full py-3 px-4 rounded-xl font-medium text-sm text-left flex items-center justify-between min-h-[48px] disabled:opacity-30 ${styles[variant] || styles.default}`}>
      <span>{label}</span>
      {sublabel && <span className="text-xs opacity-70">{sublabel}</span>}
    </button>
  )
}
