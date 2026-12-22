// ActionPanel — structured action panels for the broker skin.
// Two-step flows: pick entity first, then pick action.

import { useState, useEffect } from 'react'
import { playerSharePercent, corpPrice, parPrices, nextAvailableTrains } from './useOverviewData.js'
import { getCorpShares, regularSharePercent } from '../../engine/corporation.js'
import { useUIStore } from '../../store/uiStore.js'
import { useGameStore } from '../../store/gameStore.js'
import { useSyncContext } from '../../hooks/SyncContext.jsx'
import { useWakeLock } from '../../hooks/useWakeLock.js'
import { REMINDER_DEFS } from '../../engine/reminders.js'
import { useThemeStore, themes as brokerThemes } from '../../store/themeStore.js'
import { useRoleStore } from '../../store/roleStore.js'
import { exportGamePdf } from '../../utils/exportPdf.js'
import { exportGame } from '../../utils/persistence.js'
import { CorpCard } from './CorpCard.jsx'
import { PlayerCard } from './PlayerCard.jsx'
import { CorpBadge } from '../shared/CorpBadge.jsx'
import { ipoPercent, marketPercent, ipoHasCerts, marketHasCerts } from '../../engine/certificate.js'

export function ActionPanel({ panel, game, player, corp, unfloated, fmt, revenueInput, setRevenueInput, revRef, onClose, doAction, panelItemIdx, panelSubRegion, isActive, panelActivateRef, panelSelectedCorp, setPanelSelectedCorp, setPanelSubRegion, setPanelItemIdx }) {
  return (
    <div className={`bg-broker-surface border-t border-broker-border px-3 py-3 ${panel === 'settings' ? 'flex-1 overflow-y-auto pb-14' : 'flex-shrink-0'}`}>
      <div className="flex justify-between items-start mb-1">
        <PanelContent panel={panel} game={game} player={player} corp={corp}
          unfloated={unfloated} fmt={fmt} revenueInput={revenueInput}
          setRevenueInput={setRevenueInput} revRef={revRef} onClose={onClose} doAction={doAction}
          panelItemIdx={panelItemIdx} panelSubRegion={panelSubRegion} isActive={isActive}
          panelActivateRef={panelActivateRef} panelSelectedCorp={panelSelectedCorp} setPanelSelectedCorp={setPanelSelectedCorp}
          setPanelSubRegion={setPanelSubRegion} setPanelItemIdx={setPanelItemIdx} />
        <button onClick={onClose} className="text-broker-text-muted hover:text-white text-sm ml-2">
          Esc
        </button>
      </div>
    </div>
  )
}

function PanelContent({ panel, game, player, corp, unfloated, fmt, revenueInput, setRevenueInput, revRef, onClose, doAction, panelItemIdx, panelSubRegion, isActive, panelActivateRef, panelSelectedCorp, setPanelSelectedCorp, setPanelSubRegion, setPanelItemIdx }) {
  const price = corp ? corpPrice(game.stockMarket, corp.sym) || 0 : 0
  const [priceTarget, setPriceTarget] = useState(null) // { type, data } for inline price entry
  const [priceValue, setPriceValue] = useState('')

  // Pay panel state (must be at top level, not inside conditional)
  const [payAmount, setPayAmount] = useState(0)
  const [payFrom, setPayFrom] = useState(
    corp?.floated ? { type: 'corporation', id: corp.sym, label: corp.sym, color: corp.color, cash: corp.cash }
    : player ? { type: 'player', id: player.id, label: player.name, cash: player.cash }
    : null
  )
  const [payTo, setPayTo] = useState({ type: 'bank', label: 'Bank' })
  const [splitStep, setSplitStep] = useState(null) // { parentSym } or { parentSym, childSym }
  const [assigningCard, setAssigningCard] = useState(null) // { cardId, playerId }

  // Par: two-step — pick corp, then pick price
  if (panel === 'par' && player) {
    return <ParPanel player={player} unfloated={unfloated} game={game} fmt={fmt} doAction={doAction}
      panelItemIdx={panelItemIdx} panelSubRegion={panelSubRegion} isActive={isActive}
      panelActivateRef={panelActivateRef} panelSelectedCorp={panelSelectedCorp} setPanelSelectedCorp={setPanelSelectedCorp}
      setPanelSubRegion={setPanelSubRegion} setPanelItemIdx={setPanelItemIdx} />
  }

  // Buy source selection (when both IPO and market available)
  if (panel === 'buy' && player && corp) {
    const shareSize = game.title.shares?.[1] ?? 10
    const ipoPrice = game.title.ipoBuyPrice === 'market' ? price : (corp.parPrice || price)
    const canAffordIPO = player.cash >= ipoPrice
    const canAffordMkt = player.cash >= price
    return (
      <div>
        <Title>Buy {shareSize}% <CB c={corp} /> for {player.name}</Title>
        <div className="flex gap-2 mt-1">
          <Btn v={canAffordIPO ? 'green' : 'red'} o={() => canAffordIPO && doAction({ type: 'BUY_SHARE', playerId: player.id, corpSym: corp.sym, source: 'ipo', percent: shareSize })}>IPO {fmt(ipoPrice)}</Btn>
          <Btn v={canAffordMkt ? 'blue' : 'red'} o={() => canAffordMkt && doAction({ type: 'BUY_SHARE', playerId: player.id, corpSym: corp.sym, source: 'market', percent: shareSize })}>Market {fmt(price)}</Btn>
        </div>
      </div>
    )
  }

  // Share buy/sell
  if (panel === 'share' && player && corp) {
    const shareSize = game.title.shares?.[1] ?? 10
    const pct = playerSharePercent(player, corp.sym)
    const pres = player.shares.some(s => s.corpSym === corp.sym && s.isPresident)
    const ipoPrice = game.title.ipoBuyPrice === 'market' ? price : (corp.parPrice || price)
    const canAffordIPO = player.cash >= ipoPrice
    const canAffordMkt = player.cash >= price
    return (
      <div>
        <Title>{player.name} + <CB c={corp} /></Title>
        <div className="flex gap-2 mt-1">
          {ipoHasCerts(corp) && <Btn v={canAffordIPO ? 'green' : 'red'} o={() => canAffordIPO && doAction({ type: 'BUY_SHARE', playerId: player.id, corpSym: corp.sym, source: 'ipo', percent: shareSize })}>Buy IPO {fmt(ipoPrice)}</Btn>}
          {marketHasCerts(corp) && <Btn v={canAffordMkt ? 'blue' : 'red'} o={() => canAffordMkt && doAction({ type: 'BUY_SHARE', playerId: player.id, corpSym: corp.sym, source: 'market', percent: shareSize })}>Buy Market {fmt(price)}</Btn>}
          {(() => {
            // Only show sell buttons for non-president certs the player actually holds
            const nonPresPct = player.shares.filter(s => s.corpSym === corp.sym && !s.isPresident).reduce((sum, s) => sum + s.percent, 0)
            return Array.from({ length: Math.floor(nonPresPct / shareSize) }, (_, i) => {
              const n = (i + 1) * shareSize
              return <Btn key={n} v="red" o={() => doAction({ type: 'SELL_SHARES', playerId: player.id, corpSym: corp.sym, percent: n })}>Sell {n}%</Btn>
            })
          })()}
          {pct > 0 && !pres && <Btn v="yellow" o={() => doAction({ type: 'SWAP_PRESIDENT', playerId: player.id, corpSym: corp.sym })}>President</Btn>}
        </div>
      </div>
    )
  }

  // Revenue / dividend
  if (panel === 'revenue' && corp) {
    const rev = parseInt(revenueInput, 10) || 0
    const regSh = regularSharePercent(game, corp.sym)
    const perShare = Math.floor(rev / (100 / regSh))
    const dblJump = price > 0 && perShare >= price
    // Last revenue for this corp from action log
    const lastRev = (() => {
      for (let i = (game.actionLog || []).length - 1; i >= 0; i--) {
        const a = game.actionLog[i].action
        if ((a.type === 'PAY_DIVIDEND' || a.type === 'WITHHOLD_DIVIDEND' || a.type === 'HALF_DIVIDEND') && a.corpSym === corp.sym) {
          return a.totalRevenue
        }
      }
      return 0
    })()
    return (
      <div>
        <Title><CB c={corp} /> Revenue</Title>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          <input ref={revRef} type="number" value={revenueInput} onChange={e => setRevenueInput(e.target.value)}
            placeholder="Enter revenue" autoFocus
            className="w-24 bg-broker-bg border border-broker-border rounded px-2 py-1.5 text-white text-center"
            onKeyDown={e => {
              if (e.key === '+' || e.key === 'Add') {
                e.preventDefault()
                useUIStore.getState().setActiveCorp(corp.sym)
                useUIStore.getState().setActiveTab('routes')
                return
              }
              if (!rev || rev <= 0) return
              if (e.key === 'p' || e.key === 'Enter') { e.preventDefault(); doAction({ type: 'PAY_DIVIDEND', corpSym: corp.sym, totalRevenue: rev }) }
              if (e.key === 'w' || e.key === '-' || e.key === 'Subtract') { e.preventDefault(); doAction({ type: 'WITHHOLD_DIVIDEND', corpSym: corp.sym, totalRevenue: rev }) }
              if (e.key === 'h' || e.key === '*' || e.key === 'Multiply') { e.preventDefault(); doAction({ type: 'HALF_DIVIDEND', corpSym: corp.sym, totalRevenue: rev }) }
            }}
          />
          {lastRev > 0 && !revenueInput && (
            <Btn v="blue" o={() => setRevenueInput(String(lastRev))}>Last: {fmt(lastRev)}</Btn>
          )}
          <Btn v="blue" o={() => {
            useUIStore.getState().setActiveCorp(corp.sym)
            useUIStore.getState().setActiveTab('routes')
          }}>Calc</Btn>
          {corp.trains.length === 0 && (
            <Btn v="red" o={() => doAction({ type: 'WITHHOLD_DIVIDEND', corpSym: corp.sym, totalRevenue: 0 })}>No Trains</Btn>
          )}
          {rev > 0 && (
            <>
              <Btn v="green" o={() => doAction({ type: 'PAY_DIVIDEND', corpSym: corp.sym, totalRevenue: rev })}>
                Pay{dblJump ? ' x2' : ''}
              </Btn>
              {game.title.halfPay && (
                <Btn v="yellow" o={() => doAction({ type: 'HALF_DIVIDEND', corpSym: corp.sym, totalRevenue: rev })}>Half</Btn>
              )}
              <Btn v="red" o={() => doAction({ type: 'WITHHOLD_DIVIDEND', corpSym: corp.sym, totalRevenue: rev })}>Withhold</Btn>
              <span className="text-broker-text-muted text-xs">{fmt(perShare)}/{regSh}% share</span>
            </>
          )}
        </div>
      </div>
    )
  }

  // Token placement
  if (panel === 'token' && corp) {
    const placed = corp.tokensPlaced || 0
    const total = corp.tokens.length
    const remaining = total - placed
    const tokenCost = placed < total ? (corp.tokens[placed] || 0) : 0
    if (remaining <= 0) return <div><Title><CB c={corp} /> Tokens</Title><span className="text-broker-text-muted">All tokens placed</span></div>

    const placeToken = (cost) => {
      doAction({ type: 'PLACE_TOKEN', corpSym: corp.sym, price: cost })
    }

    // Show all remaining token costs
    const upcomingCosts = corp.tokens.slice(placed).filter(c => c != null)

    return (
      <div>
        <Title><CB c={corp} /> Place Token ({placed}/{total})</Title>
        <div className="text-xs text-broker-text-muted mb-1">
          Costs: {upcomingCosts.map((c, i) => <span key={i} className={i === 0 ? 'text-white font-bold' : ''}>{i > 0 && ' → '}{fmt(c)}</span>)}
        </div>
        <div className="flex items-center gap-1 flex-wrap mt-1">
          {/* Quick place at expected cost */}
          <Btn v="green" o={() => placeToken(tokenCost)}>Place {fmt(tokenCost)}</Btn>
          {/* Custom cost input for terrain/surcharges */}
          <input type="number" value={priceValue} onChange={e => setPriceValue(e.target.value)}
            placeholder="custom"
            className="w-20 bg-broker-bg border border-broker-border rounded px-2 py-1 text-white text-center text-xs"
            onKeyDown={e => { if (e.key === 'Enter' && priceValue) { placeToken(parseInt(priceValue, 10) || 0); setPriceValue('') } }} />
          {priceValue && (
            <Btn v="blue" o={() => { placeToken(parseInt(priceValue, 10) || 0); setPriceValue('') }}>
              Place {fmt(parseInt(priceValue, 10) || 0)}
            </Btn>
          )}
        </div>
      </div>
    )
  }

  // Player reorder — stays open until Esc
  if (panel === 'reorder') {
    const reorderDispatch = useGameStore.getState().dispatch
    return (
      <div>
        <Title>Reorder Players</Title>
        <div className="mt-1 space-y-1">
          {game.players.map((p, i) => (
            <div key={p.id} className="flex items-center gap-2 bg-broker-surface rounded-lg px-3 py-2">
              <span className="text-xs text-broker-text-muted w-4">{i + 1}</span>
              <span className={`flex-1 text-sm font-medium ${p.id === game.priorityDeal ? 'text-broker-gold' : 'text-white'}`}>
                {p.name} {p.id === game.priorityDeal && '★'}
              </span>
              <span className="text-xs text-broker-cash">{fmt(p.cash)}</span>
              <div className="flex gap-1">
                {i > 0 && <Btn v="blue" o={() => {
                  const order = game.players.map(pl => pl.id)
                  ;[order[i], order[i - 1]] = [order[i - 1], order[i]]
                  reorderDispatch({ type: 'SET_PLAYER_ORDER', order })
                }}>↑</Btn>}
                {i < game.players.length - 1 && <Btn v="blue" o={() => {
                  const order = game.players.map(pl => pl.id)
                  ;[order[i], order[i + 1]] = [order[i + 1], order[i]]
                  reorderDispatch({ type: 'SET_PLAYER_ORDER', order })
                }}>↓</Btn>}
                <Btn v="yellow" o={() => reorderDispatch({ type: 'SET_PRIORITY', playerId: p.id })}>PD</Btn>
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // Terrain costs
  if (panel === 'terrain' && corp) {
    const terrainCosts = game.title.terrainCosts || []
    return (
      <div>
        <Title><CB c={corp} /> Terrain Cost</Title>
        <div className="flex items-center gap-1 flex-wrap mt-1">
          {terrainCosts.map(tc => (
            <Btn key={tc} v="yellow" o={() => doAction(
              game.title.terrainCostRecipient
                ? { type: 'PAY_TERRAIN', corpSym: corp.sym, amount: tc }
                : { type: 'ADJUST_CASH', entityId: corp.sym, entityType: 'corporation', amount: -tc }
            )}>
              {fmt(tc)}{game.title.terrainCostRecipient ? ` → ${game.title.terrainCostRecipient}` : ''}
            </Btn>
          ))}
        </div>
      </div>
    )
  }

  // Train purchase
  if (panel === 'train' && corp) {
    const available = nextAvailableTrains(game.depot)
    const otherCorps = game.corporations.filter(c => c.sym !== corp.sym && c.trains.length > 0)
    // Build flat list of depot options for numbering
    const depotOptions = available.flatMap(t => {
      const ok = corp.cash >= t.price
      const trainDef = (game.title.trains || []).find(td => td.name === t.name)
      const variants = trainDef?.variants || []
      const discounts = trainDef?.discount || {}
      const tradeIns = Object.entries(discounts)
        .filter(([tradeName]) => corp.trains.some(ct => ct.name === tradeName))
        .map(([tradeName, amount]) => ({ tradeName, dp: t.price - amount }))
      return [
        { key: t.name, ok, label: <>{t.name}-train {fmt(t.price)}{t.rustsOn ? ` (rusts on ${t.rustsOn})` : ''}</>,
          action: () => doAction({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price: t.price }) },
        ...tradeIns.map(ti => ({ key: `${t.name}-ti-${ti.tradeName}`, ok: corp.cash >= ti.dp,
          label: <>{t.name} trade {ti.tradeName} {fmt(ti.dp)}</>,
          action: () => { doAction({ type: 'DISCARD_TRAIN', corpSym: corp.sym, trainName: ti.tradeName }); doAction({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price: ti.dp }) } })),
        ...variants.map(v => ({ key: v.name, ok: corp.cash >= v.price,
          label: <>{v.name} {fmt(v.price)} <span className="text-[9px] opacity-60">(variant)</span></>,
          action: () => doAction({ type: 'BUY_TRAIN', corpSym: corp.sym, trainName: t.name, price: v.price, displayName: v.name }) })),
      ]
    })
    usePanelDpad(panelActivateRef, [depotOptions.filter(o => o.ok).map(o => o.action)], setPanelSubRegion, setPanelItemIdx)
    let okIdx = 0
    return (
      <div>
        <Title><CB c={corp} /> Buy Train — Treasury {fmt(corp.cash)}</Title>
        <div className="mt-1 space-y-1">
          {depotOptions.length > 0 && (
            <div className="flex gap-1 flex-wrap">
              {depotOptions.map(o => {
                const myIdx = o.ok ? okIdx++ : -1
                return <Btn key={o.key} v={o.ok ? 'green' : 'disabled'} hl={isActive && panelSubRegion === 0 && myIdx === panelItemIdx} o={() => o.ok && o.action()}>{o.label}</Btn>
              })}
            </div>
          )}
          {otherCorps.length > 0 && (
            <div className="flex gap-1 flex-wrap">
              <span className="text-broker-text-muted text-xs">From corps:</span>
              {otherCorps.map(other => other.trains.map(t => (
                <Btn key={`${other.sym}-${t.id}`} v="blue"
                  o={() => { setPriceTarget({ type: 'train', trainName: t.name, fromCorpSym: other.sym, corpSym: corp.sym }); setPriceValue(String(t.price)) }}>
                  {t.name} from <span style={{ color: other.color }}>{other.sym}</span>
                </Btn>
              )))}
            </div>
          )}
          {priceTarget?.type === 'train' && (
            <PriceInput label={`Price for ${priceTarget.trainName} from ${priceTarget.fromCorpSym}`}
              value={priceValue} onChange={setPriceValue}
              onConfirm={() => { const pr = parseInt(priceValue); if (pr > 0) doAction({ type: 'BUY_TRAIN', corpSym: priceTarget.corpSym, trainName: priceTarget.trainName, price: pr, fromCorpSym: priceTarget.fromCorpSym }) }}
              onCancel={() => setPriceTarget(null)} />
          )}
          {/* Grant train — private exchange, event, etc. */}
          <div className="flex gap-1 items-center mt-1">
            <span className="text-broker-text-muted text-xs">Grant:</span>
            <input type="text" value={priceValue} onChange={e => setPriceValue(e.target.value)}
              placeholder="train name"
              className="w-16 bg-broker-bg border border-broker-border rounded px-2 py-1 text-white text-center text-xs"
              onKeyDown={e => { if (e.key === 'Enter' && priceValue.trim()) { doAction({ type: 'ADD_TRAIN_MANUAL', corpSym: corp.sym, trainName: priceValue.trim() }); setPriceValue('') }}} />
            <Btn v="blue" o={() => { if (priceValue.trim()) { doAction({ type: 'ADD_TRAIN_MANUAL', corpSym: corp.sym, trainName: priceValue.trim() }); setPriceValue('') }}}>
              + Free
            </Btn>
          </div>
        </div>
      </div>
    )
  }

  // Loans / Bonds / Debt
  // Issue shares: corp sells from IPO to market pool
  if (panel === 'issue' && corp) {
    const shareSize = game.title.shares?.[1] ?? 10
    const ipoAvail = Math.floor(ipoPercent(corp) / shareSize)
    const marketLimit = game.title.marketShareLimit ?? 50
    const marketAvail = Math.max(0, Math.floor((marketLimit - marketPercent(corp)) / shareSize))
    const maxIssue = Math.min(ipoAvail, marketAvail)
    const currentPrice = corpPrice(game.stockMarket, corp.sym) || corp.parPrice || 0
    const issueRule = game.title.issueRedeemRule || 'standard'
    let perShare = currentPrice
    if (issueRule === '1846') {
      const pos = game.stockMarket.corpPositions[corp.sym]
      perShare = pos && pos.col > 0 ? (game.stockMarket.grid[pos.row]?.[pos.col - 1]?.price || currentPrice) : currentPrice
    }
    if (maxIssue === 0) return <Title><CB c={corp} /> — no shares to issue</Title>
    const options = Array.from({ length: maxIssue }, (_, i) => i + 1)
    usePanelDpad(panelActivateRef, [options.map(n => () => doAction({ type: 'ISSUE_SHARES', corpSym: corp.sym, count: n }))], setPanelSubRegion, setPanelItemIdx)
    return (
      <div>
        <Title><CB c={corp} /> Issue Shares — {fmt(perShare)}/{shareSize}% share</Title>
        <div className="flex gap-1 mt-1 flex-wrap">
          {options.map((n, i) => (
            <Btn key={n} v="green" hl={isActive && panelSubRegion === 0 && panelItemIdx === i}
              o={() => doAction({ type: 'ISSUE_SHARES', corpSym: corp.sym, count: n })}>
              {n} → +{fmt(perShare * n)}
            </Btn>
          ))}
        </div>
      </div>
    )
  }

  // Redeem shares: corp buys from market pool back to IPO
  if (panel === 'redeem' && corp) {
    const shareSize = game.title.shares?.[1] ?? 10
    const marketAvail = Math.floor(marketPercent(corp) / shareSize)
    const currentPrice = corpPrice(game.stockMarket, corp.sym) || corp.parPrice || 0
    const issueRule = game.title.issueRedeemRule || 'standard'
    let perShare = currentPrice
    if (issueRule === '1846') {
      const pos = game.stockMarket.corpPositions[corp.sym]
      const rightCol = pos ? pos.col + 1 : 0
      perShare = game.stockMarket.grid[pos?.row]?.[rightCol]?.price || currentPrice
    }
    if (marketAvail === 0) return <Title><CB c={corp} /> — no shares to redeem</Title>
    const options = Array.from({ length: marketAvail }, (_, i) => i + 1).filter(n => corp.cash >= perShare * n)
    if (options.length === 0) return <Title><CB c={corp} /> — cannot afford to redeem ({fmt(perShare)}/share)</Title>
    usePanelDpad(panelActivateRef, [options.map(n => () => doAction({ type: 'REDEEM_SHARES', corpSym: corp.sym, count: n }))], setPanelSubRegion, setPanelItemIdx)
    return (
      <div>
        <Title><CB c={corp} /> Redeem Shares — {fmt(perShare)}/{shareSize}% share</Title>
        <div className="flex gap-1 mt-1 flex-wrap">
          {options.map((n, i) => (
            <Btn key={n} v="blue" hl={isActive && panelSubRegion === 0 && panelItemIdx === i}
              o={() => doAction({ type: 'REDEEM_SHARES', corpSym: corp.sym, count: n })}>
              {n} → −{fmt(perShare * n)}
            </Btn>
          ))}
        </div>
      </div>
    )
  }

  if (panel === 'loan' && corp) {
    const config = game.title.loans || {}
    const loanType = config.type || '1817'
    if (loanType === '18rg_debt') {
      const dt = corp.debtTokens || 0
      const dp = game.debtMarketPrice || config.debtStartPrice || 50
      return (
        <div>
          <Title><CB c={corp} /> Debt — {dt} tokens</Title>
          <div className="flex gap-2 mt-1">
            {dt > 0 && <Btn v="green" o={() => doAction({ type: 'PAY_DEBT_TOKEN', corpSym: corp.sym })}>Pay Token {fmt(dp)}</Btn>}
          </div>
        </div>
      )
    }
    const loanValue = config.loanValue || 100
    const loans = corp.loans || 0
    const label = loanType === '1849' ? 'Bond' : 'Loan'
    return (
      <div>
        <Title><CB c={corp} /> {label}s — {loans}</Title>
        <div className="flex gap-2 mt-1">
          <Btn v="green" o={() => doAction({ type: 'TAKE_LOAN', corpSym: corp.sym })}>Take {label} +{fmt(loanType === '1861' ? loanValue - (config.originationFee || 5) : loanValue)}</Btn>
          {loans > 0 && corp.cash >= loanValue && <Btn v="red" o={() => doAction({ type: 'REPAY_LOAN', corpSym: corp.sym })}>Repay -{fmt(loanValue)}</Btn>}
          {loans > 0 && <Btn v="yellow" o={() => doAction({ type: 'PAY_INTEREST', corpSym: corp.sym })}>Pay Interest</Btn>}
        </div>
      </div>
    )
  }

  // Player loan (1822, 18MS, 1880, 18Rhl)
  if (panel === 'playerloan' && player) {
    const debt = player.debt || 0
    return (
      <div>
        <Title>{player.name} — Player Loan</Title>
        {debt > 0 && <div className="text-red-400 text-sm mb-1">Current debt: {fmt(debt)}</div>}
        <div className="flex gap-2 mt-1 flex-wrap">
          {[50, 100, 200, 500].map(amt => (
            <Btn key={`t${amt}`} v="red" o={() => doAction({ type: 'TAKE_PLAYER_LOAN', playerId: player.id, amount: amt })}>Borrow {fmt(amt)}</Btn>
          ))}
        </div>
        {debt > 0 && (
          <div className="flex gap-2 mt-2 flex-wrap">
            <Btn v="green" o={() => doAction({ type: 'REPAY_PLAYER_LOAN', playerId: player.id, amount: debt })}>Repay All ({fmt(debt)})</Btn>
            {debt > 50 && <Btn v="green" o={() => doAction({ type: 'REPAY_PLAYER_LOAN', playerId: player.id, amount: 50 })}>Repay {fmt(50)}</Btn>}
          </div>
        )}
      </div>
    )
  }

  // Sell private to corp
  if (panel === 'private' && player && corp) {
    const privs = (game.companies || []).filter(c => c.ownerType === 'player' && c.ownerId === player.id && !c.closed && c.canSellToCorp !== false)
    return (
      <div>
        <Title>{player.name} sell private to <CB c={corp} /></Title>
        {privs.length === 0
          ? <span className="text-broker-text-muted text-sm">No privates to sell</span>
          : <div className="flex gap-2 mt-1 flex-wrap">
              {privs.map(c => (
                <Btn key={c.sym} v="blue"
                  o={() => { setPriceTarget({ type: 'sellpriv', companySym: c.sym, fromPlayerId: player.id, toCorpSym: corp.sym }); setPriceValue(String(c.value)) }}>
                  {c.sym} — {fmt(c.value)}
                </Btn>
              ))}
              {priceTarget?.type === 'sellpriv' && (
                <PriceInput label={`Sell ${priceTarget.companySym} to ${priceTarget.toCorpSym} for`}
                  value={priceValue} onChange={setPriceValue}
                  onConfirm={() => { const pr = parseInt(priceValue); if (pr > 0) doAction({ type: 'SELL_PRIVATE', companySym: priceTarget.companySym, fromPlayerId: priceTarget.fromPlayerId, toCorpSym: priceTarget.toCorpSym, price: pr }) }}
                  onCancel={() => setPriceTarget(null)} />
              )}
            </div>
        }
      </div>
    )
  }

  // Remove corp/private — setup action for 1846 etc.
  if (panel === 'removecorp') {
    const removal = game.title.removeCorps?.[game.playerCount]
    const removable = removal ? game.corporations.filter(c => removal.from.includes(c.sym)) : []
    const removablePrivates = game.companies.filter(c => !c.closed && !c.ownerId)
    return (
      <div>
        <Title>Remove Corps / Privates</Title>
        {removal && <div className="text-xs text-broker-text-muted mb-1">Remove {removal.count} from: {removal.from.join(', ')}</div>}
        <div className="flex gap-1 flex-wrap mt-1">
          {removable.map(c => (
            <Btn key={c.sym} v="red" o={() => doAction({ type: 'REMOVE_CORP', corpSym: c.sym })}>
              Remove <CB c={c} />
            </Btn>
          ))}
        </div>
        {removablePrivates.length > 0 && (
          <>
            <div className="text-xs text-broker-text-muted mt-2 mb-1">Remove privates</div>
            <div className="flex gap-1 flex-wrap">
              {removablePrivates.map(c => (
                <Btn key={c.sym} v="red" o={() => doAction({ type: 'REMOVE_PRIVATE', companySym: c.sym })}>
                  {c.sym}
                </Btn>
              ))}
            </div>
          </>
        )}
      </div>
    )
  }

  // Company split (1871 §6.7.4)
  if (panel === 'split' && player) {
    const presidentCorps = game.corporations.filter(c =>
      c.type !== 'branch' && c.type !== 'national' && c.floated &&
      player.shares.some(s => s.corpSym === c.sym && s.isPresident)
    )
    const unstarted = game.corporations.filter(c => c.type === 'branch' && !c.ipoed)
    const parOptions = parPrices(game).filter(p => p <= 80) // 1871 split par prices

    if (!splitStep) {
      return (
        <div>
          <Title>Split — Select Parent Corp</Title>
          <div className="flex gap-1 flex-wrap">
            {presidentCorps.map(c => (
              <Btn key={c.sym} o={() => setSplitStep({ parentSym: c.sym })}>
                <CB c={c} />
              </Btn>
            ))}
          </div>
        </div>
      )
    }
    if (!splitStep.childSym) {
      return (
        <div>
          <Title>Split {splitStep.parentSym} → Select Child Branch</Title>
          <div className="flex gap-1 flex-wrap">
            {unstarted.map(c => (
              <Btn key={c.sym} o={() => setSplitStep({ ...splitStep, childSym: c.sym })}>
                <CB c={c} />
              </Btn>
            ))}
            <Btn v="gray" o={() => setSplitStep(null)}>Back</Btn>
          </div>
        </div>
      )
    }
    return (
      <div>
        <Title>Split {splitStep.parentSym} → {splitStep.childSym} at price</Title>
        <div className="flex gap-1 flex-wrap">
          {parOptions.map(p => (
            <Btn key={p} o={() => {
              doAction({ type: 'SPLIT_COMPANY', parentSym: splitStep.parentSym, childSym: splitStep.childSym, splitPlayerId: player.id, childParPrice: p })
              setSplitStep(null)
            }}>
              {fmt(p)}
            </Btn>
          ))}
          <Btn v="gray" o={() => setSplitStep({ parentSym: splitStep.parentSym })}>Back</Btn>
        </div>
        <div className="text-[10px] text-broker-text-muted mt-1">After split: manually adjust cash/trains/stations between {splitStep.parentSym} and {splitStep.childSym}</div>
      </div>
    )
  }

  // Exchange private for share (1871 MC/VR/SB/IB)
  if (panel === 'exchange' && player) {
    const exchangeables = (game.companies || []).filter(c =>
      c.exchangeForShare && !c.closed && c.ownerId === player.id
    )
    return (
      <div>
        <Title>Exchange Private for Share</Title>
        {exchangeables.map(company => (
          <div key={company.sym} className="mb-2">
            <div className="text-xs font-bold text-white mb-1">{company.sym} — {company.name}</div>
            <div className="text-[10px] text-broker-text-muted mb-1">
              {company.exchangeForShare.source === 'ipo' ? 'From IPO' : 'From Market'}: {company.exchangeForShare.fromCorps.join(', ')}
            </div>
            <div className="flex gap-1 flex-wrap">
              {company.exchangeForShare.fromCorps.map(sym => {
                const c = game.corporations.find(x => x.sym === sym)
                if (!c) return null
                const pool = company.exchangeForShare.source === 'ipo' ? c.ipo : c.market
                const hasCert = pool && pool.some(s => !s.isPresident && s.percent === company.exchangeForShare.percent)
                return (
                  <Btn key={sym} disabled={!hasCert} o={() => doAction({
                    type: 'EXCHANGE_PRIVATE', playerId: player.id,
                    companySym: company.sym, corpSym: sym
                  })}>
                    <CB c={c} />
                  </Btn>
                )
              })}
            </div>
          </div>
        ))}
        {exchangeables.length === 0 && (
          <div className="text-xs text-broker-text-muted">No exchangeable privates</div>
        )}
      </div>
    )
  }

  // Entity treasury actions (1871 UB, 1880 Foreign Investors)
  if (panel === 'entity' && player) {
    const entities = (game.companies || []).filter(c => c.entityShares && !c.closed && c.ownerId)
    return (
      <div>
        <Title>Act for Entity</Title>
        {entities.map(entity => {
          const owner = game.players.find(p => p.id === entity.ownerId)
          const entitySharePct = entity.entityShares.reduce((s, c) => {
            const key = c.corpSym
            s[key] = (s[key] || 0) + c.percent
            return s
          }, {})
          return (
            <div key={entity.sym} className="mb-2">
              <div className="text-xs font-bold text-white mb-1">
                {entity.sym} · {fmt(entity.entityCash)} · Owner: {owner?.name}
              </div>
              <div className="text-[10px] text-broker-text-muted mb-1">
                {Object.entries(entitySharePct).map(([sym, pct]) => `${pct}% ${sym}`).join(', ') || 'No shares'}
              </div>
              <div className="flex gap-1 flex-wrap">
                {/* Buy from IPO for each corp that has IPO shares */}
                {game.corporations.filter(c => c.ipoed && c.ipo.length > 0 && c.ipo.some(s => !s.isPresident)).map(c => {
                  const p = corpPrice(game.stockMarket, c.sym) || 0
                  return (
                    <Btn key={`ipo-${c.sym}`} o={() => doAction({
                      type: 'ENTITY_BUY_SHARE', entitySym: entity.sym, corpSym: c.sym,
                      source: 'ipo', ownerPlayerId: entity.ownerId, percent: 10
                    })}>
                      Buy <CB c={c} /> IPO {fmt(p)}
                    </Btn>
                  )
                })}
                {/* Buy from market */}
                {game.corporations.filter(c => c.market && c.market.length > 0).map(c => {
                  const p = corpPrice(game.stockMarket, c.sym) || 0
                  return (
                    <Btn key={`mkt-${c.sym}`} o={() => doAction({
                      type: 'ENTITY_BUY_SHARE', entitySym: entity.sym, corpSym: c.sym,
                      source: 'market', ownerPlayerId: entity.ownerId, percent: 10
                    })}>
                      Buy <CB c={c} /> Mkt {fmt(p)}
                    </Btn>
                  )
                })}
                {/* Par a new corp */}
                {game.corporations.filter(c => !c.ipoed && !c.floated && c.type !== 'minor' && c.type !== 'national').length > 0 && (
                  <Btn v="green" o={() => {
                    // For now: open par panel context — reuse par flow
                    // The umpire picks corp + price, then we dispatch ENTITY_PAR_SHARE
                  }}>
                    Start Corp
                  </Btn>
                )}
              </div>
            </div>
          )
        })}
        {entities.length === 0 && (
          <div className="text-xs text-broker-text-muted">No entities with treasuries</div>
        )}
      </div>
    )
  }

  // Settings — uses SettingsPanel component for reactivity
  if (panel === 'settings') {
    return <SettingsPanel game={game} doAction={doAction} />
  }

  // Navigation menu
  if (panel === 'navigate') {
    const go = (tab) => { useUIStore.getState().setActiveTab(tab); onClose() }
    const items = [
      { key: '1', label: 'Overview', id: 'overview' },
      { key: '2', label: 'Info', id: 'info' },
    ]
    return (
      <div>
        <Title>Switch View</Title>
        <div className="flex flex-wrap gap-1 mt-1">
          {items.map(it => (
            <Btn key={it.id} v={useUIStore.getState().activeTab === it.id ? 'green' : 'blue'}
              o={() => go(it.id)}>
              [{it.key}] {it.label}
            </Btn>
          ))}
        </div>
      </div>
    )
  }

  // Corp detail card
  if (panel === 'corpdetail' && corp) {
    return <CorpCard game={game} corpSym={corp.sym} />
  }

  // Player detail card
  if (panel === 'playerdetail' && player) {
    return <PlayerCard game={game} playerId={player.id} />
  }

  // Buy private from bank (auctions, drafts — record the result)
  if (panel === 'buyprivate' && player) {
    const available = (game.companies || []).filter(c => !c.ownerId && !c.closed)
    return (
      <div>
        <Title>{player.name} — Buy Private</Title>
        {available.length === 0
          ? <span className="text-broker-text-muted text-sm">No privates available</span>
          : <div className="flex flex-wrap gap-1 mt-1">
              {available.map(c => {
                const ok = player.cash >= c.value
                return (
                  <Btn key={c.sym} v={ok ? 'green' : 'disabled'}
                    o={() => { setPriceTarget({ type: 'buypriv', companySym: c.sym, playerId: player.id }); setPriceValue(String(c.value)) }}>
                    {c.sym} {fmt(c.value)} {c.revenue > 0 && `+${fmt(c.revenue)}`}
                  </Btn>
                )
              })}
              {priceTarget?.type === 'buypriv' && (
                <PriceInput label={`Buy ${priceTarget.companySym} for`}
                  value={priceValue} onChange={setPriceValue}
                  onConfirm={() => { const pr = parseInt(priceValue); if (pr >= 0 && !isNaN(pr)) doAction({ type: 'BUY_PRIVATE', playerId: priceTarget.playerId, companySym: priceTarget.companySym, price: pr }) }}
                  onCancel={() => setPriceTarget(null)} />
              )}
            </div>
        }
      </div>
    )
  }

  // Merge panel — handles all merger types
  if (panel === 'merge' && corp) {
    return <MergePanel game={game} corp={corp} fmt={fmt} doAction={doAction}
      panelItemIdx={panelItemIdx} panelSubRegion={panelSubRegion} isActive={isActive}
      panelActivateRef={panelActivateRef} setPanelSubRegion={setPanelSubRegion} setPanelItemIdx={setPanelItemIdx} />
  }

  // Move certificate panel (super-umpire)
  if (panel === 'movecert' && player && corp) {
    const certs = player.shares.filter(s => s.corpSym === corp.sym)
    const otherPlayers = game.players.filter(p => p.id !== player.id)
    return (
      <MoveCertPanel certs={certs} player={player} corp={corp} game={game}
        otherPlayers={otherPlayers} doAction={doAction} fmt={fmt} />
    )
  }

  // Short sell (1817)
  if (panel === 'short' && player) {
    const shortCorps = game.corporations.filter(c => c.ipoed && c.floated)
    usePanelDpad(panelActivateRef, [shortCorps.map(c => () => doAction({ type: 'SHORT_SELL', playerId: player.id, corpSym: c.sym }))], setPanelSubRegion, setPanelItemIdx)
    return (
      <div>
        <Title>{player.name} — Short Sell</Title>
        <div className="flex gap-1 mt-1 flex-wrap">
          {shortCorps.map((c, i) => (
            <Btn key={c.sym} v="red" hl={isActive && panelSubRegion === 0 && panelItemIdx === i}
              o={() => doAction({ type: 'SHORT_SELL', playerId: player.id, corpSym: c.sym })}>
              <CB c={c} /> @ {fmt(corpPrice(game.stockMarket, c.sym) || 0)}
            </Btn>
          ))}
        </div>
      </div>
    )
  }

  // Close short (1817)
  if (panel === 'closeshort' && player) {
    const shorts = player.shares?.filter(s => s.isShort) || []
    if (shorts.length === 0) return <Title>{player.name} has no open short positions</Title>
    usePanelDpad(panelActivateRef, [shorts.map(s => () => doAction({ type: 'CLOSE_SHORT', playerId: player.id, corpSym: s.corpSym }))], setPanelSubRegion, setPanelItemIdx)
    return (
      <div>
        <Title>{player.name} — Close Short Position</Title>
        <div className="flex gap-1 mt-1 flex-wrap">
          {shorts.map((s, i) => (
            <Btn key={i} v="green" hl={isActive && panelSubRegion === 0 && panelItemIdx === i}
              o={() => doAction({ type: 'CLOSE_SHORT', playerId: player.id, corpSym: s.corpSym })}>
              <span style={{ color: game.corporations.find(c => c.sym === s.corpSym)?.color }}>{s.corpSym}</span>
            </Btn>
          ))}
        </div>
      </div>
    )
  }

  // Executive car (18Daihan)
  if (panel === 'execcar' && corp) {
    const trainsWithoutCar = corp.trains.filter(t => !t.attachment)
    if (trainsWithoutCar.length === 0) return <Title>{corp.sym}: all trains have attachments</Title>
    const ecPrice = game.title.executiveCars?.price ?? 0
    return (
      <div>
        <Title><CB c={corp} /> — Buy Executive Car ({fmt(ecPrice)})</Title>
        <div className="flex gap-1 mt-1 flex-wrap">
          {trainsWithoutCar.map(t => (
            <Btn key={t.id} v={corp.cash >= ecPrice ? 'green' : 'disabled'}
              o={() => corp.cash >= ecPrice && doAction({ type: 'BUY_EXECUTIVE_CAR', corpSym: corp.sym, trainId: t.id, price: ecPrice })}>
              {t.name}-train + EC
            </Btn>
          ))}
        </div>
      </div>
    )
  }

  // Convert concession (1822 family)
  if (panel === 'concession' && player) {
    const concessions = (game.companies || []).filter(c =>
      c.ownerType === 'player' && c.ownerId === player.id && !c.closed && c.sym.startsWith('C')
    )
    if (concessions.length === 0) return <Title>{player.name} has no concessions</Title>
    return (
      <div>
        <Title>{player.name} — Convert Concession</Title>
        <div className="flex gap-1 mt-1 flex-wrap">
          {concessions.map(c => {
            const matchingCorp = game.corporations.find(corp => c.desc?.includes(corp.name) || c.desc?.includes(corp.sym))
            return (
              <Btn key={c.sym} v="green"
                o={() => doAction({ type: 'CONVERT_CONCESSION', playerId: player.id, companySym: c.sym, corpSym: matchingCorp?.sym || c.sym })}>
                {c.sym} → {matchingCorp?.sym || '?'}
              </Btn>
            )
          })}
        </div>
      </div>
    )
  }

  // Export train (1817, 18USA)
  // Pay — from player or corp, to bank or corp
  if (panel === 'paybank') {
    const floatedCorps = game.corporations.filter(c => c.floated)

    const doPay = (amount) => {
      const v = amount || payAmount
      if (v <= 0 || !payFrom || !payTo) return
      doAction({ type: 'ADJUST_CASH', entityId: payFrom.id, entityType: payFrom.type, amount: -v })
      doAction({ type: 'ADJUST_CASH', entityId: payTo.id, entityType: payTo.type, amount: v })
      onClose()
    }

    const allOptions = [
      { type: 'bank', id: 'bank', label: 'Bank', cash: game.bank.cash },
      ...game.players.map(p => ({ type: 'player', id: p.id, label: p.name, cash: p.cash })),
      ...floatedCorps.map(c => ({ type: 'corporation', id: c.sym, label: c.sym, color: c.color, cash: c.cash })),
    ]

    return (
      <div>
        <Title>Pay</Title>
        {/* From */}
        <div className="text-broker-text-muted text-xs mb-0.5">From:</div>
        <div className="flex gap-1 flex-wrap mb-1">
          {allOptions.map(o => (
            <Btn key={o.id} v={payFrom?.id === o.id && payFrom?.type === o.type ? 'green' : 'blue'}
              o={() => setPayFrom(o)}>
              {o.color ? <CB c={{ sym: o.label, color: o.color, textColor: '#fff' }} /> : o.label}
              {o.cash != null && <span className="ml-1 opacity-60">{fmt(o.cash)}</span>}
            </Btn>
          ))}
        </div>
        {/* To */}
        <div className="text-broker-text-muted text-xs mb-0.5">To:</div>
        <div className="flex gap-1 flex-wrap mb-1">
          {allOptions.filter(o => !(o.type === payFrom?.type && o.id === payFrom?.id)).map(o => (
            <Btn key={o.id} v={payTo?.id === o.id && payTo?.type === o.type ? 'green' : 'blue'}
              o={() => setPayTo(o)}>
              {o.color ? <CB c={{ sym: o.label, color: o.color, textColor: '#fff' }} /> : o.label}
            </Btn>
          ))}
        </div>
        {/* Amount — value buttons + other */}
        <ValuePicker value={payAmount} onChange={setPayAmount} label="Amount:" />
        {/* Confirm */}
        {payAmount > 0 && payFrom && (
          <Btn v="green" o={() => doPay()}>
            Pay {fmt(payAmount)} {payFrom.label} → {payTo.label}
          </Btn>
        )}
      </div>
    )
  }

  // Take strategy card
  if (panel === 'takecard') {
    const allGiven = game.players.flatMap(p => (p.cards || []).map(c => c.id))
    const available = (game.title.strategyCards || []).filter(c => !allGiven.includes(c.id))
    const heldUnused = game.players.flatMap(p => (p.cards || []).filter(c => !c.used).map(c => ({ ...c, playerName: p.name, playerId: p.id })))
    const cardColors = { blue: '#0189d1', white: '#cccccc', green: '#237333', red: '#d81e3e', purple: '#800080', black: '#333333', yellow: '#FFF500', grey: '#808080' }
    if (available.length === 0 && heldUnused.length === 0) return <Title>No cards available</Title>
    return (
      <div>
        {available.length > 0 && player && (
          <>
            <Title>Take Strategy Card — {player.name}</Title>
            <div className="flex gap-1 flex-wrap mt-1">
              {available.map(card => {
                const cc = cardColors[card.color] || '#888'
                const ct = card.color === 'yellow' || card.color === 'white' ? '#000' : '#fff'
                return (
                  <button key={card.id}
                    onClick={() => { doAction({ type: 'GIVE_CARD', playerId: player.id, card }); onClose() }}
                    className="text-sm px-3 py-2 rounded font-medium hover:opacity-80"
                    style={{ backgroundColor: cc, color: ct }}
                    title={`${card.unique}\nPermit: ${card.permit}`}>
                    {card.name}
                  </button>
                )
              })}
            </div>
          </>
        )}
        {heldUnused.length > 0 && (
          <div className={available.length > 0 ? 'mt-3' : ''}>
            <Title>Use / Assign Held Cards</Title>
            <div className="mt-1 space-y-1">
              {heldUnused.map(card => {
                const cc = cardColors[card.color] || '#888'
                return (
                  <div key={card.id} className="text-sm rounded p-2 bg-broker-surface-hover"
                    style={{ borderLeft: `4px solid ${cc}` }}>
                    <div className="text-xs text-broker-text-muted">{card.playerName}</div>
                    <div className="font-medium text-broker-text">{card.name}</div>
                    <div className="flex gap-1 mt-1 flex-wrap">
                      <Btn v="blue" o={() => { doAction({ type: 'USE_CARD_ACTION', playerId: card.playerId, cardId: card.id }); onClose() }}>
                        Use Unique
                      </Btn>
                      <Btn v="yellow" o={() => setAssigningCard(assigningCard?.cardId === card.id ? null : { cardId: card.id, playerId: card.playerId })}>
                        Assign to Train
                      </Btn>
                    </div>
                    {assigningCard?.cardId === card.id && (
                      <div className="mt-1 flex gap-1 flex-wrap">
                        {game.corporations.filter(c => c.floated && c.trains?.some(t => !t.attachment)).flatMap(c =>
                          c.trains.filter(t => !t.attachment).map(t => (
                            <Btn key={t.id} v="green" o={() => {
                              doAction({ type: 'ASSIGN_CARD_TO_TRAIN', playerId: card.playerId, cardId: card.id, corpSym: c.sym, trainId: t.id })
                              setAssigningCard(null); onClose()
                            }}>
                              <span style={{ color: c.color }} className="font-bold">{c.sym}</span> {t.name}
                            </Btn>
                          ))
                        )}
                      </div>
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

  if (panel === 'export') {
    const nextTrain = game.depot.upcoming[0]
    if (!nextTrain) return <Title>No trains to export</Title>
    return (
      <div>
        <Title>Export Train</Title>
        <div className="mt-1">
          <Btn v="red"
            o={() => doAction({ type: 'EXPORT_TRAIN' })}>
            Export {nextTrain.name}-train ({fmt(nextTrain.price)})
          </Btn>
        </div>
      </div>
    )
  }

  // Nationalize corp (1861, 1867)
  if (panel === 'nationalize' && corp) {
    const natSym = game.title.nationalCorpSym
    const national = natSym ? game.corporations.find(c => c.sym === natSym) : null
    if (!national) return <Title>No national corporation defined</Title>
    const floatedCorps = game.corporations.filter(c => c.floated && c.sym !== natSym && c.type !== 'national')
    usePanelDpad(panelActivateRef, [floatedCorps.map(c => () => doAction({ type: 'NATIONALIZE_CORP', corpSym: c.sym, nationalSym: natSym }))], setPanelSubRegion, setPanelItemIdx)
    return (
      <div>
        <Title>Nationalize → {natSym}</Title>
        <div className="flex gap-1 mt-1 flex-wrap">
          {floatedCorps.map((c, i) => (
            <Btn key={c.sym} v="red" hl={isActive && panelSubRegion === 0 && panelItemIdx === i}
              o={() => doAction({ type: 'NATIONALIZE_CORP', corpSym: c.sym, nationalSym: natSym })}>
              <CB c={c} /> → {natSym}
            </Btn>
          ))}
        </div>
      </div>
    )
  }

  // Convert corp size (1817, 18GB: 2→5, 5→10)
  if (panel === 'convertcorp') {
    const convertible = game.corporations.filter(c => c.floated && (c.corpSize === '2share' || c.corpSize === '5share'))
    if (convertible.length === 0) return <Title>No corps eligible for conversion</Title>
    usePanelDpad(panelActivateRef, [convertible.map(c => { const target = c.corpSize === '2share' ? '5share' : '10share'; return () => doAction({ type: 'CONVERT_CORP', corpSym: c.sym, targetSize: target }) })], setPanelSubRegion, setPanelItemIdx)
    return (
      <div>
        <Title>Convert Corp Size</Title>
        <div className="flex gap-1 mt-1 flex-wrap">
          {convertible.map((c, i) => {
            const target = c.corpSize === '2share' ? '5share' : '10share'
            return (
              <Btn key={c.sym} v="blue" hl={isActive && panelSubRegion === 0 && panelItemIdx === i}
                o={() => doAction({ type: 'CONVERT_CORP', corpSym: c.sym, targetSize: target })}>
                <CB c={c} /> {c.corpSize} → {target}
              </Btn>
            )
          })}
        </div>
      </div>
    )
  }

  // Settle all shorts (1817, 18USA — game end)
  if (panel === 'settleshorts') {
    const allShorts = game.players.flatMap(p =>
      p.shares.filter(s => s.isShort).map(s => ({ player: p, corpSym: s.corpSym }))
    )
    if (allShorts.length === 0) return <Title>No open short positions</Title>
    return (
      <div>
        <Title>Settle All Shorts ({allShorts.length} open)</Title>
        <div className="mt-1">
          <Btn v="red" o={() => doAction({ type: 'SETTLE_SHORTS' })}>
            Settle all shorts at market price
          </Btn>
        </div>
        <div className="mt-1 text-xs text-broker-text-muted">
          {allShorts.map((s, i) => (
            <span key={i} className="mr-2">{s.player.name}: {s.corpSym}</span>
          ))}
        </div>
      </div>
    )
  }

  // Discard train (forced when over train limit)
  if (panel === 'discard' && corp) {
    if (corp.trains.length === 0) return <Title>{corp.sym} has no trains to discard</Title>
    usePanelDpad(panelActivateRef, [corp.trains.map(t => () => doAction({ type: 'DISCARD_TRAIN', corpSym: corp.sym, trainName: t.name }))], setPanelSubRegion, setPanelItemIdx)
    return (
      <div>
        <Title><CB c={corp} /> — Discard / Remove Train</Title>
        <div className="flex gap-1 mt-1 flex-wrap">
          {corp.trains.map((t, i) => (
            <Btn key={t.id || i} v="red" hl={isActive && panelSubRegion === 0 && panelItemIdx === i}
              o={() => doAction({ type: 'DISCARD_TRAIN', corpSym: corp.sym, trainName: t.name })}>
              {t.name} → depot
            </Btn>
          ))}
        </div>
        <div className="flex gap-1 mt-1 flex-wrap">
          <span className="text-broker-text-muted text-xs self-center">Remove (no depot):</span>
          {corp.trains.map((t, i) => (
            <Btn key={`rm-${t.id || i}`} v="yellow"
              o={() => doAction({ type: 'REMOVE_TRAIN_MANUAL', corpSym: corp.sym, trainName: t.name })}>
              {t.name} ×
            </Btn>
          ))}
        </div>
      </div>
    )
  }

  // Corp share trading (21Moon, PTG, 18India)
  if (panel === 'corpshare' && corp) {
    const shareSize = game.title.shares?.[1] ?? 10
    const canStartCorps = game.title.corpCanStartCorps
    const otherCorps = game.corporations.filter(c => (c.ipoed || (canStartCorps && !c.ipoed)) && c.sym !== corp.sym)
    const ownShares = corp.sharesHeld || []
    return (
      <div>
        <Title><CB c={corp} /> Share Trading — Treasury {fmt(corp.cash)}</Title>
        {/* Buy from other corps */}
        <div className="mt-1 space-y-1">
          <span className="text-broker-text-muted text-xs">Buy {shareSize}% from:</span>
          <div className="flex gap-1 flex-wrap">
            {otherCorps.filter(c => c.ipoed).map(target => {
              const tp = corpPrice(game.stockMarket, target.sym) || 0
              const cost = tp
              const hasIPO = ipoHasCerts(target)
              const hasMkt = marketHasCerts(target)
              const ok = corp.cash >= cost
              return (
                <span key={target.sym} className="inline-flex gap-0.5">
                  {hasIPO && <Btn v={ok ? 'green' : 'disabled'}
                    o={() => ok && doAction({ type: 'CORP_BUY_SHARE', buyerCorpSym: corp.sym, targetCorpSym: target.sym, source: 'ipo', percent: shareSize })}>
                    <CB c={target} /> IPO {fmt(cost)}
                  </Btn>}
                  {hasMkt && <Btn v={ok ? 'blue' : 'disabled'}
                    o={() => ok && doAction({ type: 'CORP_BUY_SHARE', buyerCorpSym: corp.sym, targetCorpSym: target.sym, source: 'market', percent: shareSize })}>
                    <CB c={target} /> Mkt {fmt(cost)}
                  </Btn>}
                </span>
              )
            })}
          </div>
          {/* Start new corp (PTG: corp buys CEO share at par) */}
          {canStartCorps && otherCorps.some(c => !c.ipoed) && <>
            <span className="text-broker-text-muted text-xs">Start new corp:</span>
            <div className="flex gap-1 flex-wrap">
              {otherCorps.filter(c => !c.ipoed).map(target => {
                const pars = parPrices(game.stockMarket)
                const corpShares = getCorpShares(game, target.sym)
                const ceoPercent = corpShares[0] ?? 20
                const baseShare = corpShares[1] ?? corpShares[0] ?? 10
                return (
                  <span key={target.sym} className="inline-flex gap-0.5 flex-wrap">
                    {pars.map(pp => {
                      const cost = pp.price * (ceoPercent / baseShare)
                      const ok = corp.cash >= cost
                      return (
                        <Btn key={pp.price} v={ok ? 'green' : 'disabled'}
                          o={() => ok && doAction({ type: 'CORP_PAR', buyerCorpSym: corp.sym, targetCorpSym: target.sym, parPrice: pp.price, row: pp.row, col: pp.col })}>
                          <CB c={target} /> @{fmt(pp.price)}
                        </Btn>
                      )
                    })}
                  </span>
                )
              })}
            </div>
          </>}
          {/* Issue own shares (IPO → market) */}
          {game.title.capitalization === 'incremental' && ipoHasCerts(corp) && (() => {
            const ipoAvail = Math.floor(ipoPercent(corp) / shareSize)
            const marketLimit = game.title.marketShareLimit ?? 50
            const marketAvail = Math.max(0, Math.floor((marketLimit - marketPercent(corp)) / shareSize))
            const maxIssue = Math.min(ipoAvail, marketAvail)
            if (maxIssue === 0) return null
            const currentPrice = corpPrice(game.stockMarket, corp.sym) || corp.parPrice || 0
            return (
              <>
                <span className="text-broker-text-muted text-xs">Issue shares ({fmt(currentPrice)} each):</span>
                <div className="flex gap-1 flex-wrap">
                  {Array.from({ length: maxIssue }, (_, i) => i + 1).map(n => (
                    <Btn key={n} v="yellow"
                      o={() => doAction({ type: 'ISSUE_SHARES', corpSym: corp.sym, count: n })}>
                      {n} → +{fmt(currentPrice * n)}
                    </Btn>
                  ))}
                </div>
              </>
            )
          })()}
          {/* Sell holdings */}
          {ownShares.length > 0 && (
            <>
              <span className="text-broker-text-muted text-xs">Sell holdings:</span>
              <div className="flex gap-1 flex-wrap">
                {[...new Set(ownShares.map(s => s.corpSym))].map(sym => {
                  const pct = ownShares.filter(s => s.corpSym === sym).reduce((s, x) => s + x.percent, 0)
                  const target = game.corporations.find(c => c.sym === sym)
                  return (
                    <Btn key={sym} v="red"
                      o={() => doAction({ type: 'CORP_SELL_SHARES', sellerCorpSym: corp.sym, targetCorpSym: sym, percent: shareSize })}>
                      <CB c={target} /> {pct}%
                    </Btn>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </div>
    )
  }

  return null
}

// Par: two-step picker — select corp first, then price
function ParPanel({ player, unfloated, game, fmt, doAction, panelItemIdx, panelSubRegion, isActive, panelActivateRef, panelSelectedCorp, setPanelSelectedCorp, setPanelSubRegion, setPanelItemIdx }) {
  const prices = parPrices(game.stockMarket)
  const selectedCorp = panelSelectedCorp

  // Build affordable prices for step 2
  const corpShares = selectedCorp ? getCorpShares(game, selectedCorp) : [20, 10]
  const presPercent = corpShares[0] ?? 20
  const baseShare = corpShares[1] ?? corpShares[0] ?? 10
  const affordablePrices = selectedCorp ? prices.filter(pp => player.cash >= pp.price * (presPercent / baseShare)) : []

  // Register d-pad: sub-region 0 = corps, sub-region 1 = prices
  const corpActions = unfloated.map(c => () => { setPanelSelectedCorp(c.sym); setPanelSubRegion(1); setPanelItemIdx(0) })
  const priceActions = affordablePrices.map(pp => () => doAction({ type: 'PAR_SHARE', playerId: player.id, corpSym: selectedCorp, parPrice: pp.price, row: pp.row, col: pp.col }))
  usePanelDpad(panelActivateRef, selectedCorp ? [corpActions, priceActions] : [corpActions], setPanelSubRegion, setPanelItemIdx)

  return (
    <div>
      <Title>{player.name} — Par new corporation</Title>

      {/* Step 1: pick corp */}
      <div className="flex gap-1 mt-1 flex-wrap">
        {unfloated.map((c, i) => (
          <button key={c.sym} onClick={() => setPanelSelectedCorp(c.sym === selectedCorp ? null : c.sym)}
            className={`px-2 py-1 rounded text-sm font-bold border ${
              c.sym === selectedCorp
                ? 'border-broker-gold bg-broker-gold/10'
                : 'border-broker-border bg-broker-surface-hover hover:border-broker-text-muted'
            } ${isActive && panelSubRegion === 0 && panelItemIdx === i ? 'outline outline-2 outline-broker-gold -outline-offset-2' : ''}`}
            >
            <CB c={c} />
          </button>
        ))}
      </div>

      {/* Step 2: pick price */}
      {selectedCorp && (
        <div className="mt-2">
          <span className="text-broker-text-muted text-xs">
            Par price for <span style={{ color: unfloated.find(c => c.sym === selectedCorp)?.color }} className="font-bold">{selectedCorp}</span>:
          </span>
          <div className="flex gap-1 mt-1 flex-wrap">
            {(() => { let okIdx = 0; return prices.map(pp => {
              const cost = pp.price * (presPercent / baseShare)
              const ok = player.cash >= cost
              const myIdx = ok ? okIdx++ : -1
              return (
                <Btn key={pp.price} v={ok ? 'green' : 'disabled'}
                  hl={isActive && panelSubRegion === 1 && myIdx === panelItemIdx}
                  o={() => ok && doAction({ type: 'PAR_SHARE', playerId: player.id, corpSym: selectedCorp, parPrice: pp.price, row: pp.row, col: pp.col })}>
                  {fmt(pp.price)}
                  <span className="text-white/50 ml-1">({fmt(cost)})</span>
                </Btn>
              )
            })})()}
          </div>
        </div>
      )}
    </div>
  )
}

function Title({ children }) {
  return <div className="text-sm font-medium text-white">{children}</div>
}

function MoveCertPanel({ certs, player, corp, game, otherPlayers, doAction, fmt: _fmt }) {
  const [selectedCert, setSelectedCert] = useState(null) // { percent, isPresident, index }

  // Certs this player holds
  const corpCerts = certs.map((s, i) => ({ ...s, index: i }))

  // Also show IPO/pool as sources to pull from
  const ipoAvail = ipoPercent(corp)
  const poolAvail = marketPercent(corp)
  const shareSize = game.title.shares?.[1] ?? 10
  const presSize = game.title.shares?.[0] ?? 20

  if (!selectedCert) {
    return (
      <div>
        <Title>{player.name} — <CB c={corp} /> Certificates</Title>
        <div className="mt-1 space-y-0.5">
          {corpCerts.length === 0 && <span className="text-broker-text-muted text-xs">No certs held</span>}
          {corpCerts.map((c, i) => (
            <Btn key={i} v={c.isPresident ? 'yellow' : 'blue'}
              o={() => setSelectedCert({ percent: c.percent, isPresident: c.isPresident, source: 'player' })}>
              {c.percent}%{c.isPresident ? ' President' : ''} → move
            </Btn>
          ))}
          {ipoAvail > 0 && (
            <>
              <span className="text-broker-text-muted text-xs block mt-1">From IPO ({ipoAvail}%):</span>
              <Btn v="green" o={() => setSelectedCert({ percent: shareSize, isPresident: false, source: 'ipo' })}>
                Pull {shareSize}% from IPO
              </Btn>
              {ipoAvail >= presSize && (
                <Btn v="yellow" o={() => setSelectedCert({ percent: presSize, isPresident: true, source: 'ipo' })}>
                  Pull {presSize}% Pres from IPO
                </Btn>
              )}
            </>
          )}
          {poolAvail > 0 && (
            <>
              <span className="text-broker-text-muted text-xs block mt-1">From Pool ({poolAvail}%):</span>
              <Btn v="green" o={() => setSelectedCert({ percent: shareSize, isPresident: false, source: 'pool' })}>
                Pull {shareSize}% from Pool
              </Btn>
            </>
          )}
          {/* Force president — any player with shares can be forced president */}
          {corpCerts.length > 0 && !corpCerts.some(c => c.isPresident) && (
            <Btn v="yellow" o={() => doAction({ type: 'FORCE_PRESIDENT', playerId: player.id, corpSym: corp.sym })}>
              Force President
            </Btn>
          )}
          {corpCerts.some(c => c.isPresident) && (
            <span className="text-amber-400 text-xs block mt-1">
              Currently president. Move the pres cert or use Force President on another player.
            </span>
          )}
        </div>
      </div>
    )
  }

  // Step 2: pick destination
  return (
    <div>
      <Title>Move {selectedCert.percent}%{selectedCert.isPresident ? ' President' : ''} <CB c={corp} /> to:</Title>
      <div className="flex gap-1 mt-1 flex-wrap">
        {selectedCert.source === 'player' ? (
          <>
            {otherPlayers.map(p => (
              <Btn key={p.id} v="green" o={() => doAction({
                type: 'MOVE_CERT', corpSym: corp.sym, fromPlayerId: player.id, toPlayerId: p.id,
                percent: selectedCert.percent, isPresident: selectedCert.isPresident
              })}>{p.name}</Btn>
            ))}
            <Btn v="blue" o={() => doAction({
              type: 'MOVE_CERT', corpSym: corp.sym, fromPlayerId: player.id, toSource: 'ipo',
              percent: selectedCert.percent, isPresident: selectedCert.isPresident
            })}>IPO</Btn>
            <Btn v="blue" o={() => doAction({
              type: 'MOVE_CERT', corpSym: corp.sym, fromPlayerId: player.id, toSource: 'pool',
              percent: selectedCert.percent, isPresident: selectedCert.isPresident
            })}>Pool</Btn>
          </>
        ) : (
          // From IPO/pool → pick player
          <>
            {game.players.map(p => (
              <Btn key={p.id} v="green" o={() => doAction({
                type: 'MOVE_CERT', corpSym: corp.sym, fromSource: selectedCert.source, toPlayerId: p.id,
                percent: selectedCert.percent, isPresident: selectedCert.isPresident
              })}>{p.name}</Btn>
            ))}
          </>
        )}
        <Btn v="red" o={() => setSelectedCert(null)}>Cancel</Btn>
      </div>
    </div>
  )
}

function MergePanel({ game, corp, fmt: _fmt, doAction, panelItemIdx, panelSubRegion, isActive, panelActivateRef, setPanelSubRegion, setPanelItemIdx }) {
  const [target, setTarget] = useState(null)
  const [paymentShares, setPaymentShares] = useState(0)
  const [cashDiff, setCashDiff] = useState('')

  const merger = game.title.merger
  if (!merger) return <Title>No merger rules for this title</Title>

  const mergerType = merger.type
  const phase = game.phaseManager.phases[game.phaseManager.currentIndex]

  // Check phase eligibility
  if (merger.fromPhase) {
    const phaseNames = game.phaseManager.phases.map(p => p.name)
    const currentIdx = phaseNames.indexOf(phase.name)
    const fromIdx = phaseNames.indexOf(merger.fromPhase)
    if (currentIdx < fromIdx) {
      return <Title>Mergers available from phase {merger.fromPhase} (current: {phase.name})</Title>
    }
  }

  // Block merged corps from merging again if title disallows
  if (corp.isMerged && !merger.canReMerge) {
    return <Title><CB c={corp} /> — already merged</Title>
  }

  // Find eligible targets based on merger type
  let targets = []
  let label = 'Merge'

  if (mergerType === '1867_minor_major') {
    if (corp.type !== 'minor') return <Title>Select a minor corporation to convert</Title>
    targets = game.corporations.filter(c => c.type === 'major' && !c.floated)
    label = 'Convert to Major'
  } else if (mergerType === '1822_acquire') {
    if (corp.type !== 'major') return <Title>Select a major corporation to acquire with</Title>
    targets = game.corporations.filter(c => c.type === 'minor' && c.floated && c.sym !== corp.sym)
    label = 'Acquire Minor'
  } else if (mergerType === '1862_peer') {
    targets = game.corporations.filter(c => c.sym !== corp.sym && c.floated)
    label = 'Merge (absorb)'
  } else if (mergerType === 'ptg_combine') {
    targets = game.corporations.filter(c => c.sym !== corp.sym && c.floated && !c.isMerged)
    label = 'Combine'
  } else if (mergerType === 'rla_merge') {
    if (corp.type !== 'minor') return <Title>Select a minor to merge</Title>
    targets = game.corporations.filter(c => c.sym !== corp.sym && c.type === 'minor' && c.floated)
    label = 'Merge Minors'
  } else if (mergerType === '1817_merge') {
    targets = game.corporations.filter(c => c.sym !== corp.sym && c.floated && c.corpSize === corp.corpSize)
    label = 'Merge (same size)'
  }

  if (targets.length === 0 && !target) {
    return <Title>{label}: no eligible targets</Title>
  }

  // Step 1: pick target
  if (!target) {
    const targetActions = targets.map(t => () => {
      if (mergerType === '1867_minor_major') doAction({ type: 'CONVERT_MINOR', minorSym: corp.sym, majorSym: t.sym })
      else if (mergerType === '1862_peer') doAction({ type: 'MERGE_CORPS', survivorSym: corp.sym, nonsurvivorSym: t.sym })
      else if (mergerType === 'ptg_combine') doAction({ type: 'MERGE_CORPS', topCorpSym: corp.sym, bottomCorpSym: t.sym })
      else setTarget(t.sym)
    })
    usePanelDpad(panelActivateRef, [targetActions], setPanelSubRegion, setPanelItemIdx)
    return (
      <div>
        <Title><CB c={corp} /> — {label}</Title>
        <div className="flex gap-1 mt-1 flex-wrap">
          {targets.map((t, i) => (
            <Btn key={t.sym} v="blue" hl={isActive && panelSubRegion === 0 && panelItemIdx === i} o={targetActions[i]}>
              <span style={{ color: t.color }} className="font-bold">{t.sym}</span>
              {' '}{t.name?.slice(0, 20)}
            </Btn>
          ))}
        </div>
      </div>
    )
  }

  // Step 2: 1822_acquire payment options
  if (mergerType === '1822_acquire') {
    return (
      <div>
        <Title><CB c={corp} /> acquires {target}</Title>
        <div className="mt-1 space-y-1">
          <div className="flex gap-1 items-center">
            <span className="text-broker-text-muted text-xs">Shares:</span>
            {(merger.paymentOptions || [0, 1, 2]).map(n => (
              <Btn key={n} v={paymentShares === n ? 'green' : 'blue'}
                o={() => setPaymentShares(n)}>{n}</Btn>
            ))}
          </div>
          <PriceInput label="Cash difference" value={cashDiff} onChange={setCashDiff}
            onConfirm={() => doAction({ type: 'ACQUIRE_MINOR', majorSym: corp.sym, minorSym: target, paymentShares, cashDifference: parseInt(cashDiff) || 0 })}
            onCancel={() => { setTarget(null); setPaymentShares(0); setCashDiff('') }} />
        </div>
      </div>
    )
  }

  // Step 2: rla_merge — pick major corp
  if (mergerType === 'rla_merge') {
    const availMajors = game.corporations.filter(c => c.type === 'major' && !c.floated)
    return (
      <div>
        <Title>{corp.sym} + {target} → pick Major</Title>
        <div className="flex gap-1 mt-1 flex-wrap">
          {availMajors.map(maj => (
            <Btn key={maj.sym} v="green"
              o={() => doAction({ type: 'MERGE_CORPS', minorSymA: corp.sym, minorSymB: target, majorCorpSym: maj.sym })}>
              <span style={{ color: maj.color }}>{maj.sym}</span>
            </Btn>
          ))}
        </div>
      </div>
    )
  }

  // Step 2: 1817_merge
  if (mergerType === '1817_merge') {
    return (
      <div>
        <Title>{corp.sym} merges with {target}</Title>
        <div className="flex gap-1 mt-1">
          <Btn v="green" o={() => doAction({ type: 'MERGE_CORPS', survivorSym: corp.sym, nonsurvivorSym: target })}>
            {corp.sym} survives
          </Btn>
          <Btn v="blue" o={() => doAction({ type: 'MERGE_CORPS', survivorSym: target, nonsurvivorSym: corp.sym })}>
            {target} survives
          </Btn>
          <Btn v="red" o={() => { setTarget(null) }}>Cancel</Btn>
        </div>
      </div>
    )
  }

  return null
}

// Reusable value picker: tap buttons + custom "other" input. No keyboard needed for common values.
function ValuePicker({ value, onChange, values = [5, 10, 20, 30, 40, 50, 80, 100, 150, 200], label }) {
  const [custom, setCustom] = useState('')
  return (
    <div>
      {label && <div className="text-broker-text-muted text-xs mb-0.5">
        {label}{value > 0 && <span className=" text-broker-text font-bold ml-1">{value}</span>}
      </div>}
      <div className="flex gap-1 flex-wrap">
        {values.map(v => (
          <Btn key={v} v={value === v ? 'green' : 'blue'} o={() => onChange(v)}>{v}</Btn>
        ))}
        <input type="number" value={custom} onChange={e => setCustom(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { const v = parseInt(custom) || 0; if (v > 0) { onChange(v); setCustom('') } } }}
          placeholder="other"
          className="w-14 bg-broker-bg border border-broker-border rounded px-2 py-0.5 text-broker-text text-center text-xs" />
        {value > 0 && <Btn v="blue" o={() => onChange(0)}>Clear</Btn>}
      </div>
    </div>
  )
}

function PriceInput({ label, value, onChange, onConfirm, onCancel }) {
  return (
    <div className="flex items-center gap-1 mt-1">
      <span className="text-broker-text-muted text-xs">{label}:</span>
      <input type="number" value={value} onChange={e => onChange(e.target.value)}
        autoFocus
        className="w-20 bg-broker-bg border border-broker-border rounded px-2 py-0.5 text-white text-center text-xs"
        onKeyDown={e => { if (e.key === 'Enter') onConfirm(); if (e.key === 'Escape') onCancel() }}
      />
      <Btn v="green" o={onConfirm}>OK</Btn>
      <Btn v="red" o={onCancel}>Cancel</Btn>
    </div>
  )
}

function SettingsPanel({ game, doAction: _doAction }) {
  const ac = useUIStore((s) => s.autoConfig)
  const turnTracking = useUIStore((s) => s.turnTracking)
  const showToasts = useUIStore((s) => s.showToasts)
  const reminders = useUIStore((s) => s.reminders)
  const sync = useSyncContext()
  const wakeLock = useWakeLock()
  const setAutoConfig = useUIStore((s) => s.setAutoConfig)
  const brokerThemeId = useThemeStore((s) => s.themeId)
  const setBrokerTheme = useThemeStore((s) => s.setTheme)
  const enterReplay = useGameStore((s) => s.enterReplay)
  const exitReplay = useGameStore((s) => s.exitReplay)
  const fullLog = useGameStore((s) => s.fullLog)
  const inReplay = fullLog !== null

  const autoItems = [
    { key: 'advanceOnAllPass', label: 'Auto-advance SR when all pass' },
    { key: 'advanceOnCorpDone', label: 'Auto-next corp after revenue + train' },
    { key: 'collectPrivates', label: 'Auto-collect private revenue at OR start' },
    { key: 'soldOutAdjust', label: 'Auto-sold-out adjustment at OR end' },
    { key: 'presidentSwap', label: 'Auto-swap presidency on share majority' },
    { key: 'superUmpire', label: 'Edit mode: show all actions + click values to edit' },
    { key: 'enableReplay', label: 'Enable replay / what-if mode' },
  ]
  const onColor = 'bg-broker-green/30 text-broker-accent'
  const offColor = 'bg-broker-surface-hover/50 text-broker-text-muted'
  const labelColor = 'text-broker-text-muted text-xs mb-1'

  return (
    <div>
      <Title>Settings</Title>
      <div className="mt-1 flex gap-4 flex-wrap">
        <div>
          <div className={labelColor}>Turn Tracking</div>
          <Btn v={turnTracking === 'on' ? 'green' : 'blue'} o={() => useUIStore.getState().toggleTurnTracking()}>
            {turnTracking === 'on' ? 'On' : 'Off'}
          </Btn>
        </div>
        <div>
          <div className={labelColor}>Role Switches</div>
          <Btn v={useRoleStore.getState().showRoleSwitches ? 'green' : 'blue'}
            o={() => useRoleStore.getState().toggleRoleSwitches()}>
            {useRoleStore.getState().showRoleSwitches ? 'On' : 'Off'}
          </Btn>
        </div>
        <div>
          <div className={labelColor}>Screen</div>
          <Btn v={!wakeLock.supported ? 'disabled' : wakeLock.enabled ? 'green' : 'blue'} o={wakeLock.supported ? wakeLock.toggle : undefined}>
            {!wakeLock.supported ? 'Stay On (n/a)' : wakeLock.enabled ? (wakeLock.active ? 'Stay On ✓' : 'Stay On ⏳') : 'Stay On'}
          </Btn>
        </div>
        <div>
          <div className={labelColor}>Compartment</div>
          {sync?.roomId ? (
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-white text-xs">{sync.roomId}</span>
              <span className="text-[10px] text-broker-text-muted">{sync.peerCount > 0 ? `${sync.peerCount + 1} devices` : 'waiting'}</span>
              <Btn v="red" o={sync.leaveRoom}>Leave</Btn>
            </div>
          ) : (
            <Btn v="green" o={sync?.createRoom}>Create Room</Btn>
          )}
        </div>
        <div>
          <div className={labelColor}>Theme</div>
          <div className="flex gap-1">
            {Object.values(brokerThemes).map(bt => (
              <Btn key={bt.id} v={brokerThemeId === bt.id ? 'green' : 'blue'} o={() => setBrokerTheme(bt.id)}>
                {bt.label}
              </Btn>
            ))}
          </div>
        </div>
        <div>
          <div className={labelColor}>Tools</div>
          <div className="flex gap-1 flex-wrap">
            <Btn v={showToasts ? 'green' : 'blue'} o={() => useUIStore.setState(s => ({ showToasts: !s.showToasts }))}>
              {showToasts ? 'Toasts ✓' : 'Toasts'}
            </Btn>
            {ac.enableReplay && game?.actionLog?.length > 0 && !inReplay && <Btn v="blue" o={() => enterReplay()}>Replay</Btn>}
            {ac.enableReplay && inReplay && <Btn v="red" o={() => exitReplay()}>Exit Replay</Btn>}
            {game && <Btn v="green" o={() => exportGamePdf(game)}>Export PDF</Btn>}
            {game && <Btn v="blue" o={() => {
              const json = exportGame(game)
              const blob = new Blob([json], { type: 'application/json' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = `${game.title.titleId}_${new Date().toISOString().slice(0,10)}.json`
              a.click()
              URL.revokeObjectURL(url)
            }}>Export JSON</Btn>}
          </div>
        </div>
        <div className="flex-1 min-w-[200px]">
          <div className={labelColor}>Automation</div>
          <div className="space-y-0.5">
            {autoItems.map(it => (
              <button key={it.key} onClick={() => setAutoConfig(it.key, !ac[it.key])}
                className={`block w-full text-left text-xs px-2 py-0.5 rounded ${ac[it.key] ? onColor : offColor}`}>
                [{ac[it.key] ? 'X' : ' '}] {it.label}
              </button>
            ))}
          </div>
          <div className={`${labelColor} mt-1`}>Limits</div>
          <div className="flex gap-1">
            {['ignore', 'warn', 'block'].map(mode => (
              <Btn key={mode} v={ac.limitMode === mode ? 'green' : 'blue'}
                o={() => setAutoConfig('limitMode', mode)}>
                {mode.charAt(0).toUpperCase() + mode.slice(1)}
              </Btn>
            ))}
          </div>
        </div>
        <div className="flex-1 min-w-[200px]">
          <div className={labelColor}>Reminders</div>
          <div className="space-y-0.5">
            {REMINDER_DEFS.map(r => {
              const on = reminders[r.key]
              return (
                <button key={r.key} onClick={() => useUIStore.getState().toggleReminder(r.key)}
                  className={`block w-full text-left text-xs px-2 py-0.5 rounded ${on ? onColor : offColor}`}>
                  [{on ? 'X' : ' '}] {r.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

function Btn({ v, o, hl, children }) {
  const styles = { green: 'bg-broker-green text-white hover:bg-broker-green-light', red: 'bg-red-800 text-red-200 hover:bg-red-700', blue: 'bg-broker-surface-hover text-broker-accent hover:bg-broker-border', yellow: 'bg-amber-800 text-amber-200 hover:bg-amber-700', disabled: 'bg-broker-surface-hover text-broker-text-muted cursor-not-allowed' }
  return <button onClick={o} className={`px-2 py-1.5 min-h-[36px] rounded text-xs font-medium transition-colors ${styles[v] || styles.green} ${hl ? 'outline outline-2 outline-broker-gold -outline-offset-2' : ''}`}>{children}</button>
}

function CB({ c }) {
  if (!c) return null
  return <CorpBadge sym={c.sym} color={c.color} textColor={c.textColor} stripeColor={c.stripeColor} stripeTextColor={c.stripeTextColor} size="xs" />
}

// Helper: register panel d-pad activation callback.
// items: array of { action: fn } or just fns. subRegionCount: number of sub-regions.
function usePanelDpad(panelActivateRef, subRegions, setPanelSubRegion, setPanelItemIdx) {
  useEffect(() => {
    if (!panelActivateRef) return
    panelActivateRef.current = (sub, idx) => {
      const region = subRegions[sub % subRegions.length]
      if (!region) return
      // Clamp sub-region cycling
      if (sub >= subRegions.length) { setPanelSubRegion(0); setPanelItemIdx(0); return }
      const clampedIdx = Math.min(idx, region.length - 1)
      if (clampedIdx >= 0 && clampedIdx < region.length) {
        const action = region[clampedIdx]
        if (action) action()
      }
    }
  })
}
