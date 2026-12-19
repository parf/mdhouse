# Decisions — Buttons

Questions: [proposal](reports/proposal.md#questions) · tasks: [TODO.md](TODO.md).

## Answers

- 📌 BT-D1 The proposal as written — 👤parf 📅2026-12-18: "берём все 🌟 в BTQ1–BTQ8"
  - verdicts: one word everywhere — **Accept** · **Dismiss** · **Done** · **Reply** (BTQ1)
  - the file keeps today's words (`agree | cancel | accept | ignore | done`); only buttons change (BTQ2)
  - item selection follows BT-D14 (replaces BTQ3)
  - green `?` is status only; **Change answer** opens the form with the pick kept (BTQ4)
  - Run Flow keeps its names; **Work report** → **Write work report** (BTQ5)
  - head tabs: **Changes n** · **Flows** · **⋯**; tab **Run Flow** → **Flows** (BTQ6)
  - tree rows: **⋯ File actions** on every row, touch and keyboard (BTQ7)
  - Q&A form on desktop: **Reply · Done · Dismiss · ⋯ More**, shortcuts per BT-D17 (BTQ8)
  - a row without a question: its first label ("A: …" and "F: …" alternatives drop)
- 📌 BT-D2 The Q&A form: three actions — 👤parf 📅2026-12-18, on Fable's form design ([BT.17](../../../doc/qa-ask.md)):
  "this form is overloaded / Waiting on AI is AI-only status - user should not set it in any way / for me most
  important ones - Reply = OK=ANSWER (default action); Dismiss; Elaborate / maybe extra actions: Ticket; Defer(?) <<
  never used them so far"
  - the form: **Reply** (the default; it answers) · **Dismiss** · **Elaborate**; **⋯ More**: Ticket · Defer
  - ⏳ is the AI's status only: no button sets it
  - no separate Done; no Partial
  - replaces BT-D1's form layout (BTQ8: Reply · Done · Dismiss · ⋯ More)
- 📌 BT-D3 The 💡 form, and the note on every action — 👤parf 📅2026-12-18, on Fable's 💡 form ("💬 Reply · ✓ Accept
  with note · ✗ Dismiss with note"): "with note is useless; when note is here it is here / again same Accept (maybe
  with note when entered) = default; Dismiss; Elaborate - all actions support note when entered"
  - the 💡 form: **Accept** (the default) · **Dismiss** · **Elaborate**; no "with note" in any label
  - every action takes the typed note when there is one; none needs it — an empty **Reply** takes an open 💡 as it is; without a 💡 it needs text ([BT-D21](#answers), BTQ19)
- 📌 BT-D4 UX rule: settled is dimmed, unsettled is highlighted by its level — 👤parf 📅2026-12-18: "UX ideology -
  settled items - dimmed / unsettled (one that needed attention) - highlighed according to level"
- 📌 BT-D5 The form's Reply button: 💬 + `Ctrl ↵`, no "Reply" text — 👤parf 📅2026-12-18, on Fable's form: "we can
  omit "Reply" text - and keep icon and [CTRL ..] - its"
- 📌 BT-D6 A 💡 row's Reply opens the text field and keeps Accept · Dismiss — 👤parf 📅2026-12-18, on Fable's 💡 row
  (✓ Accept · ✗ Dismiss · 💬 Reply): "when Reply is clicked - u show textaere but keep buttons; even when accepting or
  declining user can add a reason"
- 📌 BT-D7 Every Q&A form’s send button is one shape: icon + key hint, no text — 👤parf 📅2026-12-18, extends BT-D5: "with
  [💬 Reply Ctrl ↵] button - be consistent - make it alwways like this [icon [CTRL]] instad of many forms"
  - Reply, Comment and Save changes use 💬 `Ctrl ↵`. Accept and Confirm picks use ✓ `Ctrl ↵`, with the action name in the tooltip and accessible label.
- 📌 BT-D8 Cancel is one `Esc` button: the button and its key hint at once — 👤parf 📅2026-12-18, on Fable's
  "Cancel `Esc`": "just [ESC] button and help at the same time"
- 📌 BT-D9 The option comment form: Reply only; "Save comment and select" goes — 👤parf 📅2026-12-18, on "💬 Reply ·
  8 Save comment and select": "reply = default; second option is useless - it is same reply when text entered"
- 📌 BT-D10 The Ask AI panel: one Send button, `Ctrl ↵`; 🎯 go with it by themselves — 👤parf 📅2026-12-18, on
  "[1] Send · [2] Send note · [3] Do 🎯 · [4] Resolve · [5] Review": "IMO we need only one button; when 🎯 present - u
  should add it to task automatically; and use same button with [CTRL enter]"
  - Send note · Do 🎯 · Resolve · Review go
  - with BTQ12's note: always send; the page URL instead of the word "UPDATED"
- 📌 BT-D11 Wide text fields — 👤parf on [Astra 2](../../../doc/qa-ask.md#reply-to-a-question):
  "cant have buttons on right of wide textarea". Keep primary actions together at the left edge so
  the pointer travel from the start of the text stays short as the field grows.
- 📌 BT-D12 [B · Rounded tabs](qa-ask/reports/comparison/reply-rounded.png) — 👤parf "BEST ONE !!" (BTQ20, BTQ16).
  - Attach compact buttons to the question field’s bottom edge. Straight sides, rounded lower corners,
    12 px labels and 3 px gaps. Keep comfortable touch targets on narrow screens.
  - 👤parf "or if u wan to keep it - move it below". Keep the action row below the field.
    Left — 💬 `Ctrl ↵` · red ✕ Dismiss · 🔍 Elaborate · ⋯ More. Keep Esc at the far right, even after wrapping.
  - Q&A and Ask AI — mic inside the bottom-right corner of the textarea. Reserve room for the last line and caret.
  - Keep `Ctrl+Shift+Enter` (Reply and next) in the Reply tooltip on hover or focus. Keep the shortcut.
    Omit the save destination. Signing lives in Settings, including for quotes.
- 📌 BT-D13 [Ask AI](../../../doc/qa-ask.md#ask-ai) — 👤parf "near send button - no extra texts" (BTQ22).
  - Robot icon only for messages from AI or actions it took on its own. Omit it from system status, titles, links and user controls.
  - Start each AI message with the robot on the first line of text. Keep 💡 on suggestions. Omit the separate author row and visible “AI” label.
  - Recipient once at the top. Show only `Ctrl ↵` on Send. Show 🎯 and the count separately, immediately to its right, only when items are selected.
    Ctrl+Enter asks the agent to act on the selected items, or read the page if none are selected.
    Omit the page name and item IDs. Still send the page URL and optional note.
- 📌 BT-D14 Keep double-click on the item to toggle 🎯 — 👤parf "right now we can doubleclick on item anywhere - i use it".
  Keep the row button and Alt+9. Show `just doubleclick` on 🎯 hover or focus. Replaces BTQ3.
- 📌 BT-D15 [Attention scale](../../../doc/qa-ask.md#findings-and-decisions) — 👤parf 📅2026-12-18
  - Left edge, highest attention first — 🔴 critical → 🟠 important → ⚪ minor → ✅ solved → 🔵 information only (safe to ignore).
  - Reserve red for open critical items. Light green marks a verified fix. Accepting a suggestion alone leaves the fix pending.
  - Every item awaiting user action gets a colored left edge. Keep its severity color when specified. Otherwise use amber for an open question, suggestion, task or confirmation.
  - Render ❓ and ⁉️ as amber `?` and `!?`. Keep the Markdown glyphs unchanged.
  - Mark each independent item once. Clear the action edge when answered, checked or handed off. Optional actions alone need no edge.
  - [Glyphs](../../../agents/skills/glyphs.md) — 🟢 means OK. Keep passive callouts, decisions and chat messages free of colored edges.
  - Blue on a message identifies the user. The attention scale applies only to item edges.
- 📌 BT-D16 [Connection states](../../../doc/qa-ask.md#connection-states) — 👤parf 📅2026-12-18
  - Waiting — grey text. Errors — bright red text and alert triangle. Keep the panel free of side rails.

- 📌 BT-D17 [Form shortcuts](../../../doc/qa-ask.md#reply-to-a-question) — 👤parf
  - Alt+1 Dismiss · Alt+2 Elaborate · Alt+3 Ticket · Alt+4 Defer. Keep the numbers stable when a form omits actions.
  - Show digits beside the labels. Ticket and Defer stay under More. Ctrl+Enter remains the default.
  - Implementation must remove conflicting Alt+1 Done/Accept bindings before switching to this layout.
- 📌 BT-D18 [Ticketed findings](../../../doc/qa-ask.md#findings-and-decisions) — show “Ticketed to” with the person or team and link the ticket ID to the tracker. Use “Ticket pending” only while filing.
  - Owner: “External ai should provide u connectivity” · “Even right now u have a claude connection with all required connectors” — mdhouse keeps no tracker setting; the agent files with the tracker tool it has and writes `🎫[ID](url)` with the URL the tool returned; none → `🎫ID`.
- 📌 BT-D19 [Checklist](../../../doc/qa-ask.md#add-a-block) — every item supports comments, checked or unchecked. Reveal Reply on hover and keyboard focus. Keep it visible on touch. Commenting leaves the checkbox unchanged.
- 📌 BT-D20 [Plan dialog](../../../doc/qa-ask.md#plan-dialog) — show only `Ctrl ↵` for Send answers, with the action name in its tooltip and accessible label. Keep robot icons off user controls.
- 📌 BT-D21 Empty Reply — 👤parf 📅2026-12-19: "You should not be able to do empty reply / For an item" · "Unless there is a suggestion" ([archive](resolved/owner-answers-20261219.md))
  - 💬 Reply with an empty field is on only when the item has an open 💡 (a question or an issue): it takes the 💡 as it is
  - otherwise — a question or an issue without 💡, an option, a task — Reply is off until text is typed; its tooltip says what to write; Ctrl+Enter on the empty field does nothing
  - Accept, Dismiss, Elaborate, Ticket and Defer still take an empty note
