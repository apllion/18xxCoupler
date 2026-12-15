// RoundTracker — simple round-type selector.
// Each title declares its round types (e.g. ['SR', 'OR']).
// The user picks the current type; it filters actions and views.
// Always advisory — never blocks actions.

export function createRoundTracker(title, pregameSteps = []) {
  const base = title.roundTypes || ['SR', 'OR']
  const roundTypes = pregameSteps.length > 0 && !base.includes('Pregame')
    ? ['Pregame', ...base]
    : [...base]

  return {
    roundTypes,
    roundType: roundTypes[0],
  }
}

// Human-readable label for the current round
export function roundLabel(tracker) {
  return tracker.roundType || '—'
}

// Set the current round type (primary mutation)
export function setRoundType(tracker, roundType) {
  // Compat: map old values from saved logs
  const COMPAT = { stock: 'SR', operating: 'OR' }
  tracker.roundType = COMPAT[roundType] || roundType
}

// Legacy compat — kept so replaying old ADVANCE_ROUND actions doesn't crash.
// Cycle: Pregame → SR → OR → [MR →] SR → OR ...
// When MR is in roundTypes, it follows the last OR before returning to SR.
export function advanceRound(tracker) {
  if (tracker.roundType === 'Pregame') {
    tracker.roundType = 'SR'
  } else if (tracker.roundType === 'SR') {
    tracker.roundType = 'OR'
  } else if (tracker.roundType === 'OR') {
    tracker.roundType = tracker.roundTypes.includes('MR') ? 'MR' : 'SR'
  } else if (tracker.roundType === 'MR') {
    tracker.roundType = 'SR'
  } else {
    tracker.roundType = 'SR'
  }
}
