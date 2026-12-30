
import { useEffect, useMemo, useRef, useState } from 'react'
import 'katex/dist/katex.min.css'
import { DEFAULTS, computeDesign, MONTH_DAYS } from './lib/design.js'
import { makeStudy, SEED } from './lib/data.js'
import { buildCuts, analyzeCut, blindQc, compareQc } from './lib/analysis.js'
import { designSummaryMd, protocolMd, sapMd, interimMd, producerProgram, qcProgram } from './lib/docs.js'
import { renderMd } from './lib/md.js'
import { sha256, canon, genKeys, sign, verifySig } from './lib/crypto.js'
import { KMChart, BoundaryChart, ProgressBar } from './lib/charts.jsx'
import './App.css'

const ROLES = {
  programmer: { label: 'Programmer', hint: 'Writes source programs. Cannot ratify specs, approve, or see closed DSMB reports.' },
  dm: { label: 'Data Manager', hint: 'Owns data cuts and data-quality queries. Cannot ratify specs, approve, or see closed DSMB reports.' },
  blinded: { label: 'Blinded Statistician', hint: 'Ratifies Design, Protocol, SAP and Interim/DSMB plan. Sees open (blinded) reports only.' },
  unblinded: { label: 'Unblinded Statistician (DSMB)', hint: 'Independent statistician supporting the DSMB. Only role that can open the Closed DSMB Report and sign off interim cuts.' },
  admin: { label: 'Admin', hint: 'Can supersede a prior signed approval. Sees audit metadata only; closed-report efficacy stays restricted.' },
}
const NODES = [
  { id: 'design', n: 1, title: 'Design Assumptions', file: 'design-assumptions.md' },
  { id: 'protocol', n: 2, title: 'Protocol Statistical Section', file: 'protocol-sec9-statistics.md' },
  { id: 'sap', n: 3, title: 'Statistical Analysis Plan', file: 'sap.md' },
  { id: 'interim', n: 4, title: 'Interim Analysis Plan & DSMB Charter', file: 'interim-plan-dsmb-charter.md' },
  { id: 'outputs', n: 5, title: 'Outputs & Independent Validation', file: 'outputs-qc.md' },
]
const TABS = [
  { id: 'chain', label: 'Traceability chain' },
  { id: 'timeline', label: 'Continuous analysis' },
  { id: 'dsmb', label: 'DSMB reports' },
  { id: 'audit', label: 'Audit log' },
]
const GENESIS = '0'.repeat(64)
const PARAM_LABEL = { hr: 'HR', medianC: 'Control median OS', alpha: 'Alpha', power: 'Power', accrual: 'Accrual', followup: 'Follow-up', dropout: 'Dropout' }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const fmt = (x, d = 2) => (x == null || Number.isNaN(x) ? 'NR' : Number(x).toFixed(d))
const fmtP = (p) => (p < 0.0001 ? '<0.0001' : p.toFixed(4))
const months = (d) => (d == null ? 'NR' : (d / MONTH_DAYS).toFixed(1))

function download(name, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function Pill({ kind, children, testid }) {
  return <span className={'status ' + kind} data-testid={testid}>{children}</span>
}

function Md({ src }) {
  return <div className="md" dangerouslySetInnerHTML={{ __html: renderMd(src) }} />
}

export default function App() {
  const [, force] = useState(0)
  const S = useRef(null)
  if (!S.current) {
    S.current = {
      role: 'blinded',
      tab: 'chain',
      selected: 'design',
      params: { ...DEFAULTS },
      designVersion: 1,
      versions: { design: 1, protocol: 1, sap: 1, interim: 1, outputs: 1 },
      builtFrom: { protocol: 1, sap: 1, interim: 1, outputs: 1 },
      gate: 'warn',
      approvals: [],
      log: [],
      keys: null,
      tampered: false,
      verify: null,
      cutIndex: -1,
      busy: null,
      agentLog: [],
      msg: null,
      lastDiff: null,
      ready: false,
    }
  }
  const st = S.current
  const set = (patch) => { Object.assign(st, patch); force((x) => x + 1) }

  const design = useMemo(() => ({ ...computeDesign(st.params), version: st.designVersion, designVersion: st.designVersion }), [st.params, st.designVersion])
  // Downstream documents are built from the design version recorded in builtFrom.
  const builtParamsRef = useRef({ ...DEFAULTS })
  const builtDesign = useMemo(() => ({ ...computeDesign(builtParamsRef.current), version: st.builtFrom.protocol, designVersion: st.builtFrom.protocol }), [st.builtFrom.protocol, st.versions.protocol])

  // The synthetic study cohort is fixed (generated once from the default design); design edits change the planned milestones, not the observed data.
  const study = useMemo(() => makeStudy({ n: computeDesign(DEFAULTS).N, hr: DEFAULTS.hr, medianC: DEFAULTS.medianC, accrual: DEFAULTS.accrual, dropout: DEFAULTS.dropout }), [])
  const cuts = useMemo(() => buildCuts(study, builtDesign, builtParamsRef.current), [study, builtDesign])

  const isStale = (id) => id !== 'design' && st.builtFrom[id] !== st.designVersion
  const anyDownstreamStale = NODES.some((n) => isStale(n.id))

  async function append(action, actor, role, detail, meta = {}, signWith = null) {
    const prev = st.log.length ? st.log[st.log.length - 1].hash : GENESIS
    const body = { seq: st.log.length + 1, ts: new Date().toISOString(), actor, role, action, detail, meta, prevHash: prev }
    const hash = await sha256(canon(body))
    let sig = null, keyFp = null
    if (signWith && st.keys) { sig = await sign(st.keys[signWith].privateKey, hash); keyFp = st.keys[signWith].fp }
    st.log = [...st.log, { ...body, hash, sig, keyFp, signer: signWith }]
    force((x) => x + 1)
    return hash
  }
  const who = () => 'you (' + ROLES[st.role].label + ')'

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const keys = await genKeys(Object.keys(ROLES))
      if (cancelled) return
      st.keys = keys
      await append('demo.start', 'system', null, 'SYN-302 demo session started. Design v1 loaded; document chain generated.', { seed: SEED })
      await append('agent.spec.generate', 'spec-writer agent (simulated)', null, 'Protocol section, SAP and Interim/DSMB plan drafted from Design v1', { designVersion: 1 })
      await append('agent.producer.run', 'producer agent (simulated)', null, 'Source programs run; outputs produced for planned cuts', {})
      await append('agent.qc.run', 'blind validator agent (simulated)', null, 'Independent QC programs run; comparison PASS. Outputs Complete (3/3 evidence).', {})
      set({ ready: true })
    })()
    return () => { cancelled = true }
  }, [])

  async function setRole(r) {
    if (r === st.role) return
    set({ role: r })
    await append('session.role', 'you (' + ROLES[r].label + ')', r, 'Switched role to ' + ROLES[r].label)
    if (r === 'unblinded') await append('blind.unblinded_access', 'you (' + ROLES[r].label + ')', r, 'Unblinded access granted: Closed DSMB Report unlocked for Unblinded Statistician (DSMB)')
  }

  function diffText(from, to, dFrom, dTo) {
    const parts = []
    for (const k of Object.keys(PARAM_LABEL)) if (from[k] !== to[k]) parts.push(PARAM_LABEL[k] + ' ' + from[k] + ' -> ' + to[k])
    if (dFrom.events !== dTo.events) parts.push('required events ' + dFrom.events + ' -> ' + dTo.events)
    if (dFrom.N !== dTo.N) parts.push('N ' + dFrom.N + ' -> ' + dTo.N)
    return parts.join('; ')
  }

  async function changeParam(k, v) {
    const num = Number(v)
    if (!Number.isFinite(num)) return
    const before = { ...st.params }
    const dBefore = computeDesign(before)
    const next = { ...before, [k]: num }
    if (k === 'hr' && (num <= 0.1 || num >= 1.5)) return
    const dNext = computeDesign(next)
    const wasVersion = st.designVersion
    st.params = next
    st.designVersion = wasVersion + 1
    st.versions = { ...st.versions, design: st.designVersion }
    const dBuilt = computeDesign(builtParamsRef.current)
    st.lastDiff = diffText(builtParamsRef.current, next, dBuilt, dNext)
    set({})
    await append('design.edit', who(), st.role, 'Design Assumptions v' + st.designVersion + ': ' + PARAM_LABEL[k] + ' ' + before[k] + ' -> ' + num + '. Recomputed required events ' + dBefore.events + ' -> ' + dNext.events + ', N ' + dBefore.N + ' -> ' + dNext.N, { param: k, from: before[k], to: num })
    const staleNow = NODES.filter((n) => isStale(n.id)).map((n) => n.title)
    if (staleNow.length) await append('trace.stale', 'system', null, 'Downstream marked Stale: ' + staleNow.join(', ') + ' (' + st.lastDiff + ')', { gate: st.gate })
  }

    async function regenerate() {
    if (st.busy) return
    const steps = [
      ['spec-writer agent (simulated)', 'Redrafting Protocol Statistical Section from Design v' + st.designVersion],
      ['spec-writer agent (simulated)', 'Redrafting SAP: Schoenfeld events, log-rank, Lan-DeMets OBF boundaries'],
      ['spec-writer agent (simulated)', 'Updating Interim Analysis Plan & DSMB Charter boundary table'],
      ['producer agent (simulated)', 'Re-running source programs on regenerated synthetic cut data'],
      ['blind validator agent (simulated)', 'Re-running independent QC programs and comparing with producer output'],
    ]
    set({ busy: 'regen', agentLog: [] })
    for (const [a, m] of steps) {
      st.agentLog = [...st.agentLog, { a, m }]
      force((x) => x + 1)
      await append('agent.step', a, null, m, {})
      await sleep(450)
    }
    builtParamsRef.current = { ...st.params }
    const v = st.designVersion
    st.builtFrom = { protocol: v, sap: v, interim: v, outputs: v }
    st.versions = { design: v, protocol: st.versions.protocol + 1, sap: st.versions.sap + 1, interim: st.versions.interim + 1, outputs: st.versions.outputs + 1 }
    st.lastDiff = null
    st.approvals = st.approvals.map((x) => (x.status === 'effective' && x.target !== 'design' ? { ...x, status: 'superseded', supersededBy: 'regeneration' } : x))
    set({ busy: null })
    await append('trace.regenerate', who(), st.role, 'Regenerate & Re-validate Downstream complete. Downstream documents rebuilt from Design v' + v + '; independent QC comparison PASS; stale flags cleared.', { designVersion: v })
  }

  function approvalFor(target) {
    return st.approvals.filter((a) => a.target === target && a.status === 'effective').slice(-1)[0]
  }

  async function ratify(nodeId) {
    const node = NODES.find((n) => n.id === nodeId)
    if (st.role !== 'blinded') {
      set({ msg: { kind: 'danger', text: ROLES[st.role].label + ' cannot ratify ' + node.title + '. Only the Blinded Statistician ratifies design documents.' } })
      await append('approval.denied', who(), st.role, 'Ratification of ' + node.title + ' denied: role not permitted', { node: nodeId })
      return
    }
    const stale = nodeId === 'design' ? false : isStale(nodeId)
    const upstreamStale = nodeId !== 'design' && NODES.some((n) => n.n < node.n && isStale(n.id))
    if ((stale || upstreamStale) && st.gate === 'block') {
      set({ msg: { kind: 'danger', text: 'Blocked: ' + node.title + ' cannot be approved while upstream content is stale (workflow gate = Block).' } })
      await append('approval.blocked', who(), st.role, 'Approval of ' + node.title + ' blocked by workflow gate (Block): upstream stale. ' + (st.lastDiff || ''), { node: nodeId, gate: 'block' })
      return
    }
    const warn = stale || upstreamStale
    const id = 'APR-' + String(st.approvals.length + 1).padStart(3, '0')
    const hash = await append('approval.sign', who(), st.role, 'Signed approval ' + id + ': ' + node.title + ' v' + st.versions[nodeId] + ' ratified by Blinded Statistician' + (warn ? ' WITH STALE WARNING (workflow gate = Warn)' : ''), { approval: id, node: nodeId, staleWarning: warn, gate: st.gate }, 'blinded')
    st.approvals = [...st.approvals, { id, target: nodeId, label: node.title, role: 'blinded', status: 'effective', hash, staleWarning: warn, version: st.versions[nodeId] }]
    set({ msg: { kind: warn ? 'attention' : 'success', text: node.title + ' ratified and signed (' + id + ')' + (warn ? ' with a stale warning logged to the audit trail.' : '.') } })
  }

  async function signInterim(cut) {
    const target = 'cut:' + cut.id
    if (st.role !== 'unblinded') {
      set({ msg: { kind: 'danger', text: ROLES[st.role].label + ' cannot sign off a Closed DSMB interim cut. Only the Unblinded Statistician (DSMB) can.' } })
      await append('approval.denied', who(), st.role, 'Sign-off of ' + cut.label + ' denied: requires Unblinded Statistician (DSMB)', { cut: cut.id })
      return
    }
    if (isStale('outputs') && st.gate === 'block') {
      set({ msg: { kind: 'danger', text: 'Blocked: interim cut sign-off prevented while outputs are stale (workflow gate = Block).' } })
      await append('approval.blocked', who(), st.role, 'Sign-off of ' + cut.label + ' blocked by workflow gate (Block): outputs stale', { cut: cut.id })
      return
    }
    const warn = isStale('outputs')
    const id = 'APR-' + String(st.approvals.length + 1).padStart(3, '0')
    const hash = await append('approval.sign', who(), st.role, 'Signed approval ' + id + ': Closed DSMB Report for ' + cut.label + ' signed off by Unblinded Statistician (DSMB)' + (warn ? ' WITH STALE WARNING' : ''), { approval: id, cut: cut.id, staleWarning: warn }, 'unblinded')
    st.approvals = [...st.approvals, { id, target, label: 'Closed DSMB Report · ' + cut.label, role: 'unblinded', status: 'effective', hash, staleWarning: warn }]
    set({ msg: { kind: 'success', text: cut.label + ' closed report signed off (' + id + ').' } })
  }

  async function supersede(apprId) {
    const a = st.approvals.find((x) => x.id === apprId)
    if (!a) return
    if (st.role !== 'admin') {
      set({ msg: { kind: 'danger', text: ROLES[st.role].label + ' cannot supersede approvals. Only Admin can.' } })
      await append('approval.supersede_denied', who(), st.role, 'Supersede of ' + apprId + ' denied: role not permitted', { approval: apprId })
      return
    }
    const id = 'APR-' + String(st.approvals.length + 1).padStart(3, '0')
    const hash = await append('approval.supersede', who(), st.role, 'Signed supersession ' + id + ' supersedes ' + a.id + ' (' + a.label + '). Original ' + a.id + ' kept intact in the append-only log.', { approval: id, supersedes: a.id, supersedesHash: a.hash }, 'admin')
    st.approvals = st.approvals.map((x) => (x.id === a.id ? { ...x, status: 'superseded', supersededBy: id } : x)).concat([{ id, target: a.target, label: a.label, role: 'admin', status: 'effective', hash, supersedes: a.id }])
    set({ msg: { kind: 'success', text: id + ' supersedes ' + a.id + '. The original entry remains in the log.' } })
  }

  async function setGate(g) {
    if (g === st.gate) return
    set({ gate: g })
    await append('workflow.gate', who(), st.role, 'Workflow gate set to ' + g.toUpperCase(), { gate: g })
  }

  async function verifyChain() {
    let prev = GENESIS
    const problems = []
    for (const e of st.log) {
      const { hash, sig, keyFp, signer, ...body } = e
      const h = await sha256(canon(body))
      if (h !== hash) problems.push('Entry #' + e.seq + ' (' + e.action + '): stored hash does not match content')
      if (body.prevHash !== prev) problems.push('Entry #' + e.seq + ': previous-hash link broken')
      if (sig && signer) {
        const ok = await verifySig(st.keys[signer].publicKey, sig, hash)
        if (!ok) problems.push('Entry #' + e.seq + ': signature invalid')
      }
      prev = hash
    }
    set({ verify: { ok: problems.length === 0, problems, n: st.log.length, at: new Date().toLocaleTimeString() } })
  }

  async function tamper() {
    const idx = st.log.findIndex((e) => e.action === 'approval.sign')
    const i = idx >= 0 ? idx : Math.min(1, st.log.length - 1)
    if (i < 0) return
    st.log = st.log.map((e, j) => (j === i ? { ...e, detail: e.detail.replace('ratified', 'REJECTED').replace('signed off', 'withdrawn') + ' [edited after signing]' } : e))
    set({ tampered: true, verify: null })
  }

  async function exportSpec() {
    const spec = {
      schema: 'demo-lab/stats-traceability-spec', schemaVersion: '0.1', study: 'SYN-302',
      design: { version: st.designVersion, params: st.params },
      computed: { requiredEvents: design.events, requiredEventsRaw: design.eventsRaw, n: design.N, eventProbability: design.pEvent, milestones: design.milestones, boundaries: design.bounds },
      nodes: NODES.map((n) => ({ id: n.id, title: n.title, version: st.versions[n.id], builtFromDesignVersion: n.id === 'design' ? st.designVersion : st.builtFrom[n.id], stale: isStale(n.id), approval: approvalFor(n.id)?.id || null })),
      workflowGate: st.gate,
      approvals: st.approvals,
      syntheticData: { seed: SEED, note: 'deterministic seeded generator; no real patients' },
    }
    download('SYN-302-stats-spec.json', spec)
    await append('export.spec', who(), st.role, 'Exported SYN-302 spec JSON', {})
  }
  async function exportAudit() {
    download('SYN-302-audit-log.json', { schema: 'demo-lab/hash-chain-audit-log', schemaVersion: '0.1', study: 'SYN-302', entries: st.log })
  }

  // ---------- derived timeline ----------
  const currentCut = st.cutIndex >= 0 ? cuts[st.cutIndex] : null
  const cutResults = useMemo(() => cuts.map((c) => analyzeCut(study, c, builtDesign)), [cuts, study, builtDesign])
  const ia1 = cuts.find((c) => c.id === 'ia1')

  async function gotoCut(i) {
    if (i < 0 || i >= cuts.length) return
    const c = cuts[i]
    set({ cutIndex: i })
    if (c.track === 'A') await append('cut.rolling_blinded', 'pipeline (CI-style re-execution)', null, c.label + ': data cut frozen at ' + c.target + ' pooled OS events; blinded open report refreshed; QC diff re-run. Alpha spent: 0.', { cut: c.id })
    else await append('cut.interim_unblinded', 'pipeline (CI-style re-execution)', null, c.label + ' triggered at ' + c.target + ' pooled OS events (planned information fraction ' + c.plannedT + '); data cut frozen; closed report prepared by Unblinded Statistician.', { cut: c.id })
  }

  const canSeeClosed = st.role === 'unblinded'

  function nodeStatus(n) {
    if (isStale(n.id)) return <Pill kind="stale" testid={'status-' + n.id}>Stale</Pill>
    if (n.id === 'outputs') return <Pill kind="complete" testid={'status-' + n.id}>Complete · 3/3</Pill>
    const a = approvalFor(n.id)
    if (a) return <Pill kind="ratified" testid={'status-' + n.id}>{a.staleWarning ? 'Ratified (stale warning)' : 'Ratified'}</Pill>
    return <Pill kind="draft" testid={'status-' + n.id}>Draft</Pill>
  }

  const sel = NODES.find((n) => n.id === st.selected)

  function renderNodeBody() {
    const id = st.selected
    const stale = isStale(id)
    const dd = id === 'design' ? design : builtDesign
    const pp = id === 'design' ? st.params : builtParamsRef.current
    const banner = stale ? (
      <div className="stale-banner" data-testid="stale-banner">
        <strong>Stale.</strong> Built from Design v{st.builtFrom[id]}; current Design is v{st.designVersion}. Change: <span className="mono" data-testid="stale-diff">{st.lastDiff}</span>
        {st.gate === 'block' ? <span> · Workflow gate <strong>Block</strong>: approval disabled.</span> : <span> · Workflow gate <strong>Warn</strong>: approval allowed with a logged warning.</span>}
      </div>
    ) : null
    if (id === 'design') {
      const fields = [
        ['hr', 'Target hazard ratio', 0.01], ['medianC', 'Control median OS (months)', 0.5], ['alpha', 'Two-sided alpha', 0.005], ['power', 'Power', 0.01],
        ['accrual', 'Accrual (months)', 1], ['followup', 'Minimum follow-up (months)', 1], ['dropout', 'Annual dropout', 0.01],
      ]
      return (
        <>
          <div className="param-grid">
            {fields.map(([k, label, step]) => (
              <label key={k} className="param">{label}
                <input type="number" step={step} value={st.params[k]} data-testid={'param-' + k} onChange={(e) => changeParam(k, e.target.value)} />
              </label>
            ))}
            <label className="param">Allocation (exp : ctrl)<input type="text" value="1:1" disabled /></label>
            <label className="param">Interim info. fractions<input type="text" value="0.50 / 0.75 / 1.00" disabled /></label>
          </div>
          <div className="kpis">
            <div className="kpi"><div className="kpi-v" data-testid="kpi-events">{design.events}</div><div className="kpi-l">Required OS events (Schoenfeld, raw {fmt(design.eventsRaw)})</div></div>
            <div className="kpi"><div className="kpi-v" data-testid="kpi-n">{design.N}</div><div className="kpi-l">Randomized N (event prob. {fmt(design.pEvent, 3)})</div></div>
            <div className="kpi"><div className="kpi-v">{design.milestones.join(' / ')}</div><div className="kpi-l">Interim triggers: pooled OS events at IA1 / IA2 / Final</div></div>
          </div>
          {anyDownstreamStale && <div className="note">Design changed since downstream documents were built: <span className="mono">{st.lastDiff}</span>. Downstream nodes are stale until regenerated.</div>}
          <Md src={designSummaryMd(st.params, design)} />
          <h4>Lan-DeMets O'Brien-Fleming efficacy boundaries</h4>
          <BoundaryTable d={design} />
          <BoundaryChart bounds={design.bounds} />
        </>
      )
    }
    if (id === 'protocol') return <>{banner}<Md src={protocolMd(pp, dd)} /></>
    if (id === 'sap') return <>{banner}<Md src={sapMd(pp, dd)} /><BoundaryChart bounds={dd.bounds} /></>
    if (id === 'interim') return <>{banner}<Md src={interimMd(pp, dd)} /><BoundaryTable d={dd} /><BoundaryChart bounds={dd.bounds} /></>
    return <>{banner}<OutputsPanel /></>
  }

  function approveBar(nodeId) {
    const a = approvalFor(nodeId)
    const stale = isStale(nodeId)
    const blocked = stale && st.gate === 'block'
    return (
      <div className="approve-bar">
        {a ? <span>Signed approval <span className="mono">{a.id}</span> by {ROLES[a.role].label}{a.status === 'superseded' ? ' (superseded by ' + a.supersededBy + ')' : ''}{a.staleWarning ? ' · with stale warning' : ''}</span> : <span className="muted">Not yet ratified</span>}
        <button className="btn merge" data-testid={'ratify-' + nodeId} disabled={blocked || !!a} onClick={() => ratify(nodeId)}>{blocked ? 'Blocked (stale)' : 'Ratify & sign'}</button>
        {blocked && <Pill kind="blocked">Blocked</Pill>}
      </div>
    )
  }

  function OutputsPanel() {
    const cut = cuts.find((c) => c.id === 'ia1')
    const res = cutResults[cuts.indexOf(cut)]
    const qc = blindQc(study, cut, builtDesign)
    const cmp = compareQc(res, qc, false)
    const stale = isStale('outputs')
    const evidence = [
      { k: 'Source program', ok: !stale, note: 'producer agent · prod_ia1_open.sas' },
      { k: 'Independent blind QC program', ok: !stale, note: 'blind validator agent · qc_ia1_open.R' },
      { k: 'Passing comparison', ok: !stale && cmp.pass, note: cmp.pass ? 'diff PASS (' + cmp.diffs.length + '/' + cmp.diffs.length + ' match)' : 'diff FAIL' },
    ]
    return (
      <div data-testid="outputs-panel">
        <p className="muted">Clinaform completion rule: an output counts as <strong>Complete</strong> only when the source program, an independent blind QC program and a passing comparison are all attached. Shown for the blinded open report at IA1 ({cut.target} pooled OS events); closed-report results are on the DSMB reports tab.</p>
        <div className="evidence">
          {evidence.map((e) => (
            <div key={e.k} className={'evi ' + (e.ok ? 'ok' : 'missing')}>
              <span>{e.ok ? '✓' : '○'}</span> <strong>{e.k}</strong> <span className="muted">{stale ? 'withdrawn (stale)' : e.note}</span>
            </div>
          ))}
          <div>Status: {stale ? <Pill kind="stale" testid="outputs-complete">Stale · evidence withdrawn</Pill> : <Pill kind="complete" testid="outputs-complete">Complete · 3/3</Pill>}</div>
        </div>
        <table className="tbl">
          <thead><tr><th>QC item (blinded)</th><th>Producer</th><th>Independent QC</th><th>Diff</th></tr></thead>
          <tbody>
            {cmp.diffs.map((d) => (
              <tr key={d.item}><td>{d.item}</td><td className="mono">{d.producer == null ? 'NR' : fmt(d.producer, Number.isInteger(d.producer) ? 0 : 3)}</td><td className="mono">{d.qc == null ? 'NR' : fmt(d.qc, Number.isInteger(d.qc) ? 0 : 3)}</td><td>{stale ? <Pill kind="stale">Stale</Pill> : d.match ? <Pill kind="complete">Match</Pill> : <Pill kind="blocked">Diff</Pill>}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="two">
          <div><h4>Source program</h4><Md src={producerProgram(builtDesign, cut)} /></div>
          <div><h4>Independent QC program</h4><Md src={qcProgram(builtDesign, cut)} /></div>
        </div>
      </div>
    )
  }

  // ---------- timeline tab ----------
  function TimelineTab() {
    const idx = st.cutIndex
    const cut = currentCut
    const res = idx >= 0 ? cutResults[idx] : null
    const qc = cut ? blindQc(study, cut, builtDesign) : null
    const cmp = res ? compareQc(res, qc, false) : null
    const stale = isStale('outputs')
    return (
      <div className="panel" data-testid="timeline">
        <div className="panel-head">
          <div>
            <h3>Continuous analysis timeline · SYN-302</h3>
            <p className="muted">Two tracks. <strong>Track A</strong>: rolling blinded cuts between interims (CI-style pipeline re-execution, pooled summaries, zero alpha spent). <strong>Track B</strong>: discrete unblinded interim / DSMB cuts at prespecified information fractions, evaluated against Lan-DeMets OBF boundaries.</p>
          </div>
          <div className="row">
            <button className="btn" data-testid="cut-reset" onClick={() => set({ cutIndex: -1 })}>Reset</button>
            <button className="btn primary" data-testid="next-cut" disabled={idx >= cuts.length - 1} onClick={() => gotoCut(idx + 1)}>Next data cut →</button>
          </div>
        </div>
        <div className="tracks">
          <div className="track-legend"><span className="track-label a">■ Track A · Rolling blinded cuts (zero alpha spent)</span><span className="track-label b">■ Track B · Discrete unblinded interim / DSMB cuts (alpha spending)</span></div>
          <div className="track-line">
            {cuts.map((c, i) => (
              <button key={c.id} data-testid={'cut-' + c.id} className={'cut ' + (c.track === 'A' ? 'a' : 'b') + (i === idx ? ' on' : '') + (i < idx ? ' past' : '')} onClick={() => gotoCut(i)}>
                <span className="cut-short">{c.short}</span>
                <span className="cut-sub">{c.target} events</span>
                <span className="cut-sub">{c.day == null ? 'not reached' : 'month ' + c.month.toFixed(1)}</span>
              </button>
            ))}
          </div>
        </div>
        {!cut && <div className="empty">No data cut yet. Click <strong>Next data cut</strong> to run Rolling blinded cut 1.</div>}
        {cut && !res && <div className="empty" data-testid="cut-detail">{cut.label}: the planned trigger of {cut.target} pooled OS events is not reached in the simulated SYN-302 follow-up.</div>}
        {cut && res && (
          <div className="cut-detail" data-testid="cut-detail">
            <div className="row between">
              <h4>{cut.label} <span className="muted">· frozen at study month {cut.month.toFixed(1)} · {res.n} subjects randomized by cut</span></h4>
              {cut.track === 'A' ? <Pill kind="zero" testid="alpha-spent">Zero alpha spent</Pill> : <Pill kind="attention" testid="alpha-spent">Alpha spent (cumulative) {fmt(builtDesign.bounds[cut.lookIndex].spentCum, 5)}</Pill>}
            </div>
            {stale && <div className="stale-banner">Outputs are stale: design changed after this cut's programs were validated. Regenerate & re-validate on the Traceability chain tab.</div>}
            <div className="two">
              <div>
                <h5>Pooled OS event accumulation toward IA1 trigger ({ia1.target} events)</h5>
                <ProgressBar value={res.events} max={ia1.target} label="pooled events" />
                <h5>Blinded open report · TFLs refreshed</h5>
                <table className="tbl">
                  <tbody>
                    <tr><td>Subjects in cut</td><td className="mono" data-testid="cut-n">{res.n}</td></tr>
                    <tr><td>Pooled OS events</td><td className="mono" data-testid="cut-events">{res.events}</td></tr>
                    <tr><td>Information fraction (events / {builtDesign.events})</td><td className="mono">{fmt(res.t, 3)}</td></tr>
                    <tr><td>Pooled KM median OS (months)</td><td className="mono">{months(res.pooledMedian)}</td></tr>
                    <tr><td>Censored</td><td className="mono">{fmt(100 * res.censoredPct, 1)}%</td></tr>
                    <tr><td>Treatment comparison</td><td>Not performed (blinded pooled cut)</td></tr>
                  </tbody>
                </table>
                <h5>Automated data-quality / missingness / censoring checks</h5>
                <table className="tbl">
                  <thead><tr><th>Check</th><th>Value</th><th>Status</th></tr></thead>
                  <tbody>{res.dq.map((q) => <tr key={q.check}><td>{q.check}</td><td className="mono">{q.value}</td><td>{q.status === 'OK' ? <Pill kind="complete">OK</Pill> : q.status === 'Info' ? <Pill kind="draft">Info</Pill> : <Pill kind="stale">{q.status}</Pill>}</td></tr>)}</tbody>
                </table>
                <h5>Automated QC diff (producer vs independent blind QC)</h5>
                <div data-testid="cut-qc">{stale ? <Pill kind="stale">Stale</Pill> : cmp.pass ? <Pill kind="complete">QC diff PASS · {cmp.diffs.length}/{cmp.diffs.length}</Pill> : <Pill kind="blocked">QC diff FAIL</Pill>}</div>
              </div>
              <div>
                <KMChart series={[{ label: 'Pooled (blinded)', fit: res.pooledKm, color: '#0969da' }]} title={'Pooled Kaplan-Meier OS · ' + cut.short} />
                {cut.track === 'B' && (
                  <div className="closed-teaser">
                    {canSeeClosed ? <span>Closed DSMB Report available on the <button className="btn tiny" onClick={() => set({ tab: 'dsmb' })}>DSMB reports</button> tab.</span> : <span><Pill kind="locked">Locked</Pill> Closed DSMB Report (arm-level efficacy) is restricted to the Unblinded Statistician (DSMB).</span>}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // ---------- DSMB tab ----------
  function DsmbTab() {
    const interimCuts = cuts.filter((c) => c.track === 'B')
    const reached = interimCuts.filter((c) => cuts.indexOf(c) <= st.cutIndex)
    const selCut = reached.length ? reached[reached.length - 1] : interimCuts[0]
    const res = cutResults[cuts.indexOf(selCut)]
    const observed = reached.map((c) => { const r = cutResults[cuts.indexOf(c)]; return { label: c.short, t: r.t, z: r.unblinded.z, boundary: builtDesign.bounds[c.lookIndex].z } })
    const b = selCut ? builtDesign.bounds[selCut.lookIndex] : null
    const crossed = res && b ? res.unblinded.z >= b.z : false
    const signed = selCut ? approvalFor('cut:' + selCut.id) : null
    return (
      <div className="panel" data-testid="dsmb">
        <div className="panel-head">
          <div>
            <h3>DSMB reports · SYN-302</h3>
            <p className="muted">Open report: blinded team. Closed report: independent Unblinded Statistician (DSMB) only. Current role: <strong>{ROLES[st.role].label}</strong>.</p>
          </div>
        </div>
        <div className="two">
          <div className="card" data-testid="open-report">
            <h4>Open Report <Pill kind="draft">Blinded</Pill></h4>
            {!reached.length && st.cutIndex < 0 ? <p className="muted">No cut yet.</p> : (
              <>
                <p>Latest cut: <strong>{(currentCut || selCut).label}</strong></p>
                <table className="tbl"><tbody>
                  <tr><td>Subjects</td><td className="mono">{cutResults[Math.max(st.cutIndex, 0)].n}</td></tr>
                  <tr><td>Pooled OS events</td><td className="mono">{cutResults[Math.max(st.cutIndex, 0)].events}</td></tr>
                  <tr><td>Pooled KM median (months)</td><td className="mono">{months(cutResults[Math.max(st.cutIndex, 0)].pooledMedian)}</td></tr>
                </tbody></table>
                <KMChart series={[{ label: 'Pooled (blinded)', fit: cutResults[Math.max(st.cutIndex, 0)].pooledKm, color: '#0969da' }]} title="Pooled OS (open report)" />
              </>
            )}
          </div>
          <div className="card" data-testid="closed-report">
            <h4>Closed DSMB Report {canSeeClosed ? <Pill kind="complete" testid="closed-state">Unlocked</Pill> : <Pill kind="locked" testid="closed-state">Locked</Pill>}</h4>
            {!canSeeClosed ? (
              <div className="locked-box" data-testid="closed-locked">
                <div className="lock-icon">🔒</div>
                <p><strong>Redacted.</strong> Treatment-arm efficacy results are restricted to the Unblinded Statistician (DSMB).</p>
                <p className="muted">Role <strong>{ROLES[st.role].label}</strong> {st.role === 'admin' ? 'can see audit metadata only: closed report prepared for ' + (reached.length ? reached.map((c) => c.short).join(', ') : 'no interim cut yet') + '; access events are logged.' : 'sees the open report only.'}</p>
                <div className="redacted-lines"><span /><span /><span /><span /></div>
              </div>
            ) : !reached.length ? (
              <p className="muted" data-testid="closed-unlocked">Unlocked for Unblinded Statistician (DSMB). No interim cut has been triggered yet. Step through the Continuous analysis timeline to IA1 ({ia1.target} pooled OS events).</p>
            ) : (
              <div data-testid="closed-unlocked">
                <p><strong>{selCut.label}</strong> · information fraction {fmt(res.t, 3)} · {res.events} OS events</p>
                <table className="tbl" data-testid="closed-table">
                  <thead><tr><th>Arm</th><th>N</th><th>OS events</th><th>KM median (months)</th></tr></thead>
                  <tbody>
                    <tr><td>Control</td><td>{res.unblinded.C.n}</td><td>{res.unblinded.C.events}</td><td>{months(res.unblinded.C.km.median)}</td></tr>
                    <tr><td>Experimental</td><td>{res.unblinded.E.n}</td><td>{res.unblinded.E.events}</td><td>{months(res.unblinded.E.km.median)}</td></tr>
                  </tbody>
                </table>
                <table className="tbl"><tbody>
                  <tr><td>Hazard ratio (log-rank estimate)</td><td className="mono" data-testid="closed-hr">{fmt(res.unblinded.hr, 3)}</td></tr>
                  <tr><td>Log-rank Z (positive favors experimental)</td><td className="mono" data-testid="closed-z">{fmt(res.unblinded.z, 3)}</td></tr>
                  <tr><td>OBF efficacy boundary at this look</td><td className="mono" data-testid="closed-boundary">{fmt(b.z, 3)}</td></tr>
                  <tr><td>Nominal two-sided p</td><td className="mono">{fmtP(res.unblinded.p)}</td></tr>
                  <tr><td>Boundary nominal p</td><td className="mono">{fmtP(b.pNominal)}</td></tr>
                  <tr><td>Decision</td><td data-testid="closed-decision">{crossed ? <Pill kind="complete">Crosses efficacy boundary</Pill> : <Pill kind="draft">Does not cross · continue</Pill>}</td></tr>
                </tbody></table>
                <KMChart series={[{ label: 'Control', fit: res.unblinded.C.km, color: '#59636e' }, { label: 'Experimental', fit: res.unblinded.E.km, color: '#8250df' }]} title={'Arm-level Kaplan-Meier OS · ' + selCut.short} />
                <BoundaryChart bounds={builtDesign.bounds} observed={observed} />
                <div className="approve-bar">
                  {signed ? <span>Signed off: <span className="mono">{signed.id}</span>{signed.status === 'superseded' ? ' (superseded by ' + signed.supersededBy + ')' : ''}</span> : <span className="muted">Not signed off</span>}
                  <button className="btn merge" data-testid="sign-interim" disabled={!!signed} onClick={() => signInterim(selCut)}>Sign off closed interim cut</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ---------- audit tab ----------
  function AuditTab() {
    return (
      <div className="panel" data-testid="audit">
        <div className="panel-head">
          <div>
            <h3>Audit log · SHA-256 hash chain</h3>
            <p className="muted">Append-only. Signed entries use per-role ECDSA P-256 keys. <strong>Demo keys — not 21 CFR Part 11.</strong></p>
          </div>
          <div className="row">
            <button className="btn" data-testid="export-audit" onClick={exportAudit}>Export audit JSON</button>
            <button className="btn" data-testid="tamper" onClick={tamper}>Tamper</button>
            <button className="btn primary" data-testid="verify" onClick={verifyChain}>Verify chain</button>
          </div>
        </div>
        {st.verify && (
          <div className={'verify ' + (st.verify.ok ? 'ok' : 'bad')} data-testid="verify-result">
            {st.verify.ok ? '✓ Chain verified: ' + st.verify.n + ' entries, all hashes, links and signatures valid.' : '✗ Chain verification FAILED: ' + st.verify.problems.join(' · ')}
          </div>
        )}
        <h4>Signed approvals</h4>
        {st.approvals.length === 0 ? <p className="muted">No signed approvals yet. Ratify a document as Blinded Statistician, or sign off an interim cut as Unblinded Statistician (DSMB).</p> : (
          <table className="tbl" data-testid="approvals">
            <thead><tr><th>ID</th><th>Target</th><th>Signed by</th><th>Status</th><th>Entry hash</th><th></th></tr></thead>
            <tbody>
              {st.approvals.map((a) => (
                <tr key={a.id}>
                  <td className="mono">{a.id}{a.supersedes ? ' (supersedes ' + a.supersedes + ')' : ''}</td>
                  <td>{a.label}{a.staleWarning ? ' · stale warning' : ''}</td>
                  <td>{ROLES[a.role].label}</td>
                  <td>{a.status === 'effective' ? <Pill kind="ratified">Effective</Pill> : <Pill kind="draft">{a.supersededBy === 'regeneration' ? 'Invalidated by regeneration' : 'Superseded by ' + a.supersededBy}</Pill>}</td>
                  <td className="mono">{a.hash.slice(0, 12)}</td>
                  <td>{a.status === 'effective' && <button className="btn tiny" data-testid={'supersede-' + a.id} onClick={() => supersede(a.id)}>Supersede</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <h4>Entries ({st.log.length})</h4>
        <div className="log">
          {st.log.map((e) => (
            <div key={e.seq} className="log-row">
              <div className="log-seq">#{e.seq}</div>
              <div className="log-main">
                <div><span className="mono action">{e.action}</span> <span className="muted">· {e.actor}</span> {e.sig && <Pill kind="ratified">signed · {e.keyFp}</Pill>}</div>
                <div>{e.detail}</div>
                <div className="mono muted hash">prev {e.prevHash.slice(0, 10)} → hash {e.hash.slice(0, 10)}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="app">
      <div className="banner">Demo Lab throwaway · synthetic SYN-302 data · simulated agents · Demo keys — not 21 CFR Part 11</div>
      <header className="repo">
        <div className="repo-name"><span className="octo">demo-lab /</span> <strong>syn-302-stats-traceability</strong> <span className="pill">Clinaform-style statistics demo · v0</span></div>
        <div className="repo-actions">
          <label className="rolepick">Role
            <select data-testid="role-select" value={st.role} onChange={(e) => setRole(e.target.value)}>
              {Object.entries(ROLES).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}
            </select>
          </label>
          <div className="gate" data-testid="gate">
            <span className="muted">Workflow gate</span>
            <button className={'btn tiny' + (st.gate === 'warn' ? ' on' : '')} data-testid="gate-warn" onClick={() => setGate('warn')}>Warn</button>
            <button className={'btn tiny' + (st.gate === 'block' ? ' on' : '')} data-testid="gate-block" onClick={() => setGate('block')}>Block</button>
          </div>
          <button className="btn" data-testid="export-spec" onClick={exportSpec}>Export spec JSON</button>
        </div>
      </header>
      <div className="rolehint">{ROLES[st.role].hint}</div>
      <nav className="tabs">
        {TABS.map((t) => <button key={t.id} data-testid={'tab-' + t.id} className={'tab' + (st.tab === t.id ? ' on' : '')} onClick={() => set({ tab: t.id })}>{t.label}{t.id === 'audit' ? ' (' + st.log.length + ')' : ''}</button>)}
      </nav>
      {st.msg && <div className={'msg ' + st.msg.kind} data-testid="msg">{st.msg.text}<button className="btn tiny" onClick={() => set({ msg: null })}>dismiss</button></div>}

      {st.tab === 'chain' && (
        <main className="layout">
          <aside className="chain" data-testid="chain">
            <div className="chain-head">Specification chain <span className="muted">· the specification is the durable asset</span></div>
            {NODES.map((n, i) => (
              <div key={n.id}>
                <button className={'node' + (st.selected === n.id ? ' on' : '') + (isStale(n.id) ? ' stale' : '')} data-testid={'node-' + n.id} onClick={() => set({ selected: n.id })}>
                  <span className="node-n">{n.n}</span>
                  <span className="node-body">
                    <span className="node-title">{n.title}</span>
                    <span className="node-file mono">{n.file} · v{st.versions[n.id]}{n.id !== 'design' ? ' · from Design v' + st.builtFrom[n.id] : ''}</span>
                    <span>{nodeStatus(n)}</span>
                  </span>
                </button>
                {i < NODES.length - 1 && <div className="link-line">↓</div>}
              </div>
            ))}
            <div className="chain-actions">
              <button className="btn primary" data-testid="regenerate" disabled={!anyDownstreamStale || !!st.busy} onClick={regenerate}>{st.busy ? 'Regenerating…' : 'Regenerate & Re-validate Downstream'}</button>
              <div className="muted small">Simulated spec-writer → producer → blind validator. Rebuilds downstream documents from the current design and re-runs the independent QC comparison.</div>
              {st.agentLog.length > 0 && <ul className="agent-log" data-testid="agent-log">{st.agentLog.map((s, i) => <li key={i}><span className="mono">{s.a}</span>: {s.m}</li>)}</ul>}
              <div className="small">Workflow gate: <strong data-testid="gate-state">{st.gate === 'warn' ? 'Warn' : 'Block'}</strong>{anyDownstreamStale ? ' · downstream stale' : ' · chain current'}</div>
            </div>
          </aside>
          <section className="doc" data-testid="doc">
            <div className="doc-head"><span className="mono">{sel.file}</span> {nodeStatus(sel)} {sel.id !== 'outputs' && approveBar(sel.id)}</div>
            {renderNodeBody()}
          </section>
        </main>
      )}
      {st.tab === 'timeline' && <main className="single"><TimelineTab /></main>}
      {st.tab === 'dsmb' && <main className="single"><DsmbTab /></main>}
      {st.tab === 'audit' && <main className="single"><AuditTab /></main>}
    </div>
  )
}

function BoundaryTable({ d }) {
  return (
    <table className="tbl" data-testid="boundary-table">
      <thead><tr><th>Look</th><th>t</th><th>OS events</th><th>Cumulative α*(t)</th><th>Boundary |Z|</th><th>Nominal two-sided p</th></tr></thead>
      <tbody>{d.bounds.map((b, k) => <tr key={b.look}><td>{b.look}</td><td>{b.t.toFixed(2)}</td><td>{d.milestones[k]}</td><td className="mono">{b.spentCum.toFixed(5)}</td><td className="mono">{b.z.toFixed(4)}</td><td className="mono">{b.pNominal.toFixed(5)}</td></tr>)}</tbody>
    </table>
  )
}
