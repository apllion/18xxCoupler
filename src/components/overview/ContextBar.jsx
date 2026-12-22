// ContextBar — context-aware action bar for the broker skin.

import { useEffect } from 'react'
import { useUIStore } from '../../store/uiStore.js'
import { playerSharePercent } from './useOverviewData.js'
import { getContextActions, groupActions } from './actionBarBuilder.js'
import { getCorpShares } from '../../engine/corporation.js'
import { ipoHasCerts, marketHasCerts } from '../../engine/certificate.js'

export function ContextBar({ game, selPlayer, selCorp, setPanel, doAction, revRef, canUndo, undo, enterReplay, lastAction, actionActivateRef, highlightIdx = -1, isActive = false }) {
  const { superUmpire, showActionNumbers } = useUIStore((s) => s.autoConfig)
  const actions = getContextActions(game, selPlayer, selCorp, superUmpire)
  const { main, round } = groupActions(actions)
  const allActions = [...main, ...round]

  const handlers = {
    priority: () => selPlayer && doAction({ type: 'SET_PRIORITY', playerId: selPlayer.id }),
    president: () => selPlayer && selCorp && doAction({ type: 'SWAP_PRESIDENT', playerId: selPlayer.id, corpSym: selCorp.sym }),
    buy: () => { if (!selCorp) return; if (!selCorp.ipoed) { setPanel('par'); return }; const pct = (getCorpShares(game, selCorp.sym)[1] ?? 10); if (ipoHasCerts(selCorp) && marketHasCerts(selCorp)) { setPanel('buy'); return }; if (ipoHasCerts(selCorp)) doAction({ type: 'BUY_SHARE', playerId: selPlayer?.id, corpSym: selCorp.sym, source: 'ipo', percent: pct }); else if (marketHasCerts(selCorp)) doAction({ type: 'BUY_SHARE', playerId: selPlayer?.id, corpSym: selCorp.sym, source: 'market', percent: pct }) },
    sell: () => {
      if (!selPlayer || !selCorp) return
      const ss = getCorpShares(game, selCorp.sym)[1] ?? 10
      if (!selPlayer.shares.some(s => s.corpSym === selCorp.sym && !s.isPresident && s.percent <= ss)) return
      doAction({ type: 'SELL_SHARES', playerId: selPlayer.id, corpSym: selCorp.sym, percent: ss })
    },
    par: () => setPanel('par'),
    revenue: () => { setPanel('revenue'); setTimeout(() => revRef.current?.focus(), 50) },
    train: () => setPanel('train'),
    buyprivate: () => setPanel('buyprivate'),
    sellprivate: () => setPanel('private'),
    loan: () => setPanel('loan'),
    interest: () => selCorp && doAction({ type: 'PAY_INTEREST', corpSym: selCorp.sym }),
    corpshare: () => setPanel('corpshare'),
    execcar: () => setPanel('execcar'),
    export: () => setPanel('export'),
    concession: () => setPanel('concession'),
    merge: () => setPanel('merge'),
    liquidate: () => selCorp && doAction({ type: 'LIQUIDATE_CORP', corpSym: selCorp.sym }),
    nationalize: () => setPanel('nationalize'),
    issue: () => setPanel('issue'),
    redeem: () => setPanel('redeem'),
    short: () => setPanel('short'),
    closeshort: () => setPanel('closeshort'),
    token: () => {
      if (!selCorp || selCorp.tokensPlaced >= selCorp.tokens.length) return
      setPanel('token')
    },
    discard: () => setPanel('discard'),
    removetoken: () => selCorp && doAction({ type: 'REMOVE_TOKEN', corpSym: selCorp.sym }),
    terrain: () => setPanel('terrain'),
    playerloan: () => setPanel('playerloan'),
    paybank: () => setPanel('paybank'),
    takecard: () => setPanel('takecard'),
    removecorp: () => setPanel('removecorp'),
    reorder: () => setPanel('reorder'),
    paytax: () => selPlayer && doAction({ type: 'PAY_TAX', playerId: selPlayer.id }),
    collect: () => doAction({ type: 'COLLECT_ALL_REVENUE' }),
    ceoincome: () => doAction({ type: 'COLLECT_CEO_INCOME' }),
    soldout: () => doAction({ type: 'SOLD_OUT_ADJUST' }),
    undo: () => canUndo() && undo(),
    replay: () => enterReplay(),
    split: () => setPanel('split'),
    railcar: () => setPanel('railcar'),
    notrainsold: () => setPanel('notrainsold'),
  }

  // Register activate callback so d-pad 5-key can trigger actions
  useEffect(() => {
    if (actionActivateRef) {
      actionActivateRef.current = (actionId) => { const h = handlers[actionId]; if (h) h() }
    }
  })

  return (
    <div className="bg-broker-surface border-t border-broker-border px-3 py-2 flex-shrink-0 flex items-center gap-1.5 flex-wrap">
      <span className="text-xs">
        <span className="text-white font-medium">{selPlayer?.name}</span>
        {selCorp && <> + <span className="font-bold" style={{ color: selCorp.color }}>{selCorp.sym}</span></>}
      </span>
      <span className="text-broker-border">|</span>
      {allActions.map((a, i) => {
        const isRound = round.includes(a)
        const isSell = a.id === 'sell'
        const hl = isActive && i === highlightIdx
        return (
          <button key={a.id} onClick={handlers[a.id] || (() => {})}
            className={`px-2 py-1.5 min-h-[36px] rounded text-xs font-medium transition-colors ${
              hl ? 'outline outline-2 outline-broker-gold -outline-offset-2 bg-broker-gold/20 text-white' :
              isSell ? 'bg-red-900/30 text-red-300/70 hover:bg-red-800 hover:text-red-200' :
              isRound ? 'bg-broker-surface-hover/50 text-broker-text-muted hover:text-white hover:bg-broker-surface-hover' :
              'bg-broker-surface-hover text-white hover:bg-broker-border'
            }`}>
            {a.label}
          </button>
        )
      })}
      <span className="text-broker-text-muted text-xs truncate ml-1 flex-1">
        {lastAction?.description || ''}
      </span>
    </div>
  )
}
