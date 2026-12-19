# BT.17 Q&A forms and Ask AI — Fable

Sources: [brief](../README.md) · [inventory](../../reports/inventory.md) · first round [Fable](../../reports/fable.md),
[Astra](../../reports/astra.md) · [proposal](../../reports/proposal.md) + [BT-D1](../../DECISIONS.md#answers) ·
[flow-wishes](../../../flow-wishes/README.md) · `src/` at `4aa3c95`, read only.

- Builds on BT-D1; nothing in it is reopened except two wordings, marked ⁉️ in the table.
- No usage data exists. "Main action", "rare" below are read from placement, not measured.
- Shots: scratch `safe-smoke`, fixtures only. `1280` = headless desktop: `hover: none` matches (🎯 lit, big `#` / `⋯`,
  no tooltips) but `pointer: coarse` does not, so the form is the desktop one. `touch-390` = touch emulation on:
  the real phone layout. The Agent Bus shots have a bus configured and unreachable — no agent ran.

## What is wrong today

### Q&A rows and the form

| # | Finding | Shot | Code |
|---|---|---|---|
| 1 | 🔴 Nothing says where a reply goes. The form has no title, no file name, no "not sent"; the panel next door has the same textarea and sends | [issue form](fable-shots/form-issue-1280-light.png) · [panel](fable-shots/ask-panel-1280-light.png) | `src/ui/QaEditor.tsx:184`, `src/ui/AgentBusPanel.tsx:395` |
| 2 | 🔴 After a save nothing says whether the AI knows. "waiting on agent" shows for ⏳ / triaged issues only; an answered ❓ just turns green | [issue form](fable-shots/form-issue-1280-light.png) (D5) | `src/lib/qa-html.ts:227` |
| 3 | 🟠 The primary button is a glyph: `💬`, pale until text is typed; eight numbered buttons after it, all the same weight | [question form](fable-shots/form-question-1280-light.png) · [dark](fable-shots/form-question-1280-dark.png) | `src/ui/QaEditor.tsx:215`, `:16-33` |
| 4 | 🟠 A 💡 form repeats the row: ✓ accept · ✗ ignore · 💬 reply on the suggestion, then 💬 reply · 1 ✓ accept · 2 ✗ ignore under it | [💡 form, touch](fable-shots/form-suggestion-touch-390-dark.png) | `src/lib/qa-html.ts:91-95`, `src/ui/QaEditor.tsx:35-46` |
| 5 | 🟠 "⏳ agent" and the 💡 tooltip "the agent does it" read as sending; both only write a mark | [issue form](fable-shots/form-issue-1280-light.png) | `src/ui/QaEditor.tsx:20`, `:44` |
| 6 | 🟠 An open question has no visible Reply: the glyph or the row body is the button; on touch the tooltip that says so is off | [question, touch](fable-shots/form-question-touch-390-light.png) | `src/ui/qa-page.ts:153`, `src/styles/app.css:1742` |
| 7 | 🟠 Touch form: `💬` is a 44px square with no word, pale until text is typed; the worded buttons beside it close the item | [touch](fable-shots/form-issue-touch-390-light.png) · [More open](fable-shots/form-issue-touch-more-390-light.png) | `src/styles/app.css:2368-2374` |
| 8 | 🟠 Next open question exists only as Ctrl+Shift+Enter, named in a tooltip | — | `src/ui/QaEditor.tsx:213` |
| 9 | 🟠 A click on a reply edits it; a click on the green `?` unpicks the answer. Neither is announced | — | `src/ui/qa-page.ts:148`, `:133-140` |
| 10 | ⚪ Sign is `☐ 👤`, alone at the far right, the name only in a tooltip | [issue form](fable-shots/form-issue-1280-light.png) | `src/ui/QaEditor.tsx:245` |
| 11 | ⚪ The strip filters by severity; "what waits on me" is not a filter. On the phone it is one "Filter · 9 ▾" | [touch](fable-shots/form-issue-touch-390-light.png) | `src/ui/QaStrip.tsx:89`, `:104` |
| 12 | ⚪ "✓ Accept all 2" writes at once and does not say which items | [issue form](fable-shots/form-issue-1280-light.png) | `src/ui/Doc.tsx:847` |

### Ask AI

| # | Finding | Shot | Code |
|---|---|---|---|
| 13 | 🔴 The feature has four names: icon "Ask an agent", phone "Ask", panel "Agent Bus", notices "Ask AI" | [panel](fable-shots/ask-panel-1280-light.png) · [phone](fable-shots/ask-panel-touch-390-light.png) | `src/ui/Doc.tsx:1246`, `src/ui/nav.ts:9`, `src/ui/AgentBusPanel.tsx:306`, `src/ui/FlowSections.tsx:64` |
| 14 | 🔴 Bus unreachable, nobody chosen: all five send buttons stay enabled and Send is filled | [panel](fable-shots/ask-panel-1280-light.png) · [dark](fable-shots/ask-panel-1280-dark.png) | `src/ui/AgentBusPanel.tsx:409` |
| 15 | 🔴 One cause, three sentences. Bus down: panel "Not connected: the agent bus is unreachable", Run Flow "The Agent Bus is not reachable", dialog bar "No default agent — set one up in Settings" (wrong cause) | [panel](fable-shots/ask-panel-1280-light.png) · [flow](fable-shots/run-flow-bus-down-1280-light.png) · [bar](fable-shots/dialog-bar-bus-down-1280-light.png) | `src/ui/DialogBar.tsx:104-113`, `src/ui/FlowSections.tsx:59-71` |
| 16 | 🟠 Send is green — the colour of ✓ accept and of an answered item. Writing a verdict and sending to the AI look the same | [panel](fable-shots/ask-panel-1280-light.png) | `src/styles/app.css:1990`, `:1282` |
| 17 | 🟠 "[1] Send" does not say what is sent; the panel never lists what the AI gets (answers, 🎯, the note) | [panel](fable-shots/ask-panel-1280-light.png) | `src/ui/AgentBusPanel.tsx:11-17` |
| 18 | 🟠 The doc icon is one of nine unlabelled icons; `a` opens and does not close | [panel](fable-shots/ask-panel-1280-light.png) | `src/ui/Doc.tsx:1243`, `:501` |
| 19 | 🟠 "nobody yet" + "change" / "done": the chips look like buttons and are not; the picker with no bus is an empty band | [picker](fable-shots/ask-panel-picker-1280-light.png) | `src/ui/AgentBusPanel.tsx:311-322` |
| 20 | 🟠 Dialog bar: four equal buttons when on; when off, two grey sentences and no action | [AI off](fable-shots/dialog-bar-ai-off-1280-light.png) · [phone](fable-shots/dialog-bar-touch-390-light.png) | `src/ui/DialogBar.tsx:11-16`, `:145` |
| 21 | 🟠 Run Flow: buttons that start an AI turn and buttons that only make a file look the same; AI off = everything grey, the reason in a tooltip | [AI off](fable-shots/run-flow-ai-off-1280-light.png) | `src/ui/FlowSections.tsx:251`, `:266` |

## The model — write, then send

![model](fable-designs/model-1280-light.png)

- **Write** = into the file. Reply, Accept, Dismiss, Done, a pick, 🎯. On the item. Instant. Nobody is told.
- **Send** = to the AI. One explicit click, in Ask AI. Says what leaves and to whom.
- **The counter is the bridge:** `👾 n ready for the AI` = answered ❓ + accepted 💡 + 🎯, read from the file
  (`stateOf`: `answered`, `triaged`, `target` — `src/lib/qa.ts:218-238`). No new state.
- **Colour:** green / red / blue write. Purple (`--who-agent`, already 👾's colour) sends. Nothing else is purple.
- **A mark is not a message:** ⏳ and 🎯 are written states and their labels say so.
- **A button that writes never sends.** No "save and send" by default.
- **One name:** Ask AI. "Agent Bus" = the connection, in Settings.
- **One sentence per cause** when it cannot send, the same everywhere, ending with what still works.

Limit: the file does not record "sent". Page level, "sent 14:31" comes from the panel's log in this browser
(`mdhouse.ab.<path>`, `src/ui/AgentBusPanel.tsx:42`); item level, ⏳ appears when the agent writes it.

## Keep · rename · remove · merge · add

BT.n = already in [TODO](../../TODO.md); listed where this round adds to it.

### Q&A

| Control | Verdict | New label / where | Why |
|---|---|---|---|
| Form, no header | add | `💬 Reply to D3` … `writes into issues.md · nothing is sent`; edit: `✎ Editing your reply on D5`; option: `your pick stays 7790` | finding 1 |
| Form save `💬` | rename (BT.5) | **💬 Reply**, filled, first; **Save changes** when editing; **💬 Comment** on an option | finding 3 |
| ✅ / 🚫 in the form | keep (BT.6) | **✅ Done** · **🚫 Dismiss**, the digit as a key hint | BTQ8 |
| ⋯ More | keep (BT.6) | opens in place as a second row, desktop and touch; not a popover | one behaviour, no overlap, 44px |
| "⏳ To agent" (BT.5) | ⁉️ rename | **⏳ Waiting on the AI** + "a mark — sends nothing" | finding 5; "To agent" reads as sending |
| 💡 tooltip "the agent does it" | rename | "Accept — written to the file; the AI does it on the next run" | finding 5 |
| 💡 form buttons | merge | while the 💡 form is open the row's three buttons hide; the form has **💬 Reply · ✓ Accept with note · ✗ Dismiss with note** | finding 4 |
| "pick it" | rename (BT.5) | **Comment and pick this** | — |
| Reply and next | add (BT.8) | **Reply and next ❓** button in the form foot; **Next ❓ (n)** in the saved row | finding 8 |
| Saved row | add | `✓ Saved to issues.md · the AI has not seen it` + Next ❓ (n) + 👾 Send n to the AI; goes on the next action | finding 2 |
| Row 💬 Reply | add (BT.7) | on every open item, row end; on touch under the title, right | finding 6 |
| Reply click = edit | rename (BT.7) | **✎ Edit** on your own reply; verdict records read-only | finding 9 |
| Green `?` | keep (BT.7) | green ✓ + `answered` + **Change answer** | BTQ4 |
| "waiting on agent" / "ticket pending" | rename (BT.7) | plain purple text `⏳ waiting on the AI` · `🎫 ticket pending`; 🎯 on: `selected for the AI` | whose turn, by colour |
| Row 🎯 | keep (BT.7) | 0.4, lit when on | — |
| Form 🎯, double-click | remove (BT.6, BT.7) | — | BTQ3 |
| Sign `☐ 👤` | rename (BT.7) | **☑ Sign as 👤name**, form foot, left | finding 10 |
| ESC / Cancel | rename (BT.5) | **Cancel**, right, quiet; asks with text in the field | — |
| Strip | add (BT.7, BT.8) | first: **❓ n waiting on you** + **Next ❓ ↓**; right end: **👾 n ready for the AI · Ask AI** | findings 2, 11 |
| ✓ Accept all n | keep + add | first click → **✓ Accept n suggestions** + the ids + what the filter hides; second click writes | finding 12 |
| any-of "✓ done" | rename (BT.5) | **✓ Confirm picks** | — |

### Ask AI

| Control | Verdict | New label / where | Why |
|---|---|---|---|
| "Ask an agent" icon | rename (BT.11) | **👾 Ask AI** with the word + the count; states: `AI is writing …` · `AI replied` · `Ask AI is off` | findings 13, 18 |
| `a` | keep (BT.13) | toggles | finding 18 |
| Phone nav "Ask" | rename (BT.13) | **Ask AI** + count badge | finding 13 |
| Panel title "Agent Bus" | rename | **Ask AI** · the file name | finding 13 |
| Recipient chips + change / done | merge (BT.13) | each chip opens the picker; `+ add` | finding 19 |
| "Connection" | remove | from the panel; stays in Settings | not a step of asking |
| What the AI gets | add | list over the note: the page, n answers, n accepted 💡, n 🎯 — with the ids | finding 17 |
| "[1] Send" (BT.13: Send page) | ⁉️ rename | **Send n to the AI** when n > 0; **Send page** at 0 and nothing sent yet; off with "Nothing new to send" after a send | says what leaves; BT.13's word stays for the plain case |
| "[2] Send note" | rename (BT.13) | **Send note only**, last | — |
| "[3] Do 🎯" · "[4] Resolve" · "[5] Review" | rename (BT.13) | **Do n selected 🎯** · **Resolve questions (n)** · **Review page**; off at 0; Alt+2…5 as key hints | — |
| Send colour | rename | purple; green stays for ✓ Accept | finding 16 |
| Send while it cannot | remove | every send button off; one notice in the log with Retry · Copy link to this page | finding 14 |
| Note placeholder | rename | "Add a note (optional)" | — |
| Dialog bar steps | keep (BT.14) | one filled purple button by state: **Send n answers** → **Generate plan** → **Finish brainstorm**; the rest plain, rare ones in ⋯ | finding 20 |
| "Waiting for you" | remove | the count and progress say it; `n not sent` beside it | — |
| "AI is writing…" | keep + add | the bar turns purple: "keep answering — your text is not overwritten"; Run Flow: "opens here when it is ready" | says what to do meanwhile |
| Run Flow AI buttons | add | 👾 + purple outline on every button that starts an AI turn; the ready one filled; file-only buttons neutral | finding 21 |
| AI-off notices | merge | one sentence per cause, one component for panel · bar · Run Flow · toolbar | finding 15 |

Notices:

| Cause | Sentence | Action |
|---|---|---|
| started without a bus | ⛔ Ask AI is off. Start mdhouse with `--agent-bus`. | Settings |
| bus not reachable | ⛔ Ask AI cannot reach the agent bus. | Retry |
| no agent chosen | ⛔ No agent to ask. | Choose an agent |
| agent not running | ⛔ `<name>` is not running. | Choose another |
| Team access | ⛔ Ask AI is off for Team access. | — |

Each ends with what still works: "Your answers are saved in the file." · Copy link to this page.

## Designs

HTML: [rows and form](fable-qa-form.html) · [Ask AI](fable-ask-ai.html) · [model](fable-model.html) — static,
self-contained; `?theme=dark` / `?theme=light`; ≤760px is the phone layout.

### Q&A rows and the form

[dark](fable-designs/qa-form-1280-dark.png) · [390](fable-designs/qa-form-390-light.png)

![rows and form](fable-designs/qa-form-1280-light.png)

### Ask AI

[light](fable-designs/ask-ai-1280-light.png) · [390](fable-designs/ask-ai-390-light.png)

![Ask AI](fable-designs/ask-ai-1280-dark.png)

### Model

[dark](fable-designs/model-1280-dark.png) · [390](fable-designs/model-390-light.png)

### Today

Q&A: [issue form](fable-shots/form-issue-1280-light.png) · [question form](fable-shots/form-question-1280-light.png) ·
[dark](fable-shots/form-question-1280-dark.png) · [touch](fable-shots/form-issue-touch-390-light.png) ·
[touch, More](fable-shots/form-issue-touch-more-390-light.png) · [touch, question](fable-shots/form-question-touch-390-light.png) ·
[touch, 💡 form, dark](fable-shots/form-suggestion-touch-390-dark.png)

Ask AI: [panel](fable-shots/ask-panel-1280-light.png) · [picker](fable-shots/ask-panel-picker-1280-light.png) ·
[dark](fable-shots/ask-panel-1280-dark.png) · [touch](fable-shots/ask-panel-touch-390-light.png) ·
dialog bar [AI off](fable-shots/dialog-bar-ai-off-1280-light.png) · [bus down](fable-shots/dialog-bar-bus-down-1280-light.png) ·
[touch](fable-shots/dialog-bar-touch-390-light.png) · Run Flow [AI off](fable-shots/run-flow-ai-off-1280-light.png) ·
[bus down](fable-shots/run-flow-bus-down-1280-light.png)

![issue form today](fable-shots/form-issue-1280-light.png)

![panel today](fable-shots/ask-panel-1280-light.png)

## Bold ideas

- **The AI answers in the thread.** After Send, each sent item shows `👾 is writing …` under it and the reply
  lands there; the panel becomes the log, not the place to read. The owner's "alive page" wish.
- **Ask about this.** Select text or open an item → `👾 Ask AI about this`: the note is pre-filled with the item id
  or the quote. The panel stops being page-wide only.
- **Send on leave.** With n ready and nothing sent, leaving the page offers once: "4 answers are not sent — Send ·
  Later". Off by a setting.
- **Triage keys.** `j` / `k` over open items, `y` accept, `n` dismiss, `r` reply, `t` 🎯, `s` send. The saved row
  already carries Next ❓.
- **One inbox.** `❓ n waiting on you` and `👾 n ready for the AI` for the whole project in the sidebar foot; a
  click goes to the first page.
- **Auto-send per page.** A switch in the panel: "send each answer as I save it" — for a live dialog with one
  agent. Breaks "a button that writes never sends", so opt-in and shown as a purple line in the form header.

## Risks

- 🟠 "the AI has not seen it" is known only to this browser's log; a second browser or a CLI send is not seen.
  Wording could be "not sent from here".
- ⚪ Purple, computed contrast: filled 8.7:1 light, 9.0:1 dark; outline text on `--bg-panel` 7.9:1 light, 8.1:1 dark.
  Not checked on a real screen.
- 🟠 Alt+1…9 stay bound while ⋯ More is closed (BT.6 gate) — the second row must exist in the page when closed.
- ⚪ The count needs the page's items; on a page without items the badge is absent and Send page is the default.
- ⚪ Browser checks find `.ab-bar button.default`, `.qa-edit .more`, labels (`scripts/touch-walk.ts:204-218`).

## Open choices

- ❓ BTA1 The colour of "goes to the AI"?
  - ( ) purple, 👾's own colour; green stays for Accept 🌟
  - ( ) the blue accent
  - ( ) keep green
- ❓ BTA2 Form action 4, "⏳ To agent" in BT.5?
  - ( ) **⏳ Waiting on the AI** — a state, with "sends nothing" 🌟
  - ( ) keep **⏳ To agent**
- ❓ BTA3 The panel's main button?
  - ( ) by state: **Send n to the AI** / **Send page** / off "Nothing new to send" 🌟
  - ( ) always **Send page** (BT.13 as written)
- ❓ BTA4 ⋯ More in the form?
  - ( ) a second row in place, same on desktop and touch 🌟
  - ( ) a popover menu on desktop, a row on touch
- ❓ BTA5 The saved row ("✓ Saved to … · the AI has not seen it · Next ❓ · Send")?
  - ( ) after every save, until the next action 🌟
  - ( ) only when it was the last open ❓ on the page
  - ( ) none; the strip counter is enough
- ❓ BTA6 Sign?
  - ( ) on by default, **☑ Sign as 👤name**, remembered per browser 🌟
  - ( ) off by default, as today
- ❓ BTA7 ✓ Accept all?
  - ( ) two steps: names the items, then writes 🌟
  - ( ) one click, as today
- ❓ BTA8 "Connection" in the panel?
  - ( ) Settings only; the panel shows it inside the cannot-reach notice 🌟
  - ( ) keep it in the panel
- ❓ BTA9 Ask AI when it is off?
  - ( ) the button stays, grey, and says why on click 🌟
  - ( ) hidden, as today
