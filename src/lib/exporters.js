// Client-side PDF (jsPDF) and Word (docx) export of the ratified commit. Real files, generated in the browser.
import { jsPDF } from 'jspdf'
import { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, ImageRun, Footer } from 'docx'
import { kmSvg, svgToPng, LIGHT } from './plot.js'
import { fmtP, months } from './km.js'
import { ARMS } from './data.js'

function bundle({ spec, commit, approvals }) {
  const R = commit.nb.results
  const med = (a) => (R.medians[a] == null ? 'NE' : months(R.medians[a]).toFixed(1))
  const rows = [['Arm', 'N', 'Deaths', 'Median OS (months)'], ...ARMS.map((a) => [a, String(commit.nb.fits[a].n), String(commit.nb.fits[a].events), med(a)])]
  const stats = `Log-rank chi-square = ${R.chi2.toFixed(4)}, p = ${fmtP(R.p)}, log-rank HR estimate = ${R.hr.toFixed(3)}`
  const appr = approvals.map((a) => `${a.status === 'superseded' ? '[SUPERSEDED] ' : '[EFFECTIVE] '}${a.kind} by ${a.role} at ${a.ts}; event hash ${a.hash.slice(0, 16)}…; signature ${a.sig.slice(0, 24)}…${a.supersedes ? `; supersedes ${a.supersedes.slice(0, 16)}…` : ''}${a.reason ? `; reason: ${a.reason}` : ''}`)
  const footer = `Commit ${commit.hash.slice(0, 16)} · spec ${spec.hash.slice(0, 16)} · synthetic data, simulated agents, demo ECDSA keys (not Part 11)`
  return { rows, stats, appr, footer, conclusion: R.conclusion }
}
const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }

export async function exportPdf(ctx) {
  const b = bundle(ctx); const png = await svgToPng(kmSvg(ctx.commit.nb.fits, ctx.commit.nb.byArm, LIGHT))
  const doc = new jsPDF({ unit: 'pt', format: 'letter' }); const W = 612, M = 48; let y = M
  const clean = (t) => t.replace(/≈/g, '~').replace(/→/g, '->').replace(/χ/g, 'chi').replace(/…/g, '...').replace(/·/g, '-')
  const line = (t0, size = 10, bold = false) => { const t = clean(t0); doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); for (const l of doc.splitTextToSize(t, W - 2 * M)) { if (y > 740) { doc.addPage(); y = M } doc.text(l, M, y); y += size * 1.35 } }
  line('SYN-301 OS primary analysis: ratified commit', 15, true); line('Concept demo export. Synthetic data, simulated agents. Not validated.', 9); y += 6
  line('Ratified spec (markdown; equations as LaTeX source)', 12, true)
  for (const l of ctx.spec.text.split('\n')) line(l || ' ', 8.5)
  y += 6; line('Results', 12, true)
  for (const r of b.rows) line(r.join('   |   '), 10, r === b.rows[0])
  line(b.stats); line(b.conclusion)
  if (y > 470) { doc.addPage(); y = M }
  doc.addImage(png, 'PNG', M, y + 4, 480, 285, undefined, 'FAST'); y += 300
  line('Approval history (append-only)', 12, true); for (const a of b.appr) line(a, 8.5)
  const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(7.5); doc.setFont('helvetica', 'normal'); doc.text(clean(b.footer) + `  -  page ${i}/${n}`, M, 772) }
  save(doc.output('blob'), `SYN-301_OS_${ctx.commit.hash.slice(0, 7)}.pdf`)
}

export async function exportDocx(ctx) {
  const b = bundle(ctx); const png = await svgToPng(kmSvg(ctx.commit.nb.fits, ctx.commit.nb.byArm, LIGHT))
  const bytes = Uint8Array.from(atob(png.split(',')[1]), (c) => c.charCodeAt(0))
  const P = (t, o = {}) => new Paragraph({ children: [new TextRun({ text: t, ...o })] })
  const cell = (t, bold) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t, bold })] })] })
  const doc = new Document({
    sections: [{
      footers: { default: new Footer({ children: [P(b.footer, { size: 14 })] }) },
      children: [
        new Paragraph({ text: 'SYN-301 OS primary analysis: ratified commit', heading: HeadingLevel.HEADING_1 }),
        P('Concept demo export. Synthetic data, simulated agents. Not validated.', { italics: true }),
        new Paragraph({ text: 'Ratified spec (markdown; equations as LaTeX source)', heading: HeadingLevel.HEADING_2 }),
        ...ctx.spec.text.split('\n').map((l) => P(l, { font: 'Consolas', size: 17 })),
        new Paragraph({ text: 'Results', heading: HeadingLevel.HEADING_2 }),
        new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: b.rows.map((r, i) => new TableRow({ children: r.map((t) => cell(t, i === 0)) })) }),
        P(b.stats), P(b.conclusion),
        new Paragraph({ children: [new ImageRun({ type: 'png', data: bytes, transformation: { width: 576, height: 342 } })] }),
        new Paragraph({ text: 'Approval history (append-only)', heading: HeadingLevel.HEADING_2 }),
        ...b.appr.map((a) => P(a, { size: 17 })),
      ],
    }],
  })
  save(await Packer.toBlob(doc), `SYN-301_OS_${ctx.commit.hash.slice(0, 7)}.docx`)
}
