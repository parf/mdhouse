# Decisions — Project Flow

History: [brainstorm](../brainstorm/project-flow/README.md#questions).

## Files

- 📌 PF-D1 Brainstorm file `BRAINSTORM.md` in `Plans/<Name>/`, created at once; always a folder.
- 📌 PF-D2 Plan in `README.md` (+ `TODO.md` when larger) beside `BRAINSTORM.md`; small = tasks inline.
- 📌 PF-D3 Grill-Me rounds appended to `BRAINSTORM.md` as `## Round N`, linked both ways.
- 📌 PF-D4 Question sets are templates: several, ours default.

## Dialog

- 📌 PF-D5 One flow for a new feature and a new plan; our Ask AI agent composes the plan.
- 📌 PF-D6 The AI acts only on a button — not always needed: e.g. fill the plan and give a link.
  "…" on the page until the AI is ready; the page refreshes itself.
  - 🚫 each user action goes to the AI at once — replaced by 👤parf 📅2026-12-18
- 📌 PF-D7 All UX proposal points accepted (👤parf 📅2026-12-18).
- 📌 PF-D8 The dialog is its own mechanism beside the flow runner (FLOW-W1): the default Ask AI
  agent, no per-edit preview. More agents later need syncing and slow the dialog.
- 📌 PF-D9 Grill-Me rounds repeat until the user or the AI ends the session.
- 📌 PF-D10 No default agent → ask the user to set one up.

## Run Flow

- 📌 PF-D12 Run Flow is one screen of one-click buttons grouped in sections — 👤parf 📅2026-12-18:
  "Я нажимаю на кнопку Flows, Run Flows. У меня появляется экран. На экране у меня множество кнопочек различных, которые сгруппированы в секции".
  - Plans — "создание планов для новых фич, создание плана для всего проекта in general"
  - Issues — "посмотреть и проанализировать изменения, issue finding … найти проблемы, перейти к flow решения этих проблем"
  - Docs — "создание документации, обновление документации"
  - Work report — "что было сделано командой, как конкретными людьми, так и вообще in general … за какой-то
    период. Обычно это недели, либо с прошлого рана"
  - 🚫 the runner form as the first screen: target picker, range, preview — 👤parf "i do not like existing design A LOT"
- 📌 PF-D11 Daily & Weekly edition — 👤parf 📅2026-12-18: "Daily & Weekly"; kept, set aside until the sections
  screen (PF-D12) lands — 👤parf: "Daily Edition … и Weekly Edition, мне понравилось. Это хорошие вещи, просто их надо как бы немножко эссайт. Я вначале хотел увидеть тот флоу, который я хочу для Project Flow".
  Chosen from the [flow-wishes concepts](../brainstorm/flow-wishes/README.md#reports-2026-12-18).
