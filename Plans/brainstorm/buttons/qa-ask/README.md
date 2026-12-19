# Q&A forms and Ask AI buttons — research and designs (BT.17)

Owner 📅2026-12-18: "buttons - create fable/astra research/review for QA forms & Ask AI buttons
reuse existing materials too (we did a lot but its all combined)
come with sample images / designs"

Approved 2026-12-18 · [Ask AI and in-page forms](../../../../doc/qa-ask.md).

## Form design

Keep the form lean. Buttons double as shortcut hints. Show the common shortcut on the button
(💬 `Ctrl ↵`, `Esc`). Put variants such as Reply and next in its hover and focus tooltip.
Keep actions usable by mouse and touch. Omit repeated context and separate shortcut legends.

### Message identity

- Your messages — right, pale blue background. Show the time and blue person icon. Keep “You” as the accessible name only.
- AI messages — left, pale purple background. Put the purple robot inline before the text, followed by 💡 for suggestions. Keep “AI” as the accessible name only.
- Mirror the bottom corners. Show the robot only for AI messages and actions the agent took on its own. Show only `Ctrl ↵` on Send.
- Use the same blue primary tab in every form. Dismiss stays red.

### Item edges

- [BT-D15](../DECISIONS.md#answers) — red (critical) → orange (important) → light grey (minor) → light green (solved) → blue (information only, safe to ignore).
- Use small labels for decisions, deferred items and waiting for AI. Waiting is grey. Errors use a bright red alert triangle and text. Only a completed fix gets the green edge.
- Every item awaiting user action gets a colored left edge. Use its severity color or amber by default.
- Use amber for `?` and `!?`. Keep bright red for critical findings and errors.
- Mark independent tasks separately. Keep optional actions, chat bubbles and Ask AI panels free of edges.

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
- [x] BT.17c [Rounded tabs](../../../../doc/qa-ask.md) — 56 states across 12 boards, based on the [Q&A playground](../../../../test/fixtures/qa-playground.md). [HTML source](reports/rounded/gallery.html) checked at 390 and 908 px.
- [x] BT.17d [Message identity](#message-identity) — checked author colors and alignment in Ask AI, replies and suggestions at 390 and 908 px.
- [x] BT.17e Match item edges to [Glyphs](../../../../agents/skills/glyphs.md). Verified all 12 H2 links in the default table of contents at 390 and 1280 px.
- [x] BT.17f Check [connection states](../../../../doc/qa-ask.md#connection-states) and Ctrl+Enter with and without a selection.
- [x] BT.17g Number secondary actions, show 🌟 and ⭐ on the top two choices and use ✓ Ctrl ↵ for both Accept and Confirm picks. Checked at 390 and 908 px.
- [x] BT.17h Inline robot on AI messages and suggestions. Filed tickets show the assignee and linked ID. FAC-123 is an example.
- [x] BT.17i [Review filter](../../../../doc/qa-ask.md#review-a-page) — show only ❓ and the count. Reveal “3 waiting on you” on hover or keyboard focus.
- [x] BT.17j Show Reply for checked and unchecked tasks and the compact send shortcut in the plan dialog. Verify hover, keyboard, touch and AI icon placement.
- [x] BT.17k Mark each item awaiting input, preserve finding severity and use amber question marks. Checked all 12 boards at 390 and 908 px, including checklist state changes.
