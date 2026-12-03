// CustomWizard — build a custom title config at runtime.
// 5 steps: Base → Economy → Market → Corporations → Trains & Start.
// Produces a standard title object and calls startGame.

import { useState, useMemo } from 'react'
import { useGameStore } from '../../store/gameStore.js'
import { useRoleStore } from '../../store/roleStore.js'
import { classicTemplate, incrementalTemplate, template1822 } from '../../titles/families.js'
import { defaults } from '../../titles/defaults.js'
import { marketPresets } from '../../data/marketPresets.js'
import { trainPresets } from '../../data/trainPresets.js'
import { IconBack } from '../shared/Icons.jsx'

const FAMILIES = [
  { id: 'classic', label: 'Classic', desc: 'Full cap, 60% float, 2D market', template: classicTemplate },
  { id: 'incremental', label: 'Incremental', desc: '20% float, issue/redeem, half pay', template: incrementalTemplate },
  { id: '1822', label: '1822-like', desc: 'Bidbox, minors, player loans', template: template1822 },
  { id: 'blank', label: 'Blank', desc: 'Start from scratch', template: defaults },
]

const CURRENCIES = ['$', '£', '¥', '€', 'kr', '₹']
const SHARE_STRUCTURES = [
  { id: '10x10', label: '10×10%', shares: [20, 10, 10, 10, 10, 10, 10, 10, 10] },
  { id: '5x20', label: '5×20%', shares: [20, 20, 20, 20, 20] },
  { id: '4x25', label: '4×25%', shares: [50, 25, 25, 25] },
]
const CORP_COLORS = ['#d81e3e', '#025aaa', '#237333', '#f48221', '#37383a', '#8B008B', '#FFD700', '#ADD8E6', '#00a993', '#6f533e', '#FF69B4', '#40E0D0', '#76a042', '#7b352a', '#FFF500', '#D2B48C', '#00FF7F', '#FF8C00', '#00BFFF', '#d88e39']

export default function CustomWizard({ onBack, onGameStarted }) {
  const [step, setStep] = useState(0)
  const startGame = useGameStore(s => s.startCustomGame || s.startGame)

  // ── State ──
  const [familyId, setFamilyId] = useState('classic')
  const [titleName, setTitleName] = useState('')
  const [minPlayers, setMinPlayers] = useState(2)
  const [maxPlayers, setMaxPlayers] = useState(6)
  const [currency, setCurrency] = useState('$')

  // Economy
  const [bankCash, setBankCash] = useState(12000)
  const [startingCash, setStartingCash] = useState({ 2: 1200, 3: 800, 4: 600, 5: 480, 6: 400 })
  const [certLimit, setCertLimit] = useState(20)
  const [floatPercent, setFloatPercent] = useState(60)
  const [capitalization, setCapitalization] = useState('full')

  // Market
  const [marketPresetId, setMarketPresetId] = useState('1830_2d')

  // Corporations
  const [corps, setCorps] = useState([
    { sym: 'A', name: 'Railroad A', color: CORP_COLORS[0], tokens: [0, 40, 100] },
    { sym: 'B', name: 'Railroad B', color: CORP_COLORS[1], tokens: [0, 40, 100] },
    { sym: 'C', name: 'Railroad C', color: CORP_COLORS[2], tokens: [0, 40, 100] },
    { sym: 'D', name: 'Railroad D', color: CORP_COLORS[3], tokens: [0, 40, 100] },
  ])
  const [shareStructure, setShareStructure] = useState('10x10')

  // Trains
  const [trainPresetId, setTrainPresetId] = useState('1830_standard')

  // Player names (final step — starts at minPlayers)
  const [playerNames, setPlayerNames] = useState(() => Array(minPlayers).fill(''))
  const [showPlayers, setShowPlayers] = useState(false)

  // ── Derived ──
  const family = FAMILIES.find(f => f.id === familyId)
  const shares = SHARE_STRUCTURES.find(s => s.id === shareStructure)?.shares || [20, 10, 10, 10, 10, 10, 10, 10, 10]
  const marketGrid = marketPresets[marketPresetId]?.grid || marketPresets['1830_2d'].grid
  const trainPreset = trainPresets[trainPresetId] || trainPresets['1830_standard']

  // Apply family defaults when family changes
  function applyFamily(id) {
    setFamilyId(id)
    const f = FAMILIES.find(x => x.id === id)
    if (!f) return
    const t = f.template
    setCapitalization(t.capitalization || 'full')
    setFloatPercent(t.floatPercent || 60)
    if (t.capitalization === 'incremental') {
      setMarketPresetId('1846_1d')
    } else {
      setMarketPresetId('1830_2d')
    }
  }

  // Build the title object
  function buildTitle() {
    const template = family?.template || defaults
    return {
      ...template,
      titleId: `custom_${Date.now()}`,
      title: titleName || 'Custom Game',
      subtitle: 'Custom',
      isCustom: true,
      tier: 1,
      family: familyId === 'blank' ? 'classic' : familyId,
      minPlayers,
      maxPlayers,
      currencyFormat: currency,
      bankCash,
      startingCash,
      certLimit,
      floatPercent,
      capitalization,
      shares,
      market: marketGrid,
      trains: trainPreset.trains,
      phases: trainPreset.phases,
      corporations: corps.map(c => ({ ...c, coordinates: 'A1' })),
      companies: [],
      terrainCosts: [],
    }
  }

  function handleStart() {
    const names = playerNames.filter(n => n.trim()).map(n => n.trim())
    if (names.length < minPlayers) return
    const title = buildTitle()
    useRoleStore.getState().reset()
    useGameStore.getState().startCustomGame(title, names)
    // Return to hub — game is now loaded, role picker will show
    if (onGameStarted) onGameStarted()
    else if (onBack) onBack()
  }

  // ── Corp editing helpers ──
  function updateCorp(i, field, value) {
    setCorps(prev => prev.map((c, j) => j === i ? { ...c, [field]: value } : c))
  }
  function addCorp() {
    const idx = corps.length
    setCorps(prev => [...prev, {
      sym: String.fromCharCode(65 + idx),
      name: `Railroad ${String.fromCharCode(65 + idx)}`,
      color: CORP_COLORS[idx % CORP_COLORS.length],
      tokens: [0, 40, 100],
    }])
  }
  function removeCorp(i) {
    setCorps(prev => prev.filter((_, j) => j !== i))
  }

  // ── Player names helpers ──
  function setPlayerCount(n) {
    setPlayerNames(prev => {
      if (n > prev.length) return [...prev, ...Array(n - prev.length).fill('')]
      return prev.slice(0, n)
    })
  }

  const steps = ['Base', 'Economy', 'Market', 'Corps', 'Trains']

  // ── Player entry screen (after wizard) ──
  if (showPlayers) {
    return (
      <div className="min-h-screen bg-broker-bg text-white p-6 max-w-md mx-auto">
        <button onClick={() => setShowPlayers(false)} className="text-broker-text-muted hover:text-white mb-4 flex items-center gap-1 text-sm">
          <IconBack className="w-3 h-3" /> Back to wizard
        </button>
        <h2 className="text-lg font-bold mb-1">{titleName || 'Custom Game'}</h2>
        <p className="text-xs text-broker-text-muted mb-4">{minPlayers}–{maxPlayers} players · {currency}{bankCash} bank · {corps.length} corps</p>

        <div className="space-y-2 mb-4">
          {playerNames.map((name, i) => (
            <input key={i} type="text" value={name} onChange={e => {
              const next = [...playerNames]
              next[i] = e.target.value
              setPlayerNames(next)
            }}
              placeholder={`Player ${i + 1}`}
              className="w-full bg-broker-surface border border-broker-border rounded-lg px-3 py-2.5 text-white min-h-[44px]" />
          ))}
        </div>
        <div className="flex gap-2 mb-4">
          {playerNames.length < maxPlayers && (
            <button onClick={() => setPlayerCount(playerNames.length + 1)}
              className="text-xs bg-broker-surface hover:bg-broker-surface-hover text-white px-3 py-2 rounded-lg">+ Player</button>
          )}
          {playerNames.length > minPlayers && (
            <button onClick={() => setPlayerCount(playerNames.length - 1)}
              className="text-xs bg-broker-surface hover:bg-broker-surface-hover text-broker-text-muted px-3 py-2 rounded-lg">- Player</button>
          )}
        </div>
        <div className="text-xs text-broker-text-muted mb-2">
          Starting cash: {currency}{startingCash[playerNames.length] ?? startingCash[minPlayers] ?? '?'} each
        </div>
        <button onClick={handleStart}
          disabled={playerNames.filter(n => n.trim()).length < minPlayers}
          className="w-full bg-broker-green hover:bg-broker-green-light disabled:opacity-40 text-white py-3 rounded-lg font-bold min-h-[48px]">
          Start Game
        </button>
      </div>
    )
  }

  // ── Wizard steps ──
  return (
    <div className="min-h-screen bg-broker-bg text-white p-4 max-w-lg mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <button onClick={step === 0 ? onBack : () => setStep(s => s - 1)}
          className="text-broker-text-muted hover:text-white p-1 min-h-[36px]">
          <IconBack className="w-4 h-4" />
        </button>
        <div className="flex-1">
          <h2 className="text-lg font-bold">Custom Game</h2>
          <div className="flex gap-1 mt-1">
            {steps.map((s, i) => (
              <div key={s} className={`h-1 flex-1 rounded ${i <= step ? 'bg-broker-accent' : 'bg-broker-border'}`} />
            ))}
          </div>
        </div>
        <span className="text-xs text-broker-text-muted">{step + 1}/{steps.length}</span>
      </div>

      {/* Step content */}
      <div className="space-y-4">
        {step === 0 && (
          <>
            <div className="text-sm font-medium text-broker-text-muted">Family</div>
            <div className="grid grid-cols-2 gap-2">
              {FAMILIES.map(f => (
                <button key={f.id} onClick={() => applyFamily(f.id)}
                  className={`text-left p-3 rounded-lg border min-h-[44px] ${
                    familyId === f.id ? 'border-broker-accent bg-broker-accent/10' : 'border-broker-border bg-broker-surface hover:bg-broker-surface-hover'
                  }`}>
                  <div className="text-sm font-bold">{f.label}</div>
                  <div className="text-[10px] text-broker-text-muted">{f.desc}</div>
                </button>
              ))}
            </div>
            <div>
              <div className="text-sm font-medium text-broker-text-muted mb-1">Title Name</div>
              <input type="text" value={titleName} onChange={e => setTitleName(e.target.value)}
                placeholder="e.g. 18NewEngland"
                className="w-full bg-broker-surface border border-broker-border rounded-lg px-3 py-2.5 text-white min-h-[44px]" />
            </div>
            <div className="flex gap-4">
              <div>
                <div className="text-xs text-broker-text-muted mb-1">Min Players</div>
                <div className="flex gap-1">
                  {[2, 3, 4].map(n => (
                    <button key={n} onClick={() => setMinPlayers(n)}
                      className={`w-10 h-10 rounded-lg text-sm font-bold ${minPlayers === n ? 'bg-broker-accent text-white' : 'bg-broker-surface text-broker-text-muted'}`}>{n}</button>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-xs text-broker-text-muted mb-1">Max Players</div>
                <div className="flex gap-1">
                  {[4, 5, 6, 7].map(n => (
                    <button key={n} onClick={() => setMaxPlayers(n)}
                      className={`w-10 h-10 rounded-lg text-sm font-bold ${maxPlayers === n ? 'bg-broker-accent text-white' : 'bg-broker-surface text-broker-text-muted'}`}>{n}</button>
                  ))}
                </div>
              </div>
            </div>
            <div>
              <div className="text-xs text-broker-text-muted mb-1">Currency</div>
              <div className="flex gap-1">
                {CURRENCIES.map(c => (
                  <button key={c} onClick={() => setCurrency(c)}
                    className={`w-10 h-10 rounded-lg text-sm font-bold ${currency === c ? 'bg-broker-accent text-white' : 'bg-broker-surface text-broker-text-muted'}`}>{c}</button>
                ))}
              </div>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <div>
              <div className="text-sm font-medium text-broker-text-muted mb-1">Bank Cash</div>
              <input type="number" value={bankCash} onChange={e => setBankCash(parseInt(e.target.value) || 0)}
                className="w-full bg-broker-surface border border-broker-border rounded-lg px-3 py-2.5 text-white min-h-[44px]" />
            </div>
            <div>
              <div className="text-sm font-medium text-broker-text-muted mb-1">Starting Cash per Player Count</div>
              <div className="grid grid-cols-2 gap-2">
                {Array.from({ length: maxPlayers - minPlayers + 1 }, (_, i) => minPlayers + i).map(n => (
                  <div key={n} className="flex items-center gap-2">
                    <span className="text-xs text-broker-text-muted w-6">{n}p</span>
                    <input type="number" value={startingCash[n] || ''} onChange={e => setStartingCash(prev => ({ ...prev, [n]: parseInt(e.target.value) || 0 }))}
                      className="flex-1 min-w-0 bg-broker-surface border border-broker-border rounded px-2 py-1.5 text-white text-sm min-h-[36px]" />
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-sm font-medium text-broker-text-muted mb-1">Cert Limit</div>
              <input type="number" value={certLimit} onChange={e => setCertLimit(parseInt(e.target.value) || 0)}
                className="w-32 bg-broker-surface border border-broker-border rounded-lg px-3 py-2.5 text-white min-h-[44px]" />
            </div>
            <div>
              <div className="text-xs text-broker-text-muted mb-1">Float Percent</div>
              <div className="flex gap-1">
                {[20, 40, 50, 60].map(n => (
                  <button key={n} onClick={() => setFloatPercent(n)}
                    className={`px-3 py-2 rounded-lg text-sm font-bold min-h-[44px] ${floatPercent === n ? 'bg-broker-accent text-white' : 'bg-broker-surface text-broker-text-muted'}`}>{n}%</button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs text-broker-text-muted mb-1">Capitalization</div>
              <div className="flex gap-2">
                {['full', 'incremental'].map(c => (
                  <button key={c} onClick={() => setCapitalization(c)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium min-h-[44px] ${capitalization === c ? 'bg-broker-accent text-white' : 'bg-broker-surface text-broker-text-muted'}`}>
                    {c === 'full' ? 'Full' : 'Incremental'}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="text-sm font-medium text-broker-text-muted">Market Grid</div>
            <div className="space-y-2">
              {Object.entries(marketPresets).map(([id, preset]) => (
                <button key={id} onClick={() => setMarketPresetId(id)}
                  className={`w-full text-left p-3 rounded-lg border min-h-[44px] ${
                    marketPresetId === id ? 'border-broker-accent bg-broker-accent/10' : 'border-broker-border bg-broker-surface hover:bg-broker-surface-hover'
                  }`}>
                  <div className="text-sm font-bold">{preset.label}</div>
                  <div className="text-[10px] text-broker-text-muted">{preset.desc}</div>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="flex items-center justify-between">
              <div className="text-sm font-medium text-broker-text-muted">Corporations ({corps.length})</div>
              <button onClick={addCorp} className="text-xs bg-broker-surface hover:bg-broker-surface-hover text-white px-3 py-1.5 rounded min-h-[36px]">+ Add Corp</button>
            </div>
            <div>
              <div className="text-xs text-broker-text-muted mb-1">Share Structure</div>
              <div className="flex gap-1 flex-wrap">
                {SHARE_STRUCTURES.map(s => (
                  <button key={s.id} onClick={() => setShareStructure(s.id)}
                    className={`px-3 py-2 rounded-lg text-xs font-bold min-h-[36px] ${shareStructure === s.id ? 'bg-broker-accent text-white' : 'bg-broker-surface text-broker-text-muted'}`}>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2 max-h-[50vh] overflow-y-auto">
              {corps.map((c, i) => (
                <div key={i} className="bg-broker-surface rounded-lg p-2 flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full flex-shrink-0" style={{ backgroundColor: c.color }} />
                  <input type="text" value={c.sym} onChange={e => updateCorp(i, 'sym', e.target.value.toUpperCase().slice(0, 5))}
                    className="w-14 bg-broker-bg border border-broker-border rounded px-1.5 py-1 text-white text-xs text-center" />
                  <input type="text" value={c.name} onChange={e => updateCorp(i, 'name', e.target.value)}
                    className="flex-1 bg-broker-bg border border-broker-border rounded px-2 py-1 text-white text-xs min-w-0" />
                  <div className="flex gap-0.5 flex-wrap max-w-[100px]">
                    {CORP_COLORS.slice(0, 10).map(col => (
                      <button key={col} onClick={() => updateCorp(i, 'color', col)}
                        className={`w-4 h-4 rounded-full ${c.color === col ? 'ring-2 ring-white' : ''}`}
                        style={{ backgroundColor: col }} />
                    ))}
                  </div>
                  {corps.length > 1 && (
                    <button onClick={() => removeCorp(i)} className="text-red-400 hover:text-red-300 text-xs px-1">×</button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <div className="text-sm font-medium text-broker-text-muted">Train Roster</div>
            <div className="space-y-2">
              {Object.entries(trainPresets).map(([id, preset]) => (
                <button key={id} onClick={() => setTrainPresetId(id)}
                  className={`w-full text-left p-3 rounded-lg border min-h-[44px] ${
                    trainPresetId === id ? 'border-broker-accent bg-broker-accent/10' : 'border-broker-border bg-broker-surface hover:bg-broker-surface-hover'
                  }`}>
                  <div className="text-sm font-bold">{preset.label}</div>
                  <div className="text-[10px] text-broker-text-muted">
                    {preset.trains.map(t => `${t.name} (${currency}${t.price})`).join(' → ')}
                  </div>
                </button>
              ))}
            </div>

            {/* Review summary */}
            <div className="bg-broker-surface rounded-lg p-3 mt-4">
              <div className="text-xs text-broker-text-muted uppercase tracking-wider mb-2">Summary</div>
              <div className="grid grid-cols-2 gap-1 text-xs">
                <div className="text-broker-text-muted">Title</div><div>{titleName || 'Custom Game'}</div>
                <div className="text-broker-text-muted">Family</div><div>{family?.label}</div>
                <div className="text-broker-text-muted">Players</div><div>{minPlayers}–{maxPlayers}</div>
                <div className="text-broker-text-muted">Currency</div><div>{currency}</div>
                <div className="text-broker-text-muted">Bank</div><div>{currency}{bankCash.toLocaleString()}</div>
                <div className="text-broker-text-muted">Starting cash</div><div>{Object.entries(startingCash).filter(([k]) => k >= minPlayers && k <= maxPlayers).map(([k, v]) => `${k}p: ${currency}${v}`).join(', ')}</div>
                <div className="text-broker-text-muted">Cert limit</div><div>{certLimit}</div>
                <div className="text-broker-text-muted">Float</div><div>{floatPercent}%</div>
                <div className="text-broker-text-muted">Cap</div><div>{capitalization === 'full' ? 'Full' : 'Incremental'}</div>
                <div className="text-broker-text-muted">Corps</div><div>{corps.length} ({SHARE_STRUCTURES.find(s => s.id === shareStructure)?.label || shareStructure})</div>
                <div className="text-broker-text-muted">Market</div><div>{marketPresets[marketPresetId]?.label}</div>
                <div className="text-broker-text-muted">Trains</div><div>{trainPresets[trainPresetId]?.label}</div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Navigation */}
      <div className="flex gap-2 mt-6">
        {step < steps.length - 1 ? (
          <button onClick={() => setStep(s => s + 1)}
            className="flex-1 bg-broker-accent hover:bg-broker-accent/80 text-white py-3 rounded-lg font-bold min-h-[48px]">
            Next: {steps[step + 1]}
          </button>
        ) : (
          <button onClick={() => setShowPlayers(true)}
            className="flex-1 bg-broker-green hover:bg-broker-green-light text-white py-3 rounded-lg font-bold min-h-[48px]">
            Set Up Players
          </button>
        )}
      </div>
    </div>
  )
}
