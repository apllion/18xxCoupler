// SRModeView — Stock Round mode for the Player view.
// Single scrollable page with turn indicator, player standings,
// numbered market list (1-9 for keyboard), and buy/sell/par actions.

import { useState, useCallback, useMemo } from 'react'
import { corpPrice, parPrices } from '../../engine/stockMarket.js'
import { regularSharePercent } from '../../engine/corporation.js'
import { ipoHasCerts, marketHasCerts, ipoPercent, marketPercent } from '../../engine/certificate.js'
import { playerNetWorth } from '../../engine/rules/netWorth.js'
import CorpBadge from '../shared/CorpBadge.jsx'
import { IconExpand, IconCollapse } from '../shared/Icons.jsx'
import PlayerTurnBar from './PlayerTurnBar.jsx'
import KeyboardHints from './KeyboardHints.jsx'
import { usePlayerKeyboard } from '../../hooks/usePlayerKeyboard.js'

function lastRun(actionLog, corpSym) {
  for (let i = (actionLog || []).length - 1; i >= 0; i--) {
    const a = actionLog[i].action
    if ((a.type === 'PAY_DIVIDEND' || a.type === 'WITHHOLD_DIVIDEND' || a.type === 'HALF_DIVIDEND') && a.corpSym === corpSym) {
      return { revenue: a.totalRevenue, type: a.type === 'PAY_DIVIDEND' ? 'P' : a.type === 'HALF_DIVIDEND' ? 'H' : 'W' }
    }
  }
  return null
}

export default function SRModeView({ game, fmt, me, myPlayerId, corps, dispatch, onToggleBrowse }) {
  const [selectedIdx, setSelectedIdx] = useState(-1)
  const [parCorpSym, setParCorpSym] = useState(null)
  const [buyCorpSym, setBuyCorpSym] = useState(null)
  const [showAdvanced, setShowAdvanced] = useState(false)

  const shareSize = game.title.shares?.[1] ?? 10
  const allParPrices = parPrices(game.stockMarket)
  const unfloated = game.corporations.filter(c => !c.ipoed && !c.floated && c.type !== 'minor' && c.type !== 'national')

  const marketList = useMemo(() =>
    corps.map(c => {
      const price = corpPrice(game.stockMarket, c.sym) || 0
      const pct = me.shares.filter(s => s.corpSym === c.sym && !s.isShort).reduce((s, x) => s + x.percent, 0)
      const pres = me.shares.some(s => s.corpSym === c.sym && s.isPresident)
      const run = lastRun(game.actionLog, c.sym)
      const regShare = regularSharePercent(game, c.sym)
      const perShare = run ? Math.floor(run.revenue / (100 / regShare)) : null
      const canBuyIPO = ipoHasCerts(c)
      const canBuyMkt = marketHasCerts(c)
      const sellable = me.shares.filter(s => s.corpSym === c.sym && !s.isPresident && s.percent <= shareSize).length > 0
      return { corp: c, price, pct, pres, run, perShare, canBuyIPO, canBuyMkt, sellable }
    }).sort((a, b) => b.price - a.price),
    [corps, game.stockMarket, game.actionLog, me.shares, shareSize]
  )

  const selectedCorp = selectedIdx >= 0 && selectedIdx < marketList.length ? marketList[selectedIdx] : null

  // ── Keyboard callbacks ──
  const selectCorp = useCallback((idxOrDir) => {
    if (idxOrDir === 'prev') setSelectedIdx(i => Math.max(0, i - 1))
    else if (idxOrDir === 'next') setSelectedIdx(i => Math.min(marketList.length - 1, i + 1))
    else if (typeof idxOrDir === 'number') setSelectedIdx(Math.min(idxOrDir, marketList.length - 1))
  }, [marketList.length])

  const buy = useCallback(() => {
    if (!selectedCorp) return
    const c = selectedCorp.corp
    if (!c.ipoed && !c.floated) { setParCorpSym(c.sym); return }
    if (selectedCorp.canBuyIPO && selectedCorp.canBuyMkt) { setBuyCorpSym(c.sym); return }
    if (selectedCorp.canBuyIPO) dispatch({ type: 'BUY_SHARE', playerId: myPlayerId, corpSym: c.sym, source: 'ipo', percent: shareSize })
    else if (selectedCorp.canBuyMkt) dispatch({ type: 'BUY_SHARE', playerId: myPlayerId, corpSym: c.sym, source: 'market', percent: shareSize })
  }, [selectedCorp, dispatch, myPlayerId, shareSize])

  const sell = useCallback(() => {
    if (!selectedCorp || !selectedCorp.sellable) return
    dispatch({ type: 'SELL_SHARES', playerId: myPlayerId, corpSym: selectedCorp.corp.sym, percent: shareSize })
  }, [selectedCorp, dispatch, myPlayerId, shareSize])

  const par = useCallback(() => {
    if (unfloated.length > 0) setParCorpSym(unfloated[0].sym)
  }, [unfloated])

  const pass = useCallback(() => {
    dispatch({ type: 'SR_PASS', playerId: myPlayerId })
  }, [dispatch, myPlayerId])

  const cancelAction = useCallback(() => {
    if (parCorpSym) setParCorpSym(null)
    else if (buyCorpSym) setBuyCorpSym(null)
    else setSelectedIdx(-1)
  }, [parCorpSym, buyCorpSym])

  const confirmAction = useCallback(() => {
    if (buyCorpSym) return // needs source pick
    if (selectedCorp) buy()
  }, [buyCorpSym, selectedCorp, buy])

  usePlayerKeyboard({
    mode: 'sr',
    game, dispatch, myPlayerId,
    sr: { selectCorp, buy, sell, par, pass, confirmAction, cancelAction },
    nav: { toggleBrowse: onToggleBrowse },
  })

  // ── Par picker ──
  const parCorp = parCorpSym ? game.corporations.find(c => c.sym === parCorpSym) : null

  // ── Buy source chooser ──
  const buyTarget = buyCorpSym ? corps.find(c => c.sym === buyCorpSym) : null

  return (
    <div className="space-y-2">
      <PlayerTurnBar game={game} mode="sr" corps={corps} />

      {/* Player standings */}
      <div className="space-y-1">
        {game.players.map(p => {
          const isMe = p.id === me.id
          const nw = playerNetWorth(game, p.id)
          const pShares = corps.reduce((s, c) => {
            const pct = p.shares.filter(sh => sh.corpSym === c.sym && !sh.isShort).reduce((s2, x) => s2 + x.percent, 0)
            return s + (pct > 0 ? (c.price || 0) * (pct / shareSize) : 0)
          }, 0)
          const pCorps = p.shares.filter(s => s.isPresident).map(s => s.corpSym)
          return (
            <div key={p.id} className={`flex items-center gap-2 px-2 py-1.5 rounded-lg ${isMe ? 'bg-broker-surface ring-1 ring-broker-accent/30' : 'bg-broker-surface/30'}`}>
              <span className={`text-sm font-medium w-20 truncate ${isMe ? 'text-white' : 'text-broker-text-muted'}`}>{p.name}</span>
              <span className="text-sm font-bold text-broker-cash w-14 text-right">{fmt(p.cash)}</span>
              <span className="text-xs text-broker-text-muted w-14 text-right">{fmt(pShares)}</span>
              <span className="text-xs font-bold text-white w-16 text-right">{fmt(nw)}</span>
              <div className="flex gap-0.5 flex-1 min-w-0">
                {pCorps.map(sym => {
                  const c = corps.find(x => x.sym === sym)
                  return c ? <CorpBadge key={sym} sym={c.sym} color={c.color} textColor={c.textColor} /> : null
                })}
              </div>
            </div>
          )
        })}
      </div>

      {/* Buy source chooser */}
      {buyTarget && (
        <div className="bg-broker-surface rounded-lg p-3 flex gap-2 items-center">
          <CorpBadge sym={buyTarget.sym} color={buyTarget.color} textColor={buyTarget.textColor}
            stripeColor={buyTarget.stripeColor} stripeTextColor={buyTarget.stripeTextColor} />
          {ipoHasCerts(buyTarget) && (
            <button onClick={() => { dispatch({ type: 'BUY_SHARE', playerId: myPlayerId, corpSym: buyCorpSym, source: 'ipo', percent: shareSize }); setBuyCorpSym(null) }}
              className="text-sm bg-broker-green hover:bg-broker-green-light text-white px-3 py-2 rounded-lg flex-1 min-h-[44px]">
              IPO {fmt(buyTarget.parPrice || corpPrice(game.stockMarket, buyCorpSym))}
            </button>
          )}
          {marketHasCerts(buyTarget) && (
            <button onClick={() => { dispatch({ type: 'BUY_SHARE', playerId: myPlayerId, corpSym: buyCorpSym, source: 'market', percent: shareSize }); setBuyCorpSym(null) }}
              className="text-sm bg-blue-700 hover:bg-blue-600 text-white px-3 py-2 rounded-lg flex-1 min-h-[44px]">
              Mkt {fmt(corpPrice(game.stockMarket, buyCorpSym))}
            </button>
          )}
          <button onClick={() => setBuyCorpSym(null)} className="text-xs text-broker-text-muted bg-broker-bg px-3 py-2 rounded-lg min-h-[44px]">Cancel</button>
        </div>
      )}

      {/* Par picker */}
      {parCorp && (
        <div className="bg-broker-surface rounded-lg p-3">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs text-broker-text-muted">Par</span>
            <CorpBadge sym={parCorp.sym} color={parCorp.color} textColor={parCorp.textColor} />
          </div>
          <div className="flex gap-2 flex-wrap">
            {allParPrices.map(p => {
              const presPercent = game.title.shares?.[0] ?? 20
              const cost = p.price * (presPercent / shareSize)
              const canAfford = me.cash >= cost
              return (
                <button key={`${p.row}-${p.col}`}
                  onClick={() => { dispatch({ type: 'PAR_SHARE', playerId: myPlayerId, corpSym: parCorpSym, parPrice: p.price, row: p.row, col: p.col }); setParCorpSym(null) }}
                  disabled={!canAfford}
                  className={`text-sm px-3 py-2 rounded-lg font-medium min-h-[44px] ${
                    canAfford ? 'bg-broker-green hover:bg-broker-green-light text-white' : 'bg-broker-surface-hover text-broker-text-muted opacity-40'
                  }`}>
                  {fmt(p.price)}
                  <span className="block text-[10px] opacity-70">{fmt(cost)}</span>
                </button>
              )
            })}
          </div>
          <button onClick={() => setParCorpSym(null)} className="text-xs text-broker-text-muted mt-2">Cancel</button>
        </div>
      )}

      {/* Market list with numbered indices */}
      <div className="space-y-px">
        {marketList.map((m, i) => {
          const { corp: c, price, pct, pres, run, perShare, canBuyIPO, canBuyMkt, sellable } = m
          const held = pct > 0
          const isSelected = i === selectedIdx
          return (
            <button key={c.sym}
              onClick={() => setSelectedIdx(i === selectedIdx ? -1 : i)}
              className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left ${
                isSelected ? 'bg-broker-surface ring-1 ring-broker-accent' :
                held ? 'bg-broker-surface' : 'bg-broker-surface/40'
              }`}>
              {/* Number index */}
              <span className="text-[10px] text-broker-text-muted/40 w-3 text-right font-mono">{i < 9 ? i + 1 : ''}</span>

              <CorpBadge sym={c.sym} color={c.color} textColor={c.textColor}
                stripeColor={c.stripeColor} stripeTextColor={c.stripeTextColor} />

              <span className="text-sm font-bold text-white w-12 text-right">{fmt(price)}</span>

              <span className="text-xs text-broker-text-muted flex-1 min-w-0 truncate">
                {run
                  ? <>{fmt(run.revenue)} <span className={run.type === 'W' ? 'text-red-400' : run.type === 'H' ? 'text-amber-400' : 'text-green-400'}>({run.type})</span></>
                  : <span className="text-broker-text-muted/40">—</span>
                }
              </span>

              {held ? (
                <span className="text-xs font-medium text-white w-10 text-right">{pct}%{pres ? 'P' : ''}</span>
              ) : (
                <span className="w-10" />
              )}

              {/* Inline actions when selected */}
              {isSelected && (
                <div className="flex gap-1 ml-1" onClick={e => e.stopPropagation()}>
                  {sellable && (
                    <button onClick={() => dispatch({ type: 'SELL_SHARES', playerId: myPlayerId, corpSym: c.sym, percent: shareSize })}
                      className="text-xs bg-red-900/60 hover:bg-red-800 text-red-200 px-2 py-1.5 rounded min-h-[36px]">
                      Sell
                    </button>
                  )}
                  {(canBuyIPO || canBuyMkt) && (
                    <button onClick={() => {
                      if (canBuyIPO && !canBuyMkt) dispatch({ type: 'BUY_SHARE', playerId: myPlayerId, corpSym: c.sym, source: 'ipo', percent: shareSize })
                      else if (canBuyMkt && !canBuyIPO) dispatch({ type: 'BUY_SHARE', playerId: myPlayerId, corpSym: c.sym, source: 'market', percent: shareSize })
                      else setBuyCorpSym(c.sym)
                    }}
                      className="text-xs bg-broker-green/80 hover:bg-broker-green text-white px-2 py-1.5 rounded min-h-[36px]">
                      Buy
                    </button>
                  )}
                </div>
              )}
            </button>
          )
        })}
      </div>

      {/* Unfloated corps — par */}
      {unfloated.length > 0 && !parCorp && (
        <div>
          <div className="text-xs text-broker-text-muted mb-1">Par</div>
          <div className="flex gap-2 flex-wrap">
            {unfloated.map(c => (
              <button key={c.sym} onClick={() => setParCorpSym(c.sym)}
                className="bg-broker-surface/60 hover:bg-broker-surface border border-broker-border/40 px-3 py-2 rounded-lg min-h-[44px]">
                <CorpBadge sym={c.sym} color={c.color} textColor={c.textColor} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Shorts */}
      {me.shares.filter(s => s.isShort).length > 0 && (
        <div className="space-y-1">
          {me.shares.filter(s => s.isShort).map((sh, i) => (
            <div key={i} className="flex items-center justify-between bg-red-900/20 rounded-lg px-3 py-1.5">
              <div className="flex items-center gap-2">
                <CorpBadge sym={sh.corpSym} color={corps.find(c => c.sym === sh.corpSym)?.color || '#666'}
                  textColor={corps.find(c => c.sym === sh.corpSym)?.textColor || '#fff'} />
                <span className="text-xs text-red-300">{sh.percent}% short</span>
              </div>
              <button onClick={() => dispatch({ type: 'CLOSE_SHORT', playerId: myPlayerId, corpSym: sh.corpSym })}
                className="text-xs bg-broker-green text-white px-2 py-1.5 rounded min-h-[36px]">Close</button>
            </div>
          ))}
        </div>
      )}

      {/* Issue / Redeem for presided corps */}
      {(game.title.issueRedeemRule || game.title.capitalization === 'incremental') && marketList.filter(m => m.pres).map(m => {
        const c = m.corp
        const rule = game.title.issueRedeemRule || 'standard'
        const curPrice = m.price
        const pos = game.stockMarket.corpPositions[c.sym]
        const leftPrice = pos && pos.col > 0 ? (game.stockMarket.grid[pos.row]?.[pos.col - 1]?.price || curPrice) : curPrice
        const rightPrice = pos ? (game.stockMarket.grid[pos.row]?.[pos.col + 1]?.price || curPrice) : curPrice
        const ip = rule === '1846' ? leftPrice : curPrice
        const rp = rule === '1846' ? rightPrice : curPrice
        const maxIssue = Math.floor(ipoPercent(c) / shareSize)
        const maxRedeem = rp > 0 ? Math.min(Math.floor(marketPercent(c) / shareSize), Math.floor((c.cash || 0) / rp)) : 0
        if (maxIssue === 0 && maxRedeem === 0) return null
        return (
          <div key={`ir-${c.sym}`} className="bg-broker-surface/60 rounded-lg p-2 flex gap-2 flex-wrap items-center">
            <CorpBadge sym={c.sym} color={c.color} textColor={c.textColor} />
            {Array.from({ length: maxIssue }, (_, i) => i + 1).map(n => (
              <button key={`i${n}`} onClick={() => dispatch({ type: 'ISSUE_SHARES', corpSym: c.sym, count: n })}
                className="text-xs bg-blue-800 text-white px-2 py-1.5 rounded min-h-[36px]">Issue {n}</button>
            ))}
            {Array.from({ length: maxRedeem }, (_, i) => i + 1).map(n => (
              <button key={`r${n}`} onClick={() => dispatch({ type: 'REDEEM_SHARES', corpSym: c.sym, count: n })}
                className="text-xs bg-broker-green text-white px-2 py-1.5 rounded min-h-[36px]">Redeem {n}</button>
            ))}
          </div>
        )
      })}

      {/* Advanced */}
      <div>
        <button onClick={() => setShowAdvanced(v => !v)}
          className="flex items-center gap-1 text-xs text-broker-text-muted hover:text-white py-1">
          {showAdvanced ? <IconCollapse /> : <IconExpand />}
          Advanced
        </button>
        {showAdvanced && (
          <div className="space-y-2 mt-1">
            {/* Swap president */}
            {marketList.filter(m => !m.pres && m.pct >= (game.title.shares?.[0] ?? 20)).map(m => (
              <button key={`swap-${m.corp.sym}`}
                onClick={() => dispatch({ type: 'SWAP_PRESIDENT', playerId: myPlayerId, corpSym: m.corp.sym })}
                className="text-xs bg-amber-800 text-amber-200 px-3 py-2 rounded-lg min-h-[36px]">
                <CorpBadge sym={m.corp.sym} color={m.corp.color} textColor={m.corp.textColor} /> Take Presidency
              </button>
            ))}

            {/* Buy private */}
            {(game.companies || []).filter(c => !c.ownerId && !c.closed).map(c => (
              <button key={c.sym} onClick={() => dispatch({ type: 'BUY_PRIVATE', playerId: myPlayerId, companySym: c.sym, price: c.value })}
                disabled={me.cash < c.value}
                className="text-xs bg-broker-green disabled:opacity-30 text-white px-3 py-2 rounded-lg min-h-[36px]">
                Buy {c.sym} {fmt(c.value)}
              </button>
            ))}

            {/* Exchange private for share */}
            {(game.companies || []).filter(c => c.exchangeForShare && !c.closed && c.ownerId === myPlayerId).map(company => (
              <div key={`ex-${company.sym}`}>
                <div className="text-xs text-broker-text-muted mb-1">Exchange {company.sym}</div>
                <div className="flex gap-1 flex-wrap">
                  {company.exchangeForShare.fromCorps.map(sym => {
                    const c = corps.find(x => x.sym === sym)
                    if (!c) return null
                    const pool = company.exchangeForShare.source === 'ipo' ? c.ipo : c.market
                    const hasCert = pool && pool.some(s => !s.isPresident && s.percent === company.exchangeForShare.percent)
                    return (
                      <button key={sym} disabled={!hasCert}
                        onClick={() => dispatch({ type: 'EXCHANGE_PRIVATE', playerId: myPlayerId, companySym: company.sym, corpSym: sym })}
                        className="text-xs bg-purple-900/40 disabled:opacity-30 text-purple-300 px-2 py-1.5 rounded min-h-[36px]">
                        <CorpBadge sym={c.sym} color={c.color} textColor={c.textColor} />
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}

            {/* Entity actions (1871 UB) */}
            {(game.companies || []).filter(c => c.entityShares && !c.closed && c.ownerId === myPlayerId).map(entity => (
              <div key={entity.sym}>
                <div className="text-xs text-amber-400 font-bold mb-1">{entity.sym} · {fmt(entity.entityCash)}</div>
                <div className="text-[10px] text-broker-text-muted mb-1">
                  {entity.entityShares.map(s => `${s.percent}% ${s.corpSym}`).join(', ') || 'No shares'}
                </div>
                <div className="flex gap-1 flex-wrap">
                  {corps.filter(c => c.ipoed && c.ipo.some(s => !s.isPresident)).map(c => {
                    const p = game.stockMarket.corpPositions[c.sym]
                    const price = p ? (game.stockMarket.grid[p.row]?.[p.col] || 0) : 0
                    const numPrice = typeof price === 'string' ? parseInt(price) : price
                    return (
                      <button key={c.sym} onClick={() => dispatch({
                        type: 'ENTITY_BUY_SHARE', entitySym: entity.sym, corpSym: c.sym,
                        source: 'ipo', ownerPlayerId: myPlayerId, percent: 10
                      })}
                        disabled={entity.entityCash + me.cash < numPrice}
                        className="text-xs bg-amber-900/40 disabled:opacity-30 text-amber-300 px-2 py-1.5 rounded min-h-[36px]">
                        <CorpBadge sym={c.sym} color={c.color} textColor={c.textColor} /> {fmt(numPrice)}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}

            {/* Short sell */}
            {game.title.shorts && (
              <div>
                <div className="text-xs text-broker-text-muted mb-1">Short Sell</div>
                <div className="flex gap-1 flex-wrap">
                  {corps.filter(c => c.floated).map(c => (
                    <button key={c.sym} onClick={() => dispatch({ type: 'SHORT_SELL', playerId: myPlayerId, corpSym: c.sym, percent: shareSize })}
                      className="text-xs bg-red-900/40 hover:bg-red-900 text-red-300 px-2 py-1.5 rounded min-h-[36px]">
                      <CorpBadge sym={c.sym} color={c.color} textColor={c.textColor} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Player loans */}
            {game.title.loans?.type === '1880_player' && (
              <div className="flex gap-2">
                <button onClick={() => dispatch({ type: 'TAKE_PLAYER_LOAN', playerId: myPlayerId, amount: game.title.loans?.amount || 100 })}
                  className="text-xs bg-red-800 text-white px-3 py-2 rounded-lg flex-1 min-h-[36px]">Borrow</button>
                {(me.debt || 0) > 0 && (
                  <button onClick={() => dispatch({ type: 'REPAY_PLAYER_LOAN', playerId: myPlayerId, amount: me.debt })}
                    className="text-xs bg-broker-green text-white px-3 py-2 rounded-lg flex-1 min-h-[36px]">Repay</button>
                )}
              </div>
            )}

            {/* Concessions */}
            {(() => {
              const concessions = (game.companies || [])
                .filter(c => c.ownerId === myPlayerId && c.ownerType === 'player' && !c.closed && c.sym.startsWith('C'))
                .map(c => c.sym)
              return concessions.length > 0 ? (
                <div className="flex gap-1 flex-wrap">
                  {concessions.map(sym => (
                    <button key={sym} onClick={() => dispatch({ type: 'CONVERT_CONCESSION', playerId: myPlayerId, companySym: sym })}
                      className="text-xs bg-broker-green text-white px-3 py-2 rounded-lg min-h-[36px]">{sym}</button>
                  ))}
                </div>
              ) : null
            })()}

            {/* Strategy cards */}
            {game.title.strategyCards && (game.strategyCards || []).some(c => !c.taken) && (
              <div className="flex gap-1 flex-wrap">
                {(game.strategyCards || []).filter(c => !c.taken).map(card => (
                  <button key={card.id} onClick={() => dispatch({ type: 'GIVE_CARD', playerId: myPlayerId, card })}
                    className="text-xs bg-blue-800 text-white px-2 py-1.5 rounded min-h-[36px]">{card.name}</button>
                ))}
              </div>
            )}

            {/* Settle all shorts (1817, 18USA — game end) */}
            {game.title.shorts && game.players.some(p => p.shares.some(s => s.isShort)) && (
              <button onClick={() => dispatch({ type: 'SETTLE_SHORTS' })}
                className="text-xs bg-red-800 text-white px-3 py-2 rounded-lg min-h-[36px]">Settle All Shorts</button>
            )}
          </div>
        )}
      </div>

      <KeyboardHints mode="sr" />
    </div>
  )
}
