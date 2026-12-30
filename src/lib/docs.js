// Template text for the SYN-302 statistical document chain. Filled with computed values.
const f = (x, d = 2) => (x == null ? 'NR' : Number(x).toFixed(d))
const pct = (x, d = 2) => (100 * x).toFixed(d) + '%'
const T = String.fromCharCode(96)
const fence = (lang, body) => T + T + T + lang + '\n' + body + '\n' + T + T + T

export function designSummaryMd(p, d) {
  return `## Design assumptions · SYN-302 v${d.version}

Two-arm randomized Phase III oncology trial. Primary endpoint **overall survival (OS)**, tested with a two-sided **log-rank test**.

| Parameter | Value |
|---|---|
| Target hazard ratio (experimental vs control) | ${f(p.hr)} |
| Control median OS | ${f(p.medianC, 1)} months |
| Two-sided alpha | ${f(p.alpha, 3)} |
| Power | ${pct(p.power, 0)} |
| Allocation (experimental : control) | ${p.alloc}:1 |
| Accrual / minimum follow-up | ${p.accrual} / ${p.followup} months |
| Annual dropout | ${pct(p.dropout, 0)} |
| Interim information fractions | ${p.looks.map((t) => f(t)).join(' / ')} |

$$
D = \\frac{4\\,(z_{1-\\alpha/2} + z_{1-\\beta})^2}{(\\ln \\mathrm{HR})^2}
= \\frac{4\\,(${f(d.za, 4)} + ${f(d.zb, 4)})^2}{(\\ln ${f(p.hr)})^2}
= ${f(d.eventsRaw, 2)}
$$

Required OS events **D = ${d.events}**. With uniform accrual and exponential survival, the probability of an OS event by the end of follow-up is ${f(d.pEvent, 4)}, so **N = ${d.N}** randomized subjects (fixed-design calculation; the group-sequential inflation factor is ${f(d.inflation, 4)}).
`
}

export function protocolMd(p, d) {
  const m = d.milestones
  return `## 9. Statistical considerations (protocol excerpt)

*Auto-linked to Design Assumptions v${d.designVersion}. Drafted by the spec-writer agent (simulated).*

**9.1 Primary endpoint and hypothesis.** The primary endpoint is overall survival, defined as time from randomization to death from any cause. The null hypothesis $H_0: \\mathrm{HR} = 1$ is tested against $H_1: \\mathrm{HR} \\ne 1$ with a two-sided log-rank test at $\\alpha = ${f(p.alpha, 2)}$.

**9.2 Sample size.** Assuming a hazard ratio of ${f(p.hr)}, a control median OS of ${f(p.medianC, 1)} months, ${pct(p.power, 0)} power and ${p.alloc}:1 allocation, the Schoenfeld formula gives **${d.events} OS events**. With ${p.accrual} months of uniform accrual, ${p.followup} months of minimum follow-up and ${pct(p.dropout, 0)} annual dropout, approximately **${d.N} subjects** will be randomized.

**9.3 Interim analyses.** Two interim analyses for efficacy are planned after **${m[0]}** (${pct(p.looks[0], 0)}) and **${m[1]}** (${pct(p.looks[1], 0)}) of the ${d.events} required events; the final analysis occurs at **${m[2]}** events. Efficacy boundaries use the Lan-DeMets alpha-spending function with O'Brien-Fleming-type boundaries. Interim analyses are reviewed by an independent Data and Safety Monitoring Board (DSMB). Non-binding futility is not included in this version (deferred).

**9.4 Populations.** The primary analysis uses the intention-to-treat population (all randomized subjects, analyzed as randomized).
`
}

export function sapMd(p, d) {
  const rows = d.bounds.map((b, k) => `| ${b.look} | ${f(b.t)} | ${d.milestones[k]} | ${f(b.spentCum, 5)} | ${f(b.z, 4)} | ${f(b.pNominal, 5)} |`).join('\n')
  return `## Statistical Analysis Plan · SYN-302

*Derived from the Protocol Statistical Section. Drafted by the spec-writer agent (simulated).*

### 3.1 Primary analysis

OS is estimated by the Kaplan-Meier method. Subjects alive at the data cut are censored at the last date known alive. The primary comparison is the two-sided log-rank test

$$
\\chi^2_{LR} = \\frac{(O_E - E_E)^2}{V_E}, \\qquad Z = \\frac{E_E - O_E}{\\sqrt{V_E}}
$$

where $Z > 0$ favors the experimental arm. The hazard ratio is estimated with a Cox proportional-hazards model with treatment as the only covariate.

### 3.2 Sample size

$$
D = \\frac{4\\,(z_{1-\\alpha/2} + z_{1-\\beta})^2}{(\\ln \\mathrm{HR})^2} = ${f(d.eventsRaw, 2)} \\Rightarrow ${d.events} \\text{ events}, \\qquad N = \\lceil D / \\hat p_{event} \\rceil = ${d.N}
$$

with $\\mathrm{HR} = ${f(p.hr)}$, $\\alpha = ${f(p.alpha, 2)}$, power $= ${f(p.power, 2)}$, $\\hat p_{event} = ${f(d.pEvent, 4)}$.

### 3.3 Interim analyses and alpha spending

The Lan-DeMets spending function approximating O'Brien-Fleming boundaries spends the two-sided alpha as

$$
\\alpha^*(t) = 4 - 4\\,\\Phi\\!\\left(\\frac{z_{1-\\alpha/4}}{\\sqrt{t}}\\right)
$$

where $t$ is the information fraction (observed OS events / ${d.events}). Critical values are obtained by recursive numerical integration of the Brownian-motion increments of the log-rank score.

| Look | Info. fraction $t$ | OS events | Cumulative $\\alpha^*(t)$ | Efficacy boundary $\\|Z\\|$ | Nominal two-sided $p$ |
|---|---|---|---|---|---|
${rows}

Non-binding futility: **deferred** to a later version.

### 3.4 Ongoing (continuous) analysis between interims

Between prespecified interim analyses the blinded team may refresh rolling data cuts. These cuts report pooled (non-comparative) event accumulation, accrual and data-quality checks only, and spend **no alpha**.
`
}

export function interimMd(p, d) {
  const rows = d.bounds.map((b, k) => `| ${b.look} | ${f(b.t)} | ${d.milestones[k]} | ${f(b.z, 3)} | ${f(b.pNominal, 4)} |`).join('\n')
  return `## Interim Analysis Plan & DSMB Charter · SYN-302

*Derived from the SAP. Drafted by the spec-writer agent (simulated).*

### Interim looks

| Look | $t$ | Trigger (pooled OS events) | Efficacy boundary $\\|Z\\|$ | Nominal $p$ |
|---|---|---|---|---|
${rows}

Boundaries: **Lan-DeMets O'Brien-Fleming** alpha spending (default). Non-binding futility boundary: **deferred for later**.

### Open and closed reports

- **Open report** (blinded study team): accrual, pooled OS events, pooled Kaplan-Meier curve, data-quality / missingness / censoring checks, blinded safety summaries. No treatment-arm comparisons.
- **Closed report** (prepared by the independent **Unblinded Statistician**, delivered only to the DSMB): arm-level Kaplan-Meier curves, unblinded hazard ratio, log-rank $Z$ versus the efficacy boundary, nominal $p$-value, arm-level event counts.

### Blinding firewall

The Unblinded Statistician (DSMB) is a separate role from the blinded study statistician. Programmers, data managers, the blinded statistician and administrators do not receive closed-report content. Every access to closed-report content is written to the audit log.
`
}

export function producerProgram(d, cut) {
  const body = [
    '/* SYN-302 producer program (simulated) - ' + cut.label + ' */',
    'proc lifetest data=adtte_' + cut.id + ' plots=survival;',
    '  time aval * cnsr(1);',
    '  strata trt01p;            /* closed report only */',
    'run;',
    'proc phreg data=adtte_' + cut.id + ';',
    '  model aval * cnsr(1) = trt01pn;',
    'run;',
    '/* planned events D = ' + d.events + '; boundary from SAP 3.3 */',
  ].join('\n')
  return fence('sas', body)
}

export function qcProgram(d, cut) {
  const body = [
    '# SYN-302 independent blind QC program (simulated) - ' + cut.label,
    '# QC programmer works from the SAP and the frozen cut only.',
    'library(survival)',
    'fit <- survfit(Surv(AVAL, 1 - CNSR) ~ TRT01P, data = adtte_' + cut.id + ')',
    'lr  <- survdiff(Surv(AVAL, 1 - CNSR) ~ TRT01P, data = adtte_' + cut.id + ')',
    '# re-derive Z, HR, medians; compare with producer output (tolerance 1e-6)',
    '# planned events D = ' + d.events,
  ].join('\n')
  return fence('r', body)
}
