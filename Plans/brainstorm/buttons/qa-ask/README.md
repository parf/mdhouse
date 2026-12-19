# Q&A forms and Ask AI buttons — research and designs (BT.17)

Owner 📅2026-12-18: "buttons - create fable/astra research/review for QA forms & Ask AI buttons
reuse existing materials too (we did a lot but its all combined)
come with sample images / designs"

Each of Fable and Astra on their own; then one combined proposal with ❓ for the owner.

## Form design

Keep the form lean. Buttons double as shortcut hints. Show the common shortcut on the button
(💬 `Ctrl ↵`, `Esc`). Put variants such as Reply and next in its hover and focus tooltip.
Keep actions usable by mouse and touch. Omit repeated context and separate shortcut legends.

### Message identity

- You (person icon) — right, blue label, pale blue background.
- AI (rounded robot icon) — left, purple label, pale purple background.
- Mirror the bottom corners. Keep the icon and label on every message, including suggestions. Reuse the robot in the header and Send button.
- Use the same blue primary tab in every form. Dismiss stays red.
- Reserve red edges for open critical findings or critical notices. Use orange for 🟠 and light grey for ⚪.
- Decisions use gold, deferred items slate, information blue and waiting for AI the agent’s purple.
- Accepted, answered and done — light green overrides severity.
- Omit side rails on chat bubbles, Ask AI panels and ordinary forms.

## Scope

- **Q&A forms** — everything on a question, an issue, a 💡 suggestion and its options: the row controls, the reply /
  verdict form (desktop and touch), editing a reply, signing, bulk actions (Accept all), the strip filters, Next open.
- **Ask AI** — every place a person asks an agent: the document's Ask an agent icon and `a`, the Agent Bus panel
  (recipients, [1] Send … [5] Review, 🎯), the phone nav Ask, the plan dialog bar (Send to AI, Ask more questions,
  Generate, Finish), Run Flow's AI buttons and "AI is writing" states, the AI-off notices.

## Material to reuse

- [inventory](../reports/inventory.md) — every control now, `file:line`, who sees it (rows "Q&A", "Agent Bus panel",
  "Plan dialog", "Run Flow")
- [Fable](../reports/fable.md) · [Astra](../reports/astra.md) — the first, all-buttons round
- [proposal](../reports/proposal.md) and [BT-D1](../DECISIONS.md#answers) — what the owner already picked;
  [TODO](../TODO.md) BT.5–BT.8, BT.13, BT.14
- [shots](../reports/shots/) — light, dark, 390px
- [flow-wishes](../../flow-wishes/README.md) and its HTML concepts · [project-flow brainstorm](../../project-flow/README.md)

## Want back

- What is wrong today, with a screenshot of each state.
- The forms and the Ask AI entry points as they should be: HTML mockups and PNG images — light, dark, 390px.
- Keep · rename · remove · merge · add, each with the reason; bold ideas apart.

Reports: `reports/`

## Mockups

- [x] BT.17a Compare two Astra and two Fable layouts for each form.
- [x] BT.17b Revise layouts in one light palette. [Review notes and questions](QUESTIONS.md)
- [x] BT.17c [Rounded tabs](proposal.md) — 53 states across 12 boards, based on the [Q&A playground](../../../../test/fixtures/qa-playground.md). [HTML source](reports/rounded/gallery.html) checked at 390 and 908 px.
- [x] BT.17d [Message identity](#message-identity) — checked author colors and alignment in Ask AI, replies and suggestions at 390 and 908 px.
