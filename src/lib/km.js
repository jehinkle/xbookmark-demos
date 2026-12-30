// Kaplan-Meier and log-rank (producer runtime). Rows: { t: days, e: 1 event / 0 censored }
export function erfc(x) {
  const z = Math.abs(x), t = 1 / (1 + 0.5 * z)
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))))
  return x >= 0 ? r : 2 - r
}
export function kmFit(rows) {
  const s = [...rows].sort((a, b) => a.t - b.t)
  let n = s.length, S = 1, i = 0
  const steps = [{ t: 0, s: 1 }], censors = []
  while (i < s.length) {
    const t = s[i].t; let d = 0, c = 0
    while (i < s.length && s[i].t === t) { s[i].e ? d++ : c++; i++ }
    if (d > 0) { S *= 1 - d / n; steps.push({ t, s: S }) }
    if (c > 0) censors.push({ t, s: S })
    n -= d + c
  }
  const m = steps.find((x) => x.s <= 0.5)
  return { steps, censors, median: m ? m.t : null, n: rows.length, events: rows.filter((r) => r.e).length, maxT: s.length ? s[s.length - 1].t : 0 }
}
export const atRisk = (rows, t) => rows.filter((r) => r.t >= t).length
export function logrank(g1, g0) {
  const all = [...g1.map((r) => ({ ...r, g: 1 })), ...g0.map((r) => ({ ...r, g: 0 }))]
  const times = [...new Set(all.filter((r) => r.e).map((r) => r.t))].sort((a, b) => a - b)
  let O = 0, E = 0, V = 0
  for (const t of times) {
    const risk = all.filter((r) => r.t >= t), n = risk.length, n1 = risk.filter((r) => r.g === 1).length
    const ev = all.filter((r) => r.e && r.t === t), d = ev.length, d1 = ev.filter((r) => r.g === 1).length
    O += d1; E += (d * n1) / n
    if (n > 1) V += d * (n1 / n) * (1 - n1 / n) * ((n - d) / (n - 1))
  }
  const chi2 = (O - E) ** 2 / V
  return { O1: O, E1: E, V, chi2, p: erfc(Math.sqrt(chi2 / 2)), hr: Math.exp((O - E) / V) }
}
export const months = (d) => d / 30.4375
export const fmtP = (p) => (p < 0.0001 ? '<0.0001' : p.toFixed(4))
