// InfoTab — read-only reference info for the umpire.
// No actions: all game state changes happen on the Overview (broker) tab.

import { useState, useMemo } from 'react'
import { useGameStore } from '../../store/gameStore.js'
import { formatCurrency } from '../../utils/currency.js'
import { corpPrice } from '../../engine/stockMarket.js'
import { playerNetWorth } from '../../engine/rules/netWorth.js'
import { playerSharePercent } from '../../engine/player.js'
import { regularSharePercent } from '../../engine/corporation.js'
import { ipoPercent, marketPercent } from '../../engine/certificate.js'
import { currentPhase, trainLimit } from '../../engine/phase.js'
import { trainRushAnalysis } from '../../engine/rules/trainRush.js'
import { dividendComparison } from '../../engine/rules/dividendAdvisor.js'
import { currentInterestRate, interestDue, maxLoansForCorp } from '../../engine/loans.js'

export default function InfoTab() {
  const game = useGameStore((s) => s.game)
  if (!game) return null

  const fmt = (n) => formatCurrency(n, game.title.currencyFormat)
  const phase = currentPhase(game.phaseManager)
  const floated = game.corporations.filter(c => c.floated)
  const unfloated = game.corporations.filter(c => !c.floated)

  return (
    <div className="p-3 space-y-4 text-sm overflow-y-auto bg-broker-bg h-full">
      <TrainRushSection game={game} floated={floated} fmt={fmt} />
      <DividendAdvisorSection game={game} floated={floated} fmt={fmt} />
      <PlayerHoldingsSection game={game} fmt={fmt} />
      <ShareholderSection game={game} floated={floated} fmt={fmt} />
      {unfloated.length > 0 && <UnfloatedSection unfloated={unfloated} />}
      <TrainDetailSection game={game} floated={floated} phase={phase} fmt={fmt} />
      {game.title.corpCanBuyShares && <CorpHeldSharesSection game={game} fmt={fmt} />}
      {game.title.loans && <LoanSection game={game} floated={floated} fmt={fmt} />}
    </div>
  )
}

/* ── Train Rush ── */

function TrainRushSection({ game, floated, fmt }) {
  const rush = useMemo(() => trainRushAnalysis(game), [game])
  if (!rush) return null

  const interesting = rush.corpAnalysis.filter(info => {
    const hasRisk = info.rustRisk.length > 0
    const hasPressure = rush.nextPhase && rush.tiers.some(t => t.triggersPhase && t.remaining <= 3 && t.remaining > 0)
    return hasRisk || hasPressure || info.permanentCount === 0
  })

  if (interesting.length === 0 && !rush.nextPhase) return null

  return (
    <Section title="Train Outlook">
      {/* Phase pressure (global) */}
      {rush.nextPhase && rush.tiers.filter(t => t.triggersPhase && t.remaining > 0).map(t => (
        <div key={t.name} className="text-xs text-broker-text-muted mb-2">
          Next phase ({rush.nextPhase.name}): {t.remaining} {t.name}-train{t.remaining !== 1 ? 's' : ''} left · {fmt(t.price)}
          {t.events.length > 0 && (
            <span className="text-amber-400 ml-1">[{t.events.join(', ')}]</span>
          )}
        </div>
      ))}
      {/* Per-corp risks */}
      {interesting.map(info => {
        const corp = floated.find(c => c.sym === info.sym)
        if (!corp) return null
        return (
          <div key={info.sym} className={`rounded p-2 mb-1 ${
            info.emergencyBuyExposed ? 'bg-red-900/30 border border-red-800/50'
            : info.rustRisk.length > 0 ? 'bg-amber-900/20 border border-amber-800/40'
            : 'bg-broker-surface'
          }`}>
            <span className="font-bold" style={{ color: corp.color }}>{corp.sym}</span>
            {info.rustRisk.map(r => (
              <div key={r.trigger} className="ml-4">
                <span className={`text-xs ${r.willBeTrainless ? 'text-red-300 font-medium' : 'text-amber-300'}`}>
                  {r.affectedTrains.join(', ')}-train{r.affectedTrains.length > 1 ? 's' : ''} rust{r.affectedTrains.length === 1 ? 's' : ''} when {r.trigger} bought
                </span>
                <span className="text-xs text-broker-text-muted ml-1">
                  ({r.remaining} left{r.remaining <= 2 ? ' — imminent' : ''})
                </span>
                {r.willBeTrainless && (
                  <div className="text-xs text-red-400">
                    Will be trainless — {info.presidentCanCover
                      ? `president can cover (${fmt(info.treasuryVsCheapest)} short)`
                      : 'emergency buy risk'}
                  </div>
                )}
              </div>
            ))}
            {info.permanentCount === 0 && info.rustRisk.length === 0 && (
              <span className="text-xs text-amber-300 ml-4">No permanent trains</span>
            )}
            {info.permanentCount > 0 && (
              <span className="text-xs text-green-400 ml-4">{info.permanentCount} permanent</span>
            )}
          </div>
        )
      })}
    </Section>
  )
}

/* ── Dividend Advisor ── */

function DividendAdvisorSection({ game, floated, fmt }) {
  const [selectedSym, setSelectedSym] = useState(null)
  const [revenue, setRevenue] = useState('')

  const corp = floated.find(c => c.sym === selectedSym)
  const revNum = parseInt(revenue, 10) || 0
  const advisor = corp && revNum > 0 ? dividendComparison(game, corp.sym, revNum) : null

  if (floated.length === 0) return null

  return (
    <Section title="Dividend Advisor">
      <div className="flex gap-1 flex-wrap mb-2">
        {floated.map(c => (
          <button key={c.sym} onClick={() => setSelectedSym(c.sym)}
            className={`px-2 py-1 rounded text-xs font-medium ${selectedSym === c.sym ? 'ring-2 ring-white' : 'opacity-60'}`}
            style={{ backgroundColor: c.color, color: c.textColor || '#fff' }}>
            {c.sym}
          </button>
        ))}
      </div>
      {corp && (
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs text-broker-text-muted">Revenue:</span>
          <input type="number" value={revenue} onChange={e => setRevenue(e.target.value)}
            className="bg-broker-surface-hover text-white rounded px-2 py-1 w-24 text-sm" placeholder="0" />
        </div>
      )}
      {advisor && <AdvisorGrid advisor={advisor} fmt={fmt} />}
    </Section>
  )
}

function AdvisorGrid({ advisor, fmt }) {
  const options = [advisor.payout, advisor.halfPay, advisor.withhold].filter(Boolean)
  return (
    <div>
      <div className="text-xs text-broker-text-muted mb-1">
        {fmt(advisor.perShare)}/share
        {advisor.payout.isDoubleJump && <span className="text-yellow-400 font-medium ml-1">(double jump!)</span>}
      </div>
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
        {options.map(opt => (
          <div key={opt.label} className={`rounded p-2 text-xs ${
            opt.label === 'Pay' ? 'bg-green-900/30' :
            opt.label === 'Half' ? 'bg-yellow-900/30' :
            'bg-orange-900/30'
          }`}>
            <div className="font-medium text-broker-text mb-1">{opt.label}</div>
            <div className="space-y-0.5 text-broker-text-muted">
              <div>
                Price: {fmt(opt.newPrice)}
                <span className={`ml-1 ${opt.priceChange > 0 ? 'text-green-400' : opt.priceChange < 0 ? 'text-red-400' : 'text-broker-text-muted'}`}>
                  {opt.priceChange > 0 ? '+' : ''}{fmt(opt.priceChange)}
                </span>
              </div>
              <div>Players: +{fmt(opt.toPlayers)}</div>
              <div>Treasury: {fmt(opt.treasuryAfter)}</div>
              {advisor.trainInfo && (
                <div className={opt.canAffordTrain ? 'text-green-400' : 'text-red-400'}>
                  {opt.canAffordTrain ? 'Can' : "Can't"} buy {advisor.trainInfo.name} ({fmt(advisor.trainInfo.cost)})
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      <details className="text-xs mt-1">
        <summary className="text-broker-text-muted cursor-pointer">Per-player breakdown</summary>
        <div className="mt-1 space-y-0.5">
          {advisor.payout.playerPayouts.map(p => {
            const half = advisor.halfPay?.playerPayouts.find(hp => hp.name === p.name)
            return (
              <div key={p.name} className="text-broker-text-muted flex justify-between">
                <span>{p.name} ({p.percent}%)</span>
                <span>
                  <span className="text-green-400">+{fmt(p.amount)}</span>
                  {half && <span className="text-yellow-400 ml-2">+{fmt(half.amount)}</span>}
                </span>
              </div>
            )
          })}
        </div>
      </details>
    </div>
  )
}

/* ── Player Holdings ── */

function PlayerHoldingsSection({ game, fmt }) {
  return (
    <Section title="Player Holdings">
      <div className="space-y-2">
        {game.players.map(player => {
          const nw = playerNetWorth(game, player.id)
          const corpTotals = {}
          const shortTotals = {}
          for (const s of player.shares) {
            if (s.isShort) shortTotals[s.corpSym] = (shortTotals[s.corpSym] || 0) + 1
            else corpTotals[s.corpSym] = (corpTotals[s.corpSym] || 0) + s.percent
          }
          const holdings = []
          for (const [sym, pct] of Object.entries(corpTotals)) {
            const corp = game.corporations.find(c => c.sym === sym)
            const price = corpPrice(game.stockMarket, sym)
            const baseShare = regularSharePercent(game, sym)
            const value = price ? price * (pct / baseShare) : 0
            const isPres = player.shares.some(s => s.corpSym === sym && s.isPresident)
            holdings.push({ sym, pct, price, value, isPres, color: corp?.color })
          }
          for (const [sym, count] of Object.entries(shortTotals)) {
            const corp = game.corporations.find(c => c.sym === sym)
            const price = corpPrice(game.stockMarket, sym)
            holdings.push({ sym, pct: -(count * 10), price, value: -(price ? price * count : 0), isPres: false, color: corp?.color, isShort: true })
          }
          holdings.sort((a, b) => b.value - a.value)

          const privates = (game.companies || [])
            .filter(c => c.ownerId === player.id && c.ownerType === 'player' && !c.closed)
          const totalPriv = privates.reduce((s, p) => s + (p.value || 0), 0)

          return (
            <div key={player.id} className="bg-broker-surface rounded-lg p-3">
              <div className="flex justify-between items-center mb-1">
                <span className="font-medium text-broker-text">{player.name}</span>
                <span className="text-broker-cash font-bold">{fmt(player.cash)}</span>
              </div>
              <div className="flex gap-3 text-xs text-broker-text-muted mb-1">
                <span>Net: <span className="text-broker-cash">{fmt(nw)}</span></span>
                {totalPriv > 0 && <span>Privates: {fmt(totalPriv)}</span>}
              </div>
              {holdings.length > 0 && (
                <div className="flex gap-2 flex-wrap text-xs">
                  {holdings.map((h, i) => (
                    <span key={`${h.sym}-${h.isShort ? 'short' : i}`}
                      className={h.isShort ? 'text-red-300' : ''}>
                      <span className="inline-block w-2 h-2 rounded-full mr-0.5" style={{ backgroundColor: h.color || '#666' }} />
                      {h.sym} {h.pct}%{h.isPres ? 'P' : ''}{h.isShort ? ' SHORT' : ''}
                    </span>
                  ))}
                </div>
              )}
              {privates.length > 0 && (
                <div className="flex gap-2 flex-wrap text-xs text-broker-text-muted mt-1">
                  {privates.map(p => (
                    <span key={p.sym}>{p.sym} ({fmt(p.value)})</span>
                  ))}
                </div>
              )}
              {(player.cards || []).length > 0 && (
                <div className="flex gap-2 flex-wrap text-xs mt-1">
                  {player.cards.map(card => {
                    const cardColors = { blue: '#0189d1', white: '#cccccc', green: '#237333', red: '#d81e3e', purple: '#800080', black: '#333333', yellow: '#FFF500', grey: '#808080' }
                    const cc = cardColors[card.color] || '#888'
                    return (
                      <span key={card.id} className={card.used ? 'opacity-40' : ''}>
                        <span className="inline-block w-2 h-2 rounded-full mr-0.5" style={{ backgroundColor: cc }} />
                        <span className="text-broker-text">{card.name}</span>
                        {card.used && <span className="text-red-400 ml-0.5">used</span>}
                        {card.assignedTo && <span className="text-yellow-300 ml-0.5">→{card.assignedTo.corpSym}</span>}
                      </span>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </Section>
  )
}

/* ── Shareholder Breakdown ── */

function ShareholderSection({ game, floated, fmt }) {
  if (floated.length === 0) return null
  return (
    <Section title="Shareholders">
      <div className="space-y-2">
        {floated.map(corp => {
          const price = corpPrice(game.stockMarket, corp.sym) || 0
          const holders = game.players
            .map(p => ({ name: p.name, pct: playerSharePercent(p, corp.sym), isPres: p.shares.some(s => s.corpSym === corp.sym && s.isPresident) }))
            .filter(h => h.pct > 0)
          const ipo = ipoPercent(corp)
          const pool = marketPercent(corp)
          return (
            <div key={corp.sym} className="bg-broker-surface rounded p-2">
              <div className="flex items-center gap-2 mb-1">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: corp.color }} />
                <span className="font-bold" style={{ color: corp.color }}>{corp.sym}</span>
                <span className="text-broker-text-muted text-xs ml-auto">{price ? fmt(price) : '—'}</span>
              </div>
              <div className="flex gap-2 flex-wrap text-xs text-broker-text-muted">
                {holders.map(h => (
                  <span key={h.name}>{h.name} {h.pct}%{h.isPres ? 'P' : ''}</span>
                ))}
                {ipo > 0 && <span>IPO {ipo}%</span>}
                {pool > 0 && <span>Pool {pool}%</span>}
              </div>
            </div>
          )
        })}
      </div>
    </Section>
  )
}

/* ── Unfloated Corps ── */

function UnfloatedSection({ unfloated }) {
  return (
    <Section title="Not Yet Floated">
      <div className="space-y-1">
        {unfloated.map(c => (
          <div key={c.sym} className="flex items-center gap-2 bg-broker-surface rounded px-3 py-1.5">
            <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: c.color }} />
            <span className="font-medium w-12">{c.sym}</span>
            <span className="text-broker-text-muted flex-1 truncate">{c.name}</span>
            {c.type && <span className="text-xs text-broker-text-muted">{c.type}</span>}
          </div>
        ))}
      </div>
    </Section>
  )
}

/* ── Train Details ── */

function TrainDetailSection({ game, floated, phase, fmt }) {
  const limit = typeof phase.trainLimit === 'number' ? phase.trainLimit : '—'
  const corpsWithTrains = floated.filter(c => c.trains.length > 0)
  if (corpsWithTrains.length === 0) return null

  return (
    <Section title={`Trains (limit: ${limit})`}>
      <div className="space-y-1">
        {corpsWithTrains.map(corp => (
          <div key={corp.sym} className="bg-broker-surface rounded p-2 flex items-center gap-2 flex-wrap">
            <span className="font-bold w-12" style={{ color: corp.color }}>{corp.sym}</span>
            {corp.trains.map(t => (
              <span key={t.id} className="bg-broker-surface-hover px-2 py-0.5 rounded text-xs font-medium">
                {t.name}
                {t.multiplier > 1 && <span className="text-green-300 ml-0.5">×{t.multiplier}</span>}
                {t.attachment && (
                  <span className="text-yellow-300 ml-0.5" title={t.attachment.permit || t.attachment.name}>
                    +{t.attachment.type === 'card' ? t.attachment.color : 'EC'}
                  </span>
                )}
              </span>
            ))}
          </div>
        ))}
      </div>
    </Section>
  )
}

/* ── Corp-Held Shares ── */

function CorpHeldSharesSection({ game, fmt }) {
  const entries = []
  for (const corp of game.corporations) {
    if (!corp.sharesHeld?.length) continue
    const grouped = {}
    for (const s of corp.sharesHeld) {
      grouped[s.corpSym] = (grouped[s.corpSym] || 0) + s.percent
    }
    for (const [targetSym, pct] of Object.entries(grouped)) {
      const targetPrice = corpPrice(game.stockMarket, targetSym)
      entries.push({
        ownerSym: corp.sym, ownerColor: corp.color,
        targetSym, pct,
        value: targetPrice ? targetPrice * (pct / regularSharePercent(game, targetSym)) : 0,
      })
    }
  }
  if (entries.length === 0) return null

  return (
    <Section title="Corp-Held Shares">
      <div className="space-y-1">
        {entries.map((e, i) => (
          <div key={i} className="flex items-center gap-2 bg-broker-surface rounded px-3 py-1.5">
            <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: e.ownerColor || '#666' }} />
            <span className="font-medium">{e.ownerSym}</span>
            <span className="text-broker-text-muted">owns</span>
            <span className="font-medium">{e.pct}% {e.targetSym}</span>
            <span className="text-broker-text-muted ml-auto">{fmt(e.value)}</span>
          </div>
        ))}
      </div>
    </Section>
  )
}

/* ── Loan Details ── */

function LoanSection({ game, floated, fmt }) {
  const corpsWithLoans = floated.filter(c => (c.loans || 0) > 0)
  if (corpsWithLoans.length === 0 && !game.players.some(p => (p.loans || 0) > 0)) return null

  const rate = currentInterestRate(game)

  return (
    <Section title="Loans & Debt">
      {rate != null && (
        <div className="text-xs text-broker-text-muted mb-2">
          Interest rate: <span className="text-white font-medium">{rate}%</span>
        </div>
      )}
      {corpsWithLoans.length > 0 && (
        <div className="space-y-1">
          {corpsWithLoans.map(corp => {
            const max = maxLoansForCorp(game, corp)
            const interest = interestDue(game, corp)
            return (
              <div key={corp.sym} className="bg-broker-surface rounded p-2 flex items-center gap-3 text-xs">
                <span className="font-bold" style={{ color: corp.color }}>{corp.sym}</span>
                <span>Loans: <span className="text-red-300 font-medium">{corp.loans}</span>{max != null && <span className="text-broker-text-muted">/{max}</span>}</span>
                {interest > 0 && <span>Interest: <span className="text-red-300">{fmt(interest)}</span></span>}
                <span className="text-broker-text-muted">Treasury: {fmt(corp.cash)}</span>
                {corp.liquidated && <span className="text-red-300 font-medium">LIQUIDATED</span>}
              </div>
            )
          })}
        </div>
      )}
      {game.players.filter(p => (p.loans || 0) > 0).map(p => (
        <div key={p.id} className="bg-broker-surface rounded p-2 flex items-center gap-3 text-xs mt-1">
          <span className="font-medium text-broker-text">{p.name}</span>
          <span>Player loans: <span className="text-red-300 font-medium">{p.loans}</span></span>
        </div>
      ))}
    </Section>
  )
}

/* ── Shared ── */

function Section({ title, children }) {
  return (
    <details open>
      <summary className="text-broker-text-muted text-[10px] uppercase tracking-widest border-b border-broker-border pb-1 mb-2 cursor-pointer select-none">
        {title}
      </summary>
      {children}
    </details>
  )
}
