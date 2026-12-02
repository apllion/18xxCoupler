// Family templates — base configs for title families.
// New titles spread from their family template instead of raw defaults.
// Each template documents what makes this family distinct.
//
// Usage:
//   import { classicTemplate } from './families.js'
//   export const g18newengland = { ...classicTemplate, tier: 1, titleId: 'g18newengland', ... }

import { defaults } from './defaults.js'

// ─── Classic (1830-like) ────────────────────────────────────────────
// Full capitalization, 60% float, 2D grid market, sell-down movement.
// Standard 9-cert structure (20% president + 8×10%).
// Privates via waterfall auction. Bank breaks to end game.
export const classicTemplate = {
  ...defaults,
  family: 'classic',
  capitalization: 'full',
  floatPercent: 60,
  shares: [20, 10, 10, 10, 10, 10, 10, 10, 10],
  sellMovement: 'down_share',
  dividendMovement: 'no_double',
  unsoldShareDividends: 'market',
  sellBuyOrder: 'sell_buy',
  roundTypes: ['SR', 'OR'],
}

// ─── Incremental (1846-like) ────────────────────────────────────────
// Incremental capitalization, 20% float (president only), 1D market.
// Corp can issue/redeem shares. Half pay allowed.
// Sell moves left (not down). Minors may operate before majors.
export const incrementalTemplate = {
  ...defaults,
  family: 'incremental',
  capitalization: 'incremental',
  floatPercent: 20,
  shares: [20, 10, 10, 10, 10, 10, 10, 10, 10],
  sellMovement: 'left_block',
  dividendMovement: 'standard_no_double',
  unsoldShareDividends: 'ipo',
  halfPay: true,
  sellBuyOrder: 'sell_buy',
  roundTypes: ['SR', 'OR'],
}

// ─── 1822-like ──────────────────────────────────────────────────────
// Incremental cap, 20% float, bidbox auction, 20-30 minors.
// Minor→major mergers. Player loans with compound interest.
// Most-cash player order between SRs.
export const template1822 = {
  ...defaults,
  family: '1822',
  capitalization: 'incremental',
  floatPercent: 20,
  shares: [20, 10, 10, 10, 10, 10, 10, 10, 10],
  sellMovement: 'down_share',
  dividendMovement: 'no_double',
  unsoldShareDividends: 'ipo',
  halfPay: true,
  nextSRPlayerOrder: 'most_cash',
  emergencyBuy: 'loans',
  roundTypes: ['SR', 'OR'],
}
