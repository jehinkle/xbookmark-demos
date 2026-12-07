import { months, atRisk } from './km.js'
import { ARMS } from './data.js'
export const LIGHT = { bg: '#ffffff', fg: '#1f2328', muted: '#59636e', grid: '#d0d7de', arms: { Placebo: '#cf222e', 'Drug X': '#0969da' } }
export const DARK = { bg: '#0d1117', fg: '#e6edf3', muted: '#8d96a0', grid: '#30363d', arms: { Placebo: '#ff7b72', 'Drug X': '#4493f8' } }
export function kmSvg(fits, byArm, c = LIGHT, W = 640, H = 380) {
  const L = 56, R = 16, T = 20, B = 110
  const xmax = 30, x = (d) => L + (Math.min(months(d), xmax) / xmax) * (W - L - R), y = (s) => T + (1 - s) * (H - T - B)
  let g = `<rect width="${W}" height="${H}" fill="${c.bg}"/>`
  for (let m = 0; m <= xmax; m += 6) g += `<line x1="${x(m * 30.4375)}" x2="${x(m * 30.4375)}" y1="${T}" y2="${H - B}" stroke="${c.grid}" stroke-width="0.5"/><text x="${x(m * 30.4375)}" y="${H - B + 16}" fill="${c.muted}" font-size="11" text-anchor="middle" font-family="sans-serif">${m}</text>`
  for (let s = 0; s <= 1.001; s += 0.25) g += `<line x1="${L}" x2="${W - R}" y1="${y(s)}" y2="${y(s)}" stroke="${c.grid}" stroke-width="0.5"/><text x="${L - 6}" y="${y(s) + 4}" fill="${c.muted}" font-size="11" text-anchor="end" font-family="sans-serif">${s.toFixed(2)}</text>`
  g += `<text x="${(L + W - R) / 2}" y="${H - B + 32}" fill="${c.fg}" font-size="12" text-anchor="middle" font-family="sans-serif">Months from randomization</text>`
  g += `<text transform="translate(14 ${(T + H - B) / 2}) rotate(-90)" fill="${c.fg}" font-size="12" text-anchor="middle" font-family="sans-serif">OS probability</text>`
  ARMS.forEach((a, i) => {
    const f = fits[a]; let d = `M${x(0)} ${y(1)}`
    for (const st of f.steps.slice(1)) d += ` H${x(st.t).toFixed(1)} V${y(st.s).toFixed(1)}`
    d += ` H${x(f.maxT).toFixed(1)}`
    g += `<path d="${d}" fill="none" stroke="${c.arms[a]}" stroke-width="2"/>`
    for (const cz of f.censors) g += `<line x1="${x(cz.t)}" x2="${x(cz.t)}" y1="${y(cz.s) - 4}" y2="${y(cz.s) + 4}" stroke="${c.arms[a]}" stroke-width="1.2"/>`
    g += `<line x1="${W - 170}" x2="${W - 150}" y1="${T + 12 + i * 18}" y2="${T + 12 + i * 18}" stroke="${c.arms[a]}" stroke-width="2.5"/><text x="${W - 144}" y="${T + 16 + i * 18}" fill="${c.fg}" font-size="12" font-family="sans-serif">${a} (n=${f.n}, ${f.events} deaths)</text>`
    const ry = H - B + 58 + i * 18
    g += `<text x="${L - 6}" y="${ry}" fill="${c.arms[a]}" font-size="11" text-anchor="end" font-family="sans-serif">${a}</text>`
    for (let m = 0; m <= 24; m += 6) g += `<text x="${x(m * 30.4375)}" y="${ry}" fill="${c.fg}" font-size="11" text-anchor="middle" font-family="sans-serif">${atRisk(byArm[a], m * 30.4375)}</text>`
  })
  g += `<text x="${L}" y="${H - B + 44}" fill="${c.muted}" font-size="10" font-family="sans-serif">Number at risk</text>`
  g += `<text x="${W - R}" y="${H - 6}" fill="${c.muted}" font-size="10" text-anchor="end" font-family="sans-serif">Synthetic data (SYN-301, seed 301) · ticks = censored</text>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${g}</svg>`
}
export function svgToPng(svg, W = 640, H = 380, scale = 2) {
  return new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => { const cv = document.createElement('canvas'); cv.width = W * scale; cv.height = H * scale; const cx = cv.getContext('2d'); cx.scale(scale, scale); cx.drawImage(img, 0, 0, W, H); res(cv.toDataURL('image/png')) }
    img.onerror = rej
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  })
}
