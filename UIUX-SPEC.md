# Traceable analysis demo: UI/UX spec (demo level)

Demo Lab, Dec 4, 2026. Scope is the one-page throwaway demo on branch `demo/2026-12-04-traceable-analysis` in the `xbookmark-demos` sandbox. It is a standalone concept. Everything runs in the browser, the agents are simulated (scripted), the data is synthetic, and nothing is validated or Part 11 compliant.

## 1. What the page proves

The demo proves one AI-native loop on one task, the overall survival (OS) primary analysis of the synthetic SYN-301 trial, using Kaplan-Meier and log-rank:

1. A **spec-writer agent** drafts the spec (markdown + LaTeX). A human edits it, then ratifies and signs it.
2. A **producer agent** sees only the ratified spec and turns it into a notebook commit with code for every step.
3. A **blind validator agent** sees only the spec, the raw data and the notebook. It re-derives the results independently and posts PR comments. A seeded inner-join bug is flagged, the producer re-runs, and the validator passes.
4. **Human gate:** a signed, hash-chained approval acts as the merge.
5. **Supersession:** a new approval references the prior one and needs a role at or above the original approver's level. Lower-role attempts are blocked and logged, and prior approvals stay in the record.

## 2. Layout

**Desktop (≥ 1000 px)**

```
┌──────────────────────────────────────────────────────────────────────────┐
│ banner: Concept demo · simulated agents · synthetic data · not Part 11    │
├──────────────────────────────────────────────────────────────────────────┤
│ repo header: syn-301 / os-primary-analysis   [role ▾] [☀/☾] [Play story] [Reset] │
│ pipeline: ① Spec agent → ② Producer → ③ Validator → ④ Human gate → ⑤ Supersede │
│ tabs: README (spec) | Commits | Pull request #1 | (Audit on phone)          │
├───────────────────────────────────────────────┬──────────────────────────┤
│ main pane (tab content)                       │ Audit log (sticky)       │
│                                               │ [Verify chain] [Tamper]  │
│                                               │ #n type · actor · role   │
│                                               │ prev → hash · sig        │
└───────────────────────────────────────────────┴──────────────────────────┘
```

**Phone (< 1000 px):** a single column. The pipeline becomes a horizontally scrollable strip, the tabs scroll horizontally, and the audit log moves to its own **Audit** tab. The spec editor stacks the editor above the preview. Buttons are at least 40 px tall.

## 3. Component tree

```
App
├─ Banner
├─ RepoHeader (RolePicker, ThemeToggle, PlayStory, Reset)
├─ PipelineBar (5 steps: todo / active / done / flagged)
├─ Tabs
│  ├─ SpecTab
│  │  ├─ ContextManifest (spec-writer: given / withheld)
│  │  ├─ SpecEditor (textarea) + SpecPreview (marked + KaTeX)   [draft]
│  │  └─ ReadmeView (rendered, Ratified badge, hash, signature) [ratified]
│  ├─ CommitsTab
│  │  ├─ CommitList (agent runs as commits: author, message, short hash)
│  │  ├─ ContextManifest (producer)
│  │  ├─ Notebook (Cell: code + output; KMPlot SVG)
│  │  └─ WorkingNotes (unsigned, "not signable")
│  ├─ PullRequestTab
│  │  ├─ ContextManifest (validator)
│  │  ├─ ReviewThread (summary + line comments anchored to notebook cells; checklist)
│  │  ├─ MergeBox (Approve & merge, signed) / SupersedeBox (reason, Supersede)
│  │  ├─ ApprovalHistory (effective + superseded, signatures)
│  │  └─ ExportMenu (PDF, Word from the ratified commit)
│  └─ AuditTab (phone only)
└─ AuditLog (VerifyButton, TamperButton, UndoTamper, EventRow*)
```

## 4. Flows

| # | Flow | Steps | Logged events |
|---|---|---|---|
| F1 | Spec authoring → ratify | Run spec-writer agent (typing animation) → human edits (live KaTeX preview) → Ratify as statistician or admin. Programmer and data manager are blocked. | `agent.spec.draft`, `spec.edit`, `spec.ratify` (signed) or `spec.ratify.blocked` |
| F2 | Producer run | Run producer agent → read-only data pull → 8 cells execute → commit | `agent.producer.start`, `data.pull`, `cell.exec` ×8, `commit` |
| F3 | Validator flags seeded bug | Run validator → independent re-derivation → 6 of 8 checks fail. The inner join drops all 73 censored subjects and the conclusion flips. → "Changes requested" | `agent.validator.review` (verdict: changes_requested) |
| F4 | Producer re-run → pass | Re-run producer with review comments → left join commit → validator re-run → all checks pass | as F2 + F3 (verdict: pass) |
| F5 | Approve | Pick a role → Approve & merge. Signs `{commit, specHash, role}` with that role's ECDSA key. | `gate.approve` (signed) |
| F6 | Blocked lower-role supersede | As programmer (level 1) try to supersede a statistician (level 2) approval → red alert, nothing changes | `gate.supersede.blocked` |
| F7 | Valid supersede | As admin (or the same level) → reason → new signed approval referencing the prior approval's event hash. The prior approval is shown struck-through as "superseded" and is never deleted. | `gate.supersede` (signed) |
| F8 | Tamper → verify | Tamper edits a past event in place (forges the approval's role) → Verify chain → red at the edited event, and every later link is shown as untrusted → Undo tamper → Verify green | `chain.verify` |
| F9 | Export | PDF and Word of the ratified commit: spec, results table, KM figure, approval history, hashes and signatures in the footer | `export.pdf`, `export.docx` |

Role order: programmer (1) = data manager (1) < statistician (2) < admin (3). Approve is open to any role, and the level is recorded. Supersede requires a level at or above the effective approval's level.

## 5. Visual language

- GitHub-like **light and dark** themes, following the system setting with a toggle. Palettes: light `#ffffff / #f6f8fa / #d0d7de / #1f2328`, dark `#0d1117 / #161b22 / #30363d / #e6edf3`.
- Accent blue for actions. Green for signed and passed. Amber for flags and changes requested. Red for blocked actions and chain breaks. Purple for merged.
- Monospace for hashes, which show the first 12 characters with the full hash on hover. Signed items get a ✓ "Signed" badge with the key fingerprint.
- Agent actors carry a robot glyph and the label "simulated". Human actors show their role.
- Synthetic data and simulated agents are labeled in the banner, the notebook header and the exports.

## 6. Out of scope (demo)

Out of scope for the demo:
- a real LLM
- containers/JupyterHub
- Postgres row-level security
- login
- persistence (state is in memory, and reload resets it)
- repo browsing
- navigating more than one task
- a lasting design system

Any future product would get its own new bot.
