// P2P sync via Trystero (WebRTC over Nostr relays).
// Ported from many-tapes-calculator. No server needed.

import { useState, useEffect, useRef, useCallback } from 'react'
import { joinRoom } from 'trystero/nostr'
import { useRoleStore } from '../store/roleStore.js'

const APP_ID = 'laytrack-v1'

// Actions that are purely local UI and should not be broadcast
const LOCAL_ONLY = new Set([])

// Silent actions (turn nav) still need to sync but don't log
const ALL_SYNC = true // we sync everything from gameStore

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}

function getSharedState(game) {
  if (!game) return null
  return {
    titleId: game.title.titleId,
    playerNames: game.originalPlayerNames || game.players.map((p) => p.name),
    userVariant: game.title.activeVariant?.id || null,
    actionLog: game.actionLog.map((e) => e.action),
    createdAt: game.createdAt,
    // Include turn state for immediate sync
    turnQueue: game.turnQueue,
    turnIndex: game.turnIndex,
    srPassed: game.srPassed,
    orStep: game.orStep,
    priorityDeal: game.priorityDeal,
  }
}

const ROOM_KEY = 'laytrack_room'

function saveRoomInfo(code, isCreator) {
  try { localStorage.setItem(ROOM_KEY, JSON.stringify({ code, isCreator })) } catch { /* no-op */ }
}
function loadRoomInfo() {
  try { return JSON.parse(localStorage.getItem(ROOM_KEY)) } catch { return null }
}
function clearRoomInfo() {
  try { localStorage.removeItem(ROOM_KEY) } catch { /* no-op */ }
}

export function useSync(gameStore) {
  const [roomId, setRoomId] = useState(null)
  const [roomIsCreator, setRoomIsCreator] = useState(false)
  const [peerCount, setPeerCount] = useState(0)
  const [status, setStatus] = useState('disconnected')

  const roomRef = useRef(null)
  const sendActionRef = useRef(null)
  const sendStateRef = useRef(null)
  const sendStateReqRef = useRef(null)
  const sendRoleRef = useRef(null)
  const stateRef = useRef(null)
  const establishedRef = useRef(false)
  const reconnectRef = useRef(null)
  const heartbeatRef = useRef(null)
  const stateReqTimerRef = useRef(null)
  const connectedPeersRef = useRef({}) // { peerId: { role } }

  // Keep stateRef current
  const game = gameStore((s) => s.game)
  const rawDispatch = gameStore((s) => s.dispatch)
  const loadGame = gameStore((s) => s.loadGame)
  stateRef.current = game

  const clearReconnect = useCallback(() => {
    if (reconnectRef.current?.timer) clearTimeout(reconnectRef.current.timer)
    reconnectRef.current = null
  }, [])

  const cleanup = useCallback(() => {
    clearReconnect()
    if (heartbeatRef.current) { clearInterval(heartbeatRef.current); heartbeatRef.current = null }
    if (stateReqTimerRef.current) { clearTimeout(stateReqTimerRef.current); stateReqTimerRef.current = null }
    if (roomRef.current) { roomRef.current.leave(); roomRef.current = null }
    sendActionRef.current = null
    sendStateRef.current = null
    sendStateReqRef.current = null
    sendRoleRef.current = null
    connectedPeersRef.current = {}
    establishedRef.current = false
    setPeerCount(0)
    setStatus('disconnected')
    setRoomId(null)
  }, [clearReconnect])

  const connect = useCallback((code, isCreator) => {
    // Clean up existing connection
    if (heartbeatRef.current) { clearInterval(heartbeatRef.current); heartbeatRef.current = null }
    if (stateReqTimerRef.current) { clearTimeout(stateReqTimerRef.current); stateReqTimerRef.current = null }
    if (roomRef.current) { roomRef.current.leave(); roomRef.current = null }
    sendActionRef.current = null
    sendStateRef.current = null
    sendStateReqRef.current = null
    sendRoleRef.current = null

    setStatus('connecting')
    setRoomId(code)
    setRoomIsCreator(isCreator)
    saveRoomInfo(code, isCreator)

    if (isCreator) establishedRef.current = true

    if (!reconnectRef.current || reconnectRef.current.code !== code) {
      clearReconnect()
      reconnectRef.current = { code, isCreator, timer: null, delay: 1000 }
    }

    let room
    try {
      room = joinRoom({ appId: APP_ID }, code)
    } catch {
      scheduleReconnect()
      return
    }
    roomRef.current = room

    const [sendAction, onAction] = room.makeAction('action')
    const [sendState, onState] = room.makeAction('state')
    const [sendPing, onPing] = room.makeAction('ping')
    const [sendStateReq, onStateReq] = room.makeAction('stateReq')
    const [sendRole, onRole] = room.makeAction('role')

    sendActionRef.current = sendAction
    sendStateRef.current = sendState
    sendStateReqRef.current = sendStateReq
    sendRoleRef.current = sendRole

    // Track peer roles
    onRole((data, peerId) => {
      if (data?.role) {
        connectedPeersRef.current[peerId] = { role: data.role }
      }
    })

    // Heartbeat
    heartbeatRef.current = setInterval(() => {
      if (Object.keys(room.getPeers()).length > 0) sendPing({ t: Date.now() })
    }, 15000)
    onPing(() => {})

    room.onPeerJoin((peerId) => {
      setPeerCount(Object.keys(room.getPeers()).length)
      setStatus('connected')
      if (reconnectRef.current) reconnectRef.current.delay = 1000

      // Send our role to the new peer
      const myRole = useRoleStore.getState().role
      if (myRole && sendRoleRef.current) {
        sendRole({ role: myRole }, peerId)
      }

      if (establishedRef.current && stateRef.current) {
        // Send immediately + retry after short delay (WebRTC channel may not be ready yet)
        sendState(getSharedState(stateRef.current), peerId)
        setTimeout(() => {
          if (stateRef.current && sendStateRef.current) {
            sendStateRef.current(getSharedState(stateRef.current), peerId)
          }
        }, 2000)
      } else {
        // Request state from peers — retry every 3 seconds until established
        if (!stateReqTimerRef.current) {
          const reqState = () => {
            if (!establishedRef.current && sendStateReqRef.current) {
              sendStateReqRef.current({})
              stateReqTimerRef.current = setTimeout(reqState, 3000)
            } else {
              stateReqTimerRef.current = null
            }
          }
          stateReqTimerRef.current = setTimeout(reqState, 2000)
        }
      }
    })

    room.onPeerLeave((peerId) => {
      delete connectedPeersRef.current[peerId]
      const count = Object.keys(room.getPeers()).length
      setPeerCount(count)
      if (count === 0) {
        setStatus('connecting')
        scheduleReconnect()
      }
    })

    // Receive individual action from peer
    onAction((action) => {
      rawDispatch(action)
    })

    // Receive full state from peer (on join)
    onState((sharedState) => {
      if (stateReqTimerRef.current) {
        clearTimeout(stateReqTimerRef.current)
        stateReqTimerRef.current = null
      }
      establishedRef.current = true
      // Load the game from the shared state
      loadGame({
        titleId: sharedState.titleId,
        playerNames: sharedState.playerNames,
        userVariant: sharedState.userVariant,
        actionLog: sharedState.actionLog.map((a, i) => ({ id: i, action: a, description: '' })),
        createdAt: sharedState.createdAt,
      })
      // Apply turn state after load
      if (sharedState.turnQueue) {
        rawDispatch({
          type: 'SET_TURN_QUEUE',
          queue: sharedState.turnQueue,
          turnIndex: sharedState.turnIndex ?? 0,
          srPassed: sharedState.srPassed ?? [],
        })
      }
    })

    // Respond to state requests
    onStateReq((_data, peerId) => {
      if (establishedRef.current && stateRef.current) {
        sendState(getSharedState(stateRef.current), peerId)
      }
    })
  }, [rawDispatch, loadGame, clearReconnect])

  function scheduleReconnect() {
    const info = reconnectRef.current
    if (!info || info.timer) return
    info.timer = setTimeout(() => {
      info.timer = null
      info.delay = Math.min(info.delay * 1.5, 30000)
      connect(info.code, info.isCreator)
    }, info.delay)
  }

  // Cleanup on unmount
  useEffect(() => cleanup, [cleanup])

  // Saved room info for manual rejoin (no auto-connect for GDPR consent)
  const [savedRoom] = useState(() => loadRoomInfo())
  const rejoinRoom = useCallback(() => {
    const saved = loadRoomInfo()
    if (saved) {
      if (stateRef.current) establishedRef.current = true
      connect(saved.code, saved.isCreator)
    }
  }, [connect])

  // Reconnect on tab visibility
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState !== 'visible') return
      const info = reconnectRef.current
      if (!info) return
      if (info.timer) { clearTimeout(info.timer); info.timer = null }
      info.delay = 1000
      connect(info.code, info.isCreator)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [connect])

  // When game state changes and we have peers, broadcast full state
  // This handles: creator starts game, undo/redo, any state rebuild
  const prevLogLenRef = useRef(null)
  useEffect(() => {
    if (!game || !sendStateRef.current || !establishedRef.current) {
      prevLogLenRef.current = null
      return
    }
    const logLen = game.actionLog?.length ?? 0
    if (prevLogLenRef.current === null) {
      // Game just appeared — send to all peers
      sendStateRef.current(getSharedState(game))
    } else if (logLen < prevLogLenRef.current) {
      // Log got shorter — undo happened — resync full state
      sendStateRef.current(getSharedState(game))
    }
    prevLogLenRef.current = logLen
  }, [game, game?.actionLog?.length])

  // Sync-aware dispatch: dispatches locally + broadcasts to peers
  // Only umpire role can broadcast actions to peers
  const syncDispatch = useCallback((action) => {
    // Always dispatch locally — all roles can act
    rawDispatch(action)
    // Only umpire broadcasts to peers (players act locally, umpire syncs)
    const role = useRoleStore.getState().role
    if (role === 'umpire' && sendActionRef.current && !LOCAL_ONLY.has(action.type)) {
      sendActionRef.current(action)
    }
  }, [rawDispatch])

  const createRoom = useCallback(() => {
    const code = generateRoomCode()
    connect(code, true)
    return code
  }, [connect])

  const joinRoomByCode = useCallback((code) => {
    connect(code.toUpperCase().trim(), false)
  }, [connect])

  const leaveRoom = useCallback(() => {
    clearRoomInfo()
    cleanup()
  }, [cleanup])

  return {
    syncDispatch,
    roomId,
    isCreator: roomIsCreator,
    peerCount,
    status,
    createRoom,
    joinRoom: joinRoomByCode,
    leaveRoom,
    savedRoom,    // { code, isCreator } or null — for showing rejoin prompt
    rejoinRoom,   // call to reconnect to saved room (requires user action)
  }
}
