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

- 📌 PF-D13 Run Flow and Automations are separate — 👤parf 📅2026-12-18: "у нас есть run flows. Эти run flows это one-time flows, которые человек запускает тогда, когда он хочет. А вторая часть это automations … уже запускаются автоматически, и там люди только настраивают и потом смотрят результаты. То есть надо эти два пункта разделять, это совсем разные вещи".
  - Run Flow — one-time flows a person starts when they want ([PF-D12](#run-flow))
  - Automations — the same or similar flows run on a schedule; people set them up, then read the results
    (the Automation page, MW.11); the Daily & Weekly edition ([PF-D11](#run-flow)) is where results are read
  - Results are live pages people work with, made by a flow or by an automation — 👤parf: "результат automation …
    это может быть наши динамические страницы, которых, в принципе, вообще весь смысл нашего МД-хауза, что он умеет
    превращать страницы в живые страницы, с которыми люди могут общаться. И они могут формироваться либо в результате
    flows, либо в результате автоматических каких-то наших процедур"
- 📌 PF-D15 **Write documentation** puts new pages in the docs folder — the first of `doc/`, `docs/`; neither →
  `docs/`; each link arrives as a 💡 in the docs index; ✗ removes the page — 👤parf 📅2026-12-18 picked the 🌟 in
  [PFQ12](TODO.md#questions)
- 📌 PF-D14 Defaults — 👤parf 📅2026-12-18 picked every 🌟 in [PFQ3–PFQ11](TODO.md#questions):
  - results: one file per run, one writer each — `Plans/issues/YYYY-MM/YYYY-MM-DD.md`,
    `Plans/reports/work/YYYY-MM/YYYY-MM-DD.md`; docs in place as 💡
    - a day's issues file has two writers, each run under its own `#` heading: **detect** (`# Issues`) and the code
      review's errors (`# Code review errors`, PF.29) — #md/cto 📅2026-12-18
  - agent: the default Ask AI agent ([PF-D8](#dialog))
  - the runner form stays behind **All flows**
  - **Plan the project**: Project template → brainstorm → `Plans/README.md` + `TODO.md` through the dialog
  - Automations: all off until the owner turns each on — suggested Detect weekdays 08:00, work report Friday 17:00
  - daily edition: Issues · People · Shipped · Docs · Plans, an empty section a one-line stub; weekly: People and
    Shipped for the week, open issues carried over, links to the week's dailies
- 📌 PF-D12 Run Flow is one screen of one-click buttons grouped in sections — 👤parf 📅2026-12-18:
  "Я нажимаю на кнопку Flows, Run Flows. У меня появляется экран. На экране у меня множество кнопочек различных, которые сгруппированы в секции".
  - Plans — "создание планов для новых фич, создание плана для всего проекта in general"
  - Issues — "посмотреть и проанализировать изменения, issue finding … найти проблемы, перейти к flow решения этих проблем"
  - Docs — "создание документации, обновление документации"
  - Work report — "что было сделано командой, как конкретными людьми, так и вообще in general … за какой-то
    период. Обычно это недели, либо с прошлого рана"
  - 🚫 the runner form as the first screen: target picker, range, preview — 👤parf "i do not like existing design A LOT"
- 📌 PF-D11 Daily & Weekly edition — 👤parf 📅2026-12-18: "Daily & Weekly"; part of Automations (PF-D13); kept,
  set aside until the sections screen (PF-D12) lands — 👤parf: "Daily Edition … и Weekly Edition, мне понравилось. Это хорошие вещи, просто их надо как бы немножко эссайт. Я вначале хотел увидеть тот флоу, который я хочу для Project Flow".
  Chosen from the [flow-wishes concepts](../brainstorm/flow-wishes/README.md#reports-2026-12-18).
