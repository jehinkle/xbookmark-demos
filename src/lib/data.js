// SYN-302 synthetic two-arm oncology study (seeded, deterministic). Not real patients.
// Times are in days from first randomization. Each subject carries latent event / dropout
// times so any calendar data cut can be derived by administrative censoring.
import { MONTH_DAYS } from './design.js'

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const SEED = 302
export const ARMS = { C: 'Control', E: 'Experimental' }

export function makeStudy({ n, hr, medianC, accrual, dropout, seed = SEED }) {
  const r = mulberry32(seed)
  const exp = (rate) => -Math.log(1 - r()) / rate
  const lamC = Math.LN2 / (medianC * MONTH_DAYS)
  const lamE = lamC * hr
  const eta = dropout > 0 ? -Math.log(1 - dropout) / (12 * MONTH_DAYS) : 0
  const rows = []
  let block = []
  for (let i = 0; i < n; i++) {
    if (!block.length) {
      block = ['C', 'C', 'E', 'E']
      for (let k = 3; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [block[k], block[j]] = [block[j], block[k]] }
    }
    const arm = block.pop()
    const site = 'S' + String(1 + Math.floor(r() * 12)).padStart(2, '0')
    const rand = r() * accrual * MONTH_DAYS
    const tDeath = exp(arm === 'C' ? lamC : lamE)
    const tDrop = eta > 0 ? exp(eta) : Infinity
    // Seeded data-quality issue: a few censored records lack a last-known-alive date (flagged by blinded checks).
    const missingLka = r() < 0.012
    rows.push({ id: `SYN302-${site}-${String(i + 1).padStart(3, '0')}`, site, arm, rand, tDeath, tDrop, missingLka })
  }
  return rows.sort((a, b) => a.rand - b.rand).map((x, i) => ({ ...x, seq: i + 1 }))
}

// Analysis data set at a calendar cut (days). Subjects not yet randomized are excluded.
export function cutAt(study, cutDay) {
  const out = []
  for (const s of study) {
    if (s.rand > cutDay) continue
    const admin = cutDay - s.rand
    const t = Math.min(s.tDeath, s.tDrop, admin)
    const e = s.tDeath <= Math.min(s.tDrop, admin) ? 1 : 0
    const reason = e ? 'Death' : s.tDrop < admin ? 'Lost to follow-up' : 'Alive at cut'
    out.push({ id: s.id, site: s.site, arm: s.arm, t: Math.round(t * 10) / 10, e, reason, missingLka: !e && s.missingLka })
  }
  return out
}

export const pooledEvents = (rows) => rows.reduce((a, r) => a + r.e, 0)

// Calendar day at which the pooled event count first reaches `target`.
export function calendarForEvents(study, target) {
  const ev = study
    .filter((s) => s.tDeath <= s.tDrop)
    .map((s) => s.rand + s.tDeath)
    .sort((a, b) => a - b)
  if (target > ev.length) return null
  return ev[target - 1] + 1e-6
}

export function maxEvents(study) {
  return study.filter((s) => s.tDeath <= s.tDrop).length
}
