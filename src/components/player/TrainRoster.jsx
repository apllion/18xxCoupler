// TrainRoster — compact collapsible train depot + phase info.
// Always available, not a card — sits below content in portrait, in left panel in landscape.

import { useState } from 'react'
import { remainingCount } from '../../engine/depot.js'
import { currentPhase, trainLimit } from '../../engine/phase.js'
import { IconExpand, IconCollapse } from '../shared/Icons.jsx'

export default function TrainRoster({ game, fmt, startExpanded = false }) {
  const [expanded, setExpanded] = useState(startExpanded)

  const trainDefs = game.title.trains || []
  const phases = game.title.phases || []
  const pm = game.phaseManager
  const phase = pm ? currentPhase(pm) : phases[0]
  const phaseName = phase?.name || '1'
  const limit = pm ? trainLimit(pm) : (phase?.trainLimit || 4)
  const tiles = phase?.tiles || ['yellow']
  const ors = phase?.operatingRounds || 1
  const nextPhaseIdx = pm ? pm.currentIndex + 1 : 1
  const nextPhase = phases[nextPhaseIdx] || null

  // Count trains on corps
  const trainsOnCorps = {}
  for (const c of game.corporations) {
    for (const t of c.trains) {
      trainsOnCorps[t.name] = (trainsOnCorps[t.name] || 0) + 1
    }
  }

  return (
    <div className="border-t border-broker-border pt-2">
      <button onClick={() => setExpanded(v => !v)}
        className="flex items-center gap-2 w-full text-left py-1">
        {expanded ? <IconCollapse /> : <IconExpand />}
        <span className="text-xs text-broker-text-muted">
          Phase <span className="text-white font-bold">{phaseName}</span>
          <span className="ml-2">Limit <span className="text-white font-medium">{limit}</span></span>
          <span className="ml-2">{ors} OR{ors > 1 ? 's' : ''}</span>
        </span>
        <div className="flex gap-0.5 ml-auto">
          {tiles.map(color => {
            const bg = { yellow: 'bg-yellow-500', green: 'bg-green-600', brown: 'bg-amber-800', gray: 'bg-gray-500' }[color]
            return <span key={color} className={`w-2 h-2 rounded-full ${bg}`} />
          })}
        </div>
      </button>

      {expanded && (
        <div className="space-y-1.5 mt-2">
          {trainDefs.map(t => {
            const remaining = game.depot ? remainingCount(game.depot, t.name) : t.num
            const onCorps = trainsOnCorps[t.name] || 0
            const rawNum = typeof t.num === 'object' ? (t.num[game.players?.length] ?? Object.values(t.num)[0]) : t.num
            const total = typeof rawNum === 'number' && rawNum <= 20 ? rawNum : '∞'
            const isUnlimited = total === '∞'
            const isCurrentType = game.depot?.upcoming?.[0]?.name === t.name
            const isPast = remaining === 0 && !isUnlimited

            return (
              <div key={t.name}
                className={`flex items-center gap-2 px-2 py-1 rounded ${
                  isCurrentType ? 'bg-broker-accent/10' : isPast ? 'opacity-40' : 'bg-broker-surface/40'
                }`}>
                <span className={`text-xl font-black w-8 text-center ${isCurrentType ? 'text-broker-accent' : 'text-white'}`}>{t.name}</span>
                <span className="text-xs text-broker-cash w-12">{fmt(t.price)}</span>
                <span className="text-xs text-broker-text-muted flex-1">
                  {isUnlimited ? '∞' : remaining === 0 ? <span className="text-red-400">sold out</span> : <>{remaining} left</>}
                  {onCorps > 0 && <span className="ml-1">({onCorps} owned)</span>}
                </span>
                {t.rustsOn && <span className="text-[10px] text-red-400">⚡{t.rustsOn}</span>}
              </div>
            )
          })}
          {nextPhase && (
            <div className="text-[10px] text-broker-text-muted px-2">
              Next: phase {nextPhase.name}{nextPhase.on && <> on first <span className="text-amber-300 font-bold">{nextPhase.on}</span>-train</>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
