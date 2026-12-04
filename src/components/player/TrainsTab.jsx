// TrainsTab — train roster, phase info, rust chain, depot counts.
// Pure reference — no actions. Like the train card on the table.

import { remainingCount } from '../../engine/depot.js'
import { currentPhase, trainLimit } from '../../engine/phase.js'

export default function TrainsTab({ game, fmt }) {
  const trainDefs = game.title.trains || []
  const phases = game.title.phases || []
  const pm = game.phaseManager
  const phase = pm ? currentPhase(pm) : phases[0]
  const phaseName = phase?.name || '1'
  const limit = pm ? trainLimit(pm) : (phase?.trainLimit || 4)
  const tiles = phase?.tiles || ['yellow']
  const ors = phase?.operatingRounds || 1

  // Build rust chain: trainName → rusted by
  const rustedBy = {}
  for (const t of trainDefs) {
    if (t.rustsOn) {
      if (!rustedBy[t.name]) rustedBy[t.name] = []
      rustedBy[t.name].push(t.rustsOn)
    }
  }

  // Count trains on corps
  const trainsOnCorps = {}
  for (const c of game.corporations) {
    for (const t of c.trains) {
      trainsOnCorps[t.name] = (trainsOnCorps[t.name] || 0) + 1
    }
  }

  // Find next phase
  const nextPhaseIdx = pm ? pm.currentIndex + 1 : 1
  const nextPhase = phases[nextPhaseIdx] || null

  return (
    <div className="space-y-4">
      {/* Current phase */}
      <div className="bg-broker-surface rounded-lg p-3">
        <div className="flex items-center justify-between mb-2">
          <div>
            <span className="text-xs text-broker-text-muted">Phase </span>
            <span className="text-xl font-bold text-white">{phaseName}</span>
          </div>
          <div className="text-right text-xs text-broker-text-muted">
            <div>Train limit: <span className="text-white font-medium">{limit}</span></div>
            <div>ORs per set: <span className="text-white font-medium">{ors}</span></div>
          </div>
        </div>
        <div className="flex gap-1">
          {['yellow', 'green', 'brown', 'gray'].map(color => {
            const active = tiles.includes(color)
            const bg = { yellow: 'bg-yellow-500', green: 'bg-green-600', brown: 'bg-amber-800', gray: 'bg-gray-500' }[color]
            return (
              <span key={color}
                className={`text-[10px] px-2 py-0.5 rounded font-medium ${active ? `${bg} text-white` : 'bg-broker-bg text-broker-text-muted/30'}`}>
                {color}
              </span>
            )
          })}
        </div>
        {nextPhase && (
          <div className="mt-2 text-xs text-broker-text-muted">
            Next phase: <span className="text-white font-medium">{nextPhase.name}</span>
            {nextPhase.on && <> — triggered by first <span className="text-amber-300 font-bold">{nextPhase.on}</span>-train purchase</>}
          </div>
        )}
      </div>

      {/* Train roster */}
      <div>
        <div className="text-xs text-broker-text-muted uppercase tracking-wider mb-2">Depot</div>
        <div className="space-y-1.5">
          {trainDefs.map(t => {
            const remaining = game.depot ? remainingCount(game.depot, t.name) : t.num
            const onCorps = trainsOnCorps[t.name] || 0
            const total = typeof t.num === 'number' ? t.num : '∞'
            const sold = total === '∞' ? onCorps : (total - remaining)
            const isCurrentType = game.depot?.upcoming?.[0]?.name === t.name
            const isPast = remaining === 0 && total !== '∞'
            const isFuture = !isPast && !isCurrentType && remaining === total

            // Phase this train triggers
            const triggersPhase = phases.find(p => p.on === t.name)

            return (
              <div key={t.name}
                className={`rounded-lg p-2.5 flex items-center gap-3 ${
                  isCurrentType ? 'bg-broker-accent/10 border border-broker-accent/30'
                  : isPast ? 'bg-broker-surface/30 opacity-50'
                  : 'bg-broker-surface'
                }`}>
                {/* Train name — BIG */}
                <div className={`text-3xl font-black w-12 text-center ${
                  isCurrentType ? 'text-broker-accent' : isPast ? 'text-broker-text-muted' : 'text-white'
                }`}>{t.name}</div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-broker-cash">{fmt(t.price)}</span>
                    {t.rustsOn && (
                      <span className="text-xs text-red-400">rusts on {t.rustsOn}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-broker-text-muted">
                    <span>
                      {remaining === 0 && total !== '∞'
                        ? <span className="text-red-400">sold out</span>
                        : <><span className="text-white font-medium">{remaining}</span> in depot</>
                      }
                    </span>
                    {onCorps > 0 && <span>{onCorps} on corps</span>}
                    {total !== '∞' && <span className="text-broker-text-muted/50">{total} total</span>}
                  </div>
                  {triggersPhase && (
                    <div className="text-[10px] text-amber-300 mt-0.5">
                      Starts phase {triggersPhase.name}: limit {triggersPhase.trainLimit}, {triggersPhase.operatingRounds} OR{triggersPhase.operatingRounds > 1 ? 's' : ''}
                    </div>
                  )}
                </div>

                {/* Count bar */}
                {total !== '∞' && (
                  <div className="flex gap-0.5">
                    {Array.from({ length: total }, (_, i) => (
                      <div key={i}
                        className={`w-2 h-4 rounded-sm ${
                          i < sold ? 'bg-broker-text-muted/30' : 'bg-broker-accent'
                        }`} />
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Rust chain summary */}
      {Object.keys(rustedBy).length > 0 && (
        <div className="bg-red-900/20 border border-red-900/30 rounded-lg p-3">
          <div className="text-xs text-red-300 uppercase tracking-wider mb-1.5">Rust Chain</div>
          <div className="space-y-1">
            {Object.entries(rustedBy).map(([victim, killers]) => {
              const remaining = game.depot ? remainingCount(game.depot, victim) : '?'
              const onCorps = trainsOnCorps[victim] || 0
              const killerRemaining = killers.map(k => game.depot ? remainingCount(game.depot, k) : '?')
              return (
                <div key={victim} className="flex items-center gap-2 text-xs">
                  <span className="text-white font-bold w-6 text-center">{victim}</span>
                  <span className="text-red-400">→ dies when</span>
                  {killers.map((k, i) => (
                    <span key={k} className="text-amber-300 font-bold">{k}</span>
                  ))}
                  <span className="text-broker-text-muted">bought</span>
                  {onCorps > 0 && (
                    <span className="text-red-300 ml-auto">{onCorps} in play</span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
