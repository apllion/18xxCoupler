import { defaults } from './defaults.js'

export const g18mag = {
  ...defaults,

  rulesComplete: true, tested: 'scenario', missing: '', tier: 1, family: 'exotic', titleId: 'g18mag',
  gameInfo: '• 13 minors with 50/50 dividend split, 7 majors that only place tokens and pay dividends • Majors receive money from minors via rail car services (3 types) • All 4 train types available from start, trains never rust • Half of train price goes to train company (LdStEG/MÁVAG), half to bank • Random starting share prices (60-80), players start with $0 and draft for free • Tiered dividend movement (0→left, 10-20→stay, 30-50→right1, up to >200→right4) • "No train sold" tokens advance phase after 3 tokens on a stack • Game ends at gray phase: finish OR + final SR + 3 ORs • 1-6 players, Hungary setting, solo variant with virtual opponent István',
  specialties: 'Minors fund majors • Rail car companies • No rusting • Free starting draft • Solo variant',
  implemented: 'Shares • Minor 50/50 dividends • Tiered dividend movement • Sell/buy order • Director exchange • Operating order • Train price split (LdStEG/MÁVAG) • Rail car payments • No-train-sold tracking',
  title: '18Mag',
  subtitle: 'Magyarország',
  designer: 'Leonhard Orgler',
  location: 'Hungary',
  minPlayers: 2,
  maxPlayers: 6,

  bankCash: 99999, // unlimited
  // Players start with 0 — they receive minors + shares for free in draft.
  // Set to 1 to satisfy engine invariants; umpire adjusts.
  startingCash: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 },
  certLimit: { 1: 8, 2: 10, 3: 18, 4: 14, 5: 11, 6: 9 },
  currencyFormat: 'Ft',

  capitalization: 'full',
  floatPercent: 20, // director share = 20%, company active immediately
  sellBuyOrder: 'sell_buy',
  sellMovement: 'down_per_sale', // left 1 per sale event
  maxOwnership: 60,
  operatingOrder: 'minors_first', // minors ascending by number, then majors descending by price

  // Majors don't run trains — they only place tokens and pay dividends
  // Dividend movement: tiered by total amount paid out
  dividendMovement: '18mag',

  // 1D single-row market
  market: [
    ['55','60p','65p','70p','75p','80p','85','90','95','100','110','120','130','140','152','164','178','192','208','224','242','260','280','300','320','340','360','380','400'],
  ],

  phases: [
    { name: 'Yellow', trainLimit: 2, tiles: ['yellow'], operatingRounds: 1 },
    { name: 'Green', on: '3', trainLimit: 2, tiles: ['yellow', 'green'], operatingRounds: 2 },
    { name: 'Brown', on: '4', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 2 },
    { name: 'Gray', on: '6', trainLimit: 2, tiles: ['yellow', 'green', 'brown', 'gray'], operatingRounds: 3 },
  ],

  // Train price split: half to bank, half to train company
  trainPriceRecipients: { '2': 'LdStEG', '3': 'MÁVAG', '4': 'LdStEG', '6': 'MÁVAG' },

  // Rail car costs: minor pays major for rail car bonus per OR
  // phase yellow/green: 10/20/30 for 1st/2nd/3rd car; brown/gray: 20/30/40
  railCarCosts: {
    yellowGreen: [10, 20, 30],
    brownGray: [20, 30, 40],
    companies: ['RÁBA', 'G&C', 'SNW'],
  },

  // All train types available from beginning. Trains never rust.
  trains: [
    { name: '2', distance: 2, price: 80, num: 99 },   // 40 to bank + 40 to LdStEG
    { name: '3', distance: 3, price: 120, num: 99 },   // 60 to bank + 60 to MÁVAG
    { name: '4', distance: 4, price: 200, num: 99 },   // 100 to bank + 100 to LdStEG
    { name: '6', distance: 6, price: 320, num: 99 },   // 160 to bank + 160 to MÁVAG
  ],

  terrainCosts: [10], // 10 per mountain/river symbol
  terrainCostRecipient: 'SIK',    // terrain costs go to SIK (green building company), not bank
  tokenCostRecipient: 'SzKÉV',    // half of token cost goes to SzKÉV (yellow building company)

  gameEndCheck: {
    finalPhase: 'one_more_full_or_set', // gray phase → finish OR + SR + 3 ORs
  },

  corporations: [
    // 3 Rail Car Companies (majors with special roles)
    { sym: 'RÁBA', name: 'Magyar Waggon-és Gépgyár Rt.', tokens: [40, 80], color: '#d81e3e', coordinates: 'G12',
      desc: 'Red rail car: off-board bonus. Minors pay 10/20/30 (brown: 20/30/40) for bonuses.' },
    { sym: 'G&C', name: 'Ganz & Cie', tokens: [40, 80], color: '#87CEEB', textColor: '#000', coordinates: 'B12',
      desc: 'Blue rail car: converts one train to plus-train. Minors pay 10/20/30 (brown: 20/30/40).' },
    { sym: 'SNW', name: 'Schlick-Nicholson Gép-, Waggon és Hajógyár Rt.', tokens: [40, 80], color: '#808080', coordinates: 'B12',
      desc: 'Gray rail car: mine access for one train. Minors pay 10/20/30 (brown: 20/30/40).' },
    // 2 Building Companies
    { sym: 'SzKÉV', name: 'Széchy Károly Építőipari Vállalat', tokens: [40, 80], color: '#FFD700', textColor: '#000', coordinates: 'B12',
      desc: 'Yellow building company. Half of station marker cost paid to SzKÉV.' },
    { sym: 'SIK', name: 'Gróf Széchenyi István Konzorcium', tokens: [40, 80], color: '#32CD32', textColor: '#000', coordinates: 'B12',
      desc: 'Green building company. Terrain costs (10/symbol) paid to SIK.' },
    // 2 Train Companies
    { sym: 'LdStEG', name: 'Lokomotivfabrik der Staatseisenbahn-Gesellschaft', tokens: [40, 80], color: '#f48221', coordinates: 'B12',
      desc: 'Orange train company. Receives half of 2-train and 4-train purchase price.' },
    { sym: 'MÁVAG', name: 'Magyar Királyi Államvasutak Gépgyára', tokens: [40, 80], color: '#800080', coordinates: 'B12',
      desc: 'Purple train company. Receives half of 3-train and 6-train purchase price.' },
  ],

  // 13 Minor companies — numbered 1-13
  // Each starts with 50f treasury, 2-train, 3 station tokens, train limit 2
  // Dividend: always 50/50 split (owner + treasury)
  // Operate in numerical order (lowest first)
  companies: [
    { sym: 'MÉV', name: 'Magyar Északi Vasút', value: 50, revenue: 0, number: 1,
      desc: 'Minor #1. Home: Pest. No terrain tokens.' },
    { sym: 'MKV', name: 'Magyar Keleti Vasút', value: 50, revenue: 0, number: 2,
      desc: 'Minor #2. Home: Szatmár-Németi. No terrain tokens.' },
    { sym: 'MNyV', name: 'Magyar Nyugoti Vasút', value: 50, revenue: 0, number: 3,
      desc: 'Minor #3. Home: Székesfehérvár. No terrain tokens.' },
    { sym: 'TVV', name: 'Tiszavidéki Vasút', value: 50, revenue: 0, number: 4,
      desc: 'Minor #4. Home: Szeged. No terrain tokens.' },
    { sym: 'EEV', name: 'Első Erdélyi Vasút', value: 50, revenue: 0, number: 5, terrainTokens: 3,
      desc: 'Minor #5. Home: Brasó. 3 terrain tokens.' },
    { sym: 'KOV', name: 'Kassa-Oderbergi Vasút', value: 50, revenue: 0, number: 6, terrainTokens: 1,
      desc: 'Minor #6. Home: Kassa. 1 terrain token.' },
    { sym: 'MPV', name: 'Mohács-Pécsi Vasút', value: 50, revenue: 0, number: 7, terrainTokens: 1,
      desc: 'Minor #7. Home: Mohács. 1 terrain token.' },
    { sym: 'HŽ', name: 'Hrvatske Željeznice', value: 50, revenue: 0, number: 8,
      desc: 'Minor #8. Home: Zágráb. No terrain tokens.' },
    { sym: 'SzÚV', name: 'Szabadka-Újvidék Vasút', value: 50, revenue: 0, number: 9,
      desc: 'Minor #9. Home: Petrovaradin. No terrain tokens.' },
    { sym: 'ATV', name: 'Arad-Temesvári Vasúttársaság', value: 50, revenue: 0, number: 10,
      desc: 'Minor #10. Home: Temesvár. No terrain tokens.' },
    { sym: 'GySEV', name: 'Győr-Sopron-Ebenfurti Vasút', value: 50, revenue: 0, number: 11,
      desc: 'Minor #11. Home: Sopron. No terrain tokens.' },
    { sym: 'SSV', name: 'Segesvár-Szentágotai Vasút', value: 50, revenue: 0, number: 12, terrainTokens: 2,
      desc: 'Minor #12. Home: Nagyszeben. 2 terrain tokens.' },
    { sym: 'DV', name: 'Déli Vasút', value: 50, revenue: 0, number: 13, terrainTokens: 1,
      desc: 'Minor #13. Home: Fiume. 1 terrain token.' },
  ],

  pregame: [{ id: 'draft', label: 'Starting Package', type: 'draft' }],

  // Starting package varies by player count
  setupNotes: {
    2: '2-player: 7 minors (#1-4,6,7,11) + 1 share of each of 4 majors. Each picks up to 3 minors + 1 share. Solo: name player 2 "István".',
    3: '13 minors + 1 share of each major (20 items). Limit: 4 minors, 3 shares per player. Snake draft.',
    4: '13 minors + 1 share of each major (20 items). Limit: 3 minors, 2 shares per player. Snake draft.',
    5: '13 minors + 2 shares of each major (27 items). Limit: 2 minors, 2 shares per player. Snake draft.',
    6: '13 minors + 2 shares of each major (27 items). Limit: 2 minors, 2 shares per player. Snake draft.',
  },

  variants: {
    '2p': {
      label: '2-Player Game',
      desc: 'Use 7 minors (#1-4,6,7,11), 4 majors (LdStEG, SIK, SzKÉV, RÁBA). No 6-trains. Brown phase ends game. Different share price movement table. Cert limit 10.',
      autoForPlayers: [2],
      certLimit: { 2: 10 },
    },
    'solo': {
      label: 'Solo Variant (vs István)',
      desc: 'Create game with 2 players: you and "István". Use 2-player rules. Draw István cards and execute his moves via umpire. Cert limit 10.',
      certLimit: { 2: 10 },
      advice: 'Create 2 players: your name + "István". Use 2p rules (7 minors, 4 majors). Draw István cards each SR — execute his actions via umpire. Each OR: lay track/buy trains for your minors, then place tokens/pay dividends for majors. István gets priority deal.',
    },
  },
}
