# BT.2 Fable — what buttons we should have

Source: [inventory](inventory.md) at `b26b503`, [shots](shots/), `doc/qa.md`, `agents/skills/glyphs.md`, `src/` read only.

- No usage data exists (no telemetry). "Used" below is inferred from placement, defaults and shortcuts; guesses are marked **guess**.
- The 1280px shots are in touch mode (headless Chrome matches `hover: none`, `src/styles/app.css:1721`): the big `#`, `⋯`, 💬 and lit 🎯 are the touch layout, not what a mouse user sees. Desktop hover states are not in the shots.
- `flow-light-0.png` shows Plans and the catalog runner only; the Issues / Docs / Work report sections of `src/ui/FlowSections.tsx:87-105` are not in the shot. Not verified why.

## Jobs

| # | Job | Controls that serve it now | Inventory area |
|---|---|---|---|
| J1 | Read a document | tree file row, TOC, in-body links, `#`, Width, Context fold | Sidebar, Document |
| J2 | Find a file or a line | `/` · Ctrl+K, search field, names / contents / recent / mine chips, Files \| RAG Search, tabs Files · Recent · My · Favs, folder page filters, MD / ALL | Sidebar, Search |
| J3 | See what changed | Recent / Mine (sidebar tab and head tab), status chip "modified · Changes", History rows, Compare as patch / marked, git views | Sidebar, Document, Git |
| J4 | Answer a question | item glyph or body click → form, 💬 save, radio / checkbox, ✓ done, 💡 ✓ agree · ✗ cancel · 💬 reply, Ctrl+Shift+Enter (next open) | Q&A |
| J5 | Triage issues | 💡 ✓ accept · ✗ ignore, form stages 1–6, 🎯, strip chips, ✓ Accept all n | Q&A |
| J6 | Write and edit | Edit (`e`), ✎ external (`x`), section ↓ ⇊ ✎, Add editor kinds, New file, task checkbox, editor Save / Preview / Discard | Document |
| J7 | Ask AI about a page | Ask an agent (`a`), panel [1]–[5], phone nav Ask | Agent Bus panel |
| J8 | Plan with AI | Run Flow → Create brainstorm → dialog bar (Send to AI · Generate plan · Ask more questions · Finish brainstorm) | Run Flow, Plan dialog bar |
| J9 | Run an AI step on the project | Run Flow: Detect issues, Resolve n issues, Write / Update documentation, Work report, All flows → Preview → Confirm run; FlowBar outcomes | Run Flow, Flow run documents |
| J10 | Commit and sync | Changes tab (tick, message, Commit n files, Push n commits), Commit (n), Pull, Push, Reset file | Git |
| J11 | Organise and set up | ★, Mute, V1 / V2 chips, project chooser, Settings tabs, Team grants | Top bar, Sidebar, Settings |

## Used vs should use

| Claim | Evidence | Kind |
|---|---|---|
| Most sessions are J1–J3: tree click, search, Recent | sidebar is always on; `/`, Ctrl+K, Ctrl+P, Ctrl+B all bound; Recent is the home page | placement, shortcuts |
| In a form people use 💬, ✅ and 🚫; stages 3–6 are rare | the app itself ranks them: touch shows only `PRIMARY` = ✅ 🚫 pick, the rest behind More ▾ (`src/ui/QaEditor.tsx:49`); desktop shows all 9 flat | product's own default |
| A 💡 is answered from the row (✓ / ✗), not from the form | the row buttons are the only filled, coloured buttons on the page (issues shot); they write at once | placement |
| Product wants: answer → Ctrl+Shift+Enter → next open. Likely unused | the only "next" control is a shortcut inside a tooltip; no visible Next button, nothing on touch | **guess**, shortcut-only |
| Product wants: triage → 🎯 → agent does the 🎯 ones. Likely rare by mouse | 🎯 is opacity 0 until hover, the alternative is a hidden double-click; its word changes (target / Select / Do 🎯) | **guess**, placement |
| Product wants Run Flow as the AI hub. On a document page it is hidden | on a doc page the head tabs fold into "Project ▾" (qa, readme shots at 1280 and 390); the label names neither Git nor Flow | placement |
| Ask AI is found by keyboard users (`a`), missed by others | one unlabelled icon among 8–9 in the doc toolbar; on the phone it is a labelled nav item "Ask" | placement |
| Alt+1…9 used by the owner, by nobody else | numbers are not in the About table; nothing on the buttons shows them (AB panel does: "[1] Send") | **guess** |
| Commit happens on the Changes tab; "Commit (n)" = `commit -a` is the risky twin | the status chip and phone nav both lead to Changes; `Commit (n)` sits beside Pull / Push on the other tabs | placement |
| V1 / V2 views, Mute, H3, MD / ALL, Compare × 2 are owner tools | glyph-only, meaning only in tooltips, per-browser state | **guess** |
| Double-click = 🎯 fires by accident | double-click is the system gesture for selecting a word | **guess** |

## Proposal

One vocabulary first — every row below uses it:

| Meaning | One word | Replaces |
|---|---|---|
| ✅ on an item | **Done** | settled · done |
| ✓ on a 💡 | **Accept** | agree · accept |
| 🚫 on an item or a 💡 (closes the item) | **Dismiss** | drop · reject · cancel · ignore |
| leave the form | **Cancel** (Esc) | ESC · Cancel |
| 💬 | **Reply** | 💬 (bare) · 💬 reply · Comment |
| 🎯 | **Select** / "selected" | target · Select for the next run · Do 🎯 |
| throw away uncommitted work | **Discard** | Discard · Reset file |
| the AI feature | **Ask AI** | Ask an agent · Ask · Send to AI · Agent Bus (kept in Settings only) |
| agent acts on answers / issues | **Resolve questions** / **Fix issues** (the skill names) | Resolve (AB) · Resolve n issues (Flow) |

| Control (as in inventory) | Verdict | New label / where | Why |
|---|---|---|---|
| 💡 question verdict "✓ agree" · "✗ cancel" (Q&A) | rename | **✓ Accept** · **✗ Dismiss**; tooltip keeps "the question is closed 🚫" | one verdict word; "cancel" also means "leave the form" (Observations: same verb) |
| 💡 issue verdict "✓ accept" · "✗ ignore" (Q&A) | rename | **✓ Accept** · **✗ Dismiss** | same pair as the question |
| Proposal form actions 1 · 2 (Q&A) | rename | ✓ Accept · ✗ Dismiss | same as the row |
| "✓ Accept all n" (Document) | keep | — | already the word |
| Question actions "✅ settled", "🚫 drop" (Q&A) | rename | **✅ Done** · **🚫 Dismiss** | Observations: three labels to close a question |
| Issue actions "✅ done", "🚫 reject" (Q&A) | rename | ✅ Done · 🚫 Dismiss | same |
| "✓ done" on an any-of question (Q&A) | rename | **✓ Confirm picks** | "done" then means one thing (Observations) |
| "⚠️ need more" (question) / "⚠️ partial" (issue) (Q&A) | rename | **⚠️ Partial** in both | one word; "more" is used four ways in one form |
| "🔍 more" (Q&A) | rename | **🔍 Explain** | it writes `elaborate — …`; not the More ▾ disclosure |
| "More ▾" (Q&A, touch) | rename + add | **⋯ More**; on desktop too | desktop shows 9 flat buttons; the touch split is the right default |
| "⏳ agent" (Q&A) | rename | **⏳ To agent** | a noun is not an action |
| "⏸️ defer", "🎫 ticket" (Q&A) | keep | behind ⋯ More | rare (**guess**); Alt+3 / Alt+6 stay |
| "🎯 target" in the form (Q&A) | remove | the row 🎯 does it; Alt+9 keeps working | duplicate of a one-click control |
| Form save "💬" (Q&A) | rename | **💬 Reply** in every form | glyph-only primary button; the 💡 form already says "💬 reply" |
| Form cancel "ESC" / "Cancel" (Q&A) | rename | **Cancel** on every device, Esc in the tooltip | a key name is not a label |
| Sign ☐ 👤 (Q&A) | keep | add the name as text: "☐ 👤parf" | glyph-only checkbox |
| Item glyph as button, item body click (Q&A) | keep + add | add a visible **💬 Reply** at the row end of every open item (as options already have) | the main action of the product has no visible button; touch has no tooltip |
| Answered mark green `?` (Q&A) | rename | tooltip by case: "click to undo the pick" / "click to edit the answer" | Observations: label ≠ action |
| 🎯 target on the row (Q&A) | rename | tooltip "Select for the agent's next run"; visible at 0.4 on pointer too | one word; opacity 0 hides the feature |
| Double-click = 🎯 (Q&A, Shortcuts) | remove | — | hidden gesture, collides with word selection; the row 🎯 stays |
| 💬 on option / on question (Q&A) | keep | tooltip "Reply to this option" / "Reply to the question" | one word for 💬 |
| Status pills "ticket pending", "waiting on agent" (Q&A) | rename | plain tag style, not `.btn` | Observations: look like buttons, do nothing |
| Strip chips (Q&A) | keep + add | add **❓ n waiting on you** as the first filter | the strip filters by severity only; "what waits for me" is the job |
| Strip toggle "Filter · n ▾" (Q&A, touch) | keep | — | fine |
| Add editor kinds (Document) | merge | ¶ text · ❓ question · 💡 tip · ❝ quote; "my quote" = quote + the ☐ 👤 sign box; ⁉️ and 💬 behind ⋯ | 7 kinds, two differ only by a signature |
| Add below ↓ / Add at end ⇊ (Document) | merge | one **＋ Add** on the heading; "top \| end" switch in the editor, default end | two near-identical arrows |
| Edit section ✎ (Document) | keep | — | — |
| Section ⋯ menu (Document, touch) | keep | — | — |
| Copy section link 🔗 (touch only) + header `#` (Document) | merge | `#` copies the link and says "Copied" on every device | Observations: feedback and touch-only |
| Copy link (Document) | keep | add "Copied" | Observations: no feedback |
| Title favorite ★ + actions Favorite ★ (Document) | merge | keep the title ★, remove the toolbar ★ | Observations: duplicate on one screen |
| Tree Favorite ★ / Mute (Sidebar) | keep | pointer only; on touch the doc sheet has both | Observations: hover-only — not worth a touch control in every row |
| Mute (Document) | keep | move behind a desktop **⋯** | rare (**guess**); the word says nothing — tooltip "Mute — hide from Recent" (check the exact effect) |
| View chips V1 / V2 on title and crumbs (Top bar) | merge | one **★ ▾** save menu: Favorite · View 1 · View 2 | up to 4 dashed chips + ★ beside the title (shots); opaque glyphs |
| Width (Document) | keep | behind ⋯ | set once |
| Compare as patch + Compare marked (Document) | merge | one **Changes** toggle; patch \| marked switch in the diff head | two icon-only toggles for one job; the status chip already says "Changes" |
| Edit — code icon (Document) | rename | **✎ Edit** with the word, first in the toolbar | the main write action is icon-only, and `</>` reads as "source" (HTML source uses `</>` too) |
| External edit ✎ (Document) | rename | **↗ Open in editor** (icon ↗ or ✎↗) | two pencils-or-code icons, which one edits? |
| Form ✎ Alt+E (Document) | rename | same icon as "Open in editor" | one icon per action |
| Ask an agent (Document) | rename | **Ask AI** with the word; state dot stays | the product's headline feature is one icon in a row of eight |
| HTML source `</>` (Document) | keep | — | once Edit stops using a code icon |
| TOC "H3" (Document) | keep | — | small, in place |
| Status chip "modified · Changes" (Document) | keep | — | says state and destination |
| About mark × 4 (Top bar, Sidebar, Document) | merge | one: sidebar head (top strip when the sidebar is off); h1 logos become plain images; `?` stays | Observations: two on screen at once |
| Folder name `name/` (Top bar) | keep | always the file list; GIT tab is the git view | Observations: destination depends on where you are |
| GIT tab + Recent tab (Top bar) | merge | drop the GIT tab; "GIT" stays as a non-clickable group mark before Recent | both open `?git` |
| Head tab "Files" (Top bar) | rename | **Tracked** (or the word the view really means) | fourth "Files" in the app (sidebar tab, search scope, phone nav) |
| Sidebar tab "My" (Sidebar) | rename | **Mine** | Observations: My vs Mine |
| Sidebar tab "Favs" (Sidebar) | rename | **Favorites** | Observations: three spellings |
| "★ Remove from favorites" (Document) | rename | **Unfavorite** | same verb as the toggle |
| "Run Flow" tab (Top bar) | rename | **Flows** | the only verb among noun tabs; the page is a hub, not one run |
| "Project ▾" (Top bar) | rename + add | on a doc page show **Changes n** and **Flows** as real links, the rest behind **⋯** | hides Git and the AI hub behind a word that names neither; opens on hover only for a mouse |
| Sidebar compact Search (Sidebar) | keep | make it open the sidebar and focus the field | Observations: label ≠ action |
| Favorites folder row (Sidebar) | keep | make it open the folder page | Observations: label ≠ action |
| File kind "MD" / "ALL" (Sidebar) and "ALL" · "MD" (Search / folder page) | merge | one two-segment switch **.md \| All** in both places | a single toggle does not say whether it shows the state or the target |
| Search scope "Files \| RAG Search" (Sidebar, Search) | rename | **Files \| Index** | the page itself says "Search the index"; RAG is jargon |
| Chooser "✦ Create new Project…" (Sidebar) | remove | — until the page exists | leads to "Not available yet" |
| Chooser "＋ Add new Project…", New project page "Add new Project" (Sidebar, Admin) | rename | **Add project…** | Settings says "Add project" |
| Settings gear (Top bar) | keep | Close returns to the page you came from | it goes to `/` |
| "Log out" (Sidebar) vs "Sign out" (Settings) | rename | **Sign out** in both | pairs with "Sign in" |
| Settings "[RW]" / "[RO]" (Settings) | rename | switch **Allow editing** on / off | bracket text is a state; "Allow editing" is the Add project word |
| Settings "[unsaved]" (Settings) | rename | **Save project** | a state used as a button label |
| Tree folder count, DirPage subfolder, sidebar project name, gear (Sidebar, Search, Top bar) | keep | make each a real `<a href>` | Observations: buttons that navigate — no new tab, no middle click |
| "Commit (n)" = `git commit -a` (Git) | merge | a link **Commit n files…** to the Changes tab | Observations: two commit paths, one commits unseen files |
| "Push" / "Push n commits" (Git) | rename | **Push n** everywhere, disabled "Nothing to push" | one label |
| Pull / Push with no remote (Git, git-dark shot) | keep | disabled with the reason | the shot shows both enabled under `fatal: 'origin' does not appear…` |
| ↻ Ask origin (Git) | rename | **↻ Check origin** | Observations: glyph-only |
| "Reset file" (Git) | rename | **Discard changes** | the editor's word for the same act |
| DocCommit (Git) | remove | — | Observations: exported, never imported |
| Phone sheet "Git view" (Document, Touch) | remove | — | phone nav Changes covers it |
| Phone nav "Ask" (Touch) | rename | **Ask AI** | one name |
| AB "[1] Send" (Agent Bus) | rename | **Send page** | "Send" vs "Send note" does not say what differs |
| AB "[2] Send note" (Agent Bus) | rename | **Send note only** | same |
| AB "[3] Do 🎯" (Agent Bus) | rename | **Do selected (n)**, disabled at 0 | one word for 🎯; a count tells whether it will do anything |
| AB "[4] Resolve" (Agent Bus) | rename | **Resolve questions (n)** | Flow's "Resolve" means fixing issues |
| AB "[5] Review" (Agent Bus) | rename | **Review page** | — |
| AB "[n]" prefixes (Agent Bus) | keep | as a small key hint, and the same hint on Q&A form buttons | the panel shows its numbers, the Q&A form hides them |
| AB recipient chips + "change" / "done" (Agent Bus) | merge | the chips are the button (click opens the picker) | Observations: look like buttons, do nothing |
| `a` key (Shortcuts) | keep | make it a toggle | opens but does not close |
| Dialog bar steps (Plan dialog bar) | keep | the next step by state is the one filled button; others plain | four equal buttons, no hint which is next |
| "Send to AI" (Plan dialog bar) | rename | **Send answers** | says what is sent; "AI" is in the bar's context |
| "Finish brainstorm" (Plan dialog bar) | keep | two-step, like "Cancel run" | it closes the brainstorm |
| "Hide n unanswered" / "Show n hidden" (Plan dialog bar) | keep | — | — |
| "Create brainstorm" (Run Flow) | rename | **Start brainstorm** | pairs with "Resume" and "Finish brainstorm" |
| "Detect issues" (Run Flow) | rename | **Find issues** | plain word |
| "Resolve n issues" (Run Flow) | rename | **Fix n issues** | matches `/fix-issues`; frees "Resolve" for questions |
| "Write documentation" + "Update documentation" (Run Flow) | merge | one button: **Write docs** when none exist, **Update docs** after | two buttons, one applies (**guess** — check `docs-new` vs `docs-update`) |
| "Work report" (Run Flow) | rename | **Write work report** | every other step is a verb |
| "All flows" / "Hide all flows" (Run Flow) | keep | — | — |
| Target radio "Directory" (Run Flow) | rename | **Folder** | its own hint says "not a folder"; the app says folder everywhere |
| "Preview" → "Confirm run" (Run Flow) | rename | **Preview** → **Run** | the preview is the confirmation |
| FlowBar "✅ Complete" (Flow run documents) | rename | **✅ Done** | one word for ✅ |
| FlowBar "⛔ Blocked" · "❌ Failed" · "Cancel run" (Flow run documents) | keep | "🚫 Cancel run" | glyphs match `glyphs.md` |
| Evidence / Question toggles (Flow run documents) | keep | — | — |
| About shortcut table (Shortcuts) | add | Alt+1…9, Ctrl+S, Ctrl+Shift+Space | Observations: hidden |
| Next open question (new) | add | **Next ❓ (n)** in the strip and after each save | today only Ctrl+Shift+Enter, in a tooltip |
| Add editor kind "issue" (new) | add | 🔴 🟠 ⚪ issue | a person cannot file a finding without typing the markup (**guess** at need) |

## Bold ideas

1. **Next thing waiting for me.** One counter-button, "❓ 7 waiting on you → Next", on every page and in the sidebar foot: project-wide, ordered by severity, opens the item with its form. Turns the ❓ glyph's promise ("waiting on me") into navigation; Ctrl+Shift+Enter is already its engine.
2. **One action row for every open item.** Same three slots everywhere: `[✓ primary] [✗ Dismiss] [💬 Reply] [⋯]` — primary is Accept on a 💡, Done on an issue, Confirm picks on any-of. Glyph click stays as a shortcut; nobody has to learn that a glyph is a button.
3. **Triage mode.** `j` / `k` move a focus ring over open items, `a` accept, `d` dismiss, `r` reply, `s` select 🎯; on a phone one item per card with the row from idea 2 pinned at the thumb. A 30-issue file becomes 30 keystrokes.
4. **One Ask AI button that knows the page.** Its label is the next sensible step: "Send 3 answers", "Do 4 selected", "Fix 5 issues", "Generate plan"; the other actions sit in its ▾. Replaces five AB buttons, the dialog bar row and most Flow buttons with one habit.
5. **Command palette.** Ctrl+K already opens search: `>` lists every action with its shortcut (Edit, Compare, Width, Mute, Commit…). Lets the doc toolbar shrink to Edit · Ask AI · ⋯ and makes the About table self-updating.

## Risks

- 🟠 **Agents read the words.** The verdict is written into the file as `💬 👤name agree | cancel | accept | ignore | done` (`src/lib/qa.ts:603`) and `agents/agent-markup.md:229-267` teaches those words. Rename the labels only and keep the written words, or change both and keep reading the old ones (as `no` still is, `src/lib/qa.ts:222`).
- 🟠 **Docs repeat the labels.** `doc/qa.md`, `agents/agent-markup.md`, `agents/skills/glyphs.md`, README carry the action table; a rename lands in all of them in one commit.
- 🟠 **Alt+number is muscle memory.** Numbers must not move: 1 ✅ · 2 🚫 … 9 🎯 stay bound even for actions folded behind ⋯ More or removed from view (🎯).
- 🟠 **Touch.** Anything moved behind hover or ⋯ needs a 44px target and no tooltip dependence (`data-tip` is off on `hover: none`); the new row-end 💬 Reply adds width at 390px next to 🎯.
- ⚪ **Double-click users.** Removing double-click = 🎯 breaks a documented gesture (`doc/qa.md`, 🎯 tooltip).
- ⚪ **"Dismiss" on a 💡 still closes the item.** One word helps, the side effect stays surprising: someone who wants "not this suggestion, keep the question" must use Reply. A confirm or an undo toast would cover it.
- ⚪ **Git.** Removing `Commit (n)` takes the one-click `commit -a` from people who rely on it; the Changes tab needs "tick all" to match.
- ⚪ **Merged ★ ▾ menu.** Favorite becomes two clicks unless a plain click on ★ still toggles and only the ▾ opens the views.
- ⚪ **Bookmarks and tests.** Renamed tabs keep their URLs (`?git=files`, `?flow=`); CDP and touch-walk scripts that find controls by label need the new text.
