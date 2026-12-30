
// Exports browser-side computed results (same modules as the app) for the Python cross-check.
import { writeFileSync } from 'node:fs'
import { DEFAULTS, computeDesign } from '../src/lib/design.js'
import { makeStudy } from '../src/lib/data.js'
import { buildCuts, analyzeCut } from '../src/lib/analysis.js'

const designs = []
for (const hr of [0.72, 0.76, 0.65, 0.8]) {
  const params = { ...DEFAULTS, hr }
  designs.push({ params, design: computeDesign(params) })
}
const base = computeDesign(DEFAULTS)
const study = makeStudy({ n: base.N, hr: DEFAULTS.hr, medianC: DEFAULTS.medianC, accrual: DEFAULTS.accrual, dropout: DEFAULTS.dropout })
const cuts = []
for (const design of [base, computeDesign({ ...DEFAULTS, hr: 0.76 })]) {
  for (const c of buildCuts(study, design, DEFAULTS)) {
    const a = analyzeCut(study, c, design)
    if (!a) continue
    cuts.push({
      label: c.label + ' [design D=' + design.events + ']', events: a.events, pooledMedian: a.pooledMedian,
      medianC: a.unblinded.C.km.median, medianE: a.unblinded.E.km.median,
      chi2: a.unblinded.chi2, z: a.unblinded.z, p: a.unblinded.p, hr: a.unblinded.hr,
      rows: a.rows.map((r) => ({ arm: r.arm, t: r.t, e: r.e })),
    })
  }
}
writeFileSync(new URL('./browser_results.json', import.meta.url), JSON.stringify({ designs, cuts }, null, 1))
console.log('wrote validation/browser_results.json:', designs.length, 'designs,', cuts.length, 'cuts')
