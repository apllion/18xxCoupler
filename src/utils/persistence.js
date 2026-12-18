// Persistence — localStorage save/load, JSON export/import.
// Only persist what's needed to replay: titleId, player names, action log, createdAt.

const OLD_KEY = '18xxCoupler_games'
const STORAGE_KEY = 'laytrack_games'

export function saveGame(game, redoStack = []) {
  try {
    const saved = loadAllGames()
    const key = `${game.title.titleId}_${game.createdAt}`
    saved[key] = {
      titleId: game.title.titleId,
      // Custom games: save full title config (needed to recreate game on load).
      // Library games: save minimal stub (title is loaded from code).
      title: game.title.isCustom
        ? game.title
        : { titleId: game.title.titleId, title: game.title.title, activeVariant: game.title.activeVariant },
      userVariant: game.title.activeVariant?.id || null,
      playerNames: game.originalPlayerNames || game.players.map((p) => p.name),
      players: game.players.map((p) => ({ name: p.name })),
      actionLog: game.actionLog,
      redoStack: redoStack.length > 0 ? redoStack : undefined,
      createdAt: game.createdAt,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
    return key
  } catch (e) {
    console.error('Failed to save game:', e)
    return null
  }
}

export function loadGame(key) {
  try {
    const saved = loadAllGames()
    return saved[key] || null
  } catch (e) {
    console.error('Failed to load game:', e)
    return null
  }
}

export function loadAllGames() {
  try {
    // Migrate from old key if needed
    const oldRaw = localStorage.getItem(OLD_KEY)
    if (oldRaw && !localStorage.getItem(STORAGE_KEY)) {
      localStorage.setItem(STORAGE_KEY, oldRaw)
    }
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export function deleteGame(key) {
  try {
    const saved = loadAllGames()
    delete saved[key]
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
  } catch (e) {
    console.error('Failed to delete game:', e)
  }
}

export function exportGame(game) {
  return JSON.stringify({
    titleId: game.title.titleId,
    playerNames: game.originalPlayerNames || game.players.map((p) => p.name),
    actionLog: game.actionLog,
    createdAt: game.createdAt,
  }, null, 2)
}

export function importGame(jsonStr) {
  return JSON.parse(jsonStr)
}
