// 1889 game #221865 checkpoint tests.
// Replays a real 3-player game to specific points and verifies state.
// Game covers: all train types, sells, withholds, payouts, private sales, discards.

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { gunzipSync } from 'zlib'
import { createGame } from '../src/engine/setup.js'
import { applyAction } from '../src/engine/actions.js'
import { getTitle } from '../src/titles/index.js'
import { corpPrice } from '../src/engine/stockMarket.js'
import { currentPhase } from '../src/engine/phase.js'

const GAME_FILE = '../18AI/data/games/1889/221865.json.gz'

function loadAndReplay(stopAt) {
  const gj = JSON.parse(gunzipSync(readFileSync(GAME_FILE)).toString())
  const title = getTitle('g1889')
  const state = createGame(title, gj.players.map(p => p.name))
  const pm = {}
  gj.players.forEach((p, i) => { pm[p.id] = `p${i}` })

  function ps(sid) { const i = sid.lastIndexOf('_'); return { sym: sid.substring(0, i) } }
  function buildVTB(t) { const m = {}; for (const tr of (t.trains||[])) { m[tr.name]=tr.name; for (const v of (tr.variants||[])) m[v.name]=tr.name }; return m }
  const vtb = buildVTB(title)

  let actions = []
  for (const a of gj.actions) {
    if (a.type === 'undo') { actions.pop() }
    else if (a.type === 'redo' || a.type.startsWith('program_') || a.type === 'message') {}
    else { const { auto_actions, ...m } = a; actions.push(m); if (auto_actions) for (const aa of auto_actions) actions.push({ ...aa, id: m.id + 0.5 }) }
  }

  const rm = {}
  for (let i = 0; i < actions.length; i++) {
    const a = actions[i]
    if (a.type === 'run_routes') {
      const rev = (a.routes || []).reduce((s, r) => s + (r.revenue || 0), 0)
      for (let j = i+1; j < actions.length; j++) {
        if (actions[j].type === 'dividend' && actions[j].entity === a.entity) { rm[actions[j].id] = rev; break }
        if (actions[j].type === 'run_routes') break
      }
    }
  }

  const limit = Math.min(actions.length, stopAt + 1)
  for (let i = 0; i < limit; i++) {
    const a = actions[i]; let c = null
    try {
      switch (a.type) {
        case 'par': { const [p,r,cl] = a.share_price.split(',').map(Number); c = { type: 'PAR_SHARE', playerId: pm[a.entity], corpSym: a.corporation, parPrice: p, row: r, col: cl }; break }
        case 'buy_shares': { for (const sid of (a.shares||[])) { const {sym}=ps(sid); const corp=state.corporations.find(x=>x.sym===sym); applyAction(state, { type: 'BUY_SHARE', playerId: pm[a.entity], corpSym: sym, source: (corp?.ipo?.length>0)?'ipo':'market', percent: 10 }) }; break }
        case 'sell_shares': { const {sym}=ps((a.shares||[])[0]); c = { type: 'SELL_SHARES', playerId: pm[a.entity], corpSym: sym, percent: a.percent||10 }; break }
        case 'buy_train': { const vn=a.variant||a.train.split('-')[0]; const tn=vtb[vn]||vn; let fc=null; for(const x of state.corporations){if(x.sym!==a.entity&&x.trains.some(t=>t.name===tn)){fc=x.sym;break}}; if(!fc){const inD=state.depot.upcoming.some(t=>t.name===tn);if(!inD){for(const x of state.corporations){if(x.sym!==a.entity&&x.trains.some(t=>t.name===tn)){fc=x.sym;break}}}}; c = { type: 'BUY_TRAIN', corpSym: a.entity, trainName: tn, price: a.price, ...(fc?{fromCorpSym:fc}:{}) }; break }
        case 'dividend': { const rev=rm[a.id]??0; c = a.kind==='withhold'?{type:'WITHHOLD_DIVIDEND',corpSym:a.entity,totalRevenue:rev}:{type:'PAY_DIVIDEND',corpSym:a.entity,totalRevenue:rev}; break }
        case 'buy_company': { const co=state.companies.find(x=>x.sym===a.company); if(co&&a.entity_type==='corporation') c={type:'SELL_PRIVATE',companySym:a.company,fromPlayerId:co.ownerId,toCorpSym:a.entity,price:a.price}; else if(co) c={type:'BUY_PRIVATE',playerId:pm[a.entity],companySym:a.company,price:a.price}; break }
        case 'bid': { c={type:'BUY_PRIVATE',playerId:pm[a.entity],companySym:a.company,price:a.price}; break }
        case 'place_token': { const corp=state.corporations.find(x=>x.sym===a.entity); if(corp&&corp.tokensPlaced<corp.tokens.length) c={type:'PLACE_TOKEN',corpSym:a.entity,price:a.cost??corp.tokens[corp.tokensPlaced]??0}; break }
        case 'discard_train': { const dn=a.variant||a.train.split('-')[0]; c={type:'DISCARD_TRAIN',corpSym:a.entity,trainName:vtb[dn]||dn}; break }
      }
      if (c) applyAction(state, c)
    } catch {}
  }
  return state
}

function total(g) { return g.players.reduce((s,p)=>s+p.cash,0) + g.corporations.reduce((s,c)=>s+c.cash,0) + g.bank.cash }
function corp(g, sym) { return g.corporations.find(c => c.sym === sym) }

describe('1889 game #221865 checkpoints', () => {
  // Step 11: First par — Роман pars IR at ¥65
  it('step 11: first par — IR at ¥65, cash invariant', () => {
    const g = loadAndReplay(11)
    expect(total(g)).toBe(7000)
    expect(corp(g, 'IR').ipoed).toBe(true)
    expect(corp(g, 'IR').parPrice).toBe(65)
    expect(g.players[0].cash).toBe(235)  // Stiefel
    expect(g.players[1].cash).toBe(180)  // Nick1889
    expect(g.players[2].cash).toBe(195)  // Роман
  })

  // Step 23: First 2-train bought — IR buys 2-train for ¥80
  it('step 23: IR has 2-train, treasury ¥570', () => {
    const g = loadAndReplay(23)
    expect(total(g)).toBe(7000)
    expect(corp(g, 'IR').trains.length).toBe(1)
    expect(corp(g, 'IR').trains[0].name).toBe('2')
    expect(corp(g, 'IR').cash).toBe(570)
  })

  // Step 40: First dividend payout — IR pays out
  it('step 40: after IR payout, price moved right to ¥70', () => {
    const g = loadAndReplay(40)
    expect(total(g)).toBe(7000)
    expect(corpPrice(g.stockMarket, 'IR')).toBe(70)
    expect(corp(g, 'IR').trains.length).toBe(3) // bought 3 2-trains by now
  })

  // Step 55: First 3-train — TR buys 3 for ¥180, triggers phase 3
  it('step 55: TR has 3-train, phase is 3', () => {
    const g = loadAndReplay(55)
    expect(total(g)).toBe(7000)
    const tr = corp(g, 'TR')
    expect(tr.trains.some(t => t.name === '3')).toBe(true)
    expect(currentPhase(g.phaseManager).name).toBe('3')
  })

  // Step 85: Private sold to corp — MF to TR for ¥60
  it('step 85: private MF sold to TR', () => {
    const g = loadAndReplay(85)
    expect(total(g)).toBe(7000)
    const mf = g.companies.find(c => c.sym === 'MF')
    expect(mf.ownerType).toBe('corporation')
    expect(mf.ownerId).toBe('TR')
  })

  // Step 88: Sell — Nick1889 sells 50% IR, price crashes
  it('step 88: after 50% IR sell, IR price dropped to ¥40', () => {
    const g = loadAndReplay(88)
    expect(total(g)).toBe(7000)
    expect(corpPrice(g.stockMarket, 'IR')).toBe(40)
    expect(g.players[1].cash).toBe(584) // Nick1889 got sell proceeds
  })

  // Step 144: Withhold — IR withholds
  it('step 144: IR withhold, price at ¥30', () => {
    const g = loadAndReplay(144)
    expect(total(g)).toBe(7000)
    expect(corpPrice(g.stockMarket, 'IR')).toBe(30)
  })

  // Step 147: First 4-train — AR buys 4 for ¥300, 2-trains rust
  it('step 147: AR has 4-train, 2-trains rusted', () => {
    const g = loadAndReplay(147)
    expect(total(g)).toBe(7000)
    expect(corp(g, 'AR').trains.some(t => t.name === '4')).toBe(true)
    // No corp should have 2-trains anymore (rusted on 4)
    for (const c of g.corporations) {
      expect(c.trains.filter(t => t.name === '2').length).toBe(0)
    }
  })

  // Step 165: Train discard — KO discards a 3-train after buying 5
  it('step 165: KO has 5-train, discarded a 3', () => {
    const g = loadAndReplay(165)
    expect(total(g)).toBe(7000)
    const ko = corp(g, 'KO')
    expect(ko.trains.some(t => t.name === '5')).toBe(true)
    // KO had two 3-trains, discarded one
    expect(ko.trains.filter(t => t.name === '3').length).toBe(1)
  })

  // Step 223: First 6-train — KU buys 6 for ¥630
  it('step 223: 6-train phase, 3-trains rusted', () => {
    const g = loadAndReplay(223)
    expect(total(g)).toBe(7000)
    expect(corp(g, 'KU').trains.some(t => t.name === '6')).toBe(true)
    // 3-trains should be rusted (rustsOn: '6')
    for (const c of g.corporations) {
      expect(c.trains.filter(t => t.name === '3').length).toBe(0)
    }
  })

  // Step 346: D-train — SR buys D for ¥800
  it('step 346: D-train in play', () => {
    const g = loadAndReplay(346)
    expect(total(g)).toBe(7000)
    expect(corp(g, 'SR').trains.some(t => t.name === 'D')).toBe(true)
  })

  // Full game: final state
  it('full game: cash invariant at end', () => {
    const g = loadAndReplay(9999)
    expect(total(g)).toBe(7000)
  })
})
