# Project Flow — plan new work as a live AI dialog

Tasks: [TODO.md](TODO.md) · rules: [DECISIONS.md](DECISIONS.md) · discussion:
[brainstorm](../brainstorm/project-flow/README.md) · methodology: [planning guide](../../agents/plans.md).
Related: [№R3g](../R3/TODO.md#R3g) flow runtime · [№R3h](../R3/TODO.md#R3h) flow library ·
[№R3i](../R3/TODO.md#R3i) plans and skills · [№MW.3](../R3/workspaces/TODO.md#MW.3).

## Goal

Good work with plans: creating plans and features within plans, extending the planning methodology.

## Main idea

- A live AI dialog in a set of pages, not a chat line: the AI writes questions, options and 💡; the
  user clicks — pick, tick, ✓ agree / ✗ cancel, answer; the AI acts only on a button; the page
  updates itself when the AI is ready, with a live "…" indicator meanwhile.

## User path

1. **Run Flow** → "What do you want to do?" → **Plan something new** → Feature or Business idea →
   template (ours default) → name → path preview → **Create brainstorm** (or **Open existing**).
2. `Plans/<Name>/BRAINSTORM.md` opens: three opening prompts, the rest pre-filled by the AI as 💡.
3. The user answers; **Send to AI** (or **Generate plan**) starts an AI turn; "…" shows; the page
   refreshes. Not always needed — the user may fill the file and hand over a link.
4. **Generate plan** → `README.md` (+ `TODO.md` when larger) beside `BRAINSTORM.md`; each plan
   decision links to its source answer.
5. Grill-Me rounds appended to `BRAINSTORM.md` as `## Round N`, up to 3 questions, IDs `G<N>.<k>`;
   **Ask more questions** · **Hide N unanswered** · **Finish brainstorm**.
6. Later plan changes arrive as 💡 on the plan page, accepted per item.

## Components

- Templates — shipped `agents/templates/plan/*.md` (in the npm package); project templates later.
- Create route — `POST /api/plan/new`: one exclusive file in a new folder, document write order.
- Dialog dispatch — a button on opted-in brainstorm documents; new Agent Bus action `dialog`.
- Agent protocol — shipped `agents/plan-dialog.md`: the only guard on what the agent writes.
- Dialog bar — progress, AI state "…", actions.
- Run Flow page — sections of one-click buttons ([PF-D12](DECISIONS.md#run-flow)); [below](#run-flow-sections).

## Triggers

| User action | Sends to the agent |
| --- | --- |
| pick, tick, ✓ / ✗, answer | nothing — saved to the file only |
| **Send to AI** | `dialog` · react to the answers since the last turn |
| **Generate plan** | `dialog` · generate the plan |
| **Ask more questions** | `dialog` · next Grill-Me round |
| **Hide N unanswered** | nothing — the page folds them locally, then saves |
| **Finish brainstorm** | `dialog` · carry answers into the plan, archive the thread |

- One turn in flight per document; the buttons wait while the AI works.
- Bus off, Viewer, read-only, guest: no sends; the files work by hand; the bar says why.

## Run Flow — sections

Owner: "Я нажимаю на кнопку Flows, Run Flows. У меня появляется экран. На экране у меня множество кнопочек различных, которые сгруппированы в секции" — [PF-D12](DECISIONS.md#run-flow). Wishes and concepts:
[flow-wishes](../brainstorm/flow-wishes/README.md).

- **Run Flow** opens one screen; buttons grouped in sections, in this order. One click: no target picker,
  range or preview — defaults come from the repo and the last run. The flow catalog and its runner stay
  behind **All flows** (❓ [PFQ10](TODO.md#PFQ10)).
- The AI acts only on a button (PF-D6). A scheduled run only writes pages; code and docs change only on a
  button — Resolve is never scheduled.
- Results are Markdown files read and answered on mdhouse pages; default places: ❓ [PFQ5](TODO.md#PFQ5).

| Section | Button | Sends to the agent |
| --- | --- | --- |
| Plans | **Plan a new feature** | nothing — `PlanNew`, then the dialog (`dialog`) |
| Plans | **Plan the project** (usually once) | nothing — `PlanNew` with a project template (❓ [PFQ11](TODO.md#PFQ11)) |
| Plans | **Resume <name>** | nothing — opens an unfinished brainstorm |
| Issues | **Detect issues** | `flow` · `detect` — skill `find-issues` |
| Issues | **Resolve N issues** | `flow` · `resolve` — skill `fix-issues`, once the issues file has triage |
| Docs | **Write documentation** / **Update documentation** | `flow` · `docs-new` / `docs-update` |
| Work report | **Work report** — this week · since the last run | `flow` · `report` |
| any | ✓ / ✗ / answer on a result | nothing — saved to the file only |

- Work report: what the team did — per person and overall, where the project moved — over a week or since
  the last report.
- `flow` is one Agent Bus action with a step allowlist, like `dialog`; its protocol is a shipped
  `agents/flow-steps.md` naming each step's skill and output file.
- Schedules reuse MW.11 automation (`lib/automation.ts`: bus `schedule` stamp, approval, caps); a
  registration names a `flow` step beside today's `runnableFlow` packages.
- Gated review (independent `#md/review`): the `flow` action, any new read or write route, and the
  scheduled step with its approval.

## Daily & Weekly edition — later

Owner: "Daily & Weekly" — [PF-D11](DECISIONS.md#run-flow), after the sections screen. Wishes and concepts:
[flow-wishes](../brainstorm/flow-wishes/README.md).

- An edition page beside the sections screen: one page per day, one per week. Each section button's result
  appears there with ✓ / ✗ when it ran, a one-line stub with its button when it did not.
- Sections: **Issues** (Detect → triage → Resolve) · **People** (ToC + summary per person) · **Shipped**
  (what was added) · **Docs** · **Plans** (Resume, Plan something new) — ❓ [PFQ3](TODO.md#PFQ3), [PFQ4](TODO.md#PFQ4).
- Composed from the files the section buttons write (PFQ5); the edition page itself writes nothing and
  sends only the same `flow` steps.
- Scheduled runs (wave E3) fill the edition; Resolve is never scheduled.

## Verification

- Routes: `test/<module>.test.ts` and `serve()` tests, fail-first for the create route.
- Browser: `safe-smoke` with a fake agent on a sandbox bus (`MDHOUSE_AB_SOCKET_DIRS` empty temp dir),
  explicit ready conditions; light, dark, ≤720px.
- Review: create route and dispatch are gated — independent `#md/review`; CTO does not self-approve.
