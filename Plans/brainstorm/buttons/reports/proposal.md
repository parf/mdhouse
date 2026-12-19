# BT.3 Proposal — keep · rename · remove · merge · add

Sources: [inventory](inventory.md) (code at `b26b503`) · [Fable](fable.md) · [Astra](astra.md) · [shots](shots/).
F = Fable, A = Astra, F+A = both. No usage data exists; "used" claims in both reports are inferred from placement.

- ⚠️ The 1280px shots render the touch layout: headless Chrome matches `hover: none` (`src/styles/app.css:1721`). Desktop
  hover states are not in the shots.

## Questions

Owner 📅2026-12-18: "берём все 🌟 в BTQ1–BTQ8" → [BT-D1](../DECISIONS.md#answers).

- ✅ BTQ1 One word per verdict, or a word per kind of item?
  - (x) one word everywhere: **Accept** (✓ on 💡) · **Dismiss** (🚫 / ✗) · **Done** (✅) · **Reply** (💬) — F 🌟
  - ( ) per kind: **Accept answer** / **Accept fix** · **Close without answer** / **Close without fix** · **Mark answered** / **Mark fixed** — A
- ✅ BTQ2 The words written into the file (`💬 👤name agree | cancel | accept | ignore | done`, `src/lib/qa.ts:603`), which
  agents read (`agents/agent-markup.md:229-267`)?
  - (x) rename the buttons only; the file keeps today's words 🌟
  - ( ) change the written words too; keep reading the old ones
- ✅ BTQ3 Double-click = 🎯?
  - (x) remove; the row 🎯 stays, Alt+9 stays — F, A ("after checking existing use") 🌟
  - ( ) keep
  > 💬👾 → [BT-D14](../DECISIONS.md#answers) — 👤parf "right now we can doubleclick on item anywhere - i use it". Keep the gesture.
- ✅ BTQ4 Green `?` on an answered item — a click on a single-choice question clears the pick (`src/ui/qa-page.ts:137`)?
  - (x) no click: status only; **Change answer** opens the form with the pick kept — A 🌟
  - ( ) keep the click; tooltip says what it does ("undo the pick" / "edit the answer") — F
- ✅ BTQ5 Run Flow button names?
  - (x) keep **Detect issues** · **Resolve n issues** · **Write / Update documentation**; **Work report** → **Write work report** — A 🌟
  - ( ) **Find issues** · **Fix n issues** (the skill names; "Resolve" stays for questions) · one docs button that says
    Write or Update by state — F
- ✅ BTQ6 Head tabs on a document page (today folded into **Project ▾**, which names neither Git nor Run Flow)?
  - (x) show **Changes n** and **Flows** as links, the rest behind **⋯**; tab **Run Flow** → **Flows** — F 🌟
  - ( ) keep **Project ▾**, rename only
- ✅ BTQ7 Tree ★ and Mute show only on hover — unreachable on touch (`src/styles/app.css:497`)?
  - (x) a **⋯ File actions** menu on every row, touch and keyboard — A 🌟
  - ( ) keep pointer-only; the document's phone sheet has both — F
- ✅ BTQ8 The Q&A form on desktop — 9 flat buttons today; touch already shows Reply · ✅ · 🚫 · More ▾ (`src/ui/QaEditor.tsx:49`)?
  - (x) the touch layout on desktop too: **Reply · Done · Dismiss · ⋯ More**, Alt+1…9 unchanged — F+A 🌟
  - ( ) keep 9 flat on desktop

## Proposal

Rows marked BTQn follow that question's 🌟 ([BT-D1](../DECISIONS.md#answers)).

### Q&A items and the form

| Control | Verdict | New label / where | Why | From |
|---|---|---|---|---|
| 💡 "✓ agree" / "✓ accept" | rename | ✓ Accept (BTQ1) | one verb for one verdict | F+A |
| 💡 "✗ cancel" / "✗ ignore", form "🚫 drop" / "🚫 reject" | merge | ✗ Dismiss (BTQ1); tooltip: closes the item | "cancel" also leaves the form | F+A |
| "✅ settled" / "✅ done" | rename | ✅ Done (BTQ1) | three labels to close one item | F+A |
| any-of "✓ done" | rename | ✓ Confirm picks · A: Finish choosing | "done" then means one thing | F+A |
| "⚠️ need more" / "⚠️ partial" | rename | ⚠️ Partial in both | "more" is used four ways in one form | F |
| "🔍 more" | rename | 🔍 Explain · A: Ask for details | it writes `elaborate`; not the More menu | F+A |
| "⏳ agent" | rename | ⏳ To agent · A: Mark for agent | a noun is not an action | F+A |
| "🎫 ticket", "⏸️ defer" | keep | behind ⋯ More | rare | F+A |
| "🎯 target" in the form | remove | the row 🎯 and Alt+9 stay | duplicate | F |
| form layout, 9 buttons | merge | Reply · Done · Dismiss · ⋯ More (BTQ8) | touch already ranks them so | F+A |
| form save "💬" | rename | 💬 Reply · A: Save reply / Save changes when editing | glyph-only primary | F+A |
| form "ESC" / "Cancel" | rename | Cancel, Esc as a key hint; a non-empty draft asks first | a key name is not a label | F+A |
| option form "pick it" | rename | Save comment and select; a plain comment never changes the pick | a comment on B must leave A picked | A |
| item glyph / body click | add | a visible 💬 Reply at the row end of every open item | the product's main action has no visible button | F+A |
| reply text click | add | ✎ Edit reply, records read-only | a hidden edit | A |
| green `?` | rename (BTQ4) | status only + Change answer | label ≠ action | F+A |
| row 🎯 | rename | tooltip `just doubleclick` · visible at 0.4 on pointer | opacity 0 hides it | F+A |
| double-click = 🎯 | keep ([BT-D14](../DECISIONS.md#answers)) | `just doubleclick` | Toggle selection on the item | 👤parf |
| "waiting on agent", "ticket pending" | rename | plain tag, not button style | look like buttons, do nothing | F+A |
| strip filters | keep + add | ❓ n waiting on you as the first filter | "what waits for me" is the job | F+A |
| Sign ☐ 👤 | remove from form | Settings ([BT-D12](../DECISIONS.md#answers)) | Configure once | 👤parf |
| "✓ Accept all n" | keep | live count; hidden items named before applying | already the word | F+A |

### Document page

| Control | Verdict | New label / where | Why | From |
|---|---|---|---|---|
| title ★ + toolbar ★ | merge | one ★ on the title | duplicate on one screen | F+A |
| V1 / V2 chips on title and path | merge | one ★ ▾ / Views menu; a plain ★ click still toggles | up to 4 opaque chips | F+A |
| About logo × 4 | merge | one in the sidebar head (top strip when off); `?` stays | two on screen at once | F+A |
| Edit (code icon) | rename | ✎ Edit with the word, first in the toolbar | `</>` reads as source | F+A |
| external ✎ | rename | ↗ Open in editor | two pencils, which one edits | F+A |
| Ask an agent icon | rename | Ask AI with the word | the headline feature is one icon of eight | F+A |
| Compare as patch + Compare marked | merge | one Changes toggle; patch \| marked inside | two icons, one job | F+A |
| Width, Mute | keep | behind ⋯ on desktop | set once | F |
| ↓ / ⇊ add | merge | ＋ Add → after heading · at end | two near-identical arrows | F+A |
| Add editor kinds (7) | merge | ¶ · ❓ · 💡 · ❝ (+ sign box); ⁉️ 💬 behind ⋯; add 🔴🟠⚪ issue | two kinds differ only by a signature | F |
| `#` / 🔗 Copy link (touch only) | merge | `#` copies on every device, says "Copied" | no feedback; touch-only | F+A |
| "★ Remove from favorites" | rename | Unfavorite | same verb as the toggle | F |
| Next open question | add | Next ❓ (n) in the strip and after each save · A: Jump to first open question, Save and next | only Ctrl+Shift+Enter today, in a tooltip | F+A |

### Top bar, sidebar, search

| Control | Verdict | New label / where | Why | From |
|---|---|---|---|---|
| GIT tab + Recent tab | merge | Recent; "GIT" a group mark | both open `?git` | F+A |
| Project ▾ | rename (BTQ6) | Changes n · Flows · ⋯ | hides Git and the AI hub | F |
| head tab "Files" | rename | Tracked | fourth "Files" in the app | F |
| "My" / "Favs" | rename | Mine · Favorites | three spellings | F+A |
| compact Search | merge | opens the sidebar and focuses the field | label ≠ action | F+A |
| Favorites folder row | keep | opens the folder page | label ≠ action | F+A |
| MD / ALL | rename | .md \| All switch · A: Markdown only · All files | a toggle hides whether it is state or target | F+A |
| "Files \| RAG Search" | rename | Files \| Index · A: Search index | RAG is jargon | F+A |
| tree ★ / Mute on hover | add (BTQ7) | ⋯ File actions | unreachable on touch | A |
| "✦ Create new Project…" | remove | — until the page exists | leads to "Not available yet" | F+A |
| "＋ Add new Project…" | rename | Add project… · A: Add existing folder | Settings says Add project | F+A |
| "Log out" / "Sign out" | rename | Sign out in both | pairs with Sign in | F |
| buttons that navigate (folder count, subfolder, project name, gear) | rename | real `<a href>` | no new tab, no middle click | F |
| gear Close | keep | returns to the previous page, not `/` | it goes to `/` | F |

### Agent Bus panel, plan dialog, Run Flow

| Control | Verdict | New label / where | Why | From |
|---|---|---|---|---|
| "[1] Send" / "[2] Send note" | rename | Send page · Send note only | does not say what differs | F+A |
| "[3] Do 🎯" | rename | Do selected (n), off at 0 | one word for 🎯; a count | F+A |
| "[4] Resolve" | rename | Resolve questions (n) · A: Apply answers | Run Flow's Resolve fixes issues | F+A |
| "[5] Review" | rename | Review page | — | F+A |
| recipient chips + change / done | merge | the chips open the picker | look like buttons | F+A |
| `a` key | keep | toggles the panel | opens but does not close | F |
| phone nav "Ask" | rename | Ask AI | one name | F+A |
| dialog bar steps | keep | the next step is the one filled button | four equal buttons | F+A |
| "Send to AI" | rename | Send answers | says what is sent | F+A |
| "Create brainstorm" | keep · F: rename | A: keep · F: Start brainstorm | — | F/A |
| Run Flow buttons | keep (BTQ5) | Detect issues · Resolve n issues · Write / Update documentation | already verbs | A |
| "Work report" | rename | Write work report · A: Generate work report | every other step is a verb | F+A |
| All flows → Preview → Confirm run | rename | Custom run → Preview → Run | the preview is the confirmation | F+A |
| target radio "Directory" | rename | Folder | its own hint says folder | F |
| FlowBar "✅ Complete" | rename | ✅ Done | one word for ✅ | F |

### Git and Settings

| Control | Verdict | New label / where | Why | From |
|---|---|---|---|---|
| "Commit (n)" = `commit -a` | merge | Commit n files… → the Changes tab; tick all there | commits unseen files | F+A |
| "Push" / "Push n commits" | rename | Push n; off with "Nothing to push" | one label | F+A |
| Pull / Push with no remote | rename | off, with the reason and the fix | enabled under a `fatal: 'origin'` error | F+A |
| ↻ | rename | ↻ Check origin | glyph-only | F+A |
| "Reset file" | rename | Discard changes to <file> | the editor's word | F+A |
| `DocCommit` | remove | — | dead code | F |
| phone sheet "Git view" | remove | — | phone nav Changes covers it | F |
| "[RW]" / "[RO]" | rename | Allow editing switch | a state as a button | F+A |
| "[unsaved]" | rename | Save project · A: Keep on next start | a state as a button | F+A |
| scheduled runs Approve / Revoke | rename | Approve this version · Revoke approval | name the version approved | A |
| About shortcut table | add | Alt+1…9, Ctrl+S, Ctrl+Shift+Space | hidden today | F+A |

## Bold ideas — for BT.4, not this round

- F: one action row per open item `[✓] [✗] [💬] [⋯]` · triage mode `j` / `k` · one state-aware Ask AI button · `>` command palette in Ctrl+K.
- A: the first screen as the first decision ("2 items · 1 high → Jump to A1") · "Replying to A2 › option B" above the field ·
  the result in the same row ("Accepted · waiting for a run") · inspect a batch before applying.

## Risks

- 🟠 Renamed buttons reach docs: `doc/qa.md`, `agents/agent-markup.md`, `agents/skills/glyphs.md`, README in one commit; the file keeps today's words (BTQ2).
- 🟠 Alt+1…9 stay bound even for actions folded behind ⋯ or removed from view.
- 🟠 Touch: anything behind ⋯ needs 44px targets and no tooltip dependence.
- ⚪ Removing `Commit (n)` takes a one-click `commit -a` from anyone who relies on it.
- ⚪ Browser checks find controls by label: `scripts/`, `Plans/*/scripts/` change with the labels.
