// ORStepGuide — visual step pills for the operating round flow.
// Steps: Track → Token → Routes → Dividend → Trains
// Current step highlighted, completed steps dimmed.
// Shows keyboard shortcut labels when physical keyboard detected.

import { usePhysicalKeyboard } from '../input/NumPadContext.jsx'

const STEPS = [
  { label: 'Track', key: '1' },
  { label: 'Token', key: '2' },
  { label: 'Revenue', key: '3' },
  { label: 'Dividend', key: '4' },
  { label: 'Trains', key: '5' },
]

export default function ORStepGuide({ currentStep, onSetStep }) {
  const { hasPhysicalKeyboard } = usePhysicalKeyboard()

  return (
    <div className="flex items-center gap-1 px-1">
      {STEPS.map((step, i) => {
        const isCurrent = i === currentStep
        const isDone = i < currentStep
        return (
          <button key={step.label}
            onClick={() => onSetStep?.(i)}
            className={`flex-1 text-center py-1 rounded text-[10px] font-medium transition-colors ${
              isCurrent ? 'bg-amber-700 text-white' :
              isDone ? 'bg-broker-surface/60 text-broker-text-muted' :
              'bg-broker-surface/30 text-broker-text-muted/50'
            }`}>
            {hasPhysicalKeyboard && (
              <span className="font-mono opacity-50 mr-0.5">{step.key}</span>
            )}
            {step.label}
          </button>
        )
      })}
    </div>
  )
}

export { STEPS }
