import { classicTemplate } from './families.js'

export const g1882 = {
  ...classicTemplate,

  rulesComplete: true, tested: 'scenario', missing: '', tier: 1, family: 'classic', titleId: 'g1882',
  gameInfo: '• 1889 variant set in Canadian prairies • Full capitalization, 60% float (harsher than 1889) • 7 corps with neutral station mechanics • Brutal train rush: fewer mid-range trains • 5 privates including Saskatchewan Central (converts to corp president) • $9,000 bank, 2-6 players',
  specialties: '1889 variant • Neutral stations • Saskatchewan Central conversion • Brutal train rush',
  implemented: 'Shares • Dividends • Auto stock movement • Privates • 2D market • SC→SCR president • CP→CPR president • TB random share',
  title: '1882',
  subtitle: 'Assiniboia',
  designer: 'Marc Voyer',
  location: 'Assiniboia, Western Canada',
  minPlayers: 2,
  maxPlayers: 6,

  bankCash: 9000,
  startingCash: { 2: 900, 3: 600, 4: 450, 5: 360, 6: 300 },
  certLimit: { 2: 20, 3: 14, 4: 11, 5: 10, 6: 9 },
  currencyFormat: '$',

  floatPercent: 60,
  sellMovement: 'down_share',
  dividendMovement: 'no_double',
  mustSellInBlocks: true,

  // Using 1889-style market grid (1882 is a 1889 variant)
  market: [
    ['60y','67','71','76','82','90','100p','112','126','142','160','180','200','225','250','275','300'],
    ['53y','60y','66','70','76','82','90p','100','112','126','142','160','180','200','220','240','260'],
    ['46y','55y','60y','65','70','76','82p','90','100','111','125','140','155','170','185'],
    ['39o','48y','54y','60y','66','71','76p','82','90','100','110','120','130'],
    ['32o','41o','48y','55y','62','67','71p','76','82','90','100'],
    ['25b','34o','42o','50y','58y','65','67p','71','75','80'],
    ['18b','27b','36o','45o','54y','63','67','69','70'],
    ['10b','20b','30b','40o','50y','60y','67','68'],
    ['','10b','20b','30b','40o','50y','60y'],
    ['','','10b','20b','30b','40o','50y'],
    ['','','','10b','20b','30b','40o'],
  ],

  phases: [
    { name: '2', trainLimit: 4, tiles: ['yellow'], operatingRounds: 1 },
    { name: '3', on: '3', trainLimit: 4, tiles: ['yellow', 'green'], operatingRounds: 2 },
    { name: '4', on: '4', trainLimit: 3, tiles: ['yellow', 'green'], operatingRounds: 2 },
    { name: '5', on: '5', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3, events: ['close_companies'] },
    { name: '6', on: '6', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3 },
    { name: 'D', on: 'D', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3 },
  ],

  trains: [
    { name: '2', distance: 2, price: 80, rustsOn: '4', num: 6 },
    { name: '3', distance: 3, price: 180, rustsOn: '6', num: 4 },
    { name: '4', distance: 4, price: 300, rustsOn: 'D', num: 3 },
    { name: '5', distance: 5, price: 450, num: 2, events: ['close_companies'] },
    { name: '6', distance: 6, price: 630, num: 2 },
    { name: 'D', distance: 999, price: 1100, num: 20, discount: { '4': 800, '5': 800, '6': 800 } },
  ],

  terrainCosts: [40],

  corporations: [
    { sym: 'CN', name: 'Canadian National Railway', tokens: [0, 40, 100], color: '#d81e3e', coordinates: 'E9' },
    { sym: 'CNoR', name: 'Canadian Northern Railway', tokens: [0, 40, 100], color: '#237333', coordinates: 'D8' },
    { sym: 'CPR', name: 'Canadian Pacific Railway', tokens: [0, 40, 100, 100], color: '#37383a', coordinates: 'I5' },
    { sym: 'GTP', name: 'Grand Trunk Pacific Railway', tokens: [0, 40, 100], color: '#025aaa', coordinates: 'L8' },
    { sym: 'HBR', name: 'Hudson Bay Railway', tokens: [0, 40, 100], color: '#f48221', coordinates: 'G11' },
    { sym: 'QL', name: "Qu'Appelle, Long Lake & Saskatchewan Railway", tokens: [0, 40], color: '#8B008B', coordinates: 'J10' },
    { sym: 'SCR', name: 'Saskatchewan Central Railway', tokens: [0, 40], color: '#ADD8E6', textColor: '#000', coordinates: 'H8' },
  ],

  companies: [
    { sym: 'HB', name: 'Hudson Bay Company', value: 20, revenue: 5, desc: 'Blocks C11 while owned by a player. Closes at phase 5.' },
    { sym: 'SC', name: 'Saskatchewan Central Company', value: 50, revenue: 10,
      grantsPresidentShare: 'SCR', canSellToCorp: false,
      desc: 'Can convert to SCR president certificate during a stock round.' },
    { sym: 'NWR', name: 'North-West Rebellion Company', value: 80, revenue: 15, desc: 'Can move a station marker to the NWR hex once per game.' },
    { sym: 'TB', name: 'Trestle Bridge Company', value: 140, revenue: 10,
      grantsRandomShare: { fromCorps: ['CN', 'CNoR', 'CPR', 'GTP', 'HBR', 'QL', 'SCR'], percent: 10 },
      desc: 'Earns $10 per river crossing. Includes a random 10% share.' },
    { sym: 'CP', name: 'Canadian Pacific Company', value: 180, revenue: 25,
      grantsPresidentShare: 'CPR', canSellToCorp: false,
      desc: 'Includes CPR president certificate. Closes at phase 5.' },
  ],
}
