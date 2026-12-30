
// Small dependency-free SVG charts: Kaplan-Meier step curves and the OBF boundary plot.
import { MONTH_DAYS } from './design.js'

const W = 560, H = 300, L = 48, R = 14, Tp = 14, B = 40

function kmPath(fit, x, y) {
  let d = ''
  let prev = { t: 0, s: 1 }
  d += 'M' + x(0) + ',' + y(1)
  for (const st of fit.steps.slice(1)) {
    d += 'L' + x(st.t) + ',' + y(prev.s)
    d += 'L' + x(st.t) + ',' + y(st.s)
    prev = st
  }
  d += 'L' + x(fit.maxT) + ',' + y(prev.s)
  return d
}

export function KMChart({ series, title, xMaxMonths }) {
  const maxT = Math.max(30, ...series.map((s) => s.fit.maxT))
  const xm = xMaxMonths ? xMaxMonths * MONTH_DAYS : Math.ceil(maxT / MONTH_DAYS / 6) * 6 * MONTH_DAYS
  const x = (t) => L + (t / xm) * (W - L - R)
  const y = (s) => Tp + (1 - s) * (H - Tp - B)
  const xticks = []
  for (let m = 0; m <= xm / MONTH_DAYS + 1e-9; m += 6) xticks.push(m)
  return (
    <svg viewBox={'0 0 ' + W + ' ' + H} className="chart" role="img" aria-label={title}>
      <text x={L} y={11} className="chart-title">{title}</text>
      {[0, 0.25, 0.5, 0.75, 1].map((s) => (
        <g key={s}>
          <line x1={L} x2={W - R} y1={y(s)} y2={y(s)} className="grid" />
          <text x={L - 6} y={y(s) + 4} textAnchor="end" className="tick">{s.toFixed(2)}</text>
        </g>
      ))}
      {xticks.map((m) => (
        <text key={m} x={x(m * MONTH_DAYS)} y={H - B + 16} textAnchor="middle" className="tick">{m}</text>
      ))}
      <line x1={L} x2={W - R} y1={y(0.5)} y2={y(0.5)} className="median-line" />
      <line x1={L} x2={W - R} y1={H - B} y2={H - B} className="axis" />
      <line x1={L} x2={L} y1={Tp} y2={H - B} className="axis" />
      <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" className="tick">Months from randomization</text>
      {series.map((s) => (
        <g key={s.label}>
          <path d={kmPath(s.fit, x, y)} fill="none" stroke={s.color} strokeWidth="2" />
          {s.fit.censors.map((c, i) => (
            <line key={i} x1={x(c.t)} x2={x(c.t)} y1={y(c.s) - 3} y2={y(c.s) + 3} stroke={s.color} strokeWidth="1" />
          ))}
        </g>
      ))}
      {series.map((s, i) => (
        <g key={'lg' + s.label} transform={'translate(' + (W - R - 150) + ',' + (Tp + 8 + i * 16) + ')'}>
          <line x1={0} x2={18} y1={0} y2={0} stroke={s.color} strokeWidth="2.5" />
          <text x={24} y={4} className="tick">{s.label}</text>
        </g>
      ))}
    </svg>
  )
}

// Efficacy boundary |Z| vs information fraction, with observed interim results (unblinded only).
export function BoundaryChart({ bounds, observed = [], maxZ = 4.2 }) {
  const x = (t) => L + ((t - 0.3) / 0.75) * (W - L - R)
  const y = (z) => Tp + (1 - Math.min(z, maxZ) / maxZ) * (H - Tp - B)
  const curve = []
  for (let t = 0.3; t <= 1.0001; t += 0.01) {
    // OBF-like continuous boundary approximation for display: z_{a/2}/sqrt(t) scaled is not exact;
    // draw the planned look boundaries connected, plus the classic OBF shape c/sqrt(t) anchored at looks.
    curve.push(t)
  }
  const pts = bounds.map((b) => x(b.t) + ',' + y(b.z)).join(' ')
  return (
    <svg viewBox={'0 0 ' + W + ' ' + H} className="chart" role="img" aria-label="O'Brien-Fleming efficacy boundary">
      {[0, 1, 2, 3, 4].map((z) => (
        <g key={z}>
          <line x1={L} x2={W - R} y1={y(z)} y2={y(z)} className="grid" />
          <text x={L - 6} y={y(z) + 4} textAnchor="end" className="tick">{z}</text>
        </g>
      ))}
      {[0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={Tp} y2={H - B} className="grid" />
          <text x={x(t)} y={H - B + 16} textAnchor="middle" className="tick">{t.toFixed(2)}</text>
        </g>
      ))}
      <line x1={L} x2={W - R} y1={H - B} y2={H - B} className="axis" />
      <line x1={L} x2={L} y1={Tp} y2={H - B} className="axis" />
      <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" className="tick">Information fraction t (OS events / planned)</text>
      <polyline points={pts} fill="none" stroke="#cf222e" strokeWidth="2" strokeDasharray="6 4" />
      {bounds.map((b) => (
        <g key={b.look}>
          <rect x={x(b.t) - 5} y={y(b.z) - 5} width="10" height="10" fill="#cf222e" />
          <text x={x(b.t) + 8} y={y(b.z) - 8} className="tick">{b.look}: {b.z.toFixed(3)}</text>
        </g>
      ))}
      {observed.map((o) => (
        <g key={o.label}>
          <circle cx={x(o.t)} cy={y(Math.abs(o.z))} r="6" fill={Math.abs(o.z) >= o.boundary ? '#1a7f37' : '#0969da'} stroke="#fff" strokeWidth="1.5" />
          <text x={x(o.t) + 9} y={y(Math.abs(o.z)) + 14} className="tick">{o.label} Z={o.z.toFixed(2)}</text>
        </g>
      ))}
      <g transform={'translate(' + (L + 10) + ',' + (H - B - 12) + ')'}>
        <line x1={0} x2={18} y1={0} y2={0} stroke="#cf222e" strokeWidth="2" strokeDasharray="6 4" />
        <text x={24} y={4} className="tick">Lan-DeMets OBF efficacy boundary</text>
      </g>
    </svg>
  )
}

export function ProgressBar({ value, max, label }) {
  const pct = Math.max(0, Math.min(100, (100 * value) / max))
  return (
    <div className="progress" aria-label={label}>
      <div className="progress-fill" style={{ width: pct + '%' }} />
      <span className="progress-label">{value} / {max} pooled OS events ({pct.toFixed(0)}%)</span>
    </div>
  )
}
