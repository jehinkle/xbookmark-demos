import { useEffect, useRef, useState } from 'react'
import 'katex/dist/katex.min.css'
import { makeStudy, ARMS } from './lib/data.js'
import { sha256, canon, genKeys, sign, verifySig } from './lib/crypto.js'
import { renderMd } from './lib/md.js'
import { SPEC_DRAFT, TASK_REQUEST, DATA_DICTIONARY, producerAgent, validatorAgent } from './lib/agents.js'
import { kmSvg, LIGHT, DARK } from './lib/plot.js'
import { fmtP, months } from './lib/km.js'

const ROLES = {
  programmer: { level: 1, label: 'Programmer', does: 'runtime guardrails' },
  data_manager: { level: 1, label: 'Data manager', does: 'join logic' },
  statistician: { level: 2, label: 'Statistician', does: 'model choice / policy' },
  admin: { level: 3, label: 'Admin', does: 'platform admin' },
}
const RAW = makeStudy()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const short = (h, n = 12) => (h ? h.slice(0, n) : '')
const fresh = () => ({
  role: 'statistician', tab: 'spec', specDraft: '', loggedDraft: '', typing: false, ratified: null,
  commits: [], reviews: [], approvals: [], events: [], verify: null, tamper: null, msg: null, busy: false, story: false,
})

export default function App() {
  const S = useRef(fresh())
  const keys = useRef(null)
  const chain = useRef(Promise.resolve())
  const [, setTick] = useState(0)
  const [dark, setDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches)
  const [reason, setReason] = useState('Re-issued after footnote wording was clarified; results unchanged.')
  const render = () => setTick((t) => t + 1)
  const st = S.current
  const set = (patch) => { Object.assign(S.current, patch); render() }

  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark])

  function append(type, actor, role, summary, payload = {}, signer = null) {
    chain.current = chain.current.then(async () => {
      const evs = S.current.events
      const body = { seq: evs.length + 1, ts: new Date().toISOString(), type, actor, role, summary, payload, prev: evs.length ? evs[evs.length - 1].hash : '0'.repeat(64), signer }
      const hash = await sha256(canon(body))
      const ev = { ...body, hash }
      if (signer) ev.sig = await sign(keys.current[signer].privateKey, hash)
      S.current.events = [...evs, ev]
      render()
      return ev
    })
    return chain.current
  }

  async function boot() {
    chain.current = Promise.resolve()
    S.current = fresh()
    render()
    keys.current = await genKeys(Object.keys(ROLES))
    await append('session.start', 'system', null, 'Demo session started; per-role ECDSA P-256 demo keys generated in this browser', { seed: RAW.seed, keys: Object.fromEntries(Object.keys(ROLES).map((r) => [r, keys.current[r].fp])) })
  }
  const booted = useRef(false)
  useEffect(() => { if (!booted.current) { booted.current = true; boot() } }, [])

  const human = () => ({ actor: `you (${ROLES[S.current.role].label})`, role: S.current.role })
  const level = (r) => ROLES[r].level
  const latestCommit = () => S.current.commits[S.current.commits.length - 1]
  const reviewFor = (c) => c && S.current.reviews.filter((r) => r.commit === c.hash).slice(-1)[0]
  const effective = () => S.current.approvals.find((a) => a.status === 'effective')

  function setRole(r) {
    if (r === S.current.role) return
    set({ role: r })
    append('session.role', `you (${ROLES[r].label})`, r, `Acting as ${ROLES[r].label}`)
  }

  // 1. Spec-writer agent
  async function runSpecAgent() {
    if (S.current.ratified || S.current.typing) return
    set({ typing: true, tab: 'spec', msg: null })
    await append('agent.spec.start', 'spec-writer agent (simulated)', null, 'Spec-writer agent drafting from task request + data dictionary', { given: ['task request', 'data dictionary'] })
    for (let i = 0; i <= SPEC_DRAFT.length; i += 24) { set({ specDraft: SPEC_DRAFT.slice(0, i) }); await sleep(12) }
    set({ specDraft: SPEC_DRAFT, loggedDraft: SPEC_DRAFT, typing: false })
    await append('agent.spec.draft', 'spec-writer agent (simulated)', null, 'Draft spec committed (unratified)', { draftHash: await sha256(SPEC_DRAFT) })
  }
  async function specBlur() {
    const s = S.current
    if (s.ratified || s.specDraft === s.loggedDraft) return
    s.loggedDraft = s.specDraft
    const h = human()
    await append('spec.edit', h.actor, h.role, 'Human edited draft spec', { draftHash: await sha256(s.specDraft), chars: s.specDraft.length })
  }
  async function ratify() {
    await specBlur()
    const s = S.current, h = human()
    if (!s.specDraft.trim()) return
    if (level(s.role) < 2) {
      set({ msg: { kind: 'danger', text: `Blocked: ratifying a spec is a model/policy decision and needs Statistician or Admin (you are ${ROLES[s.role].label}).` } })
      await append('spec.ratify.blocked', h.actor, h.role, 'Spec ratification blocked: role below Statistician', { level: level(s.role) })
      return
    }
    const hash = await sha256(s.specDraft)
    const ev = await append('spec.ratify', h.actor, h.role, 'Spec ratified and signed (README)', { specHash: hash, level: level(s.role) }, s.role)
    set({ ratified: { text: s.specDraft, hash, role: s.role, sig: ev.sig, evHash: ev.hash, ts: ev.ts }, msg: { kind: 'success', text: 'Spec ratified. Producer agent can now see the ratified spec (and nothing else from drafting).' } })
  }

  // 2. Producer agent
  async function runProducer() {
    const s = S.current
    if (!s.ratified || s.busy) return
    const last = latestCommit(), rev = reviewFor(last)
    if (last && (!rev || rev.pass)) return
    set({ busy: true, tab: 'commits', msg: null })
    const args = { ratifiedSpec: { text: s.ratified.text, hash: s.ratified.hash }, priorReview: rev ? rev.checks.filter((c) => !c.pass).map((c) => ({ cell: c.cell, label: c.label, why: c.why })) : null, pullData: () => RAW }
    await append('agent.producer.start', 'producer agent (simulated)', null, `Producer run ${s.commits.length + 1} started from ratified spec ${short(s.ratified.hash)}`, { specHash: s.ratified.hash, given: Object.keys(args).filter((k) => args[k]) })
    const nb = producerAgent(args)
    await append('data.pull', 'producer agent (simulated)', null, 'Read-only data pull: SUBJ, DEATH', { tables: { SUBJ: RAW.SUBJ.length, DEATH: RAW.DEATH.length }, seed: RAW.seed })
    for (const c of nb.cells) { await sleep(120); await append('cell.exec', 'producer agent (simulated)', null, `Executed cell [${c.id}] ${c.title}`, { cell: c.id, codeHash: await sha256(c.code) }) }
    const hash = await sha256(canon({ specHash: nb.specHash, cells: nb.cells.map((c) => ({ id: c.id, code: c.code, out: c.out.text || '' })) }))
    const manifest = { given: [`Ratified spec ${short(s.ratified.hash)}`, ...(args.priorReview ? ['Validator PR comments on the previous commit (findings only)'] : []), 'Read-only data pull: SUBJ, DEATH'], withheld: ['Spec-writer prompts and draft history', 'Validator context and its independent derivation', 'Approver keys'] }
    const commit = { hash, nb, run: nb.run, manifest, ts: new Date().toISOString() }
    await append('commit', 'producer agent (simulated)', null, `Commit ${short(hash, 7)}: ${nb.message}`, { commit: hash, run: nb.run, join: nb.join, results: { n: nb.results.n, chi2: +nb.results.chi2.toFixed(6), p: +nb.results.p.toPrecision(6) } })
    set({ commits: [...S.current.commits, commit], busy: false })
  }

  // 3. Blind validator agent
  async function runValidator() {
    const s = S.current, c = latestCommit()
    if (!c || reviewFor(c) || s.busy) return
    set({ busy: true, tab: 'pr', msg: null })
    const args = { spec: { text: s.ratified.text, hash: s.ratified.hash }, rawData: RAW, notebook: { specHash: c.nb.specHash, cells: c.nb.cells, results: c.nb.results } }
    await append('agent.validator.start', 'validator agent (simulated)', null, `Validator started on ${short(c.hash, 7)} with context: ${Object.keys(args).join(', ')}`, { commit: c.hash, given: Object.keys(args) })
    await sleep(500)
    const v = validatorAgent(args)
    const rev = { commit: c.hash, ...v, manifest: { given: ['Ratified spec', 'Raw data (SUBJ, DEATH)', `Finished notebook ${short(c.hash, 7)}`], withheld: ['Producer prompts, reasoning and working notes', 'Spec-writer drafts', 'Previous reviews'] }, ts: new Date().toISOString() }
    await append('agent.validator.review', 'validator agent (simulated)', null, v.pass ? `Review on ${short(c.hash, 7)}: all ${v.checks.length} checks pass` : `Review on ${short(c.hash, 7)}: changes requested (${v.checks.filter((x) => !x.pass).length} findings)`, { commit: c.hash, verdict: v.pass ? 'pass' : 'changes_requested', failed: v.checks.filter((x) => !x.pass).map((x) => x.id) })
    set({ reviews: [...S.current.reviews, rev], busy: false })
  }

  // 4. Human gate + 5. supersession
  async function approve() {
    const s = S.current, c = latestCommit(), rev = reviewFor(c), h = human()
    if (!c || !rev?.pass || effective()) return
    const ev = await append('gate.approve', h.actor, h.role, `Approved & merged ${short(c.hash, 7)} (signed)`, { commit: c.hash, specHash: s.ratified.hash, role: s.role, level: level(s.role) }, s.role)
    set({ approvals: [...S.current.approvals, { kind: 'approve', role: s.role, level: level(s.role), commit: c.hash, hash: ev.hash, sig: ev.sig, ts: ev.ts, status: 'effective' }], msg: { kind: 'success', text: `Merged. Signed by ${ROLES[s.role].label} key ${keys.current[s.role].fp}.` } })
  }
  async function supersede() {
    const s = S.current, eff = effective(), h = human()
    if (!eff) return
    if (level(s.role) < eff.level) {
      set({ msg: { kind: 'danger', text: `Blocked: superseding needs level ≥ ${eff.level} (${ROLES[eff.role].label}); ${ROLES[s.role].label} is level ${level(s.role)}. The attempt is logged.` } })
      await append('gate.supersede.blocked', h.actor, h.role, `Supersede blocked: level ${level(s.role)} < ${eff.level}`, { target: eff.hash, level: level(s.role), required: eff.level, reason })
      return
    }
    const ev = await append('gate.supersede', h.actor, h.role, `Superseded approval ${short(eff.hash)} (signed)`, { commit: eff.commit, specHash: s.ratified.hash, role: s.role, level: level(s.role), supersedes: eff.hash, reason }, s.role)
    eff.status = 'superseded'; eff.supersededBy = ev.hash
    set({ approvals: [...S.current.approvals, { kind: 'supersede', role: s.role, level: level(s.role), commit: eff.commit, hash: ev.hash, sig: ev.sig, ts: ev.ts, status: 'effective', supersedes: eff.hash, reason }], msg: { kind: 'success', text: 'New approval is effective; the prior approval stays in the record as superseded.' } })
  }

  // Audit log: verify + tamper
  async function verify() {
    const evs = S.current.events
    let brokenAt = null, why = ''
    for (let i = 0; i < evs.length && brokenAt == null; i++) {
      const { hash, sig, tampered, ...body } = evs[i]
      if ((await sha256(canon(body))) !== hash) { brokenAt = i; why = 'content does not match its stored hash' }
      else if (i > 0 && body.prev !== evs[i - 1].hash) { brokenAt = i; why = 'prev hash does not match previous event' }
      else if (body.signer && !(await verifySig(keys.current[body.signer].publicKey, sig, hash))) { brokenAt = i; why = 'signature invalid' }
    }
    const r = { ok: brokenAt == null, brokenAt, why, n: evs.length, at: new Date().toLocaleTimeString() }
    set({ verify: r })
    await append('chain.verify', human().actor, S.current.role, r.ok ? `Chain verified: ${r.n} events, all hashes and signatures valid` : `Chain BROKEN at #${brokenAt + 1}: ${why}`, { ok: r.ok, brokenAt: r.ok ? null : brokenAt + 1 })
  }
  function tamper() {
    const s = S.current
    if (s.tamper) return
    let i = s.events.findIndex((e) => e.type === 'gate.approve')
    if (i < 0) i = s.events.findIndex((e) => e.type === 'commit')
    if (i < 0) i = Math.floor(s.events.length / 2)
    const ev = s.events[i], orig = JSON.parse(JSON.stringify(ev))
    const forged = { ...ev, tampered: true, payload: { ...ev.payload } }
    if ('role' in ev.payload) { forged.payload.role = 'admin'; forged.payload.level = 3; forged.summary = ev.summary + ' [forged: role → admin]' }
    else { forged.payload.forged = true; forged.summary = ev.summary + ' [forged]' }
    const events = [...s.events]; events[i] = forged
    set({ events, tamper: { i, orig }, verify: null, msg: { kind: 'danger', text: `Tamper: event #${i + 1} edited in place (as if someone changed the DB row). Hashes were not recomputed. Click Verify chain.` } })
  }
  function undoTamper() {
    const s = S.current
    if (!s.tamper) return
    const events = [...s.events]; events[s.tamper.i] = s.tamper.orig
    set({ events, tamper: null, verify: null, msg: { kind: 'info', text: 'Tampered event restored. Verify again.' } })
  }

  async function doExport(kind) {
    const eff = effective(); if (!eff) return
    const s = S.current, commit = s.commits.find((c) => c.hash === eff.commit)
    const ctx = { spec: s.ratified, commit, approvals: s.approvals }
    const ex = await import('./lib/exporters.js')
    if (kind === 'pdf') await ex.exportPdf(ctx); else await ex.exportDocx(ctx)
    await append('export.' + kind, human().actor, s.role, `Exported ${kind.toUpperCase()} of ratified commit ${short(commit.hash, 7)}`, { commit: commit.hash, approval: eff.hash })
  }

  async function story() {
    await boot(); set({ story: true })
    const step = async (fn, ms = 600) => { await fn(); await sleep(ms) }
    await step(runSpecAgent)
    await step(ratify, 900)
    await step(runProducer)
    await step(runValidator, 1400)
    await step(runProducer)
    await step(runValidator, 1000)
    await step(approve, 900)
    setRole('programmer'); await sleep(400)
    await step(supersede, 1200)
    setRole('admin'); await sleep(400)
    await step(supersede, 900)
    await step(verify, 900)
    set({ story: false })
  }

  // ---------- view ----------
  const c = latestCommit(), rev = reviewFor(c), eff = effective()
  const steps = [
    ['Spec agent', st.ratified ? 'done' : st.specDraft ? 'active' : 'todo'],
    ['Producer', st.commits.length ? (rev && !rev.pass ? 'active' : 'done') : st.ratified ? 'active' : 'todo'],
    ['Blind validator', rev ? (rev.pass ? 'done' : 'flag') : c ? 'active' : 'todo'],
    ['Human gate', st.approvals.length ? 'done' : rev?.pass ? 'active' : 'todo'],
    ['Supersession', st.approvals.some((a) => a.status === 'superseded') ? 'done' : eff ? 'active' : 'todo'],
  ]
  const next = !st.specDraft ? ['Run spec-writer agent', runSpecAgent] : !st.ratified ? ['Ratify spec', ratify] : !c || (rev && !rev.pass) ? [c ? 'Re-run producer (address review)' : 'Run producer agent', runProducer] : !rev ? ['Run validator agent', runValidator] : !eff ? ['Approve & merge', approve] : null

  return (
    <div className="app">
      <div className="banner">Concept demo · simulated agents (scripted, no LLM) · synthetic data (SYN-301, seed 301) · demo keys, not Part 11 · nothing here is validated</div>
      <header className="repo">
        <div className="repo-name"><span className="octo">⌂</span> syn-301 / <b>os-primary-analysis</b> <span className="pill">Traceable analysis demo</span></div>
        <div className="repo-actions">
          <label className="rolepick">Acting as
            <select value={st.role} onChange={(e) => setRole(e.target.value)} aria-label="role">
              {Object.entries(ROLES).map(([k, r]) => <option key={k} value={k}>{r.label} (L{r.level})</option>)}
            </select>
          </label>
          <button className="btn" onClick={() => setDark(!dark)} title="Theme">{dark ? '☀ Light' : '☾ Dark'}</button>
          <button className="btn primary" onClick={story} disabled={st.story}>▶ Play story</button>
          <button className="btn" onClick={boot}>Reset</button>
        </div>
      </header>
      <div className="rolehint">{ROLES[st.role].label}: {ROLES[st.role].does} · key {keys.current?.[st.role]?.fp || '…'} · order: programmer = data manager &lt; statistician &lt; admin</div>
      <nav className="pipeline">
        {steps.map(([n, s], i) => <div key={n} className={'step ' + s}><span className="num">{s === 'done' ? '✓' : s === 'flag' ? '!' : i + 1}</span>{n}</div>)}
        {next && <button className="btn primary next" disabled={st.busy || st.typing} onClick={next[1]}>Next: {next[0]}</button>}
      </nav>
      <nav className="tabs">
        {[['spec', '📄 README (spec)'], ['commits', `⎇ Commits ${st.commits.length}`], ['pr', `⇄ Pull request #1${st.reviews.length ? ' · ' + st.reviews.length + ' reviews' : ''}`], ['audit', `⛓ Audit ${st.events.length}`]].map(([k, l]) =>
          <button key={k} className={'tab ' + (st.tab === k ? 'on ' : '') + (k === 'audit' ? 'phone-only' : '')} onClick={() => set({ tab: k })}>{l}</button>)}
      </nav>
      {st.msg && <div className={'flash ' + st.msg.kind} role="status">{st.msg.text}</div>}
      <div className="layout">
        <main className="main">
          {st.tab === 'spec' && <SpecTab st={st} set={set} runSpecAgent={runSpecAgent} ratify={ratify} specBlur={specBlur} />}
          {st.tab === 'commits' && <CommitsTab st={st} dark={dark} runProducer={runProducer} canRun={!!st.ratified && (!c || (rev && !rev.pass))} />}
          {st.tab === 'pr' && <PRTab st={st} c={c} rev={rev} eff={eff} runValidator={runValidator} runProducer={runProducer} approve={approve} supersede={supersede} reason={reason} setReason={setReason} doExport={doExport} keys={keys.current} />}
          {st.tab === 'audit' && <div className="phone-only"><AuditLog st={st} verify={verify} tamper={tamper} undoTamper={undoTamper} /></div>}
          {st.tab === 'audit' && <div className="desk-only muted pad">The audit log is in the right-hand panel.</div>}
        </main>
        <aside className="side desk-only"><AuditLog st={st} verify={verify} tamper={tamper} undoTamper={undoTamper} /></aside>
      </div>
    </div>
  )
}

function Manifest({ who, given, withheld }) {
  return (
    <div className="manifest">
      <div className="mtitle">🤖 {who} · context manifest</div>
      <div className="mcols">
        <div><div className="mhead ok">Given</div><ul>{given.map((g) => <li key={g}>✓ {g}</li>)}</ul></div>
        <div><div className="mhead no">Withheld (firewall)</div><ul>{withheld.map((g) => <li key={g}>✕ {g}</li>)}</ul></div>
      </div>
    </div>
  )
}

function SpecTab({ st, set, runSpecAgent, ratify, specBlur }) {
  const r = st.ratified
  return (
    <section>
      <Manifest who="Spec-writer agent (simulated)" given={[`Task request: ${TASK_REQUEST}`, `Data dictionary: ${DATA_DICTIONARY}`]} withheld={['Raw data values', 'Producer and validator context', 'Approver keys']} />
      {r ? (
        <div className="box">
          <div className="boxhead"><b>README.md</b> <span className="badge green">✓ Ratified · signed</span> <span className="mono">spec {short(r.hash)}</span> <span className="muted">by {ROLES[r.role].label} · {new Date(r.ts).toLocaleString()}</span></div>
          <article className="md" dangerouslySetInnerHTML={{ __html: renderMd(r.text) }} />
          <div className="boxfoot mono" title={r.sig}>sig {short(r.sig, 32)}… · event {short(r.evHash)}</div>
        </div>
      ) : (
        <>
          <div className="toolbar">
            <button className="btn" onClick={runSpecAgent} disabled={st.typing || !!st.specDraft}>🤖 Run spec-writer agent</button>
            <button className="btn primary" onClick={ratify} disabled={!st.specDraft || st.typing}>Ratify & sign spec</button>
            <span className="muted">Ratify needs Statistician or Admin. Drafts are working notes until ratified.</span>
          </div>
          <div className="editor">
            <div className="pane"><div className="panehead">Edit · markdown + LaTeX</div>
              <textarea value={st.specDraft} onChange={(e) => set({ specDraft: e.target.value })} onBlur={specBlur} placeholder="Run the spec-writer agent, or start typing…" spellCheck={false} aria-label="spec editor" /></div>
            <div className="pane"><div className="panehead">Preview · KaTeX</div><article className="md preview" dangerouslySetInnerHTML={{ __html: renderMd(st.specDraft || '_Nothing yet._') }} /></div>
          </div>
        </>
      )}
    </section>
  )
}

function Notebook({ commit, dark, comments = [] }) {
  const nb = commit.nb
  return (
    <div className="notebook">
      <div className="nbhead">notebook.ipynb @ {short(commit.hash, 7)} · built from spec {short(nb.specHash)} · <span className="badge amber">execution simulated in-browser</span></div>
      {nb.cells.map((c, i) => (
        <div key={c.id} className="cell" id={'cell-' + c.id}>
          <div className="cellhead">[{i + 1}] {c.title}</div>
          <pre className="code">{c.code.split('\n').map((l, j) => <div key={j} className={comments.some((x) => x.cell === c.id && x.line === j + 1) ? 'hl' : ''}><span className="ln">{j + 1}</span>{l}</div>)}</pre>
          {comments.filter((x) => x.cell === c.id && !x.pass).map((x) => <div key={x.id} className="inline-comment">🤖 validator: <b>{x.label}</b> expected {String(x.expected)}, got {String(x.observed)}. {x.why}</div>)}
          <div className="out">
            {c.out.text && <pre>{c.out.text}</pre>}
            {c.out.table && <table className="tbl"><thead><tr>{Object.keys(c.out.table[0]).map((k) => <th key={k}>{k}</th>)}</tr></thead><tbody>{c.out.table.map((r) => <tr key={r.USUBJID}>{Object.values(r).map((v, k) => <td key={k}>{String(v)}</td>)}</tr>)}</tbody></table>}
            {c.out.plot && <div className="plot" dangerouslySetInnerHTML={{ __html: kmSvg(nb.fits, nb.byArm, dark ? DARK : LIGHT) }} />}
          </div>
        </div>
      ))}
    </div>
  )
}

function CommitsTab({ st, dark, runProducer, canRun }) {
  const [sel, setSel] = useState(null)
  const commit = st.commits.find((c) => c.hash === sel) || st.commits[st.commits.length - 1]
  const comments = commit ? (st.reviews.filter((r) => r.commit === commit.hash).slice(-1)[0]?.checks || []) : []
  return (
    <section>
      <div className="toolbar"><button className="btn primary" onClick={runProducer} disabled={!canRun || st.busy}>🤖 {st.commits.length ? 'Re-run producer (address review)' : 'Run producer agent'}</button>
        {!st.ratified && <span className="muted">Producer is locked until the spec is ratified.</span>}</div>
      <div className="box">
        <div className="boxhead"><b>Commits</b> on <span className="mono">analysis/os-primary</span></div>
        {st.commits.length === 0 && <div className="pad muted">No agent runs yet.</div>}
        {[...st.commits].reverse().map((c) => {
          const r = st.reviews.filter((x) => x.commit === c.hash).slice(-1)[0]
          return <button key={c.hash} className={'commit ' + (commit?.hash === c.hash ? 'sel' : '')} onClick={() => setSel(c.hash)}>
            <span>🤖 <b>{c.nb.message}</b><br /><span className="muted">producer agent (simulated) · run {c.run} · {new Date(c.ts).toLocaleTimeString()}</span></span>
            <span className="right">{r && <span className={'badge ' + (r.pass ? 'green' : 'amber')}>{r.pass ? '✓ validated' : '! changes requested'}</span>} <span className="mono">{short(c.hash, 7)}</span></span>
          </button>
        })}
      </div>
      {commit && <>
        <Manifest who="Producer agent (simulated)" given={commit.manifest.given} withheld={commit.manifest.withheld} />
        <Notebook commit={commit} dark={dark} comments={comments} />
        <div className="box notes"><div className="boxhead"><b>Working notes</b> <span className="badge grey">unsigned · not signable</span> <span className="muted">subtasks are notes, not ratified artifacts</span></div>
          <ul>{commit.nb.notes.map((n) => <li key={n}>📝 {n} <button className="btn tiny" disabled title="Sign-off applies only to ratified specs and results">🔒 Sign</button></li>)}</ul></div>
      </>}
    </section>
  )
}

function PRTab({ st, c, rev, eff, runValidator, runProducer, approve, supersede, reason, setReason, doExport, keys }) {
  const timeline = []
  st.commits.forEach((cm) => {
    timeline.push({ k: 'c' + cm.hash, el: <div className="tl commitline">⎇ producer agent pushed <span className="mono">{short(cm.hash, 7)}</span> {cm.nb.message}</div> })
    st.reviews.filter((r) => r.commit === cm.hash).forEach((r) => timeline.push({ k: 'r' + cm.hash, el: <Review r={r} /> }))
  })
  st.approvals.forEach((a) => timeline.push({ k: 'a' + a.hash, el: <div className={'tl merge ' + a.status}>{a.kind === 'approve' ? '✓ merged' : '⟲ approval superseded & re-signed'} by <b>{ROLES[a.role].label}</b> (L{a.level}) · <span className="mono" title={a.sig}>sig {short(a.sig, 20)}…</span> · <span className="mono">{short(a.hash)}</span> {a.supersedes && <> · supersedes <span className="mono">{short(a.supersedes)}</span></>} <span className={'badge ' + (a.status === 'effective' ? 'purple' : 'grey')}>{a.status}</span>{a.reason && <div className="muted">Reason: {a.reason}</div>}</div> }))
  return (
    <section>
      <div className="prhead"><h2>OS primary analysis per ratified spec <span className="muted">#1</span></h2>
        <span className={'badge ' + (eff ? 'purple' : 'green')}>{eff ? '✓ Merged' : '⇄ Open'}</span> <span className="muted">analysis/os-primary → main</span></div>
      {rev && <Manifest who="Blind validator agent (simulated)" given={rev.manifest.given} withheld={rev.manifest.withheld} />}
      <div className="timeline">{timeline.map((t) => <div key={t.k}>{t.el}</div>)}</div>
      {!c && <div className="pad muted">No commits yet. Ratify the spec, then run the producer.</div>}
      {c && !rev && <div className="toolbar"><button className="btn primary" onClick={runValidator} disabled={st.busy}>🤖 Run validator agent</button><span className="muted">Validator receives only the spec, raw data and finished notebook.</span></div>}
      {c && rev && !rev.pass && <div className="toolbar"><button className="btn primary" onClick={runProducer} disabled={st.busy}>🤖 Re-run producer (address review)</button></div>}
      {c && rev?.pass && (
        <div className="mergebox">
          {!eff ? <>
            <div><b>All validator checks passed.</b> Approval signs the commit and spec hashes with your role key ({keys?.[st.role]?.fp}).</div>
            <button className="btn merge" onClick={approve}>✓ Approve & merge (sign)</button>
          </> : <>
            <div><b>Effective approval:</b> {ROLES[eff.role].label} (L{eff.level}). Superseding needs level ≥ {eff.level}. You are {ROLES[st.role].label} (L{ROLES[st.role].level}).</div>
            <textarea className="reason" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="supersede reason" />
            <button className="btn danger" onClick={supersede}>⟲ Supersede approval (sign)</button>
            <div className="export"><b>Export ratified commit {short(eff.commit, 7)}:</b> <button className="btn" onClick={() => doExport('pdf')}>⬇ PDF</button> <button className="btn" onClick={() => doExport('docx')}>⬇ Word</button> <span className="muted">generated in your browser (jsPDF, docx)</span></div>
          </>}
        </div>
      )}
    </section>
  )
}

function Review({ r }) {
  return (
    <div className={'review ' + (r.pass ? 'pass' : 'fail')}>
      <div className="reviewhead">🤖 <b>validator agent (simulated)</b> {r.pass ? <span className="badge green">✓ approved checks</span> : <span className="badge amber">! changes requested</span>} on <span className="mono">{short(r.commit, 7)}</span></div>
      <table className="tbl checks"><thead><tr><th></th><th>Check</th><th>Independent</th><th>Notebook</th></tr></thead>
        <tbody>{r.checks.map((x) => <tr key={x.id} className={x.pass ? '' : 'bad'}><td>{x.pass ? '✓' : '✕'}</td><td>{x.label}{!x.pass && x.why && <div className="muted">{x.why} <span className="mono">({x.cell}{x.line ? ':L' + x.line : ''})</span></div>}</td><td className="mono">{String(x.expected)}</td><td className="mono">{String(x.observed)}</td></tr>)}</tbody></table>
      <div className="muted">Independent re-derivation: N={r.independent.n}, χ²={r.independent.chi2.toFixed(4)}, p={fmtP(r.independent.p)}, medians {ARMS.map((a) => `${a} ${r.independent.medians[a] == null ? 'NE' : months(r.independent.medians[a]).toFixed(1)} mo`).join(', ')}</div>
    </div>
  )
}

function AuditLog({ st, verify, tamper, undoTamper }) {
  const v = st.verify
  return (
    <div className="audit">
      <div className="audithead"><b>⛓ Audit log</b> <span className="muted">append-only · SHA-256 chain · {st.events.length} events</span></div>
      <div className="toolbar"><button className="btn" onClick={verify}>Verify chain</button>
        {!st.tamper ? <button className="btn danger" onClick={tamper} disabled={st.events.length < 2}>Tamper</button> : <button className="btn" onClick={undoTamper}>Undo tamper</button>}</div>
      {v && <div className={'verify ' + (v.ok ? 'ok' : 'bad')}>{v.ok ? `✓ Chain intact: ${v.n} events, hashes and signatures valid (${v.at})` : `✕ Chain broken at #${v.brokenAt + 1}: ${v.why}. Everything after it is untrusted.`}</div>}
      <ol className="events">
        {[...st.events].reverse().map((e) => {
          const i = e.seq - 1, cls = v && !v.ok && v.brokenAt != null ? (i === v.brokenAt ? 'broken' : i > v.brokenAt ? 'untrusted' : '') : ''
          return (
            <li key={e.seq + e.hash} className={'ev ' + cls + (e.tampered ? ' tampered' : '') + (e.type.startsWith('gate') || e.type === 'spec.ratify' ? ' gate' : '') + (e.type.endsWith('blocked') ? ' blocked' : '')}>
              <div className="evtop"><span className="mono">#{e.seq}</span> <b>{e.type}</b> <span className="muted">{new Date(e.ts).toLocaleTimeString()}</span></div>
              <div>{e.summary}</div>
              <div className="muted">{e.actor}{e.role ? ` · ${e.role}` : ''}</div>
              <div className="mono hashes" title={`prev ${e.prev}\nhash ${e.hash}`}>prev {short(e.prev, 10)} → hash {short(e.hash, 10)}</div>
              {e.sig && <div className="mono sig" title={e.sig}>✍ signed ({e.signer}) {short(e.sig, 18)}…</div>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
