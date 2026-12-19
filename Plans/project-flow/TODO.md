# TODO — Project Flow

Spec: [README.md](README.md) · rules: [DECISIONS.md](DECISIONS.md).
Owner 📅2026-12-18: "берём все пункты UX proposal, go" — [brainstorm](../brainstorm/project-flow/README.md#ux-proposal).

## Questions

- ✅ PFQ1 Build the dialog as its own mechanism beside the flow runner?
  [📌 FLOW-W1](../R3/workspaces/DECISIONS.md#flows) says "one runner"; the runner needs a preview and
  explicit approval per edit and runs no agent. The dialog sends each click to the agent, which edits
  `BRAINSTORM.md` and the plan files directly.
  - ( ) own mechanism; Run Flow links to it; FLOW-W1 gets an exception for dialogs 🌟
  - ( ) inside the runner: a new package kind with agent steps
  > 💬 for now - use default agent; if needed as can start more (but there we'll need to sync them and will slow them down)
  >
  > 💬👾 → [PF-D8](DECISIONS.md#dialog): own mechanism with the default Ask AI agent; more agents later
- ✅ PFQ2 Wave 1 = create → answer → AI turn with live indicator → generated plan — confirm?
  > 💬 grill me session can be repeated; new questions can come until user or we decide to end it
  >
  > 💬👾 → wave 1 as planned · [PF-D9](DECISIONS.md#dialog), №PF.7

Automations — later: Daily & Weekly edition ([PF-D11](DECISIONS.md#run-flow), [PF-D13](DECISIONS.md#run-flow)):

- ✅ PFQ3 What does the daily edition hold? — later
  - (x) Issues · People · Shipped · Docs · Plans — a section that has nothing today is a one-line stub 🌟
  - ( ) Issues and Plans; People and Shipped only in the weekly
  > 💬👾 → [PF-D14](DECISIONS.md#run-flow): daily = Issues · People · Shipped · Docs · Plans
- ✅ PFQ4 What does the weekly edition hold? — later
  - (x) People and Shipped for the week, open issues carried over, links to the week's dailies 🌟
  - ( ) the dailies of the week, folded, nothing new
  - ( ) every section run again over 7 days
  > 💬👾 → [PF-D14](DECISIONS.md#run-flow): weekly = People and Shipped for the week, open issues carried over

Run Flow sections — now ([PF-D12](DECISIONS.md#run-flow), [spec](README.md#run-flow-sections)):

- ✅ PFQ5 Where do results go by default?
  - (x) one file per run, one writer each: `Plans/issues/YYYY-MM/YYYY-MM-DD.md` (as today),
    `Plans/reports/work/YYYY-MM/YYYY-MM-DD.md` (work report), docs in place as 💡 🌟
  - ( ) one file a day for every flow, `Plans/flow/YYYY-MM/YYYY-MM-DD.md`, each flow writes its own section
  > 💬👾 → [PF-D14](DECISIONS.md#run-flow): one file per run, one writer each
- ✅ PFQ6 Work report covers whom? — 👤parf: "как конкретными людьми, так и вообще in general" → per person and overall
- ✅ PFQ7 Work report — over which range? — 👤parf: "Обычно это недели, либо с прошлого рана" → a week, or since the last report
- ✅ PFQ8 Default schedules once automations land?
  - (x) all off; each button has a clock the owner turns on — suggested: Detect weekdays 08:00, work report Friday 17:00 🌟
  - ( ) those suggested schedules on from the start
  > 💬👾 → [PF-D14](DECISIONS.md#run-flow): all off; turned on in Automations ([PF-D13](DECISIONS.md#run-flow))
- ✅ PFQ9 Which agent runs the flow steps?
  - (x) the default Ask AI agent, as the dialog ([PF-D8](DECISIONS.md#dialog)) 🌟
  - ( ) a dedicated agent per section
  > 💬👾 → [PF-D14](DECISIONS.md#run-flow): the default Ask AI agent
- ✅ PFQ10 Today's Run Flow form — 40 flows, target, range, preview?
  - (x) stays behind **All flows** as it is 🌟
  - ( ) goes; every flow becomes a button in a section
  > 💬👾 → [PF-D14](DECISIONS.md#run-flow): the form stays behind **All flows**
- ✅ PFQ11 **Plan the project** — what does it make?
  - (x) a brainstorm from a Project template (`agents/templates/plan/project.md`) → `Plans/README.md` + `TODO.md`
    through the same dialog 🌟
  - ( ) the agent reads the repo and drafts `Plans/README.md` directly, then the Grill-Me rounds
  > 💬👾 → [PF-D14](DECISIONS.md#run-flow): Project template → brainstorm → `Plans/README.md` + `TODO.md`
- ✅ PFQ12 **Write documentation** — where do new pages go?
  - (x) the docs folder — the first of `doc/`, `docs/`; neither → `docs/`; each new page's link arrives as a 💡 in the
    docs index (the folder's `README.md`, else the project `README.md`) — ✗ removes the page 🌟
  - ( ) a proposal first: `Plans/docs/YYYY-MM-DD.md` with one 💡 per page and its outline; the next run writes the ✓ ones
  - ( ) beside the code each page describes
  > 💬👾 → [PF-D15](DECISIONS.md#run-flow): the docs folder, a 💡 link in the docs index

## Wave 1 — create, answer, generate

- [x] PF.1 Templates New Feature and Business idea, shipped under `agents/templates/plan/`
  - Progress: implemented; tests `test/plan-dialog.test.ts`, `test/reference-index.test.ts`
  - Accept: astra's wording; three opening prompts first; served at `/agents`; in `npm pack`
- [x] PF.2 `POST /api/plan/new` creates `Plans/<Name>/BRAINSTORM.md` from a template
  - Accept: document write order; name only through `registry.resolve`; exclusive — 409 `exists`;
    folder created through `Registry`, never `mkdir` in the route; fail-first test
  - Gate: independent review
  - Progress: implemented with `Registry.makeDir` and `createFile(…, data)`; fail-first route tests; ✅ review: #md/review PASS at `cb170da`
- [x] PF.3 Plan something new entry on the Run Flow page: kind → template → name → path → Create
  - Accept: Create opens the new file; existing name → **Open existing**
  - Progress: implemented; scratch browser check — create, open existing, 1280 light, 390 dark
- [x] PF.4 Dialog dispatch: action `dialog` + `agents/plan-dialog.md`
  - Accept: a button only (PF-D6), opted-in brainstorm documents; one turn in flight; `external-send` rules
  - Gate: independent review
  - Progress: implemented; route test in `test/agent-bus.test.ts`; ✅ review: #md/review PASS at `cb170da`
- [x] PF.5 Dialog bar: "N of M answered", **Send to AI**, **Generate plan**, AI state "…"
  - Accept: buttons wait while the AI works; refresh keeps scroll
  - Progress: implemented; `scripts/dialog-check.ts` with `scripts/fake-bus.ts` in `safe-smoke --agent-bus`: no default
    agent → Settings link; an answer → "1 of 13"; Send → "AI is writing" → Round 1 lands, buttons back; sticky at 390 dark;
    720 light
- [ ] PF.6 Generated plan: `README.md` (+ `TODO.md`) beside `BRAINSTORM.md`, decisions link back
  - Accept: fake agent end to end in `safe-smoke`
  - Progress: the pipeline is proven with a fake agent; plan quality needs a real agent run

## Wave 2 — rounds and plan updates

- [x] PF.7 Grill-Me rounds: `## Round N`, ≤3 questions, `G<N>.<k>`, **Ask more questions**
  - Accept: rounds repeat until the user or the AI ends the session
  - Progress: bar button on step `more` once a plan or round exists; `No more questions — <why>` in the last round
    ends it (`agents/plan-dialog.md`, `dialogState`); tests `test/plan-dialog.test.ts`; browser `dialog-check.ts`
- [x] PF.8 **Hide N unanswered**: folds Grill-Me questions, never template ones or "don't know"
  - Progress: `hideable` — open `G<N>.<k>` with no person's reply or pick; view only, `mdhouse.dialogHide.<p>`;
    tests `test/plan-dialog.test.ts`; browser `dialog-check.ts`
  - ✅ PF.7 + PF.8: #md/w2 `295bec4`, review PASS, merged `4383f08`
- [x] PF.9 Plan changes as 💡 on the plan page; **Accept all in this section**
  - Progress: **✓ Accept all N** on a heading with ≥2 open 💡 — `/api/qa` verdicts bottom-up, no new route; a 409
    stops with "Accepted k of N"; test `test/qa.test.ts`; browser `dialog-check.ts` (stale and full run)
- [x] PF.10 **Finish brainstorm**: answers into the plan, thread archived
  - Progress: bar step `finish` once a plan exists; `agents/plan-dialog.md` finish steps (BRAINSTORM.md is the
    archive, open questions → `QUESTIONS.md`); `dialogState.finished`, `barSteps`; tests `test/plan-dialog.test.ts`;
    browser `dialog-check.ts`
  - ✅ PF.9 + PF.10: #md/w2 `84e580f`, review PASS, merged `dde2a2a`
- [x] PF.11 Ask AI off or no default agent: the bar explains; files work by hand
  - Accept: no default agent → the bar asks the user to set one up, with a link to Settings
  - Progress: shipped with PF.5 (`cb170da`, review PASS); `scripts/dialog-check.ts` covers the no-default case

## Wave 3 — Run Flow page

- 🚫 PF.12 First screen: Plan something new · Review work · Write documentation · Build / deliver
  - Superseded by the Run Flow sections — [PF-D12](DECISIONS.md#run-flow), №PF.20 below
  - ⚠️ Paused by the owner: "i do not like existing design A LOT" — one-click actions; brainstorm first in
    [flow-wishes](../brainstorm/flow-wishes/README.md) with Astra and Fable. WIP `9e45e20` on `pf-12`, not ready
  - Accept: in-place sections, **Change**, **Resume <name>**, **Find a flow**; target selector only
    in Review and Documentation

## Wave E1 — Run Flow sections, one click, no schedule

Spec: [Run Flow — sections](README.md#run-flow-sections). Defaults: [PF-D14](DECISIONS.md#run-flow).

- [x] PF.20 Run Flow screen at `?flow=`: sections Plans · Issues · Docs · Work report, one-click buttons;
  **All flows** → today's runner form (PFQ10)
  - Accept: Plans = **Plan a new feature** (`PlanNew`) · **Plan the project** · **Resume <name>**; a button that
    cannot run says why (Viewer, read-only, bus off, no default agent); light, dark, ≤720, 390, keyboard
  - Gate: independent review if it needs a new read route (jailed through `registry`, Team-classified,
    in the authz inventory)
  - Progress: `ui/FlowSections.tsx` + `ui/ai-turn.ts` (`useAiTurn`, shared with the dialog bar); no new route —
    files from the tree, `doc.issues`, `/api/ab`; **Plan the project** waits for №PF.28; browser
    `Plans/project-flow/scripts/runflow-check.ts` (light, dark, 720, 390) (#md/w2, branch `pf-e1`)
- [x] PF.21 Agent Bus action `flow` with a step allowlist + shipped `agents/flow-steps.md`
  - Progress: `lib/flow-steps.ts` (`FLOW_STEPS`, `flowOutput`, `latestIssues`, `issuesState`), `flowText`, `/api/ab/send`
    `flow` branch, `doc.issues`; tests `test/flow-steps.test.ts`, `test/agent-bus.test.ts` (#md/w2, branch `pf-e1`)
  - Accept: steps `detect` · `resolve` · `docs-new` · `docs-update` · `report`; a step's output only in its
    default place (PFQ5); one turn in flight per button; `external-send` rules as `dialog`
  - Gate: independent review (new Agent Bus action)
- [x] PF.19 Required flow: **Detect issues**; answers → **Resolve issues**
  - Owner: "еще во Flow - обязательный flow - detect issues; answer => resolve issues"
  - Detect: skill `find-issues` → `Plans/issues/YYYY-MM/YYYY-MM-DD.md`; the person triages on the page;
    Resolve (skill `fix-issues`) once the latest issues file has triage
  - Accept: the Issues section; **Resolve N** armed once the file has triage; AI only on a button (PF-D6)
  - Builds on №PF.21 (its `detect` / `resolve` steps)
  - Progress: Issues section — Detect, newest issues file with `N to resolve · M untriaged`, **Resolve N** off until
    `todo > 0` (server checks too); browser `runflow-check.ts` detect → triage → resolve (#md/w2, branch `pf-e1`)
  - ✅ PF.19 + PF.20 + PF.21: #md/w2 `a425094`, review PASS, merged `16b55a7`
- [x] PF.22 Work report: what the team did — per person and overall, where the project moved; a week or
  since the last report (PFQ6, PFQ7)
  - Owner: "еще обязательный flow -> review (by person ToC + summary- check my /app/realty code-review) & review
    (what was added - feature delivery report) - with default write to some directory (~ similar idea to issue
    detection)"
  - Accept: ToC, then a summary per person (the owner's code-review shape, as Markdown), then the overall
    direction and what was added by feature; links into Issues
  - Progress: `agents/flow-steps.md` "Work report" — heading `<from>..<sha>`, all branches, people by volume, exact
    numbers, no file paths, Problems → issues files; step `report-week` beside `report`; button **This week**
    (#md/w2, branch `pf-e1-2`)
- 🚫 PF.23 Shipped section — folded into №PF.22 (the work report covers what was added)
- [x] PF.24 Docs section: **Write documentation** · **Update documentation**; changes arrive as 💡
  - Progress: `agents/flow-steps.md` "Docs" — new pages by PFQ12 ([PF-D15](DECISIONS.md#run-flow)), fixes as 💡 under the paragraph
    (#md/w2, branch `pf-e1-2`)
- [x] PF.28 **Plan the project**: a whole-project plan, usually run once (PFQ11)
  - Progress: `agents/templates/plan/project.md`; `agents/plan-dialog.md` "The project's plan" (an existing
    `Plans/README.md` changes only as 💡); Plans button creates or opens `Plans/project/BRAINSTORM.md`; Plan something
    new does not list it (`PROJECT_TEMPLATE`); browser `runflow-check.ts` (#md/w2, branch `pf-e1-2`)
  - ✅ PF.22 + PF.24 + PF.28: #md/w2 `4a4dfc6`, review PASS, merged `df43fcc`

## Wave E2 — Automations ([PF-D13](DECISIONS.md#run-flow))

Owner 📅2026-12-18: "next big work - automations - run flows on AB cron"; "делай automations (try to reuse same code /
html) … dailty/weekly thingy, code reviews (check app/realty prompt) - create 2 version i was talking about".
Spec: [Automations](README.md#automations-later). Builds on MW.11 (`lib/automation.ts`, the Automation page).
Results are live pages ([PF-D13](DECISIONS.md#run-flow)); cron is tested only on a sandbox bus in a scratch.

Two reports, the method of the owner's code-review prompts (its review and merges modes):

- [x] PF.29 **Code review** — every branch; ToC, then per person by volume, exact numbers, what
  changed for the product; Errors from the diffs (`file:line` — what — severity — 👤author) go to today's issues file
  as 🔴🟠⚪ issues, so triage → **Resolve** acts on them; the report links them under Problems
  - Steps `report` (since the last one) and `report-week`; buttons **Code review** · **This week** (replaces **Write
    work report**, BTQ5); output `Plans/reports/work/YYYY-MM/YYYY-MM-DD.md` as today
- [x] PF.30 **Feature delivery** — what landed on the main branch in the last 7 days, for
  non-technical readers; per feature, then per person by volume with exact numbers; no errors, no tests
  - Step `delivery`, button **Feature delivery**; output `Plans/reports/delivery/YYYY-MM/YYYY-MM-DD.md`
  - Progress (PF.29 + PF.30): `agents/flow-steps.md` "Code review" (errors → `# Code review errors` in today's issues
    file, ids `R<n>`) and "Feature delivery"; step `delivery`, `DELIVERY_DIR`; buttons Code review · This week ·
    Feature delivery with their latest files; browser `runflow-check.ts` (#md/w2, branch `pf-e2-1`)
  - ✅ PF.29 + PF.30: #md/w2 `04df9ea`, review PASS, merged `34dea36`
  - ⁉️ Button name: BTQ5 **Write work report** vs **Code review** — owner to settle

Automations:

- [x] PF.26 Scheduled flow step: a registration names a step instead of a package —
  `{"id", "step", "when", "maxLate"?, "notify"?}`; steps `detect` · `docs-update` · `report` · `report-week` ·
  `delivery`, never `resolve` or `docs-new` (code and new pages only on a person's button); approval, caps, replay
  and the `schedule` stamp as MW.11; a firing sends the same `flow` message as the button to the project's default
  Ask AI agent and records the output file in the run index (PFQ8)
  - [x] Gate: independent review (cron target, approval)
  - Progress: `SCHEDULED_STEPS`; `parseRegistration` `step` (no flow/range); `Automation` → `AutoDeps.sendStep`; `serve()`
    `scheduledStep` → `stepAsk` (shared with the button) to the project's default agents; tests `automation`,
    `automation-routes` (#md/w2, branch `pf-e2-2`)
- [x] PF.27 Set up a scheduled flow: **New automation** on the Automation page — pick a step, a clock (weekdays 08:00 ·
  Friday 17:00 · every day at · custom cron) → writes `.mdhouse/automation/<id>.json`, then the existing Approve
  (admin only); each schedulable Run Flow button gets a ⏰ link to it, prefilled
  - Write route in the document write order; exclusive — 409 `exists`; the file passes `parseRegistration`
  - [x] Gate: independent review (write route)
  - Progress: `POST /api/automation/new` (authz `automation`, Team denied); Automation page **New automation** (`clockCron`:
    local time → UTC); ⏰ on Run Flow steps; tests `automation-routes`, `automation-ui`, `authz`, `team-runtime` (#md/w2,
    branch `pf-e2-2`)
  - ✅ PF.26 + PF.27: #md/w2 `4b3bd81`, review PASS, merged `a481022`
- [ ] PF.25 Daily and weekly edition at `/<project>/?edition=day|week`: one page composed from the files the steps
  write, with day and week switchers (PFQ3, PFQ4, [PF-D14](DECISIONS.md#run-flow))
  - Day: **Issues** · **People** (code review) · **Shipped** (feature delivery) · **Docs** · **Plans**; each result as
    a link to its live page with its state (`N to resolve · M untriaged`); a section with nothing that day a one-line
    stub with its button (Run Flow's `StepButton`)
  - Week: People and Shipped for the week, open issues carried over, links to the week's days
  - Writes nothing; no new route if the tree's files and `doc.issues` suffice

Order: E2-1 PF.29 + PF.30 (steps, protocol, buttons) · E2-2 PF.26 + PF.27 (gated) · E2-3 PF.25.

## Wave 4 — good to have

- [ ] PF.13 "Waiting for me" across pages: every open ❓ and 💡
- [ ] PF.14 "Changed since your last visit" after an AI turn
- [ ] PF.15 Undo of the last AI turn
- [ ] PF.16 Plan a feature inside an existing plan
- [ ] PF.17 Confidence mark on 💡 · "Challenge this answer" · grill personas
- [ ] PF.18 Save a brainstorm as a template · project templates in `.mdhouse/templates/plan/`
