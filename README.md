# xbookmark-demos · Subject Finder (Demo Lab)

> **Synthetic data, not for clinical use.** Every subject, site, investigator and value in this demo is generated from a seeded RNG (`src/lib/data.js`, seed `20261001`). No real patient data.

A clinical-trial **Subject Finder** that borrows the *layout pattern* of a vehicle-inventory search page (filter rail, inventory cards, detail page with a summary panel) and applies it to trial subjects in a fictional Phase 2 study, **DEMO-LAB-001**: 72 subjects across 6 sites in 3 arms (Placebo, Low dose 100 mg, High dose 300 mg) with 21-day cycles × 8. The styling and branding are original. No third-party logos, imagery or trademarks are used.

## Routes (hash routing, no SPA config needed)

| Route | Page |
| --- | --- |
| `#/` | Subject inventory (results) |
| `#/subject/<id>` | Patient profile, e.g. `#/subject/03-114` |

## Results page interactions

- **Change Study**: opens a study picker (only DEMO-LAB-001 is active).
- **Hide Filters / Show Filters**: collapses the left rail. The grid widens from 2–3 to 4 columns, and a badge shows how many filters are active.
- **Showing sites: …**: context line. Click it to open and scroll to the Site filter.
- **Filter rail**: every section collapses. Within a section, options are OR'd. Across sections, they're AND'd. Each checkbox shows a live count computed against all *other* active filters, and options with no matches are greyed out.
  - Study arm: segmented tabs (All / Placebo / Low / High) with counts.
  - Age and Days on study: dual-thumb range sliders with editable min/max boxes (commit on blur or Enter).
  - Sex, Race / ethnicity (grouped), Study status, Protocol deviations (None / Minor / Major), Baseline ECOG, Baseline BMI band: checkbox lists.
  - Site: checkbox list. The first 4 sites show, and **View more sites** reveals the rest.
  - Disposition: grouped checkboxes (Active, Completed, Discontinued: safety, efficacy or other, Screen failure).
  - Safety flags: swatch-style chips (Any SAE, Grade 3+ AE, Dose reduction, Lab out of range).
- **Search**: free text across subject ID, screening #, site name or city, PI, arm, status, AE terms, con meds, medical history and deviation categories. Space-separated terms are AND'd (try `nausea high`, `Bayview`, `03-1`).
- **Sort**: Subject ID, Days on study (high to low), Enrolled date (newest), Age (youngest first).
- **Active-filter chips**: click a chip to remove that filter. **Remove All** resets everything.
- **Result count + Load More**: shows 12 at a time with a progress bar. Changing a filter resets paging.
- **Cards**: an abstract arm-colored tile with initials (no photos), a favorite heart, Subject ID, arm · site, days on study as the headline, current visit, demographic and spec lines, a status badge (green On treatment, amber Follow-up, gray Completed, red Discontinued, and others), safety flag chips, and site plus screening #. Click anywhere on the card, the ID, or **View Profile** to open the profile.
- **Promo block**: "Protocol at a glance" sits in the grid. **View visit schedule** opens the schedule of assessments.
- **Compare**: tick up to 3 cards. A tray slides up from the bottom. With 2 or more selected, **Compare N** opens a side-by-side table. A 4th checkbox is disabled.

## Patient profile interactions

- **Back to results** returns to `#/` with filters, sort, paging and scroll position preserved. Filters persist in `sessionStorage`.
- **Hero**: arm-colored abstract panel with a favorite heart and a journey stepper (Screening → Randomized → Treatment C*n*/8 → Follow-up → Completed or Discontinued). Thumbnail tiles show ALT, AST, CREAT and HGB sparklines plus an AE count, and clicking one jumps to that tab.
- **Summary panel**: subject ID, status badge, arm, demographics, site, days on study, current visit, current dose and AE tiles, plus enrolled, randomized, first-dose, last-dose and next-visit dates. The copy-link button copies the profile URL.
  - **Flag for review** toggles a flag that also appears on the result card.
  - **Add note** opens an inline editor. Saved notes appear under Overview → Review notes.
  - Flags, notes and favorites live **only in this browser** (`localStorage`). Nothing is sent anywhere.
- **Section tabs** (sticky):
  - **Overview**: expandable groups for Demographics, Baseline characteristics, Study participation, Safety snapshot and Review notes.
  - **Visits & Dosing**: a dosing-by-cycle strip (full, reduced, held, planned) and an expandable per-phase timeline (completed, missed, scheduled) with the dose given at each visit.
  - **Adverse Events**: a table of grade, term, start, end (or Ongoing), relatedness, serious and action taken. SAE rows are tinted.
  - **Labs**: sparklines with shaded reference-range bands for ALT, AST, CREAT and HGB. Out-of-range points are red, and hovering a point shows its value. **Show all values** opens a table.
  - **Con meds**, **Protocol deviations** (severity and status), and **Disposition** (outcome card plus milestones).
- **Similar subjects** carousel: ranked by same arm, status, age band, site and ECOG. Use the arrow buttons or scroll, and click a card to open that profile.

## Code map

```
src/lib/data.js        seeded synthetic dataset (subjects, visits, AEs, labs, con meds, deviations)
src/lib/filters.js     filter state, matching, facet counts, sort options, active chips
src/pages/Results.jsx  inventory page
src/pages/Profile.jsx  patient profile page
src/components/        FilterRail, RangeSlider, SubjectCard, SubjectArt, CompareTray, Sparkline, Modal, Badges, Icons
```

## Demo Lab conventions

1. Create a branch: `demo/YYYY-MM-DD-<slug>`
2. Build a minimal Vite + React page that shows the idea
3. Open a PR from that branch. Don't merge unless you intend it for production.
4. **Cloudflare Pages** builds a preview per branch and commit (`*.xbookmark-demos.pages.dev`)

Don't put secrets, API tokens or `.env` files in this repo. Mock anything that needs keys.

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
npm run build   # output → dist/ (Cloudflare Pages build output)
```
