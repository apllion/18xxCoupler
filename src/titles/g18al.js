import { classicTemplate } from './families.js'

export const g18al = {
  ...classicTemplate,

  rulesComplete: false, tested: 'scenario', missing: 'SNAR coal field bonus, M&C route bonuses, NDY train discount', tier: 1, family: 'classic', titleId: 'g18al',
  gameInfo: '• Classic 1830-family set in Alabama • Full capitalization, 60% float • 6 corps with historical objectives (+$100 for reaching target city) • Unique privates: Warrior Coal Field token, Lumber Terminal, route bonuses • 7 phases including 4D multiplier train • $8,000 bank, 3-5 players',
  specialties: 'Historical objectives • Warrior Coal Field • Route bonuses • 4D trains',
  implemented: 'Shares • Dividends • Auto stock movement • Privates • 2D market • 4D multiplier trains • Train obsolescence',
  title: '18AL',
  subtitle: 'The Railroads Come to Alabama',
  designer: 'Mark Derrick',
  location: 'Alabama, USA',
  minPlayers: 3,
  maxPlayers: 5,

  bankCash: 8000,
  startingCash: { 3: 600, 4: 500, 5: 400 },
  certLimit: { 3: 15, 4: 12, 5: 10 },
  currencyFormat: '$',

  floatPercent: 60,
  sellMovement: 'down_share',
  dividendMovement: 'no_double',

  market: [
    ['60','65','70','75','80','90p','105p','120','135','150','170','190','215','240','270','300e'],
    ['55','60','65','70p','75p','80','90','105','120','135','150','170','190','215','240'],
    ['50y','55','60p','65','70','75','80','90','105','120','135','150','170'],
    ['45y','50y','55','60','65','70','75','80','90','105','120'],
    ['40y','45y','50y','55','60','65','70','75'],
    ['35y','40y','45y','50y','55y'],
    ['30y','35y','40y','45y','50y'],
  ],

  phases: [
    { name: '2', trainLimit: 4, tiles: ['yellow'], operatingRounds: 1 },
    { name: '3', on: '3', trainLimit: 4, tiles: ['yellow', 'green'], operatingRounds: 2 },
    { name: '4', on: '4', trainLimit: 3, tiles: ['yellow', 'green'], operatingRounds: 2 },
    { name: '5', on: '5', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3, events: ['close_companies'] },
    { name: '6', on: '6', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3 },
    { name: '7', on: '7', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3 },
    { name: '4D', on: '4D', trainLimit: 2, tiles: ['yellow', 'green', 'brown', 'gray'], operatingRounds: 3 },
  ],

  trains: [
    { name: '2', distance: 2, price: 100, rustsOn: '4', num: 5 },
    { name: '3', distance: 3, price: 180, rustsOn: '6', num: 4 },
    { name: '4', distance: 4, price: 300, obsoleteOn: '7', num: 3 },
    { name: '5', distance: 5, price: 450, num: 2, events: ['close_companies'] },
    { name: '6', distance: 6, price: 630, num: 1 },
    { name: '7', distance: 7, price: 700, num: 1 },
    { name: '4D', distance: 4, price: 800, multiplier: 2, num: 6 },
  ],

  terrainCosts: [40, 60],

  corporations: [
    { sym: 'L&N', name: 'Louisville & Nashville Railroad', tokens: [0, 40, 100, 100], color: '#025aaa', coordinates: 'A4' },
    { sym: 'M&O', name: 'Mobile & Ohio Railroad', tokens: [0, 40, 100, 100], color: '#f48221', coordinates: 'Q2' },
    { sym: 'WRA', name: 'Western Railway of Alabama', tokens: [0, 40, 100, 100], color: '#d81e3e', coordinates: 'L5' },
    { sym: 'ATN', name: 'Alabama, Tennessee & Northern Railroad', tokens: [0, 40, 100], color: '#37383a', coordinates: 'F1' },
    { sym: 'ABC', name: 'Atlanta, Birmingham & Coast Railroad', tokens: [0, 40], color: '#237333', coordinates: 'G6' },
    { sym: 'TAG', name: 'Tennessee, Alabama & Georgia Railway', tokens: [0, 40], color: '#FFF500', textColor: '#000', coordinates: 'E6' },
  ],

  companies: [
    { sym: 'TR', name: 'Tuscumbia Railway', value: 20, revenue: 5, desc: 'No special ability.' },
    { sym: 'SNAR', name: 'South & North Alabama Railroad', value: 40, revenue: 10, desc: 'Can place Warrior Coal Field token in a mining city. Adds $10 revenue per train using that city.' },
    { sym: 'BLC', name: 'Brown & Sons Lumber Co.', value: 70, revenue: 15, desc: 'Can lay Lumber Terminal tile in empty swamp hex for free.' },
    { sym: 'M&C', name: 'Memphis & Charleston Railroad', value: 100, revenue: 20, desc: 'Provides route bonuses: +$20 Atlanta-Birmingham, +$40 Nashville-Mobile.' },
    { sym: 'NDY', name: 'New Decatur Yards', value: 120, revenue: 20, desc: 'Owning corp can buy one train (3/4/5) at 50% discount. Closes company when used.' },
  ],
}
