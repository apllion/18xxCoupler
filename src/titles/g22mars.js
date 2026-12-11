import { defaults } from './defaults.js'

export const g22mars = {
  ...defaults,
  rulesComplete: false, tested: 'scenario', missing: 'Company revenue-after-use, revolt removal of LT', tier: 1, family: 'exotic', titleId: 'g22mars',
  gameInfo: '• Fixed round sequence: 5 SRs and 11 ORs in predetermined order • All shares are 20% (5 per corp), tax of 10c per share above 2 in same corp at each SR • 7* and 8* trains double first/last stop values for massive revenue spikes • Revolt event strikes randomly between OR7-OR10, disrupting operations • 8 corps with 4 tokens each, incremental cap, 20% float, 80% pool limit • 2D grid market (9x14), priority auction for 9 permit cards • 6 phases (2/3/4/5/7/8) plus unique black tile phase • Unlimited bank, game ends after OR11 or stock ceiling, 3-5 players, Mars sci-fi setting',
  specialties: 'Fixed round sequence • Revolt mechanic • Mars colonization',
  implemented: 'Shares • Dividends • Fixed rounds (config) • Tax • 20% shares',
  title: '22Mars', subtitle: 'Convict Camps, Mining, and Space Tourism', designer: 'Jonas Jones',
  location: 'Mars', minPlayers: 3, maxPlayers: 5,

  bankCash: 99999,
  startingCash: { 2: 450, 3: 300, 4: 225, 5: 180 },
  certLimit: { 2: 15, 3: 12, 4: 9, 5: 7 },
  currencyFormat: 'c',

  capitalization: 'incremental',
  floatPercent: 20, // Floats on CEO share purchase
  sellBuyOrder: 'sell_buy',
  emergencyBuy: 'president_pays',  // President sells shares; bankruptcy possible
  sellMovement: 'down_share',
  routeStopValues: [10, 20, 30, 40, 50, 60, 80, 100, 120, 150, 200],
  marketShareLimit: 80,

  // Dividend: >0 and <2x price = right 1, >=2x price = right 2
  // Withhold: left 1 (down if at left edge). Not allowed at 35.
  // No route: left 1
  // Sold-out: up at end of SR
  dividendMovement: 'standard', // double jump at 2x

  // Taxes at start of each SR: 10c per share above 2 in same corp
  taxes: { perShareAbove2: 10 },

  // 5 shares per corp, all 20%
  shares: [20, 20, 20, 20, 20],

  market: [
    ['90','100','110','120','130','145','160','175','195','215','235','255','275','300e'],
    ['80','90p','100','110','120','130','145','160','175','195','215','235','255'],
    ['70','80p','90','100','110','120','130','145','160','175','195','215'],
    ['60','70p','80','90','100','110','120','130','145','160','175'],
    ['50','60p','70','80','90','100','110','120','130','145'],
    ['45','50p','55','65','75','85','95','105'],
    ['40','45','50','55','65','75'],
    ['35b','40b','45b','50b'],
    ['0c'],
  ],

  phases: [
    { name: '2', trainLimit: 3, tiles: ['yellow'], operatingRounds: 2 },
    { name: '3', on: '3', trainLimit: 3, tiles: ['yellow','green'], operatingRounds: 2 },
    { name: '4', on: '4', trainLimit: 3, tiles: ['yellow','green'], operatingRounds: 2 },
    { name: '5', on: '5', trainLimit: 3, tiles: ['yellow','green','brown'], operatingRounds: 2 },
    { name: '7', on: '7*', trainLimit: 3, tiles: ['yellow','green','brown','gray'], operatingRounds: 2 },
    { name: '8', on: '8*', trainLimit: 3, tiles: ['yellow','green','brown','gray','black'], operatingRounds: 2 },
  ],

  trains: [
    { name: '2', distance: 2, price: 100, rustsOn: '4', num: 6 },
    { name: '3', distance: 3, price: 170, rustsOn: '5', num: 4 },
    { name: '4', distance: 4, price: 250, rustsOn: '7*', num: 3 },
    { name: '5', distance: 5, price: 340, rustsOn: '8*', num: 3 },
    { name: '7*', distance: 6, price: 440, num: 4, desc: 'Runs 6 stops, doubles first OR last stop value.' },
    { name: '8*', distance: 6, price: 560, num: 6, discount: { '5': 160 }, desc: 'Runs 6 stops, doubles BOTH first and last stop.' },
  ],

  corporations: [
    { sym: 'TRE', name: 'The Redline Express', tokens: [0,0,0,0], color: '#FB0007' },
    { sym: 'SMC', name: 'Space Minerals Corporation', tokens: [0,0,0,0], color: '#0B5453' },
    { sym: 'NWC', name: 'The New World Corporation', tokens: [0,0,0,0], color: '#D0D0D0', textColor: '#000' },
    { sym: 'PL', name: 'The Paradise Line', tokens: [0,0,0,0], color: '#BF5206' },
    { sym: 'MS', name: 'The Mars Shuttle', tokens: [0,0,0,0], color: '#18C0FF', textColor: '#000' },
    { sym: 'SRC', name: 'The Star Rail Corporation', tokens: [0,0,0,0], color: '#000000' },
    { sym: 'IG', name: 'Intergalactic', tokens: [0,0,0,0], color: '#6B006D' },
    { sym: 'REX', name: 'The Robot Express', tokens: [0,0,0,0], color: '#FFFF0B', textColor: '#000' },
  ],

  pregame: [{ id: 'priority', label: 'Priority Auction', type: 'priority' }],

  // Permit cards (act like privates — bought in auction, pay revenue each OR)
  companies: [
    { sym: 'MAA', name: 'Mining Area Alpha', value: 10, revenue: 10,
      desc: 'Exclusive rights to build/run in Mining Area Alpha hex. Assign to corp.' },
    { sym: 'MAG', name: 'Mining Area Gamma', value: 10, revenue: 10,
      desc: 'Exclusive rights to build/run in Mining Area Gamma hex. Assign to corp.' },
    { sym: 'LT', name: 'Labour Transports', value: 10, revenue: 10,
      desc: '+10c bonus per train stop at Robot Factory, AAP, or Paradise City. Removed on revolt.' },
    { sym: 'PC', name: 'Paradise City', value: 20, revenue: 10,
      desc: 'Place white T token (+10c) in colony hex without M or C. Revenue drops to 5c after use.' },
    { sym: 'RF', name: 'Robot Factory', value: 20, revenue: 10,
      desc: 'Place white RF token (+10c) in hex with M or C colony. Revenue drops to 5c after use.' },
    { sym: 'PH', name: 'Prototype Hyperdrive', value: 20, revenue: 10,
      desc: 'Assigned train gets +1 free outpost stop per run. Assign to corp.' },
    { sym: 'AAP', name: 'Android Amusement Park', value: 30, revenue: 10,
      desc: 'Place AAP tile on outpost hex as free extra tile lay. Revenue drops to 5c after use.' },
    { sym: 'GD', name: 'Government Decision', value: 30, revenue: 10,
      desc: 'Relocate any colony token (except T) of a corp you own shares in.' },
    { sym: 'IP', name: 'Infrastructure Push', value: 30, revenue: 10,
      desc: 'Upgrade a tile one level above current phase. Cannot upgrade to black.' },
  ],

  // Fixed round sequence
  roundSequence: ['SR1','OR1','OR2','SR2','OR3','OR4','SR3','OR5','OR6','SR4','OR7','OR8','SR5','OR9','OR10','OR11'],

  gameEndCheck: {
    fixed_round: 'current_or', // ends after OR11
    stockMarket: 'current_or', // 300 triggers end
  },

  // Revolt mechanic (OR7-OR10, random timing)
  revolt: { firstCheck: 'OR7', guaranteedBy: 'OR10' },
}
