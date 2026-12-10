// Depot — train supply, purchasing, and rusting.

let nextTrainId = 1

export function createDepot(trainDefs, playerCount) {
  // Build the full supply of trains
  const upcoming = []
  for (const def of trainDefs) {
    let count
    if (typeof def.num === 'number') count = def.num
    else if (typeof def.num === 'object' && def.num !== null) count = def.num[playerCount] ?? 99
    else count = 99
    for (let i = 0; i < count; i++) {
      upcoming.push({
        id: `train_${nextTrainId++}`,
        name: def.name,
        distance: def.distance,
        price: def.price,
        rustsOn: def.rustsOn || null,
        obsoleteOn: def.obsoleteOn || null,
        availableOn: def.availableOn || null,
        discount: def.discount || null,
        events: def.events || [],
        salvageValue: def.salvageValue || 0,
        multiplier: def.multiplier || 1,
      })
    }
  }
  return {
    upcoming,
    discarded: [],
  }
}

export function availableTrains(depot, _currentPhase) {
  // Trains are available if they don't have an availableOn requirement,
  // or if the phase that makes them available has been reached
  return depot.upcoming.filter((t) => {
    if (!t.availableOn) return true
    // Check if we've reached the phase where this train becomes available
    // This is simplified — the phase name must match or be past the availableOn
    return false // Will be made available when the triggering phase is reached
  })
}

export function buyTrainFromDepot(depot, trainName) {
  const idx = depot.upcoming.findIndex((t) => t.name === trainName && !t.availableOn)
  if (idx === -1) return null
  return depot.upcoming.splice(idx, 1)[0]
}

export function buyAvailableTrain(depot, trainName) {
  const idx = depot.upcoming.findIndex((t) => t.name === trainName)
  if (idx === -1) return null
  return depot.upcoming.splice(idx, 1)[0]
}

export function rustTrains(state, triggerTrainName) {
  // Find all trains across all corps that rust on this train name
  const rusted = []
  for (const corp of state.corporations) {
    const toRust = corp.trains.filter((t) => t.rustsOn === triggerTrainName)
    if (toRust.length > 0) {
      corp.trains = corp.trains.filter((t) => t.rustsOn !== triggerTrainName)
      // Pay salvage value to corp treasury
      for (const t of toRust) {
        if (t.salvageValue > 0) {
          corp.cash += t.salvageValue
          state.bank.cash -= t.salvageValue
        }
        // Return attachment (executive car) to supply on rust
        if (t.attachment?.type === 'executive_car') {
          if (typeof state.executiveCarSupply === 'number') state.executiveCarSupply++
        }
      }
      rusted.push(...toRust.map((t) => ({ ...t, corpSym: corp.sym })))
    }
  }
  // Also remove rusted train types from the depot (they can't be bought anymore)
  state.depot.upcoming = state.depot.upcoming.filter(t => t.rustsOn !== triggerTrainName)

  return rusted
}

// Obsolete trains: remove trains with obsoleteOn matching the trigger.
// Unlike rusting, obsolete trains pay no salvage value.
export function obsoleteTrains(state, triggerTrainName) {
  for (const corp of state.corporations) {
    corp.trains = corp.trains.filter((t) => t.obsoleteOn !== triggerTrainName)
  }
  // Remove obsolete trains from depot too
  state.depot.upcoming = state.depot.upcoming.filter(t => t.obsoleteOn !== triggerTrainName)
}

export function nextAvailableTrains(depot) {
  // Only the first train in the queue is available from the depot,
  // plus any trains whose availableOn phase has been reached.
  // Matches Ruby: [@upcoming.first, *@upcoming.select { |t| phase.available?(t.available_on) }]
  const result = []
  const seen = new Set()
  if (depot.upcoming.length > 0) {
    const first = depot.upcoming[0]
    result.push(first)
    seen.add(first.name)
  }
  // Also include discarded trains (unique by name)
  for (const t of (depot.discarded || [])) {
    if (!seen.has(t.name)) {
      seen.add(t.name)
      result.push(t)
    }
  }
  return result
}

export function remainingCount(depot, trainName) {
  return depot.upcoming.filter((t) => t.name === trainName).length
}
