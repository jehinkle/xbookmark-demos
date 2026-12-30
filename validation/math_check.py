
# Independent Python cross-check of the SYN-302 browser math.
# Reference: scipy (normal quantiles) + independent group-sequential recursion + pure-Python KM / log-rank.
# Usage: node validation/export_browser_results.mjs
#        python validation/math_check.py
import json, math, os, sys
import numpy as np
from scipy.stats import norm

here = os.path.dirname(os.path.abspath(__file__))
B = json.load(open(os.path.join(here, 'browser_results.json')))
rows = []

def check(case, qty, browser, ref, tol):
    if browser is None and ref is None:
        diff = 0
    elif browser is None or ref is None:
        diff = float('inf')
    else:
        diff = abs(browser - ref)
    rows.append((case, qty, browser, ref, diff, tol, diff <= tol))

def events_schoenfeld(hr, alpha, power):
    z = norm.ppf(1 - alpha / 2) + norm.ppf(power)
    return 4 * z ** 2 / math.log(hr) ** 2

def event_frac(tau, R, lam, eta):
    k = lam + eta
    A = min(tau, R)
    integ = A - (math.exp(-k * (tau - A)) - math.exp(-k * tau)) / k
    return lam / k * integ / R

def p_event(p):
    lamC = math.log(2) / p['medianC']; lamT = lamC * p['hr']
    eta = -math.log(1 - p['dropout']) / 12 if p['dropout'] > 0 else 0
    tau = p['accrual'] + p['followup']
    return 0.5 * event_frac(tau, p['accrual'], lamT, eta) + 0.5 * event_frac(tau, p['accrual'], lamC, eta)

def obf_bounds_two_sided(looks, alpha, grid=301):
    # Upper boundaries for a two-sided test at level alpha, gsDesign/rpact convention:
    # the one-sided Lan-DeMets OBF spending function is applied at alpha/2,
    # one-sided alpha*(t) = 2 - 2*Phi(z_(1-alpha/4)/sqrt(t)); the two-sided cumulative
    # alpha spent is twice that: 4 - 4*Phi(z_(1-alpha/4)/sqrt(t)).
    # Independent Armitage-McPherson-Rowe recursion, vectorized Simpson quadrature (numpy).
    half = alpha / 2
    zc2 = norm.ppf(1 - half / 2)
    spent = lambda t: 0.0 if t <= 0 else (half if t >= 1 else 2 * (1 - norm.cdf(zc2 / math.sqrt(t))))
    bounds = []
    prev_t = 0.0
    state = None
    for t in looks:
        inc = spent(t) - (spent(prev_t) if prev_t > 0 else 0.0)
        def exit_prob(b):
            lim = b * math.sqrt(t)
            if state is None:
                return 1 - norm.cdf(lim / math.sqrt(t))
            xs, w = state
            sd = math.sqrt(t - prev_t)
            return float(np.sum(w * norm.sf((lim - xs) / sd)))
        lo, hi = -8.0, 12.0
        for _ in range(100):
            mid = (lo + hi) / 2
            if exit_prob(mid) > inc:
                lo = mid
            else:
                hi = mid
        b = (lo + hi) / 2
        bounds.append(b)
        sdT = math.sqrt(t)
        upper = b * sdT
        lower = max(-9 * sdT, upper - 18 * sdT)
        n = grid
        h = (upper - lower) / (n - 1)
        xs = lower + np.arange(n) * h
        if state is None:
            dens = norm.pdf(xs / sdT) / sdT
        else:
            px, pw = state
            sd = math.sqrt(t - prev_t)
            dens = (pw[:, None] * norm.pdf((xs[None, :] - px[:, None]) / sd) / sd).sum(axis=0)
        idx = np.arange(n)
        sw = np.where((idx == 0) | (idx == n - 1), 1, np.where(idx % 2 == 1, 4, 2)) * h / 3
        state = (xs, sw * dens)
        prev_t = t
    return bounds

def km(rs):
    s = sorted(rs, key=lambda r: r['t'])
    n = len(s); S = 1.0; i = 0; med = None
    while i < len(s):
        t = s[i]['t']; d = 0; c = 0
        while i < len(s) and s[i]['t'] == t:
            if s[i]['e']: d += 1
            else: c += 1
            i += 1
        if d:
            S *= 1 - d / n
            if med is None and S <= 0.5: med = t
        n -= d + c
    return med

def logrank(E, C):
    allr = [(r, 1) for r in E] + [(r, 0) for r in C]
    times = sorted({r['t'] for r, g in allr if r['e']})
    O = Ex = V = 0.0
    for t in times:
        risk = [(r, g) for r, g in allr if r['t'] >= t]
        n = len(risk); n1 = sum(1 for r, g in risk if g == 1)
        ev = [(r, g) for r, g in allr if r['e'] and r['t'] == t]
        d = len(ev); d1 = sum(1 for r, g in ev if g == 1)
        O += d1; Ex += d * n1 / n
        if n > 1: V += d * (n1 / n) * (1 - n1 / n) * (n - d) / (n - 1)
    chi2 = (O - Ex) ** 2 / V
    return {'chi2': chi2, 'z': (Ex - O) / math.sqrt(V), 'p': float(norm.sf(math.sqrt(chi2)) * 2), 'hr': math.exp((O - Ex) / V)}

for case in B['designs']:
    p = case['params']; bd = case['design']
    label = 'Design HR=%s alpha=%s power=%s' % (p['hr'], p['alpha'], p['power'])
    raw = events_schoenfeld(p['hr'], p['alpha'], p['power'])
    check(label, 'Schoenfeld events (raw)', bd['eventsRaw'], raw, 1e-6)
    check(label, 'Schoenfeld events (ceil)', bd['events'], math.ceil(raw - 1e-9), 0)
    pe = p_event(p)
    check(label, 'Event probability', bd['pEvent'], pe, 1e-9)
    check(label, 'Randomized N', bd['N'], math.ceil(bd['events'] / pe - 1e-9), 0)
    ref_b = obf_bounds_two_sided(p['looks'], p['alpha'])
    for k, b in enumerate(bd['bounds']):
        t = p['looks'][k]
        sp = 4 - 4 * norm.cdf(norm.ppf(1 - p['alpha'] / 4) / math.sqrt(t)) if t < 1 else p['alpha']
        check(label, 'OBF cumulative alpha* at t=%.2f' % t, b['spentCum'], sp, 1e-9)
        check(label, 'OBF boundary z at t=%.2f' % t, b['z'], ref_b[k], 1e-3)
        check(label, 'Nominal two-sided p at t=%.2f' % t, b['pNominal'], float(2 * norm.sf(ref_b[k])), 2e-4)

for c in B['cuts']:
    rs = c['rows']
    label = '%s (%s pooled events)' % (c['label'], c['events'])
    check(label, 'Pooled OS events', c['events'], sum(r['e'] for r in rs), 0)
    check(label, 'Pooled KM median (days)', c['pooledMedian'], km(rs), 0)
    E = [r for r in rs if r['arm'] == 'E']; C = [r for r in rs if r['arm'] == 'C']
    check(label, 'Control KM median (days)', c['medianC'], km(C), 0)
    check(label, 'Experimental KM median (days)', c['medianE'], km(E), 0)
    lr = logrank(E, C)
    check(label, 'Log-rank chi-square', c['chi2'], lr['chi2'], 1e-8)
    check(label, 'Log-rank Z (positive favors experimental)', c['z'], lr['z'], 1e-8)
    check(label, 'Log-rank two-sided p', c['p'], lr['p'], 1e-6)  # JS uses a rational erfc approximation (~1e-7 absolute)
    check(label, 'Hazard ratio (log-rank estimate)', c['hr'], lr['hr'], 1e-8)

def fnum(x):
    if x is None: return 'NR'
    if isinstance(x, int): return str(x)
    return ('%.6g' % x) if abs(x) >= 1e-4 or x == 0 else '%.4e' % x

ok = sum(1 for r in rows if r[6])
import scipy
out = []
out.append('# SYN-302 math cross-check\n')
out.append('Browser computations in the SYN-302 Clinaform-style statistics demo, checked against an independent Python reference (scipy ' + scipy.__version__ + '). Generated by validation/math_check.py from validation/browser_results.json, which validation/export_browser_results.mjs produces by importing the same modules the browser bundle uses.\n')
out.append('Reference methods:\n')
out.append('- Schoenfeld events: D = 4 (z_(1-alpha/2) + z_(1-beta))^2 / (ln HR)^2, normal quantiles from scipy.stats.norm.')
out.append('- Sample size: uniform accrual, exponential survival, exponential dropout; N = ceil(D / p_event).')
out.append("- Lan-DeMets O'Brien-Fleming boundaries for a two-sided test: gsDesign/rpact convention: the one-sided spending function is applied at alpha/2 and doubled for the two-sided cumulative alpha, alpha*(t) = 4 - 4*Phi(z_(1-alpha/4)/sqrt(t)). Critical values from an independent Armitage-McPherson-Rowe recursion with vectorized Simpson quadrature (numpy, grid 301), separate from the JavaScript implementation.")
out.append('- Kaplan-Meier medians and the log-rank test: pure-Python re-implementation on the exported cut-level rows (arm, time in days, event flag).\n')
out.append('**Result: %d / %d checks within tolerance.**\n' % (ok, len(rows)))
out.append('| Case | Quantity | Browser (JS) | Python reference | Abs. diff | Tolerance | Pass |')
out.append('|---|---|---|---|---|---|---|')
for case, qty, b, r, d, tol, p in rows:
    out.append('| %s | %s | %s | %s | %.2e | %g | %s |' % (case, qty, fnum(b), fnum(r), d, tol, 'yes' if p else 'NO'))
out.append('\nNote: the brief\'s example diff "required events 280 -> 397" was illustrative. With the locked defaults (two-sided alpha 0.05, 85% power) the Schoenfeld calculation gives 333 events at HR 0.72 and 477 at HR 0.76, and the demo shows those values.\n')
out.append('Mock demo, not validated for production use.\n')
open(os.path.join(here, 'MATH-CHECK.md'), 'w').write('\n'.join(out))
print('%d / %d checks within tolerance' % (ok, len(rows)))
for r in rows:
    if not r[6]: print('FAIL', r)
sys.exit(0 if ok == len(rows) else 1)
