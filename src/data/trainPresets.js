// Train roster presets for the custom game wizard.

export const trainPresets = {
  '1830_standard': {
    label: '1830-style (2/3/4/5/6/D)',
    trains: [
      { name: '2', distance: 2, price: 80, rustsOn: '4', num: 6 },
      { name: '3', distance: 3, price: 180, rustsOn: '6', num: 5 },
      { name: '4', distance: 4, price: 300, rustsOn: 'D', num: 4 },
      { name: '5', distance: 5, price: 450, num: 3 },
      { name: '6', distance: 6, price: 630, num: 2 },
      { name: 'D', distance: 999, price: 1100, num: 20 },
    ],
    phases: [
      { name: '2', trainLimit: 4, tiles: ['yellow'], operatingRounds: 1 },
      { name: '3', on: '3', trainLimit: 4, tiles: ['yellow', 'green'], operatingRounds: 2 },
      { name: '4', on: '4', trainLimit: 3, tiles: ['yellow', 'green'], operatingRounds: 2 },
      { name: '5', on: '5', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3 },
      { name: '6', on: '6', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3 },
      { name: 'D', on: 'D', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3 },
    ],
  },
  'simple_2345': {
    label: 'Simple (2/3/4/5)',
    trains: [
      { name: '2', distance: 2, price: 80, rustsOn: '4', num: 6 },
      { name: '3', distance: 3, price: 180, rustsOn: '5', num: 4 },
      { name: '4', distance: 4, price: 300, num: 3 },
      { name: '5', distance: 5, price: 500, num: 20 },
    ],
    phases: [
      { name: '2', trainLimit: 4, tiles: ['yellow'], operatingRounds: 1 },
      { name: '3', on: '3', trainLimit: 4, tiles: ['yellow', 'green'], operatingRounds: 2 },
      { name: '4', on: '4', trainLimit: 3, tiles: ['yellow', 'green'], operatingRounds: 2 },
      { name: '5', on: '5', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3 },
    ],
  },
  'deep_south': {
    label: 'Deep South (2/3/4/5/6/8)',
    trains: [
      { name: '2', distance: 2, price: 100, rustsOn: '4', num: 6 },
      { name: '3', distance: 3, price: 180, rustsOn: '6', num: 4 },
      { name: '4', distance: 4, price: 300, rustsOn: '8', num: 3 },
      { name: '5', distance: 5, price: 450, num: 2 },
      { name: '6', distance: 6, price: 630, num: 2 },
      { name: '8', distance: 8, price: 800, num: 5 },
    ],
    phases: [
      { name: '2', trainLimit: 4, tiles: ['yellow'], operatingRounds: 1 },
      { name: '3', on: '3', trainLimit: 4, tiles: ['yellow', 'green'], operatingRounds: 2 },
      { name: '4', on: '4', trainLimit: 3, tiles: ['yellow', 'green'], operatingRounds: 2 },
      { name: '5', on: '5', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3 },
      { name: '6', on: '6', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3 },
      { name: '8', on: '8', trainLimit: 2, tiles: ['yellow', 'green', 'brown'], operatingRounds: 3 },
    ],
  },
}
