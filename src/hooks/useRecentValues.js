import { useState, useCallback } from 'react'

const STORAGE_KEY = 'laytrack_recents'
const MAX_PER_KEY = 8

function loadAll() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}
  } catch {
    return {}
  }
}

function saveAll(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch { /* quota exceeded — ignore */ }
}

/**
 * LRU cache of recently entered numeric values, keyed by context.
 * @param {string} contextKey e.g. 'revenue_PRR', 'par', 'train', 'token'
 * @returns {{ recents: number[], addRecent: (value: number) => void }}
 */
export function useRecentValues(contextKey) {
  const [recents, setRecents] = useState(() => {
    const all = loadAll()
    return all[contextKey] || []
  })

  const addRecent = useCallback((value) => {
    if (typeof value !== 'number' || !isFinite(value) || value <= 0) return
    const all = loadAll()
    const prev = all[contextKey] || []
    const filtered = prev.filter(v => v !== value)
    const updated = [value, ...filtered].slice(0, MAX_PER_KEY)
    all[contextKey] = updated
    saveAll(all)
    setRecents(updated)
  }, [contextKey])

  return { recents, addRecent }
}
