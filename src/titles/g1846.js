import { defaults } from './defaults.js'

export const g1846 = {
  ...defaults,

  rulesComplete: true, tested: 'replay', missing: '', tier: 2, family: 'incremental', titleId: 'g1846',
  unsoldShareDividends: 'ipo', // Treasury shares pay corp, market shares pay nothing
  issueRedeemRule: '1846', // Issue at price-1, redeem at price+1, no stock movement
  gameInfo: '• Incremental capitalization, 20% float (president share only) • Secret draft replaces auction: privates, minors, and pass cards • 7 majors + 2 minors (MS, BIG4), half pay dividends allowed • 1D single-row market, sell moves left (blocked by president) • Corp can issue shares to raise emergency train funds • 4 phases (I/II/III/IV) with train variants (3/5, 4/6, 7/8) • Cert limit varies by player AND corp count • Bank varies by player count ($7,000-$9,000), ends on bank break or bankruptcy • Best at 3-5 players, sweet spot 4p',
  specialties: 'Secret draft • Issue/redeem shares • Minors (MS, BIG4) • Train variants 3/5 4/6 7/8',
  implemented: 'Shares • Half pay • Auto stock movement (1D) • Issue/redeem shares • Cert limits • Privates • Minors (MS/BIG4) • Minor dividends • Minor acquisition • IC subsidy • MAIL never closes • Train obsolescence • Corp removal • Operating order',
  title: '1846',
  subtitle: 'The Race for the Midwest',
  designer: 'Thomas Lehmann',
  location: 'Midwest, USA',
  minPlayers: 2,
  maxPlayers: 5,

  bankCash: { 2: 7000, 3: 6500, 4: 7500, 5: 9000 },
  startingCash: { 2: 600, 3: 400, 4: 400, 5: 400 },
  // Nested cert limit: { playerCount: { corpCount: limit } }
  certLimit: {
    2: { 5: 19, 4: 16 },
    3: { 5: 14, 4: 11 },
    4: { 6: 12, 5: 10, 4: 8 },
    5: { 7: 11, 6: 10, 5: 8, 4: 6 },
  },
  currencyFormat: '$',

  capitalization: 'incremental',
  floatPercent: 20,
  sellBuyOrder: 'sell_buy',
  emergencyBuy: 'president_pays',  // President contributes cash; may issue shares first
  operatingOrder: '1846',          // First OR: reverse (lowest price first). Minors before majors.
  halfPay: true,
  sellMovement: 'left_block_pres',
  dividendMovement: '1846',        // <half→left1; >=1x→right1; >=2x→right2; >=3x→right3 (if price>=165)
  poolShareDrop: 'down_block',
  sellAfter: 'p_any_operate',
  mustSellInBlocks: true,
  privateSaleMin: 0, privateSaleMax: 1.0, // CompanyPriceUpToFace — can sell for $0 to face value
  ebuyFromOthers: 'never',
  ebuyDepotCheapest: false,
  ebuyMustIssueBefore: true,

  gameEndCheck: {
    bankrupt: 'immediate',
    bank: 'full_or',
    allClosed: 'immediate',
  },

  // Single-row market
  market: [
    ['0c','10','20','30','40p','50p','60p','70p','80p','90p','100p','112p','124p','137p','150p','165','180','195','212','230','250','270','295','320','345','375','405','440','475','510','550'],
  ],

  phases: [
    { name: 'I', trainLimit: 4, tiles: ['yellow'], operatingRounds: 2 },
    { name: 'II', on: '4', trainLimit: 4, tiles: ['yellow','green'], operatingRounds: 2 },
    { name: 'III', on: '5', trainLimit: 3, tiles: ['yellow','green','brown'], operatingRounds: 2 },
    { name: 'IV', on: '6', trainLimit: 2, tiles: ['yellow','green','brown','gray'], operatingRounds: 2 },
  ],

  trains: [
    { name: '2', distance: 2, price: 80, rustsOn: '6', num: { 2: 7, 3: 7, 4: 8, 5: 9 }, obsoleteOn: '5' },
    { name: '4', distance: 4, price: 180, num: { 2: 5, 3: 4, 4: 5, 5: 6 }, obsoleteOn: '6', variants: [{ name: '3/5', price: 160 }] },
    { name: '5', distance: 5, price: 500, num: { 2: 3, 3: 3, 4: 4, 5: 5 }, variants: [{ name: '4/6', price: 450 }], events: ['close_companies'] },
    { name: '6', distance: 6, price: 800, num: 9, variants: [{ name: '7/8', price: 900 }], events: ['remove_bonuses','remove_reservations'] },
  ],

  terrainCosts: [40, 60],

  corporations: [
    { sym: 'PRR', name: 'Pennsylvania Railroad', tokens: [0,80,80,80,80], color: '#FF0000', coordinates: 'F20', floatPercent: 20 },
    { sym: 'NYC', name: 'New York Central Railroad', tokens: [0,80,80,80], color: '#110a0c', coordinates: 'D20', floatPercent: 20 },
    { sym: 'B&O', name: 'Baltimore & Ohio Railroad', tokens: [0,80,80,80], color: '#025aaa', coordinates: 'G19', floatPercent: 20 },
    { sym: 'C&O', name: 'Chesapeake & Ohio Railroad', tokens: [0,80,80,80], color: '#ADD8E6', textColor: '#000', coordinates: 'I15', floatPercent: 20 },
    { sym: 'ERIE', name: 'Erie Railroad', tokens: [0,80,80,80], color: '#FFF500', textColor: '#000', coordinates: 'E21', floatPercent: 20 },
    { sym: 'GT', name: 'Grand Trunk Railway', tokens: [0,80,80], color: '#f58121', coordinates: 'B16', floatPercent: 20 },
    { sym: 'IC', name: 'Illinois Central Railroad', tokens: [0,80,80,80], color: '#32763f', coordinates: 'K3', floatPercent: 20,
      floatSubsidy: 'par',
      desc: 'Receives initial subsidy of 1x par value on float.' },
    // Minors
    { sym: 'MS', name: 'Michigan Southern', tokens: [0], color: '#ffc0cb', textColor: '#000', coordinates: 'C15', type: 'minor', floatPercent: 100 },
    { sym: 'BIG4', name: 'Big 4', tokens: [0], color: '#00ffff', textColor: '#000', coordinates: 'G9', type: 'minor', floatPercent: 100 },
  ],

  removeCorps: {
    3: { from: ['C&O', 'ERIE', 'PRR'], count: 2 },
    4: { from: ['C&O', 'ERIE', 'PRR'], count: 1 },
  },
  setupNotes: {
    3: 'Remove 2 corps from C&O/ERIE/PRR (random or manual). Draft 3 groups of 4 cards.',
    2: 'Use 2-player variant. Different draft distribution.',
  },
  pregame: [{ id: 'draft', label: 'Secret Draft', type: 'draft' }],
  draftStyle: 'secret',       // secret pick from visible pool, reveal at end
  draftPassCards: 'per_player', // add 1 pass card per player (0 in 2p)

  variants: {
    '2p': {
      label: '2-Player Variant',
      desc: 'Different draft (2p distribution), max 70% ownership, final train triggers one more full OR set. Reduced train counts.',
      autoForPlayers: [2],
      maxOwnership: 70,
      gameEndCheck: {
        bankrupt: 'immediate',
        bank: 'full_or',
        allClosed: 'immediate',
        finalTrain: 'one_more_full_or_set',
      },
      trains: [
        { name: '2', distance: 2, price: 80, rustsOn: '6', num: 7 },
        { name: '4', distance: 4, price: 180, num: 5, variants: [{ name: '3/5', price: 160 }] },
        { name: '5', distance: 5, price: 500, num: 3, variants: [{ name: '4/6', price: 450 }], events: ['close_companies'] },
        { name: '6', distance: 6, price: 800, num: 4, variants: [{ name: '7/8', price: 900 }], events: ['remove_bonuses','remove_reservations'] },
      ],
    },
  },

  companies: [
    { sym: 'MS', name: 'Michigan Southern', value: 60, revenue: 0, controlsMinor: 'MS',
      desc: 'Starts with $60, a 2-train, and a token in Detroit (C15). Operates first. Splits dividends with owner.' },
    { sym: 'BIG4', name: 'Big 4', value: 40, revenue: 0, controlsMinor: 'BIG4',
      desc: 'Starts with $40, a 2-train, and a token in Indianapolis (G9). Operates after MS. Splits dividends with owner.' },
    { sym: 'C&WI', name: 'Chicago and Western Indiana', value: 60, revenue: 10,
      desc: 'Reserves a token slot in Chicago (D6). Owning corp may place an extra token there for free.' },
    { sym: 'MAIL', name: 'Mail Contract', value: 80, revenue: 0, neverCloses: true,
      desc: 'Adds $10 bonus for each city visited by a single train of the owning corp. Never closes once purchased by a corp.' },
    { sym: 'TBC', name: 'Tunnel Blasting Company', value: 60, revenue: 20,
      desc: 'Reduces mountain tile cost by $20 for owning corp.' },
    { sym: 'MPC', name: 'Meat Packing Company', value: 60, revenue: 15,
      desc: 'Adds $30 bonus to St. Louis (I1) or Chicago (D6) for owning corp.' },
    { sym: 'SC', name: 'Steamboat Company', value: 40, revenue: 10,
      desc: 'Adds port bonus ($40 to Wheeling/Holland, $20 to Chicago Conn./Toledo/St. Louis). Reassignable each OR.' },
    { sym: 'LSL', name: 'Lake Shore Line', value: 40, revenue: 15,
      desc: 'Owning corp may make an extra free green tile upgrade of Cleveland (E17) or Toledo (D14).' },
    { sym: 'MC', name: 'Michigan Central', value: 40, revenue: 15,
      desc: 'Owning corp may lay up to two extra free yellow tiles in B10 and B12.' },
    { sym: 'O&I', name: 'Ohio & Indiana', value: 40, revenue: 15,
      desc: 'Owning corp may lay up to two extra free yellow tiles in F14 and F16.' },
    { sym: 'BT', name: 'Boomtown', value: 40, revenue: 10,
      desc: 'Adds $20 bonus to Cincinnati (H12) for owning corp.' },
    { sym: 'LM', name: 'Little Miami', value: 40, revenue: 15,
      desc: 'Owning corp may lay/upgrade extra free tiles to connect Cincinnati (H12) to Dayton (G13).' },
  ],
}
