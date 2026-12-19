// PrivateCompany — ownership, revenue, closing.

export function createPrivateCompany(def) {
  const company = {
    // Spread all title-defined fields (controlsMinor, grantsPresidentShare, etc.)
    ...def,
    // Runtime state (overrides any title defaults)
    ownerId: null,
    ownerType: null,
    closed: false,
    // Defaults for optional fields
    canSellToCorp: def.canSellToCorp !== false,
    neverCloses: def.neverCloses || false,
  }
  // Entity treasury: private companies that act as quasi-players (1871 UB, 1880 Foreign Investors)
  if (def.treasury) {
    company.entityCash = 0
    company.entityShares = []
  }
  return company
}

export function assignPrivate(company, ownerId, ownerType) {
  company.ownerId = ownerId
  company.ownerType = ownerType
}

export function closePrivate(company) {
  company.closed = true
  company.ownerId = null
  company.ownerType = null
}

export function collectRevenue(state, companySym) {
  const company = state.companies.find((c) => c.sym === companySym)
  if (!company || company.closed || !company.ownerId) return null

  // Phase-gated: only collect if current phase matches
  if (company.activeInPhase && state.phaseManager) {
    const currentPhase = state.phaseManager.phases[state.phaseManager.currentIndex]
    if (!currentPhase || currentPhase.name !== company.activeInPhase) return null
  }

  const amount = company.revenue
  if (amount <= 0) return null

  if (company.ownerType === 'player') {
    const player = state.players.find((p) => p.id === company.ownerId)
    if (player) {
      player.cash += amount
      state.bank.cash -= amount
    }
  } else if (company.ownerType === 'corporation') {
    const corp = state.corporations.find((c) => c.sym === company.ownerId)
    if (corp) {
      corp.cash += amount
      state.bank.cash -= amount
    }
  }
  return amount
}

export function collectAllRevenue(state) {
  const results = []
  for (const company of state.companies) {
    if (!company.closed && company.ownerId) {
      const amount = collectRevenue(state, company.sym)
      if (amount) {
        results.push({ sym: company.sym, amount, ownerId: company.ownerId })
      }
    }
  }

  // CEO salary: pay each holder of a president share (player or corp)
  const ceoIncome = state.title.ceoIncome
  if (ceoIncome) {
    for (const player of state.players) {
      const ceoShares = player.shares.filter((s) => s.isPresident && state.corporations.some(c => c.sym === s.corpSym && c.floated))
      if (ceoShares.length > 0) {
        const total = ceoIncome * ceoShares.length
        player.cash += total
        state.bank.cash -= total
        for (const s of ceoShares) {
          results.push({ sym: `${s.corpSym} CEO`, amount: ceoIncome, ownerId: player.id })
        }
      }
    }
    // Corp-held president certs (PTG: corp can hold another corp's CEO share)
    for (const corp of state.corporations) {
      const ceoShares = (corp.sharesHeld || []).filter(s => s.isPresident && state.corporations.some(c => c.sym === s.corpSym && c.floated))
      if (ceoShares.length > 0) {
        const total = ceoIncome * ceoShares.length
        corp.cash += total
        state.bank.cash -= total
        for (const s of ceoShares) {
          results.push({ sym: `${s.corpSym} CEO`, amount: ceoIncome, ownerId: corp.sym })
        }
      }
    }
  }

  return results
}

export function closeAllCompanies(state) {
  for (const company of state.companies) {
    if (!company.closed && !company.neverCloses) {
      // Grant share to owner on close (18MEX A/B/C → NdM/UdY shares)
      if (company.grantsShareOnClose && company.ownerId && company.ownerType === 'player') {
        const { corpSym, percent } = company.grantsShareOnClose
        const owner = state.players.find(p => p.id === company.ownerId)
        const corp = state.corporations.find(c => c.sym === corpSym)
        if (owner && corp) {
          const cert = corp.ipo.find(c => c.corpSym === corpSym && c.percent === percent && !c.isPresident)
            || corp.ipo.find(c => c.corpSym === corpSym && !c.isPresident)
            || corp.ipo.find(c => c.corpSym === corpSym)
          if (cert) {
            const idx = corp.ipo.indexOf(cert)
            corp.ipo.splice(idx, 1)
            owner.shares.push(cert)
          }
        }
      }
      closePrivate(company)
    }
  }
  // Also close minors (1846 MS/BIG4): remove from corporations array
  const minorsToClose = state.corporations.filter(c => c.type === 'minor' && c.floated)
  for (const minor of minorsToClose) {
    // Transfer any remaining cash to the bank
    state.bank.cash += minor.cash
    minor.cash = 0
    minor.trains = []
    state.corporations = state.corporations.filter(c => c.sym !== minor.sym)
  }
}
