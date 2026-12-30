
// Derived analysis helpers for SYN-302 cuts: pooled (blinded) summaries, unblinded log-rank, DQ checks.
import { kmFit, logrank } from './km.js'
import { MONTH_DAYS } from './design.js'
import { cutAt, pooledEvents, calendarForEvents } from './data.js'

export const ROLLING_TARGETS = [45, 92, 138]

export function logrankSigned(rowsE, rowsC) {
  const lr = logrank(rowsE, rowsC)
  const z = (lr.E1 - lr.O1) / Math.sqrt(lr.V) // positive favors experimental
  return { ...lr, z } // positive favors experimental
}

export function dqChecks(study, rows) {
  const missing = rows.filter((r) => r.missingLka).length
  const ltfu = rows.filter((r) => r.reason === 'Lost to follow-up').length
  const censored = rows.filter((r) => !r.e).length
  const bad = rows.filter((r) => !(r.t > 0)).length
  const sites = new Set(rows.map((r) => r.site)).size
  return [
    { check: 'Missing last-known-alive date (censored records)', value: missing, status: missing > 0 ? 'Query open' : 'OK' },
    { check: 'Lost to follow-up (censored early)', value: ltfu + ' (' + (rows.length ? (100 * ltfu / rows.length).toFixed(1) : '0.0') + '%)', status: ltfu / Math.max(1, rows.length) > 0.08 ? 'Review' : 'OK' },
    { check: 'Censored records total', value: censored, status: 'Info' },
    { check: 'Non-positive OS time', value: bad, status: bad ? 'Fail' : 'OK' },
    { check: 'Sites contributing data', value: sites + ' / 12', status: 'Info' },
  ]
}

// Build the timeline of cuts for a given design. Milestones come from the design's required events.
export function buildCuts(study, design, params) {
  const cuts = []
  ROLLING_TARGETS.forEach((tgt, i) => {
    const day = calendarForEvents(study, tgt)
    cuts.push({ id: 'rc' + (i + 1), label: 'Rolling blinded cut ' + (i + 1), short: 'RC' + (i + 1), track: 'A', target: tgt, day })
  })
  design.milestones.forEach((tgt, k) => {
    const day = calendarForEvents(study, tgt)
    const last = k === design.milestones.length - 1
    cuts.push({ id: last ? 'final' : 'ia' + (k + 1), label: last ? 'Final analysis' : 'Interim analysis ' + (k + 1), short: last ? 'Final' : 'IA' + (k + 1), track: 'B', target: tgt, day, lookIndex: k, plannedT: params.looks[k] })
  })
  return cuts.map((c) => ({ ...c, month: c.day == null ? null : c.day / MONTH_DAYS }))
}

export function analyzeCut(study, cut, design) {
  if (cut.day == null) return null
  const rows = cutAt(study, cut.day)
  const events = pooledEvents(rows)
  const C = rows.filter((r) => r.arm === 'C')
  const E = rows.filter((r) => r.arm === 'E')
  const pooled = kmFit(rows)
  const lr = logrankSigned(E, C)
  const t = events / design.events
  return {
    rows, n: rows.length, events, t,
    randomized: rows.length,
    pooledKm: pooled,
    pooledMedian: pooled.median,
    censoredPct: rows.length ? rows.filter((r) => !r.e).length / rows.length : 0,
    dq: dqChecks(study, rows),
    unblinded: {
      C: { n: C.length, events: C.filter((r) => r.e).length, km: kmFit(C) },
      E: { n: E.length, events: E.filter((r) => r.e).length, km: kmFit(E) },
      hr: lr.hr, z: lr.z, chi2: lr.chi2, p: lr.p, O1: lr.O1, E1: lr.E1, V: lr.V,
    },
  }
}

// Independent blind QC: re-derive the same quantities with separate code paths (different ordering / formulas).
export function blindQc(study, cut, design) {
  const rows = cutAt(study, cut.day)
  // events by filtering
  const events = rows.filter((r) => r.e === 1).length
  // KM median by cumulative product over distinct event times
  const medianOf = (rs) => {
    const ev = [...new Set(rs.filter((r) => r.e).map((r) => r.t))].sort((a, b) => a - b)
    let S = 1
    for (const tt of ev) {
      const atRisk = rs.filter((r) => r.t >= tt).length
      const d = rs.filter((r) => r.e && r.t === tt).length
      S *= (atRisk - d) / atRisk
      if (S <= 0.5) return tt
    }
    return null
  }
  const C = rows.filter((r) => r.arm === 'C'), E = rows.filter((r) => r.arm === 'E')
  // log-rank via hypergeometric moments, variance without tie grouping
  let O = 0, Ex = 0, V = 0
  const times = [...new Set(rows.filter((r) => r.e).map((r) => r.t))].sort((a, b) => a - b)
  for (const tt of times) {
    const risk = rows.filter((r) => r.t >= tt)
    const n = risk.length, nE = risk.filter((r) => r.arm === 'E').length
    const d = rows.filter((r) => r.e && r.t === tt).length
    const dE = rows.filter((r) => r.e && r.t === tt && r.arm === 'E').length
    O += dE; Ex += d * nE / n
    if (n > 1) V += (nE / n) * (1 - nE / n) * d * (n - d) / (n - 1)
  }
  return { events, pooledMedian: medianOf(rows), medianC: medianOf(C), medianE: medianOf(E), z: (Ex - O) / Math.sqrt(V), chi2: (O - Ex) ** 2 / V, hr: Math.exp((O - Ex) / V) }
}

export function compareQc(prod, qc, unblinded) {
  const diffs = []
  const cmp = (name, a, b) => diffs.push({ item: name, producer: a, qc: b, match: (a == null && b == null) || (a != null && b != null && Math.abs(a - b) < 1e-6) })
  cmp('Pooled OS events', prod.events, qc.events)
  cmp('Pooled KM median (days)', prod.pooledMedian, qc.pooledMedian)
  if (unblinded) {
    cmp('Control KM median (days)', prod.unblinded.C.km.median, qc.medianC)
    cmp('Experimental KM median (days)', prod.unblinded.E.km.median, qc.medianE)
    cmp('Log-rank Z', prod.unblinded.z, qc.z)
    cmp('Hazard ratio (log-rank estimate)', prod.unblinded.hr, qc.hr)
  }
  return { diffs, pass: diffs.every((d) => d.match) }
}
