// PlayerTurnBar — shared turn/progress indicator for SR and OR modes.
// SR: shows whose turn it is, who has passed.
// OR: shows current corp, corp progress dots.

import CorpBadge from '../shared/CorpBadge.jsx'

export default function PlayerTurnBar({ game, mode, corps }) {
  if (!game) return null

  const { turnQueue, turnIndex, srPassed } = game

  if (mode === 'sr') {
    if (!turnQueue || turnQueue.length === 0) return null
    const currentId = turnQueue[turnIndex] || turnQueue[0]
    return (
      <div className="flex items-center gap-1.5 px-2 py-1.5 bg-broker-surface rounded-lg">
        <span className="text-[10px] text-broker-text-muted mr-1">SR</span>
        {game.players.map(p => {
          const isCurrent = p.id === currentId
          const passed = (srPassed || []).includes(p.id)
          return (
            <span key={p.id}
              className={`text-xs px-1.5 py-0.5 rounded ${
                isCurrent ? 'bg-green-700 text-white font-bold' :
                passed ? 'text-broker-text-muted line-through opacity-40' :
                'text-broker-text-muted'
              }`}>
              {p.name.slice(0, 5)}
            </span>
          )
        })}
      </div>
    )
  }

  if (mode === 'or') {
    if (!turnQueue || turnQueue.length === 0) return null
    const currentSym = turnQueue[turnIndex] || turnQueue[0]
    return (
      <div className="flex items-center gap-1 px-2 py-1.5 bg-broker-surface rounded-lg overflow-x-auto">
        <span className="text-[10px] text-broker-text-muted mr-1 flex-shrink-0">OR</span>
        {turnQueue.map((sym, i) => {
          const corp = corps.find(c => c.sym === sym)
          if (!corp) return null
          const isCurrent = i === turnIndex
          const isDone = i < turnIndex
          return (
            <div key={sym} className={`flex-shrink-0 ${isDone ? 'opacity-30' : ''} ${isCurrent ? 'ring-1 ring-white rounded' : ''}`}>
              <CorpBadge sym={corp.sym} color={corp.color} textColor={corp.textColor} />
            </div>
          )
        })}
        <span className="text-[10px] text-broker-text-muted ml-auto flex-shrink-0">
          {(turnIndex || 0) + 1}/{turnQueue.length}
        </span>
      </div>
    )
  }

  return null
}
