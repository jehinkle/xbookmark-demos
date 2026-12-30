// SYN-302 design math: Schoenfeld events, exponential accrual/follow-up sample size,
// Lan-DeMets O'Brien-Fleming group-sequential boundaries (two-sided test).
import { qnorm, pnorm } from './normal.js'
import { upperBounds, gsDesign, spend } from './gs.js'

export const DEFAULTS = {
  hr: 0.72,
  medianC: 12.0, // months
  alpha: 0.05, // two-sided
  power: 0.85,
  alloc: 1, // experimental : control
  accrual: 18, // months
  followup: 18, // months minimum follow-up
  dropout: 0.05, // annual dropout probability
  looks: [0.5, 0.75, 1.0],
}

export function schoenfeldEvents({ hr, alpha, power, alloc = 1 }) {
  const za = qnorm(1 - alpha / 2)
  const zb = qnorm(power)
  const p = alloc / (1 + alloc)
  const raw = (za + zb) ** 2 / (p * (1 - p) * Math.log(hr) ** 2)
  return { raw, events: Math.ceil(raw - 1e-9), za, zb }
}

function eventFrac(tau, R, lam, eta) {
  if (tau <= 0) return 0
  const k = lam + eta, A = Math.min(tau, R)
  const integ = A - (Math.exp(-k * (tau - A)) - Math.exp(-k * tau)) / k
  return (lam / k) * integ / R
}

export function eventProbability({ hr, medianC, accrual, followup, dropout, alloc = 1 }) {
  const lamC = Math.LN2 / medianC, lamT = lamC * hr
  const eta = dropout > 0 ? -Math.log(1 - dropout) / 12 : 0
  const xT = alloc / (1 + alloc)
  const tau = accrual + followup
  return xT * eventFrac(tau, accrual, lamT, eta) + (1 - xT) * eventFrac(tau, accrual, lamC, eta)
}

// Lan-DeMets OBF spending of the two-sided alpha, gsDesign/rpact convention: the one-sided
// spending function is applied at alpha/2 and doubled, so
// alpha*(t) = 4 - 4*Phi(z_{1-alpha/4}/sqrt(t))  ->  [0.00305, 0.01930, 0.05000] at t = 0.5, 0.75, 1.
export const obfSpendTwoSided = (alpha, t) => 2 * spend('OF', alpha / 2, t)

export function boundaries(params) {
  const { alpha, power, looks } = params
  const half = alpha / 2
  const b = upperBounds(looks, half, 'OF')
  const d = gsDesign({ t: looks, alpha: half, beta: 1 - power, sf: 'OF' })
  return looks.map((t, k) => ({
    look: k === looks.length - 1 ? 'Final' : 'IA' + (k + 1),
    t,
    spentCum: obfSpendTwoSided(alpha, t),
    spentInc: obfSpendTwoSided(alpha, t) - (k ? obfSpendTwoSided(alpha, looks[k - 1]) : 0),
    z: b[k],
    pNominal: 2 * (1 - pnorm(b[k])),
  })).map((r, k, arr) => ({ ...r, inflation: d.IF, cumAlpha: arr[k].spentCum }))
}

export function computeDesign(params) {
  const ev = schoenfeldEvents(params)
  const pEvent = eventProbability(params)
  const N = Math.ceil(ev.events / pEvent - 1e-9)
  const bounds = boundaries(params)
  const looks = params.looks
  return {
    eventsRaw: ev.raw,
    events: ev.events,
    za: ev.za,
    zb: ev.zb,
    pEvent,
    N,
    bounds,
    inflation: bounds[0].inflation,
    milestones: looks.map((t) => Math.ceil(t * ev.events - 1e-9)),
  }
}

export const MONTH_DAYS = 30.4375
