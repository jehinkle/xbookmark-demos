// SIMULATED agents. Scripted outputs, no LLM calls. Each agent function receives ONLY
// the arguments listed in its manifest; the UI builds the manifest from those arguments.
import { kmFit, logrank, fmtP, months } from './km.js'
import { daysBetween, ARMS } from './data.js'

export const TASK_REQUEST = 'SYN-301: primary analysis of overall survival (OS), Drug X vs Placebo, ITT population.'
export const DATA_DICTIONARY = 'SUBJ (USUBJID, ARM, SITE, RANDDT, LSTALVDT) one row per randomized subject; DEATH (USUBJID, DTHDT) one row per death.'

export const SPEC_DRAFT = `# Analysis spec: OS primary analysis (SYN-301)

**Study:** SYN-301 (synthetic), two-arm, 1:1, Drug X vs Placebo
**Population:** ITT, all randomized subjects in \`SUBJ\` ($N = 200$)
**Endpoint:** overall survival, days from randomization to death

## Derivation

Left join \`SUBJ\` to \`DEATH\` on \`USUBJID\`. Subjects with no \`DEATH\` row are **censored** at last known alive date \`LSTALVDT\`.

$$T_i = \\min(D_i, C_i) - R_i, \\qquad \\delta_i = \\mathbb{1}(D_i \\le C_i)$$

## Method

Kaplan-Meier estimate by arm:

$$\\hat S(t) = \\prod_{t_j \\le t} \\left(1 - \\frac{d_j}{n_j}\\right)$$

Unstratified two-sided log-rank test at $\\alpha = 0.05$:

$$\\chi^2 = \\frac{\\left(\\sum_j (O_{1j} - E_{1j})\\right)^2}{\\sum_j V_j}, \\qquad \\widehat{HR} = \\exp\\!\\left(\\frac{O_1 - E_1}{V}\\right)$$

## Outputs

1. KM plot by arm with censor ticks and number at risk
2. Median OS by arm (months)
3. Log-rank $\\chi^2$, $p$-value and log-rank HR estimate
4. One-sentence conclusion consistent with $p$ vs $\\alpha$
`

const ENV = `# pinned environment (static manifest; execution is simulated in-browser)
image:   ghcr.io/demo/analysis-py:2026.11@sha256:4f1c9e…a07d
python   3.12.4
pandas   2.2.2
lifelines 0.29.0
numpy    1.26.4
kernel:  isolated, network=none, data mount=read-only`

function deriveProducer(raw, join) {
  if (join === 'inner') {
    // BUG (seeded): inner join keeps only subjects that have a DEATH row
    return raw.DEATH.map((d) => { const s = raw.SUBJ.find((x) => x.USUBJID === d.USUBJID); return { ...s, DTHDT: d.DTHDT } })
  }
  return raw.SUBJ.map((s) => ({ ...s, DTHDT: (raw.DEATH.find((d) => d.USUBJID === s.USUBJID) || {}).DTHDT || null }))
}

// Producer agent: given ONLY the ratified spec (+ prior review comments on re-run) and a read-only data pull.
export function producerAgent({ ratifiedSpec, priorReview, pullData }) {
  const run = priorReview ? 2 : 1
  const join = priorReview ? 'left' : 'inner'
  const raw = pullData()
  const adsl = deriveProducer(raw, join)
  const adtte = adsl.map((r) => {
    const cnsr = r.DTHDT ? 0 : 1
    const adt = r.DTHDT || r.LSTALVDT
    return { USUBJID: r.USUBJID, ARM: r.ARM, AVAL: daysBetween(r.RANDDT, adt), CNSR: cnsr }
  })
  const byArm = Object.fromEntries(ARMS.map((a) => [a, adtte.filter((r) => r.ARM === a).map((r) => ({ t: r.AVAL, e: 1 - r.CNSR }))]))
  const fits = Object.fromEntries(ARMS.map((a) => [a, kmFit(byArm[a])]))
  const lr = logrank(byArm['Drug X'], byArm['Placebo'])
  const significant = lr.p < 0.05
  const events = adtte.filter((r) => r.CNSR === 0).length
  const conclusion = significant
    ? `OS was statistically significantly longer on Drug X than Placebo (log-rank p = ${fmtP(lr.p)}, HR ≈ ${lr.hr.toFixed(2)}).`
    : `No statistically significant OS difference between Drug X and Placebo (log-rank p = ${fmtP(lr.p)}).`
  const med = (a) => (fits[a].median == null ? 'NE' : months(fits[a].median).toFixed(1))
  const cells = [
    { id: 'env', title: 'Environment', lang: 'yaml', code: ENV, out: { text: 'kernel ready (simulated)' } },
    { id: 'load', title: 'Load raw data', code: `subj  = read_raw("SUBJ")    # one row per randomized subject\ndeath = read_raw("DEATH")   # one row per death`, out: { text: `SUBJ: ${raw.SUBJ.length} rows   DEATH: ${raw.DEATH.length} rows` } },
    { id: 'join', title: 'Join subjects to deaths', code: `adtte = subj.merge(death, on="USUBJID", how="${join}")\nassert adtte.USUBJID.is_unique`, out: { text: `adtte: ${adtte.length} rows` } },
    { id: 'derive', title: 'Derive AVAL / CNSR', code: `adtte["CNSR"] = adtte["DTHDT"].isna().astype(int)\nadtte["ADT"]  = adtte["DTHDT"].fillna(adtte["LSTALVDT"])\nadtte["AVAL"] = (adtte["ADT"] - adtte["RANDDT"]).dt.days`, out: { text: `events: ${events}   censored: ${adtte.length - events}`, table: adtte.slice(0, 5) } },
    { id: 'km', title: 'Kaplan-Meier by arm', code: `from lifelines import KaplanMeierFitter\nkm = {arm: KaplanMeierFitter().fit(g.AVAL, 1 - g.CNSR)\n      for arm, g in adtte.groupby("ARM")}\nmedians = {arm: f.median_survival_time_ / 30.4375 for arm, f in km.items()}`, out: { text: ARMS.map((a) => `${a}: n=${fits[a].n} events=${fits[a].events} median=${med(a)} mo`).join('\n') } },
    { id: 'logrank', title: 'Log-rank test', code: `from lifelines.statistics import logrank_test\nx, p = adtte.ARM == "Drug X", adtte.ARM == "Placebo"\nlr = logrank_test(adtte.AVAL[x], adtte.AVAL[p], 1 - adtte.CNSR[x], 1 - adtte.CNSR[p])\nhr = exp((O1 - E1) / V)   # log-rank HR estimate`, out: { text: `chi2 = ${lr.chi2.toFixed(4)}   p = ${fmtP(lr.p)}   HR ≈ ${lr.hr.toFixed(3)}` } },
    { id: 'plot', title: 'KM plot', code: `plot_km(km, at_risk=[0, 6, 12, 18, 24], censor_ticks=True)`, out: { plot: true } },
    { id: 'conclude', title: 'Conclusion', code: `conclude(lr, alpha=0.05)`, out: { text: conclusion } },
  ]
  return {
    run, join,
    specHash: ratifiedSpec.hash,
    message: run === 1 ? 'Implement OS primary analysis from ratified spec' : 'Fix: left join SUBJ→DEATH so subjects without a death are censored at LSTALVDT (addresses review)',
    cells, byArm, fits,
    results: { n: adtte.length, events, censored: adtte.length - events, medians: Object.fromEntries(ARMS.map((a) => [a, fits[a].median])), chi2: lr.chi2, p: lr.p, hr: lr.hr, significant, conclusion },
    notes: run === 1
      ? ['Checked DEATH has at most one row per USUBJID (no duplicates).', 'Considered a site-stratified log-rank; spec says unstratified, so not used.']
      : ['Re-checked row count after left join: matches SUBJ.', 'Confirmed censored subjects use LSTALVDT, not data cutoff.'],
  }
}

// Validator agent: independent re-derivation. Receives ONLY spec, raw data and the finished notebook.
function indepKM(rows) {
  const ts = [...new Set(rows.filter((r) => r.e).map((r) => r.t))].sort((a, b) => a - b)
  let S = 1
  for (const t of ts) {
    const n = rows.filter((r) => r.t >= t).length, d = rows.filter((r) => r.e && r.t === t).length
    S *= (n - d) / n
    if (S <= 0.5) return t
  }
  return null
}
function indepLogrank(rows) {
  const ts = [...new Set(rows.filter((r) => r.e).map((r) => r.t))].sort((a, b) => a - b)
  let oe = 0, v = 0
  for (const t of ts) {
    const at = rows.filter((r) => r.t >= t), n = at.length, n1 = at.filter((r) => r.x).length
    const d = rows.filter((r) => r.e && r.t === t).length, d1 = rows.filter((r) => r.x && r.e && r.t === t).length
    oe += d1 - (d * n1) / n
    if (n > 1) v += (d * n1 * (n - n1) * (n - d)) / (n * n * (n - 1))
  }
  return oe * oe / v
}
export function validatorAgent({ spec, rawData, notebook }) {
  const deaths = new Map(rawData.DEATH.map((d) => [d.USUBJID, d.DTHDT]))
  const rows = rawData.SUBJ.map((s) => { const d = deaths.get(s.USUBJID); return { arm: s.ARM, x: s.ARM === 'Drug X', t: daysBetween(s.RANDDT, d || s.LSTALVDT), e: d ? 1 : 0 } })
  const med = Object.fromEntries(ARMS.map((a) => [a, indepKM(rows.filter((r) => r.arm === a))]))
  const chi2 = indepLogrank(rows)
  const R = notebook.results
  const nCens = rawData.SUBJ.length - rawData.DEATH.length
  const fm = (d) => (d == null ? 'NE' : months(d).toFixed(1) + ' mo')
  const checks = [
    { id: 'spec', label: 'Notebook built from the ratified spec (hash match)', expected: spec.hash.slice(0, 12), observed: notebook.specHash.slice(0, 12), pass: notebook.specHash === spec.hash, cell: 'env' },
    { id: 'itt', label: 'ITT N equals SUBJ row count', expected: rawData.SUBJ.length, observed: R.n, pass: R.n === rawData.SUBJ.length, cell: 'join', line: 1, why: 'Spec requires a LEFT join. An inner join drops every subject without a DEATH row, i.e. all censored subjects.' },
    { id: 'cens', label: 'Subjects without death censored at LSTALVDT', expected: nCens, observed: R.censored, pass: R.censored === nCens, cell: 'derive', line: 1, why: 'No censored records remain, so KM and log-rank use deaths only and are biased.' },
    { id: 'events', label: 'Event count equals DEATH rows', expected: rawData.DEATH.length, observed: R.events, pass: R.events === rawData.DEATH.length, cell: 'derive' },
    ...ARMS.map((a) => ({ id: 'med-' + a, label: `Median OS reproduces (${a})`, expected: fm(med[a]), observed: fm(R.medians[a]), pass: med[a] === R.medians[a], cell: 'km', line: 4, why: 'Independent KM gives a different median.' })),
    { id: 'lr', label: 'Log-rank χ² reproduces (|Δ| < 1e-6)', expected: chi2.toFixed(4), observed: R.chi2.toFixed(4), pass: Math.abs(chi2 - R.chi2) < 1e-6, cell: 'logrank', line: 3, why: 'Independent log-rank statistic differs.' },
  ]
  const pIndep = (() => { const z = Math.sqrt(chi2); let t = 1 / (1 + 0.2316419 * z); const pd = 0.3989423 * Math.exp(-z * z / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return 2 * pd })()
  checks.push({ id: 'concl', label: 'Conclusion consistent with p vs α = 0.05', expected: pIndep < 0.05 ? 'significant' : 'not significant', observed: R.significant ? 'significant' : 'not significant', pass: (pIndep < 0.05) === R.significant && checks.every((c) => c.pass), cell: 'conclude', line: 1, why: 'Conclusion rests on statistics that do not reproduce.' })
  const pass = checks.every((c) => c.pass)
  return { checks, pass, independent: { n: rows.length, chi2, p: pIndep, medians: med } }
}
