// Role store — which role this device plays in the game session.
// Persists to localStorage so a refresh keeps you in the same role.

import { create } from 'zustand'

const STORAGE_KEY = 'laytrack_role'

const saved = (() => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {} } catch { return {} }
})()

function persist(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)) } catch { /* no-op */ }
}

export const useRoleStore = create((set, get) => ({
  role: saved.role || null,       // 'umpire' | 'player' | 'kibitzer' | 'display' | null
  playerId: saved.playerId || null, // which player this device represents (for 'player' role)
  showRoleSwitches: saved.showRoleSwitches ?? false, // show umpire/player quick-switch buttons

  setRole: (role) => {
    const s = get()
    const next = { role, playerId: role === 'player' ? s.playerId : null, showRoleSwitches: s.showRoleSwitches }
    persist(next)
    set(next)
  },

  setPlayerId: (id) => {
    const s = get()
    const next = { role: s.role, playerId: id, showRoleSwitches: s.showRoleSwitches }
    persist(next)
    set({ playerId: id })
  },

  toggleRoleSwitches: () => {
    const s = get()
    const next = { role: s.role, playerId: s.playerId, showRoleSwitches: !s.showRoleSwitches }
    persist(next)
    set({ showRoleSwitches: !s.showRoleSwitches })
  },

  reset: () => {
    try { localStorage.removeItem(STORAGE_KEY) } catch { /* no-op */ }
    set({ role: null, playerId: null })
  },
}))
