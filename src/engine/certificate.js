// Certificate — physical share certificate model.
// Every cert has a stable ID and lives in exactly one pool:
// corp.ipo, corp.market, corp.treasury, player.shares, or corp.sharesHeld.

// ─── Creation ───────────────────────────────────────────────────────

export function createCert(corpSym, index, percent, isPresident = false) {
  return { id: `${corpSym}-${index}`, corpSym, percent, isPresident }
}

// Build the full set of IPO certs from a title shares array.
// e.g. [20, 10, 10, 10, 10, 10, 10, 10, 10] → 9 certs, first is president.
export function buildCorpCerts(corpSym, shares) {
  return shares.map((percent, i) => createCert(corpSym, i, percent, i === 0))
}

// ─── Pool accessors ─────────────────────────────────────────────────

export function poolPercent(certs) {
  if (!certs || certs.length === 0) return 0
  return certs.reduce((s, c) => s + c.percent, 0)
}

export function poolCertCount(certs) {
  return certs ? certs.length : 0
}

// ─── Pool mutators (splice in place — Immer-compatible) ─────────────

// Take one cert matching criteria from source array. Returns the cert or null.
export function takeCert(source, corpSym, { percent, isPresident } = {}) {
  for (let i = 0; i < source.length; i++) {
    const c = source[i]
    if (c.corpSym !== corpSym) continue
    if (percent != null && c.percent !== percent) continue
    if (isPresident != null && c.isPresident !== isPresident) continue
    return source.splice(i, 1)[0]
  }
  return null
}

// Take certs totaling targetPercent from source. Prefers non-president, smallest first.
export function takeCertsForPercent(source, corpSym, targetPercent) {
  const taken = []
  let remaining = targetPercent

  // First pass: non-president certs
  for (let i = source.length - 1; i >= 0 && remaining > 0; i--) {
    const c = source[i]
    if (c.corpSym !== corpSym || c.isPresident || c.percent > remaining) continue
    taken.push(source.splice(i, 1)[0])
    remaining -= taken[taken.length - 1].percent
  }

  // Second pass: president cert if still needed
  for (let i = source.length - 1; i >= 0 && remaining > 0; i--) {
    const c = source[i]
    if (c.corpSym !== corpSym || c.percent > remaining) continue
    taken.push(source.splice(i, 1)[0])
    remaining -= taken[taken.length - 1].percent
  }

  return taken
}

// ─── Bridge helpers (read from new cert arrays or old numeric fields) ─

export function ipoPercent(corp) {
  return corp.ipo ? poolPercent(corp.ipo) : (corp.ipoShares ?? 0)
}

export function marketPercent(corp) {
  return corp.market ? poolPercent(corp.market) : (corp.marketShares ?? 0)
}

export function treasuryPercent(corp) {
  return corp.treasury ? poolPercent(corp.treasury) : (corp.treasuryShares ?? 0)
}

export function ipoHasCerts(corp) {
  return corp.ipo ? corp.ipo.length > 0 : (corp.ipoShares ?? 0) > 0
}

export function marketHasCerts(corp) {
  return corp.market ? corp.market.length > 0 : (corp.marketShares ?? 0) > 0
}

// ─── Sync helper (keep numeric fields in sync during migration) ─────

export function syncNumericFields(corp) {
  if (corp.ipo) corp.ipoShares = poolPercent(corp.ipo)
  if (corp.market) corp.marketShares = poolPercent(corp.market)
  if (corp.treasury) corp.treasuryShares = poolPercent(corp.treasury)
}
