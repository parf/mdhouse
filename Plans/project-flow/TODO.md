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

Flow edition — [PF-D11](DECISIONS.md#flow-edition), [spec](README.md#flow-edition-daily-weekly):

- ❓ PFQ3 What does the daily edition hold?
  - ( ) Issues · People · Shipped · Docs · Plans — a section that has nothing today is a one-line stub 🌟
  - ( ) Issues and Plans; People and Shipped only in the weekly
- ❓ PFQ4 What does the weekly edition hold?
  - ( ) People and Shipped for the week, open issues carried over, links to the week's dailies 🌟
  - ( ) the dailies of the week, folded, nothing new
  - ( ) every section run again over 7 days
- ❓ PFQ5 Where do results go by default?
  - ( ) one file per section and day, one writer each: `Plans/issues/YYYY-MM/YYYY-MM-DD.md` (as today),
    `Plans/reports/people/YYYY-MM/YYYY-MM-DD.md`, `Plans/reports/shipped/YYYY-MM/YYYY-MM-DD.md`, weekly
    `…/week-YYYY-MM-DD.md` (Monday); the edition page is composed from them and writes nothing 🌟
  - ( ) one edition file a day, `Plans/flow/YYYY-MM/YYYY-MM-DD.md`, each flow writes its own section
- ❓ PFQ6 Review by person covers whom and what?
  - ( ) every author, all branches, since the last edition — like `/app/realty/service/code-review` 🌟
  - ( ) every author, `main` only
  - ( ) only my commits
- ❓ PFQ7 "What was added" — over which range?
  - ( ) merged to `main` since the last delivery report (the first: since the last release tag) 🌟
  - ( ) the last 7 days
- ❓ PFQ8 Default schedules once automations land?
  - ( ) all off; each section has a clock the owner turns on — suggested: Detect and People weekdays 08:00,
    weekly Friday 17:00 🌟
  - ( ) those suggested schedules on from the start
- ❓ PFQ9 Which agent runs the edition steps?
  - ( ) the default Ask AI agent, as the dialog ([PF-D8](DECISIONS.md#dialog)) 🌟
  - ( ) a dedicated agent per section
- ❓ PFQ10 Today's Run Flow form — 40 flows, target, range, preview?
  - ( ) stays behind **All flows** as it is 🌟
  - ( ) goes; every flow becomes an edition section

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
  - Superseded by the Daily & Weekly edition — [PF-D11](DECISIONS.md#flow-edition), №PF.20–№PF.27 below
  - ⚠️ Paused by the owner: "i do not like existing design A LOT" — one-click actions; brainstorm first in
    [flow-wishes](../brainstorm/flow-wishes/README.md) with Astra and Fable. WIP `9e45e20` on `pf-12`, not ready
  - Accept: in-place sections, **Change**, **Resume <name>**, **Find a flow**; target selector only
    in Review and Documentation

## Wave E1 — the edition, one click, no schedule

Spec: [Flow edition](README.md#flow-edition-daily-weekly). Answers first: PFQ3, PFQ5, PFQ9, PFQ10.

- [ ] PF.20 Edition page at `?flow=`: today's daily edition, sections with result or a one-button stub,
  a day switcher, **All flows** → today's runner form
  - Accept: composed from the day's files (PFQ5); Plans section = Resume + Plan something new (`PlanNew`);
    Viewer, read-only, bus off — the section says why; light, dark, ≤720, 390, keyboard
  - Gate: independent review if it needs a new read route (jailed through `registry`, Team-classified,
    in the authz inventory)
- [ ] PF.21 Agent Bus action `edition` with a step allowlist + shipped `agents/flow-edition.md`
  - Accept: steps `detect` · `resolve` · `people` · `shipped`; a step's output only in its default place;
    one turn in flight per section; `external-send` rules as `dialog`
  - Gate: independent review (new Agent Bus action)
- [ ] PF.19 Required flow: **Detect issues**; answers → **Resolve issues**
  - Owner: "еще во Flow - обязательный flow - detect issues; answer => resolve issues"
  - Detect: skill `find-issues` → `Plans/issues/YYYY-MM/YYYY-MM-DD.md`; the person triages on the page;
    Resolve (skill `fix-issues`) once the latest issues file has triage
  - Accept: the Issues section of the edition; **Resolve N** armed once the file has triage; AI only on a
    button (PF-D6)
  - Builds on №PF.21 (its `detect` / `resolve` steps)
- [ ] PF.22 People section: review by person — ToC, then a summary and findings per person (PFQ6)
  - Owner: "еще обязательный flow -> review (by person ToC + summary- check my /app/realty code-review) & review
    (what was added - feature delivery report) - with default write to some directory (~ similar idea to issue
    detection)"
  - Accept: the realty code-review shape (per-person blocks, errors apart) as Markdown; links into Issues
- [ ] PF.23 Shipped section: feature delivery report — what was added (PFQ7)
  - Owner: as №PF.22
  - Accept: grouped by feature, each with its commits and plan task; ✓ / ✗ on what to tell users
- [ ] PF.24 Docs section: docs behind the code; one button runs today's docs flow, changes arrive as 💡

## Wave E2 — the weekly edition

- [ ] PF.25 Weekly edition: the week's page beside the dailies (PFQ4)
  - Accept: week switcher; weekly People and Shipped; open issues carried over with links

## Wave E3 — automations: edition steps on Agent Bus cron

Owner: "next big work - automations - run flows on AB cron". Builds on MW.11 (`lib/automation.ts`).

- [ ] PF.26 Scheduled edition step: a registration names an edition step (`detect`, `people`, `shipped`,
  weekly), never `resolve`; approval, caps and the `schedule` stamp as MW.11 (PFQ8)
  - Gate: independent review (cron target, approval)
- [ ] PF.27 A section's clock on the edition page: on / off → registration + approval (admin only)
  - Gate: independent review (write route)

## Wave 4 — good to have

- [ ] PF.13 "Waiting for me" across pages: every open ❓ and 💡
- [ ] PF.14 "Changed since your last visit" after an AI turn
- [ ] PF.15 Undo of the last AI turn
- [ ] PF.16 Plan a feature inside an existing plan
- [ ] PF.17 Confidence mark on 💡 · "Challenge this answer" · grill personas
- [ ] PF.18 Save a brainstorm as a template · project templates in `.mdhouse/templates/plan/`
