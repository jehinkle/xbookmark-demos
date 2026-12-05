// Synthetic two-arm time-to-event study (seeded, reproducible). Not real patients.
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const DAY = 86400000
const iso = (ms) => new Date(ms).toISOString().slice(0, 10)
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY)
export const ARMS = ['Placebo', 'Drug X']
export const SEED = 301

export function makeStudy(seed = SEED) {
  const r = mulberry32(seed)
  const SUBJ = [], DEATH = []
  const start = Date.UTC(2024, 0, 8), cutoff = Date.UTC(2026, 5, 30)
  const exp = (rate) => -Math.log(1 - r()) / rate
  let block = []
  for (let i = 0; i < 200; i++) {
    if (!block.length) { block = ['Placebo', 'Placebo', 'Drug X', 'Drug X']; for (let k = 3; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [block[k], block[j]] = [block[j], block[k]] } }
    const arm = block.pop()
    const site = 'S0' + (1 + Math.floor(r() * 8))
    const rand = start + Math.floor(r() * 365) * DAY
    const median = arm === 'Placebo' ? 365 : 548
    const tDeath = Math.max(1, Math.ceil(exp(Math.LN2 / median)))
    const tDrop = Math.ceil(exp(1 / 3000))
    const tCut = Math.round((cutoff - rand) / DAY)
    const id = `SYN301-${site}-${String(i + 1).padStart(3, '0')}`
    if (tDeath <= Math.min(tDrop, tCut)) {
      SUBJ.push({ USUBJID: id, ARM: arm, SITE: site, RANDDT: iso(rand), LSTALVDT: iso(rand + tDeath * DAY) })
      DEATH.push({ USUBJID: id, DTHDT: iso(rand + tDeath * DAY) })
    } else {
      SUBJ.push({ USUBJID: id, ARM: arm, SITE: site, RANDDT: iso(rand), LSTALVDT: iso(rand + Math.min(tDrop, tCut) * DAY) })
    }
  }
  return { SUBJ, DEATH, seed }
}
