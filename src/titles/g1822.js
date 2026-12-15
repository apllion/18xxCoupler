import { defaults } from './defaults.js'

export const g1822 = {
  ...defaults,
  rulesComplete: false, tested: 'scenario', missing: 'P16 tax haven', tier: 1, family: '1822', titleId: 'g1822',
  gameInfo: '• 30 minors + 10 majors, majors acquire minors during ORs • Bid box auction for concessions, privates, and minor companies • L/2 train variants (minor gets L-train, major upgrades to 2-train) • Tax haven private holds shares off-books, outside cert limit • Incremental cap switches to full at phase 6, 20% float for majors • 2D grid market (15x21), half pay allowed, most-cash SR order • 7 phases (1-7), 7/E train variant, 21 privates with unique abilities • £12,000 bank, 2-7 players, complex heavy-weight game (5-8 hours)',
  specialties: 'Concessions • Minors → majors • Bidbox auction • L-trains',
  implemented: 'Shares • Dividends • Player loans • Concessions • Minor acquisition mergers • Half pay',
  title: '1822', subtitle: 'The Railways of Great Britain', designer: 'Simon Cutforth',
  location: 'Great Britain', minPlayers: 2, maxPlayers: 7,
  bankCash: 12000, startingCash: { 2: 900, 3: 700, 4: 525, 5: 420, 6: 350, 7: 300 },
  certLimit: { 2: 33, 3: 26, 4: 20, 5: 16, 6: 13, 7: 11 },
  currencyFormat: '£', capitalization: 'incremental', floatPercent: 20, sellBuyOrder: 'sell_buy', mustSellInBlocks: false, nextSRPlayerOrder: 'most_cash', halfPay: true,
  emergencyBuy: 'loans',           // Player loan for shortfall (150% of amount)
  unsoldShareDividends: 'ipo',     // holder_for_corporation → entity (corp treasury)
  dividendMovement: '1822',        // rev>0 right1; >=price right1; >=2x right2 (majors only)

  // Player loans: emergency train purchase, 150% of shortfall, compounds 50%/SR
  loans: {
    type: '1880_player',
    compoundRate: 50,          // +50% compound interest per SR
    immediateInterest: 50,     // 50% interest added immediately (loan = 150% of shortfall)
    debtBlocksSpending: true,  // Cannot buy shares or place bids while in debt
  },
  market: [
    ['','','','','','','','','','','','','','','','','','550','600','650','700e'],
    ['','','','','','','','','','','','','','330','360','400','450','500','550','600','650'],
    ['','','','','','','','','','200','220','245','270','300','330','360','400','450','500','550','600'],
    ['70','80','90','100','110','120','135','150','165','180','200','220','245','270','300','330','360','400','450','500','550'],
    ['60','70','80','90','100xp','110','120','135','150','165','180','200','220','245','270','300','330','360','400','450','500'],
    ['50','60','70','80','90xp','100','110','120','135','150','165','180','200','220','245','270','300','330'],
    ['45y','50','60','70','80xp','90','100','110','120','135','150','165','180','200','220','245'],
    ['40y','45y','50','60','70xp','80','90','100','110','120','135','150','165','180'],
    ['35y','40y','45y','50','60xp','70','80','90','100','110','120','135'],
    ['30y','35y','40y','45y','50p','60','70','80','90','100'],
    ['25y','30y','35y','40y','45y','50','60','70','80'],
    ['20y','25y','30y','35y','40y','45y','50y','60y'],
    ['15y','20y','25y','30y','35y','40y','45y'],
    ['10y','15y','20y','25y','30y','35y'],
    ['5y','10y','15y','20y','25y'],
  ],
  phases: [
    { name: '1', trainLimit: { minor: 2, major: 4 }, tiles: ['yellow'], operatingRounds: 1 },
    { name: '2', on: ['2','3'], trainLimit: { minor: 2, major: 4 }, tiles: ['yellow'], operatingRounds: 2 },
    { name: '3', on: '3', trainLimit: { minor: 2, major: 4 }, tiles: ['yellow','green'], operatingRounds: 2 },
    { name: '4', on: '4', trainLimit: { minor: 1, major: 3 }, tiles: ['yellow','green'], operatingRounds: 2 },
    { name: '5', on: '5', trainLimit: { minor: 1, major: 2 }, tiles: ['yellow','green','brown'], operatingRounds: 2, events: ['close_concessions'] },
    { name: '6', on: '6', trainLimit: { minor: 1, major: 2 }, tiles: ['yellow','green','brown'], operatingRounds: 2, events: ['full_capitalisation'] },
    { name: '7', on: '7', trainLimit: { minor: 1, major: 2 }, tiles: ['yellow','green','brown','gray'], operatingRounds: 2 },
  ],
  trains: [
    { name: 'L', distance: 1, price: 60, rustsOn: '3', num: 22,
      variants: [{ name: '2', distance: 2, price: 120, rustsOn: '4' }] },
    { name: '3', distance: 3, price: 200, rustsOn: '6', num: 9 },
    { name: '4', distance: 4, price: 300, rustsOn: '7', num: 6 },
    { name: '5', distance: 5, price: 500, num: 3, events: ['close_concessions'] },
    { name: '6', distance: 6, price: 600, num: 3, events: ['full_capitalisation'] },
    { name: '7', distance: 7, price: 750, num: 20, variants: [{ name: 'E', price: 1000 }] },
  ],
  corporations: [
    { sym: 'LNWR', name: 'London and North Western Railway', tokens: [0,100], color: '#000', type: 'major', floatPercent: 10 },
    { sym: 'GWR', name: 'Great Western Railway', tokens: [0,100], color: '#165016', type: 'major', floatPercent: 20 },
    { sym: 'LBSCR', name: 'London, Brighton and South Coast Railway', tokens: [0,100], color: '#cccc00', textColor: '#000', type: 'major', floatPercent: 20 },
    { sym: 'SECR', name: 'South Eastern & Chatham Railway', tokens: [0,100], color: '#ff7f2a', type: 'major', floatPercent: 20 },
    { sym: 'CR', name: 'Caledonian Railway', tokens: [0,100], color: '#5555ff', type: 'major', floatPercent: 20 },
    { sym: 'MR', name: 'Midland Railway', tokens: [0,100], color: '#ff2a2a', type: 'major', floatPercent: 20 },
    { sym: 'LYR', name: 'Lancashire & Yorkshire Railway', tokens: [0,100], color: '#5a2ca0', type: 'major', floatPercent: 20 },
    { sym: 'NBR', name: 'North British Railway', tokens: [0,100], color: '#a05a2c', type: 'major', floatPercent: 20 },
    { sym: 'SWR', name: 'South Wales Railway', tokens: [0,100], color: '#999', type: 'major', floatPercent: 20 },
    { sym: 'NER', name: 'North Eastern Railway', tokens: [0,100], color: '#aade87', textColor: '#000', type: 'major', floatPercent: 20 },
    // 30 minors (numbered 1-30); Minor 14 has a £20 home token cost
    ...Array.from({ length: 30 }, (_, i) => ({
      sym: `${i+1}`, name: `Minor ${i+1}`, tokens: [i === 13 ? 20 : 0], color: '#fff', textColor: '#000', type: 'minor', floatPercent: 100, shares: [100],
    })),
  ],

  pregame: [{ id: 'bidbox', label: 'Bid Box Auction', type: 'bidbox' }],

  companies: [
    { sym: 'C1', name: 'Concession: LNWR', value: 100, revenue: 10, desc: 'Converts to LNWR 10% director certificate.' },
    { sym: 'C2', name: 'Concession: GWR', value: 100, revenue: 10, desc: 'Converts to GWR director certificate.' },
    { sym: 'C3', name: 'Concession: LBSCR', value: 100, revenue: 10, desc: 'Converts to LBSCR director certificate.' },
    { sym: 'C4', name: 'Concession: SECR', value: 100, revenue: 10, desc: 'Converts to SECR director certificate.' },
    { sym: 'C5', name: 'Concession: CR', value: 100, revenue: 10, desc: 'Converts to CR director certificate.' },
    { sym: 'C6', name: 'Concession: MR', value: 100, revenue: 10, desc: 'Converts to MR director certificate.' },
    { sym: 'C7', name: 'Concession: LYR', value: 100, revenue: 10, desc: 'Converts to LYR director certificate.' },
    { sym: 'C8', name: 'Concession: NBR', value: 100, revenue: 10, desc: 'Converts to NBR director certificate.' },
    { sym: 'C9', name: 'Concession: SWR', value: 100, revenue: 10, desc: 'Converts to SWR director certificate.' },
    { sym: 'C10', name: 'Concession: NER', value: 100, revenue: 10, desc: 'Converts to NER director certificate.' },
    { sym: 'P1', name: 'BEC (5-Train)', value: 0, revenue: 5, desc: 'MAJOR, Phase 5. 5-Train. A normal 5-train subject to all normal rules.' },
    { sym: 'P2', name: 'MtonR (Remove Town)', value: 0, revenue: 10, desc: 'MAJOR/MINOR, Phase 2. Remove Small Station. Place a plain yellow track tile on an undeveloped small station hex or upgrade a small station tile to the next colour.' },
    { sym: 'P3', name: 'S&HR (Permanent 2T)', value: 0, revenue: 0, desc: 'MAJOR, Phase 2. Permanent 2-Train. Does not count against train limit or mandatory ownership. Cannot own both 2P and LP.', grantsTrain: { name: '2P', distance: 2, permanent: true } },
    { sym: 'P4', name: 'SDR (Permanent 2T)', value: 0, revenue: 0, desc: 'MAJOR, Phase 2. Permanent 2-Train. Does not count against train limit or mandatory ownership. Cannot own both 2P and LP.', grantsTrain: { name: '2P', distance: 2, permanent: true } },
    { sym: 'P5', name: 'LC&DR (English Channel)', value: 0, revenue: 10, desc: 'MAJOR, Phase 3. English Channel. Place an exchange station token in the English Channel for free.' },
    { sym: 'P6', name: 'L&SR (Mail Contract)', value: 0, revenue: 10, desc: 'MAJOR, Phase 3. Mail Contract. After running trains, receive half the base value of start and end stations from one train.' },
    { sym: 'P7', name: 'S&BR (Mail Contract)', value: 0, revenue: 10, desc: 'MAJOR, Phase 3. Mail Contract. After running trains, receive half the base value of start and end stations from one train.' },
    { sym: 'P8', name: 'E&GR (Hill Discount)', value: 0, revenue: 10, desc: 'MAJOR/MINOR, Phase 3. Mountain/Hill Discount. Either a free terrain token (closes company) or ongoing £20 discount off £60 hill/£80 mountain terrain.' },
    { sym: 'P9', name: 'M&GNR (Double Cash)', value: 0, revenue: 10, desc: 'MAJOR/MINOR, Phase 3. Declare 2x Cash Holding for turn order. If held by company, pays £20/£40/£60 by phase.' },
    { sym: 'P10', name: 'G&SWR (River Discount)', value: 0, revenue: 10, desc: 'MAJOR/MINOR, Phase 3. Two estuary-crossing discount tokens plus ongoing £10 river terrain discount.' },
    { sym: 'P11', name: 'B&ER (Adv. Tile Lay)', value: 0, revenue: 10, desc: 'MAJOR/MINOR, Phase 2. Advanced Tile Lay. Lay one track upgrade using the next colour before it is available by phase.' },
    { sym: 'P12', name: 'L&SR (Extra Tile Lay)', value: 0, revenue: 10, desc: 'MAJOR/MINOR, Phase 3. Extra Tile Lay. Lay additional yellow tile(s) or one additional upgrade in the track laying step.' },
    { sym: 'P13', name: 'YN&BR (Pullman)', value: 0, revenue: 10, desc: 'MAJOR/MINOR, Phase 5. Pullman carriage that converts a train into a + train. Does not count against train limit.', grantsTrain: { name: 'Pullman', distance: 0, permanent: true, pullman: true } },
    { sym: 'P14', name: 'K&TR (Pullman)', value: 0, revenue: 10, desc: 'MAJOR/MINOR, Phase 5. Pullman carriage that converts a train into a + train. Does not count against train limit.', grantsTrain: { name: 'Pullman', distance: 0, permanent: true, pullman: true } },
    { sym: 'P15', name: 'HR (£10x Phase)', value: 0, revenue: 0, desc: 'MAJOR/MINOR, Phase 2. Pays £10 x phase number to player and accumulates same in treasury. Closes when acquired or at Phase 7.' },
    { sym: 'P16', name: 'TH (Tax Haven)', value: 0, revenue: 0, desc: 'Cannot be acquired. As a stock round action, may purchase a share certificate and hold it off-books. Does not count against cert limit.' },
    { sym: 'P17', name: 'LUR (Move Card)', value: 0, revenue: 10, desc: 'MAJOR, Phase 2. Move Card. Move one concession/private/minor from its stack to top or bottom. Closes when used.' },
    { sym: 'P18', name: 'C&HPR (Station Swap)', value: 0, revenue: 10, desc: 'MAJOR, Phase 5. Station Marker Swap. Move a token between exchange and available areas on the charter. Closes when used.' },
    { sym: 'P19', name: 'AEC (Perm. L Train)', value: 0, revenue: 0, desc: 'MAJOR/MINOR, Phase 1. Permanent L-Train. Does not count against train limit or mandatory ownership. Cannot own both LP and 2P.', grantsTrain: { name: 'LP', distance: 1, permanent: true } },
    { sym: 'P20', name: 'C&WR (£5x Phase)', value: 0, revenue: 0, desc: 'MAJOR/MINOR, Phase 3. Pays £5 x phase number to player and accumulates same in treasury. Closes when acquired or at Phase 7.' },
    { sym: 'P21', name: 'HSBC (Grimsby/Hull Bridge)', value: 0, revenue: 10, desc: 'MAJOR/MINOR, Phase 2. Lay yellow tiles in Grimsby and/or Hull forming a direct connection over the Humber estuary. Closes when used.' },
  ],

  // Merger: major acquires minor during OR (after dividends).
  merger: {
    type: '1822_acquire',       // Major absorbs minor
    requireMajorOperated: 2,    // Major must have operated ≥2 rounds
    requireMinorOperated: 1,    // Minor must have operated ≥1 round
    bidboxPrice: 200,           // Cost to acquire unowned bidbox minor
    paymentOptions: [0, 1, 2],  // Number of major IPO shares offered (+ cash difference)
  },
}
