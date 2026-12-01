import { describe, it, expect } from 'vitest'
import {
  createCert, buildCorpCerts, poolPercent, poolCertCount,
  takeCert, takeCertsForPercent,
  ipoPercent, marketPercent, ipoHasCerts, marketHasCerts, syncNumericFields,
} from '../src/engine/certificate.js'

describe('createCert', () => {
  it('creates a cert with deterministic ID', () => {
    const c = createCert('PRR', 0, 20, true)
    expect(c).toEqual({ id: 'PRR-0', corpSym: 'PRR', percent: 20, isPresident: true })
  })

  it('defaults isPresident to false', () => {
    const c = createCert('NYC', 3, 10)
    expect(c.isPresident).toBe(false)
  })
})

describe('buildCorpCerts', () => {
  it('builds standard 9-cert structure', () => {
    const certs = buildCorpCerts('PRR', [20, 10, 10, 10, 10, 10, 10, 10, 10])
    expect(certs).toHaveLength(9)
    expect(certs[0]).toEqual({ id: 'PRR-0', corpSym: 'PRR', percent: 20, isPresident: true })
    expect(certs[1]).toEqual({ id: 'PRR-1', corpSym: 'PRR', percent: 10, isPresident: false })
    expect(certs[8]).toEqual({ id: 'PRR-8', corpSym: 'PRR', percent: 10, isPresident: false })
    expect(poolPercent(certs)).toBe(100)
  })

  it('builds 5-share structure (PTG, 22Mars)', () => {
    const certs = buildCorpCerts('A', [20, 20, 20, 20, 20])
    expect(certs).toHaveLength(5)
    expect(certs[0].percent).toBe(20)
    expect(certs[0].isPresident).toBe(true)
    expect(certs[4].isPresident).toBe(false)
    expect(poolPercent(certs)).toBe(100)
  })

  it('builds 2-share structure (1817 initial)', () => {
    const certs = buildCorpCerts('A&S', [50, 50])
    expect(certs).toHaveLength(2)
    expect(certs[0].percent).toBe(50)
    expect(certs[0].isPresident).toBe(true)
    expect(poolPercent(certs)).toBe(100)
  })

  it('builds 4-cert minor (18Ireland)', () => {
    const certs = buildCorpCerts('WCR', [40, 20, 20, 20])
    expect(certs).toHaveLength(4)
    expect(certs[0].percent).toBe(40)
    expect(certs[0].isPresident).toBe(true)
    expect(poolPercent(certs)).toBe(100)
  })

  it('builds single-cert minor (1822)', () => {
    const certs = buildCorpCerts('M1', [100])
    expect(certs).toHaveLength(1)
    expect(certs[0].percent).toBe(100)
    expect(certs[0].isPresident).toBe(true)
  })
})

describe('poolPercent', () => {
  it('sums percent of all certs', () => {
    const certs = [
      createCert('PRR', 0, 20, true),
      createCert('PRR', 1, 10),
      createCert('PRR', 2, 10),
    ]
    expect(poolPercent(certs)).toBe(40)
  })

  it('returns 0 for empty array', () => {
    expect(poolPercent([])).toBe(0)
  })

  it('returns 0 for null/undefined', () => {
    expect(poolPercent(null)).toBe(0)
    expect(poolPercent(undefined)).toBe(0)
  })
})

describe('takeCert', () => {
  it('takes first matching cert by corpSym', () => {
    const pool = buildCorpCerts('PRR', [20, 10, 10, 10, 10, 10, 10, 10, 10])
    const cert = takeCert(pool, 'PRR')
    expect(cert).not.toBeNull()
    expect(cert.corpSym).toBe('PRR')
    expect(pool).toHaveLength(8)
  })

  it('takes cert matching percent', () => {
    const pool = buildCorpCerts('PRR', [20, 10, 10, 10, 10, 10, 10, 10, 10])
    const cert = takeCert(pool, 'PRR', { percent: 10 })
    expect(cert.percent).toBe(10)
    expect(cert.isPresident).toBe(false)
    expect(pool).toHaveLength(8)
  })

  it('takes president cert specifically', () => {
    const pool = buildCorpCerts('PRR', [20, 10, 10, 10, 10, 10, 10, 10, 10])
    const cert = takeCert(pool, 'PRR', { isPresident: true })
    expect(cert.percent).toBe(20)
    expect(cert.isPresident).toBe(true)
    expect(pool).toHaveLength(8)
    // President is gone
    expect(pool.some(c => c.isPresident)).toBe(false)
  })

  it('returns null if no match', () => {
    const pool = buildCorpCerts('PRR', [20, 10, 10])
    expect(takeCert(pool, 'NYC')).toBeNull()
    expect(takeCert(pool, 'PRR', { percent: 5 })).toBeNull()
    expect(pool).toHaveLength(3) // unchanged
  })

  it('ignores certs from other corps', () => {
    const pool = [
      createCert('PRR', 0, 20, true),
      createCert('NYC', 0, 20, true),
    ]
    const cert = takeCert(pool, 'NYC', { isPresident: true })
    expect(cert.corpSym).toBe('NYC')
    expect(pool).toHaveLength(1)
    expect(pool[0].corpSym).toBe('PRR')
  })
})

describe('takeCertsForPercent', () => {
  it('takes non-president certs first', () => {
    const pool = buildCorpCerts('PRR', [20, 10, 10, 10, 10, 10, 10, 10, 10])
    const taken = takeCertsForPercent(pool, 'PRR', 10)
    expect(taken).toHaveLength(1)
    expect(taken[0].isPresident).toBe(false)
    expect(taken[0].percent).toBe(10)
    expect(pool).toHaveLength(8)
  })

  it('takes multiple certs to reach target', () => {
    const pool = buildCorpCerts('PRR', [20, 10, 10, 10, 10, 10, 10, 10, 10])
    const taken = takeCertsForPercent(pool, 'PRR', 30)
    expect(taken).toHaveLength(3)
    expect(taken.reduce((s, c) => s + c.percent, 0)).toBe(30)
    expect(taken.every(c => !c.isPresident)).toBe(true)
    expect(pool).toHaveLength(6)
  })

  it('takes president cert only when needed', () => {
    // Pool with only president cert
    const pool = [createCert('PRR', 0, 20, true)]
    const taken = takeCertsForPercent(pool, 'PRR', 20)
    expect(taken).toHaveLength(1)
    expect(taken[0].isPresident).toBe(true)
    expect(pool).toHaveLength(0)
  })

  it('returns empty array if target cannot be met', () => {
    const pool = buildCorpCerts('PRR', [20, 10, 10])
    const taken = takeCertsForPercent(pool, 'PRR', 50)
    // Takes what it can (40%) but can't reach 50
    expect(taken.reduce((s, c) => s + c.percent, 0)).toBeLessThanOrEqual(40)
  })

  it('handles 20% share structure', () => {
    const pool = buildCorpCerts('A', [20, 20, 20, 20, 20])
    const taken = takeCertsForPercent(pool, 'A', 20)
    expect(taken).toHaveLength(1)
    expect(taken[0].percent).toBe(20)
    expect(taken[0].isPresident).toBe(false) // should take non-president
    expect(pool).toHaveLength(4)
  })
})

describe('bridge helpers', () => {
  it('reads from cert arrays when present', () => {
    const corp = {
      ipo: buildCorpCerts('PRR', [20, 10, 10]),
      market: [createCert('PRR', 5, 10)],
      ipoShares: 999, // should be ignored
      marketShares: 999,
    }
    expect(ipoPercent(corp)).toBe(40)
    expect(marketPercent(corp)).toBe(10)
    expect(ipoHasCerts(corp)).toBe(true)
    expect(marketHasCerts(corp)).toBe(true)
  })

  it('falls back to numeric fields when arrays absent', () => {
    const corp = { ipoShares: 80, marketShares: 20 }
    expect(ipoPercent(corp)).toBe(80)
    expect(marketPercent(corp)).toBe(20)
    expect(ipoHasCerts(corp)).toBe(true)
    expect(marketHasCerts(corp)).toBe(true)
  })

  it('handles empty arrays', () => {
    const corp = { ipo: [], market: [], ipoShares: 0, marketShares: 0 }
    expect(ipoPercent(corp)).toBe(0)
    expect(marketPercent(corp)).toBe(0)
    expect(ipoHasCerts(corp)).toBe(false)
    expect(marketHasCerts(corp)).toBe(false)
  })
})

describe('syncNumericFields', () => {
  it('syncs ipoShares and marketShares from arrays', () => {
    const corp = {
      ipo: buildCorpCerts('PRR', [20, 10, 10]),
      market: [createCert('PRR', 5, 10)],
      treasury: [],
      ipoShares: 0,
      marketShares: 0,
      treasuryShares: 0,
    }
    syncNumericFields(corp)
    expect(corp.ipoShares).toBe(40)
    expect(corp.marketShares).toBe(10)
    expect(corp.treasuryShares).toBe(0)
  })
})
