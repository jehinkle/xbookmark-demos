# LabCharts — clinical trial lab data (TradingView-style)

Demo Lab throwaway: dark trading-desk chart UI mapped to **mock clinical laboratory time series** (not stocks). Inspired by the look/feel of a TradingView chart page — custom SVG + CSS only; no TradingView widgets, branding, or assets.

**Branch:** `demo/2026-09-28-lab-charts` · do not merge to `main` unless intentional.

## Interactions

1. **Pick a symbol** — click the subject/analyte strip (or use the left watchlist) to select a **Subject ID** (e.g. `01-104`) or **lab analyte** (`ALT`, `AST`, `CREAT`, `HGB`, `WBC`, `PLT`). Search supports both.
2. **Main chart** — line series of lab value vs study visit/day, with out-of-range markers and dose/AE event triangles.
3. **Crosshair** — hover the chart for visit day, value, units, and event readout (legend updates live).
4. **Overlays** — toggle **Ref range** (LLN–ULN band), **Samples** (bottom “volume” pane = sample count / QC flags), and optionally overlay a second analyte.
5. **Time-range chips** — Screening–W12, All, Last 4 visits, On-treatment.

Watchlist tabs flip between **Subjects** (same analyte across the mock cohort) and **Analytes** (panel for one subject).

## Mapping

| Trading metaphor | Clinical mock |
| --- | --- |
| Symbol / ticker | Subject ID or analyte code |
| Price | Lab value (+ units) |
| Time / candles | Study day / visit |
| Horizontal channel | Reference range (LLN–ULN) |
| Volume pane | Visit sample count / QC density |
| Watchlist | Subjects or analytes |
| Event markers | Dose day, AE / OOR flags |

All series are **synthetic** (seeded RNG `20260928`). No auth, no real APIs, no secrets.

## Demos

Newest first. Production: https://xbookmark-demos.pages.dev. Previews were checked on 2026-10-30, and all of them returned HTTP 200.

| Date | Demo | What it is | Branch | PR | Preview | Notes |
|---|---|---|---|---|---|---|
| 2026-12-04 | Traceable Analysis | AI-native analysis loop on one task (SYN-301 OS, Kaplan-Meier + log-rank): spec-writer agent drafts a markdown + LaTeX spec (live KaTeX), human ratifies and signs it; producer agent sees only the ratified spec and commits an 8-cell notebook; blind validator gets only spec, raw data and notebook, re-derives independently and flags a seeded inner-join bug, then passes the fixed run; signed approve-as-merge and supersession at or above the original level (lower roles blocked and logged, prior approvals kept); GitHub-style README / commits / PR comments; live SHA-256 hash-chain audit log with Verify and Tamper; PDF and Word export of the ratified commit | `demo/2026-12-04-traceable-analysis` | [#19](https://github.com/jehinkle/xbookmark-demos/pull/19) (open) | [preview](https://demo-2026-12-04-traceable-an.xbookmark-demos.pages.dev/) | Standalone concept. Agents simulated (scripted, no LLM), synthetic data, demo ECDSA keys (not Part 11), state in memory. KM/log-rank match lifelines. UI/UX spec in `UIUX-SPEC.md` on the branch. Mock, not validated |
| 2026-11-24 | EarlyPhase x.ai-style site | One-page restyle of earlyphase.com in the look of x.ai: black, huge white type, one accent color; a particle hero that settles into Kaplan-Meier curves, stat strip, Precise / Agile / Reliable cards with animated forest plot, timeline and QC checklist, tabbed SAS / R / Define-XML / TLF code panel, Raw → SDTM → ADaM → TFLs → Submission flow that lights up on scroll, "known for" list, waterfall / group-sequential / TFL-shell gallery, Align / Execute / Deliver | `demo/2026-11-24-earlyphase-xstyle` | [#18](https://github.com/jehinkle/xbookmark-demos/pull/18) (open) | [preview](https://demo-2026-11-24-earlyphase-x.xbookmark-demos.pages.dev/) | Copy from earlyphase.com; style only from x.ai (no xAI marks or copy). Example data throughout; studies and submissions stats are placeholders. Design demo, not the live site. Spun off as **EPsci WebPage** (bot) |
| 2026-11-19 | Sample Size Three Ways | One two-arm trial sized three ways side by side: closed-form formula (power.t.test / power.prop.test style, with the numbers plugged in), seeded Monte Carlo in a web worker with dropout and skewed-outcome switches, and Bayesian assurance plus a conjugate decision rule with a prior-strength slider showing type I error inflation; comparison table and combined chart | `demo/2026-11-19-sample-size` | [#17](https://github.com/jehinkle/xbookmark-demos/pull/17) (open) | [preview](https://demo-2026-11-19-sample-size.xbookmark-demos.pages.dev/) | Default continuous: 63 (z) / 64 (t) per arm, simulation 64, Bayes rule 50 with 5.0% type I error, assurance 64%. Checked against base R on 25 cases (39/39 within tolerance). Mock, not validated. Spun off as **Trial Size** (bot) |
| 2026-11-02 | Trial Design Stats | Diagity-style study diagram driven by a real statistical design: TTE/continuous/binary sizing (Schoenfeld/Freedman, Farrington-Manning), Lan-DeMets group-sequential efficacy bounds with non-binding futility, power and events charts, Monte Carlo check in a web worker, SAP text, rpact/gsDesign R snippet and design.json export | `demo/2026-11-02-trial-design-stats` | [#16](https://github.com/jehinkle/xbookmark-demos/pull/16) (open) | [preview](https://demo-2026-11-02-trial-design.xbookmark-demos.pages.dev/) | Inspired by Diagity's Interventional Trial Designer. Checked against gsDesign/rpact on 16 cases (55/55 within tolerance). Mock, not validated |
| 2026-10-30 | TFL Shell Studio | Editable TFL shell driving a live KM estimate table (median with Brookmeyer-Crowley CI, landmark rates, log-rank p, HR) and KM plot (censor ticks, CI bands, number at risk) from a seeded mock ADTTE (OS/PFS, 2 arms, 160 subjects), plus an ADTTE grid, an R snippet and a shell-package builder (manifest, TOC, combined PDF) | `demo/2026-10-30-tfl-shell-studio` | [#15](https://github.com/jehinkle/xbookmark-demos/pull/15) (open) | [preview](https://demo-2026-10-30-tfl-shell-st.xbookmark-demos.pages.dev/) | From Edge favorites idea #1. Spun off as **EP ShellGen** (bot) |
| 2026-10-30 | Defuddle Lens | Page-to-Markdown with [kepano/defuddle](https://github.com/kepano/defuddle): original page overlay of kept vs removed blocks by reason, Markdown/rendered/metadata tabs, samples plus URL fetch via a Pages Function | `demo/2026-10-30-page-to-md` | [#14](https://github.com/jehinkle/xbookmark-demos/pull/14) (open) | [preview](https://demo-2026-10-30-page-to-md.xbookmark-demos.pages.dev/) | |
| 2026-10-27 | TFL Swarm Replay | SAP-centered radial map of ~3,500 mock TFL/ADaM/SDTM programs replaying 24 days of agent work, with a milestone burn-up, click-through dependency cards and zoom | `demo/2026-10-27-tfl-swarm` | [#13](https://github.com/jehinkle/xbookmark-demos/pull/13) (open) | [preview](https://demo-2026-10-27-tfl-swarm.xbookmark-demos.pages.dev/) | |
| 2026-10-21 | County Futures | Tennessee counties ranked on Prospects, poverty, mobility and jobs, with a choropleth map and hover breakdowns | `demo/2026-10-21-county-futures` | [#12](https://github.com/jehinkle/xbookmark-demos/pull/12) (open) | [preview](https://demo-2026-10-21-county-futur.xbookmark-demos.pages.dev/) | Spun off as **County Ranks** (bot; repo `jehinkle/county-ranks`) |
| 2026-10-20 | Euclid Rhythms | Euclidean (Bjorklund) rhythm wheels with synthesized drums plus notes on the math | `demo/2026-10-20-euclid-rhythms` | [#11](https://github.com/jehinkle/xbookmark-demos/pull/11) (open) | [preview](https://demo-2026-10-20-euclid-rhyth.xbookmark-demos.pages.dev/) | |
| 2026-10-06 | EnrollmentPulse | Cumulative clinical enrollment tracker | `demo/2026-10-06-enrollment-tracker` | [#10](https://github.com/jehinkle/xbookmark-demos/pull/10) (open) | [preview](https://demo-2026-10-06-enrollment-t.xbookmark-demos.pages.dev/) | |
| 2026-10-01 | Subject Finder | Inventory-style subject selection plus patient profile | `demo/2026-10-01-subject-finder` | [#9](https://github.com/jehinkle/xbookmark-demos/pull/9) (open) | [preview](https://demo-2026-10-01-subject-find.xbookmark-demos.pages.dev/) | Spun off as **Subject Profile** (bot) |
| 2026-09-28 | Clinical lab charts | TradingView-style clinical lab charts | `demo/2026-09-28-lab-charts` | [#8](https://github.com/jehinkle/xbookmark-demos/pull/8) (open) | [preview](https://demo-2026-09-28-lab-charts.xbookmark-demos.pages.dev/) | |
| 2026-09-22 | SAS UML IR mock | UML intermediate-representation mock for SAS programs | `demo/2026-09-22-sas-uml` | [#7](https://github.com/jehinkle/xbookmark-demos/pull/7) (open) | [preview](https://demo-2026-09-22-sas-uml.xbookmark-demos.pages.dev/) | Parked (do not merge) |
| 2026-09-22 | UML viewer | Mock UML viewer over a lending-library IR | `demo/2026-09-22-uml-viewer` | [#6](https://github.com/jehinkle/xbookmark-demos/pull/6) (open) | [preview](https://demo-2026-09-22-uml-viewer.xbookmark-demos.pages.dev/) | |
| 2026-09-17 | Knowledge → ERD | Clinical knowledge store rendered as an ERD | `demo/2026-09-17-erd-knowledge` | [#5](https://github.com/jehinkle/xbookmark-demos/pull/5) (open) | [preview](https://demo-2026-09-17-erd-knowledg.xbookmark-demos.pages.dev/) | Spun off to **Diagram** bot (EPDiagram) |
| 2026-09-17 | EarlyPhase analytics | EarlyPhase analytics demo | `demo/2026-09-17-earlyphase-analytics` | [#4](https://github.com/jehinkle/xbookmark-demos/pull/4) (open) | [preview](https://demo-2026-09-17-earlyphase-a.xbookmark-demos.pages.dev/) | |
| 2026-09-15 | Acceleration | Port of kynd's CodePen acceleration sketch | `demo/2026-09-15-acceleration` | [#3](https://github.com/jehinkle/xbookmark-demos/pull/3) (closed) | [preview](https://demo-2026-09-15-acceleration.xbookmark-demos.pages.dev/) | |
| 2026-09-15 | Second Brain | Obsidian-style second-brain toy | `demo/2026-09-15-obsidian-second-brain` | [#2](https://github.com/jehinkle/xbookmark-demos/pull/2) (closed) | [preview](https://demo-2026-09-15-obsidian-sec.xbookmark-demos.pages.dev/) | |

## Local

```bash
npm install
npm run dev
npm run build   # → dist/
```

## Stack

Vite + React · Cloudflare Pages branch previews on `demo/*`.
