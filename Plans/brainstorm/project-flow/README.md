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

### Run Flow page — 👤parf 📅2026-12-18

- "Run Flow" shows a new page with sets of buttons.
- Main ones:
  - **Plan new …** — feature, business, …
  - **Work Review** — most of our existing flows move here
  - **Documentation** — create / update
  - …
- Each button opens additional sections; content that is not useful stays hidden.
- UX advice: ask astra.

### UX advice — #mmx/astra 📅2026-12-18

- Open **Run Flow** with "What do you want to do?" and three buttons — **Plan something new**,
  **Review work**, **Write documentation**. Add **Resume brainstorm** only when there's a draft.
- Expand the selected section in place. Collapse the others, keep the chosen path visible, and let
  **Change** reopen an earlier choice without losing typed answers.
- Under **Review work**, offer **Review commits** and **Review incoming changes** first. Group
  specialist reviews by Engineering, Business, Ideas, Finance and Legal. Show range, preview and
  confirmation only where they apply.
- Under **Write documentation**, offer **Create** and **Update**. Ask for a destination when creating
  and an existing document when updating.
- Under **Plan something new**, let **Feature** or **Business idea** select the default question set.
  Show one name field, **Change template** and a preview of `Plans/<name>/BRAINSTORM.md`. Use
  **Create brainstorm**. If it exists, offer **Open existing brainstorm**.
- Keep the template headings. Show progress such as "5 of 12 answered" and explain that "don't know"
  keeps a question open. Let people continue with gaps.
- Below the last question, use **Generate plan**. Add "Ask AI will draft a plan from your answers and
  add follow-up questions." While it runs, show **Generating plan…** and prevent duplicate clicks.
- After generation, show **View plan** and **Jump to questions** so people can find both wherever
  №Q5 and №Q6 land. Label the next round **Ask more questions** and keep earlier answers visible.
- Replace **Clean up** with **Remove 3 unanswered follow-ups**. Preview the affected questions and
  offer **Undo**. Protect the original template questions, written answers and explicit "don't know"
  entries.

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
- ❓ Q7 Where does a small plan go?
  [New Feature №Q6](new-feature.md#Q6) offers one file `Plans/FeatureName.md`; №Q2 creates
  `Plans/<feature>/` from the start (astra).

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
- [ ] PF.7 Run Flow page: button sets — Plan new …, Work Review, Documentation, …
