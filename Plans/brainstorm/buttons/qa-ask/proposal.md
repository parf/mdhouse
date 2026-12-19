# BT.17 Proposal — Q&A forms and Ask AI

## Old form → new layouts

Click to enlarge. Each comparison uses one light palette and the same desktop width.
Replies and verdicts save to the file. Only Ask AI sends a message.
On wide forms, [keep actions near the start of the text](../DECISIONS.md#answers).

### Reply to a question

**A · Angled tabs** — joined edges and a mirrored Esc tab.

![Compact angled buttons attached to the reply field](reports/comparison/reply-angled.png)

**B · Rounded tabs** — straight sides with rounded lower corners.

![Compact rounded buttons attached to the reply field](reports/comparison/reply-rounded.png)

**Revised Fable 2** — mic inside the bottom-right corner. Reply below on the left, Esc at the far right. Double-click the item to toggle 🎯.

![Reply below the focused field, shortcut tooltip and just doubleclick on the target](reports/comparison/reply.png)

**Alternative — bottom tabs** · 12 px labels

![Five adjoining action buttons along the bottom of the reply field](reports/comparison/reply-tabs.png)

![Original question and four reply layouts](reports/comparison/question.png)

[Reply decision](#BTQ20) · [Original screenshot](reports/fable-shots/form-question-1280-light.png)

### Comment on a suggestion

![Original suggestion and four layouts with one set of buttons](reports/comparison/suggestion.png)

[Choose the suggestion layout](#BTQ21) · [Original screenshot](reports/comparison/suggestion-original-1280-light.png)

### Ask AI

![Original five actions and four layouts with one Send button](reports/comparison/ask.png)

[Selection count decision](#BTQ22) · [Original screenshot](reports/fable-shots/ask-panel-1280-light.png)

## First round

[Fable’s original Q&A board](reports/fable-designs/qa-form-1280-light.png) · [Ask AI](reports/fable-designs/ask-ai-1280-dark.png) ·
[Astra’s original verdict](reports/astra-designs/issue-light-1200.png) · [Ask AI](reports/astra-designs/ask-dark-390.png)

Sources: [Fable](reports/fable.md) (21 findings, shots of today, 3 mockups) ·
[Astra](reports/astra-qa-ask.html) (12 interactive scenes + review; images in [astra-designs](reports/astra-designs/)) ·
round 1 [proposal](../reports/proposal.md), [BT-D1](../DECISIONS.md#answers). F = Fable, A = Astra.

More: F [model](reports/fable-designs/model-1280-light.png) · [today's shots](reports/fable-shots/) · A [plan dialog](reports/astra-designs/plan-light-1200.png) ·
[Flows](reports/astra-designs/flows-light-1200.png) · [AI is writing](reports/astra-designs/busy-light-1200.png) ·
[AI off](reports/astra-designs/off-light-1200.png) · [Accept all](reports/astra-designs/batch-light-1200.png).

## Defects found — fix without a question

- 🟠 Bus down → the dialog bar says "No default agent — set one up in Settings": the wrong cause —
  `src/ui/DialogBar.tsx:104-113` vs `src/ui/FlowSections.tsx:59-71` (F) — 🎫 #md/w1
- ⚪ Bus unreachable, nobody chosen: all five panel send buttons stay enabled, Send filled; a click is refused with
  an error, nothing goes out — `src/ui/AgentBusPanel.tsx:409` (F; rated by #md/cto) — 🎫 #md/w1

## Form and panel behavior

| Control | Change | Task |
|---|---|---|
| Q&A form | Compact field. Signing in Settings. Red ✕ Dismiss · Elaborate · More · Esc below. | BT.6a |
| Form save `💬` | 💬 `Ctrl ↵` below at left, Esc at far right. Mic inside at bottom right. Reply tooltip includes `Ctrl+Shift+Enter` for Reply and next. | BT.6a |
| 💡 form | Keep Accept and Dismiss visible when Reply opens the field. Each action includes the optional note. | BT.6 |
| Row | a visible **Reply** on every open item; **✎ Edit reply** on your own reply | BT.7 |
| Strip | **❓ n waiting on you** first · **Next ❓ (n)**, also after each save | BT.7, BT.8 |
| One name | **Ask AI** everywhere: doc icon with the word, phone nav, panel title; "Agent Bus" = the connection, in Settings | BT.11, BT.13 |
| Panel actions | One Send button (`Ctrl ↵`) sends the page URL, optional note and any 🎯 items, even on a return visit. | BT.13 |
| Recipients | Show the recipient once at the top. Open the picker from there. Disable offline agents. | BT.13 |
| Selection | Only 🎯 and the count beside Send. Hide at zero. Omit the page name and item IDs. | BT.13 |
| Dialog bar | one filled button — the next step; the rest plain | BT.14 |
| AI is writing | says who and what, and what to do meanwhile ("keep answering — your text is safe") | BT.14 |
| AI off / cannot send | one sentence per cause, the same in panel · bar · Run Flow · toolbar; ends with what still works + **Copy link** | BT.14 |
| Run Flow | buttons that start an AI turn look different from buttons that only make a file | BT.14 |

## Questions

- ❓ BTQ9 The colour of "goes to the AI"?
  - ( ) purple — 👾's own colour (`--who-agent`); green stays for Accept and the file — F+A 🌟
  - ( ) keep green
- ❓ BTQ10 After a save, say that nothing was sent?
  - ( ) a saved line under the item: `Saved to issues.md · not sent to the AI` + Next ❓ + Send — until the next action — F+A 🌟
  - ( ) the form header only
- ✅ BTQ11 "⏳ To agent" (BT.5) — it only writes a mark?
  - ( ) **⏳ Waiting on the AI** — a state; "sends nothing" in its tooltip — F 🌟
  - ( ) keep **⏳ To agent**, under More with "Recorded in this file" — A
  > 💬👾 → [BT-D2](../DECISIONS.md#answers): 👤parf "Waiting on AI is AI-only status - user should not set it in any way" — no button
- ✅ BTQ19 **Reply = OK = answer**: Reply with an empty field — does it answer the item as is (✓ the 💡, close the ❓)?
  - ( ) yes: empty Reply = OK — accepts the 💡 / closes the question as answered; with text it answers with the text 🌟
  - ( ) no: Reply needs text; ✓ on the 💡 stays the way to accept
  > 💬👾 → [BT-D3](../DECISIONS.md#answers): 👤parf "all actions support note when entered" — the note is optional on every action; on a 💡 the default is **Accept**
- ✅ BTQ12 The Ask AI panel's main button?
  - ( ) by state: **Send n to the AI** (answers + accepted 💡 + 🎯) · **Send page** at 0 · off "Nothing new to send" — F 🌟
  - ( ) always **Send page**, with the hint "Ctrl+Enter sends the page and note" — A
  > 💬👾 → [BT-D10](../DECISIONS.md#answers): 👤parf "IMO we need only one button; when 🎯 present - u should add it to task automatically; and use same button with [CTRL enter]"
- ❓ BTQ13 ✓ Accept all n?
  - ( ) one click when every item is visible; names the ids first when the filter hides some — A 🌟
  - ( ) always two steps: names the items, then writes — F
- ❓ BTQ14 After accepting a fix on an issues page?
  - ( ) **Resolve n issues** on that page, when it is the file the run takes — A 🌟
  - ( ) a link to Flows
- ❓ BTQ15 ⋯ More in the form (now Ticket · Defer only, [BT-D2](../DECISIONS.md#answers))?
  - ( ) opens a second row in place, desktop and touch — F 🌟
  - ( ) a popover on desktop, a row on touch
- ✅ BTQ16 Sign?
  - ( ) on by default — **☑ Sign as 👤name**, remembered per browser — F, A shows it on 🌟
  - ( ) off by default, as today
  > 💬👾 → [BT-D12](../DECISIONS.md#answers) — 👤parf "Sign as - we better remove this - we have it in config"
- ❓ BTQ17 Ask AI when it cannot send?
  - ( ) the button stays, grey, and says why on click — F+A 🌟
  - ( ) hidden, as today
- ❓ BTQ18 "Connection" in the panel?
  - ( ) Settings only; the panel shows it inside the cannot-reach notice — F 🌟
  - ( ) keep it in the panel

## Bold ideas — later

- F: the AI answers in the thread under each sent item · **Ask AI about this** on a selection or an item ·
  "4 answers not sent" on leaving · triage keys `j` / `k` / `y` / `n` · one project inbox (❓ waiting on you,
  👾 ready for the AI) · opt-in auto-send per page.
- A: two receipts — "Saved · no request" by the item, "Sent to Atlas" in the activity · "2 answers changed since the
  AI read this page" · tap the selection count to light every 🎯 row, even filtered ones.

## Risks

- 🟠 "not sent" is known only from this browser's panel log (`mdhouse.ab.<path>`); another browser or a CLI send is
  not seen — wording "not sent from here" (F).
- 🟠 Alt+1…9 stay bound while More is closed (BT.6 gate).
- ⚪ Purple contrast computed 7.9–9.0:1, not checked on a real screen (F).

## Layout choices — 📅2026-12-18

- ✅ BTQ20 Which layout should the [question form](#reply-to-a-question) use?
  - ( ) Astra 1 — separate footer below the answer
  - ( ) Astra 2 — compact row inside the field
  - ( ) Fable 1 — keep the main actions in one row below the answer
  - ( ) Fable 2 — put Reply inside the field and the other actions below
  > 💬👾 → [BT-D12](../DECISIONS.md#answers) — 👤parf "or if u wan to keep it - move it below". Keep Reply and Esc below the field.
- ❓ BTQ21 Where should the [suggestion controls](#comment-on-a-suggestion) sit when the comment field opens?
  - ( ) Astra 1 — separate footer below the comment
  - ( ) Astra 2 — compact row inside the field
  - ( ) Fable 1 — below the comment ⭐
  - ( ) Fable 2 — keep the buttons in place and open the field below 🌟
- ✅ BTQ22 How should [Ask AI](#ask-ai) show what goes to the agent?
  > 💬👾 → [BT-D13](../DECISIONS.md#answers) — 👤parf "near send button - no extra texts". Show `🎯 2` beside Send for two marked items. Hide the count at zero.
