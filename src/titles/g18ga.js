import { classicTemplate } from './families.js'

export const g18ga = {
  ...classicTemplate,

  rulesComplete: false, tested: 'scenario', missing: 'OSR free 2-train grant', tier: 1, family: 'classic', titleId: 'g18ga',
  gameInfo: '• Classic 1830-family set in Georgia, part of the Deep South trilogy • Full capitalization, 60% float • 6 corps, 5 privates with special abilities (free train, free token, share grant) • 6 phases with 8-train (no D-train) • $8,000 bank, 3-5 players',
  specialties: 'Deep South trilogy • Free 2-train private • 8-trains',
  implemented: 'Shares • Dividends • Auto stock movement • Privates • 2D market • M&BR→CoG share',
  title: '18GA',
  subtitle: 'The Railroads Come to Georgia',
  designer: 'Mark Derrick',
  location: 'Georgia, USA',
  minPlayers: 3,
  maxPlayers: 5,

  bankCash: 8000,
  startingCash: { 3: 600, 4: 450, 5: 360 },
  certLimit: { 3: 15, 4: 12, 5: 10 },
  currencyFormat: '$',

  floatPercent: 60,
  sellMovement: 'down_share',
  dividendMovement: 'no_double',

  market: [
    ['60','70','80','90','100','110p','120','135','150','170','190','210','230','250','275','300e'],
    ['55','60','70','80','90p','100','110','120','135','150','170','190','210','230','250'],
    ['50y','55','60','70p','80','90','100','110','120','135','150','170','190'],
    ['45y','50y','55p','60','70','80','90','100','110','120','135'],
    ['40y','45y','50y','55','60','70','80','90'],
    ['35y','40y','45y','50y','55y'],
    ['30y','35y','40y','45y','50y'],
  ],

  phases: [
    { name: '2', trainLimit: 4, tiles: ['yellow'], operatingRounds: 1 },
    { name: '3', on: '3', trainLimit: 4, tiles: ['yellow', 'green'], operatingRounds: 2 },
    { name: '4', on: '4', trainLimit: 3, tiles: ['yellow', 'green'], operatingRounds: 2 },
    { name: '5', on: '5', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3, events: ['close_companies'] },
    { name: '6', on: '6', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3 },
    { name: '8', on: '8', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3 },
  ],

  trains: [
    { name: '2', distance: 2, price: 100, rustsOn: '4', num: 6 },
    { name: '3', distance: 3, price: 180, rustsOn: '6', num: 4 },
    { name: '4', distance: 4, price: 300, rustsOn: '8', num: 3 },
    { name: '5', distance: 5, price: 450, num: 2, events: ['close_companies'] },
    { name: '6', distance: 6, price: 630, num: 2 },
    { name: '8', distance: 8, price: 800, num: 5 },
  ],

  terrainCosts: [40, 60],

  corporations: [
    { sym: 'ACL', name: 'Atlantic Coast Line', tokens: [0, 40, 100, 100], color: '#37383a', coordinates: 'J12' },
    { sym: 'CoG', name: 'Central of Georgia Railroad', tokens: [0, 40, 100, 100], color: '#d81e3e', coordinates: 'F6' },
    { sym: 'G&F', name: 'Georgia & Florida Railroad', tokens: [0, 40], color: '#00BFFF', textColor: '#000', coordinates: 'H4' },
    { sym: 'GA', name: 'Georgia Railroad', tokens: [0, 40, 100, 100], color: '#237333', coordinates: 'D10' },
    { sym: 'W&A', name: 'Western & Atlantic Railroad', tokens: [0, 40], color: '#8B008B', coordinates: 'D4' },
    { sym: 'SAL', name: 'Seaboard Air Line', tokens: [0, 40, 100], color: '#FFD700', textColor: '#000', coordinates: 'G13' },
  ],

  companies: [
    { sym: 'LTR', name: 'Lexington Terminal Railroad', value: 20, revenue: 5, desc: 'No special ability. Blocks C7 while owned by a player.' },
    { sym: 'MRC', name: 'Midland Railroad Company', value: 40, revenue: 10, desc: 'Free tile lay in F12 (once). No terrain cost for swamp.' },
    { sym: 'W&SR', name: 'Waycross & Southern Railroad', value: 70, revenue: 15, desc: 'Can place station token in Waycross (I9) at no cost.' },
    { sym: 'OSR', name: 'Ocilla Southern Railroad', value: 100, revenue: 20, desc: 'Comes with a free 2-train that cannot be sold.' },
    { sym: 'M&BR', name: 'Macon & Birmingham Railroad', value: 150, revenue: 25,
      grantsShare: { corpSym: 'CoG', percent: 10 },
      desc: 'Buyer immediately receives a 10% share of CoG.' },
  ],
}
