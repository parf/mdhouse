# Project Flow — brainstorm

Discussion before TODO ([planning guide](../../../agents/plans.md#start-and-execute)). Work starts on
the owner's "go".

## Goal

- One of our main tasks: good work with plans — creating plans, creating features within plans.
- Methodology: [`agents/plans.md`](../../../agents/plans.md). This flow extends it.

## Vision — 👤parf 📅2026-12-18

- UI: a button opens our flows; the user picks one — here **new feature** or a new plan.
- We ask: name the feature.
- On the button: we create a directory and a file in it.
- The file is not one of the current plan files (not `README.md`) — a meta file, `BRAINSTORM.md`
  (№Q1).
- The file already holds the questions we need to compose the plan later.
- The user writes the answers in our Markdown.
- What the user does in this flow is a brainstorm — the same as this document.
- Question sets are templates: several, ours is the default.
- First templates: [New Feature](new-feature.md) · [New Business Idea Plan](business-idea.md).
- One flow for a new feature and a new plan (№Q3); the directory is `Plans/<feature>/` from the
  start (№Q2).
- Our Ask AI agent composes the plan from the answered file (№Q4).
- Below the question set: a **Continue** button.
- On click: generate a plan + add Grill-Me questions at the bottom.
- Then the user answers some, and asks to grill more or to clean up unanswered questions.

## Existing ground

- Run Flow page and authoring packages in [`agents/flows/`](../../../agents/flows/README.md) —
  `feature`, `next-feature`, `ideas-to-project`; not runnable.
- [№R3g](../../R3/TODO.md#R3g) shared flow runtime · [№R3h](../../R3/TODO.md#R3h) built-in flow
  library.
- Q&A markup and page answers: [`doc/qa.md`](../../../doc/qa.md).
- `POST /api/new-file` creates an empty Markdown file in an existing folder; no folder creation.

## Questions

- ✅ Q1 What is the meta file called?
  `sources/` in the [planning guide](../../../agents/plans.md#files) already means primary sources.
  - ( ) `SOURCE.md`
  - (x) `BRAINSTORM.md`
  - ( ) `BRIEF.md`
  > 💬👾 → Vision: `BRAINSTORM.md`
- ✅ Q2 Where is the feature directory created?
  - ( ) `Plans/brainstorm/<feature>/` — moves to `Plans/<feature>/` when the plan is made
  - (x) `Plans/<feature>/` from the start
  - ( ) inside the chosen plan: `Plans/<plan>/brainstorm/<feature>/`
  > 💬👾 → Vision: `Plans/<feature>/`
- ✅ Q3 New feature and new plan — one flow or two?
  > 💬 one
  >
  > 💬👾 → Vision: one flow
- ✅ Q4 Who composes the plan from the answers, and on what?
  For example an agent through Ask AI on a button, or the user's own agent session.
  > 💬 our Ask Ai Agent
  >
  > 💬👾 → Vision: Ask AI agent
- ❓ Q5 Where does the generated plan go?
  - ( ) `README.md` + `TODO.md` beside `BRAINSTORM.md`, size from the answers
  - ( ) into `BRAINSTORM.md` itself, above the questions
- ❓ Q6 Grill-Me questions at the bottom of which file?
  - ( ) `BRAINSTORM.md`
  - ( ) the generated plan

## Steps — draft, not started

- [x] PF.1 Universal question set for a new feature
  - Draft: [new-feature.md](new-feature.md)
  - Templates: several, ours default; first [New Feature](new-feature.md) and
    [New Business Idea Plan](business-idea.md)
- [x] PF.2 Flows button in the UI: pick a flow, name the feature
- [x] PF.3 Create the directory and the meta file from the question set
  - Depends: №Q1, №Q2
- [x] PF.4 Compose the plan from the answered file
  - Depends: №Q4
- [ ] PF.5 Continue button under the question set: generate the plan, add Grill-Me questions
  - Depends: №Q5, №Q6
- [ ] PF.6 Grill more · clean up unanswered questions
