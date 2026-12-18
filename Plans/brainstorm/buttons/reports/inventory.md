# BT.1 Inventory — every button and interactive control

Read from the code at `b26b503` (2026-12-18); the app was not run, no screenshots.

- "Editor" = a writable project (`writable` / `rootWritable`) and not a Viewer instance.
- "phone" = `(pointer: coarse) and (max-width: 900px)` (`src/ui/phone.ts:4`); "touch" = `(hover: none)` or
  `(pointer: coarse)` CSS; "≤720px" = the narrow-layout CSS.
- "Team" = Team access active (`useTeam()`): it hides Git views, Run Flow tabs and the Agent Bus.
- Tooltips: `title` in (parentheses); `data-tip` (instant CSS tooltip, hidden on `hover: none`) in [brackets].

## Top bar / page head

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Sidebar toggle | panel icon (Show sidebar (Ctrl+B)) | top strip, sidebar off — `src/app.tsx:797` | cycles sidebar off → compact → open | every reader |
| About mark | logo (About mdhouse) | top strip — `src/app.tsx:801` | opens About dialog | every reader |
| Search | magnifier (Search (/)) | top strip — `src/app.tsx:813` | opens sidebar wide, focuses search | every reader |
| Settings gear | ⚙ (Settings / Close settings) | top strip, or each page's header row when the sidebar is on — `src/app.tsx:745` | toggles `/settings` ↔ `/` | everyone but a Team guest |
| Sign in | "Sign in" (Sign in with GitHub) — `<a>` styled `git-btn` | in place of ⚙ — `src/app.tsx:741` | GitHub login | Team guest |
| Breadcrumbs | folder names | folder page / git view, in a subfolder — `src/ui/PageHead.tsx:190`, `:196` | opens that folder's page | every reader |
| About mark | logo (About mdhouse) | folder page h1 — `src/ui/PageHead.tsx:205` | opens About | every reader |
| Folder name | `name/` (Every file in this folder, as a list / What changed here, by commit) | folder page h1 — `src/ui/PageHead.tsx:207`, `:211` | in a repo on the list: goes to `?git`; on git view or no repo: to the list | every reader |
| GIT tab | git mark + "GIT" (What changed here, by commit) | head tabs — `src/ui/PageHead.tsx:62` | git view (Recent) | repo, not Team |
| View tabs | Recent · Mine · Changes · Commits · Files (icon + word) | head tabs — `src/ui/PageHead.tsx:68` | `?git`, `?git=mine`, `=changes`, `=commits`, `=files` | not Team; Changes/Commits/Files only in a repo |
| Run Flow tab | "Run Flow" (Run a flow on this page, its folder or the project) | head tabs — `src/ui/PageHead.tsx:75` | Run Flow page | not Team (page explains Viewer/RO) |
| Project disclosure | "Project ▾" | doc title row when tabs don't fit — `src/ui/PageHead.tsx:144` | shows the head tabs; opens on mouse hover too; Esc / outside click closes | every reader, desktop doc page |
| View chip (in view) | V1 / V2 icon (In view V1 — click to take it out) | page title, doc crumbs — `src/ui/ViewChips.tsx:313` | removes page/folder from view (per browser) | every reader |
| View chip (add) | "+" + V1/V2 icon (Add to view V1) | same; opacity 0 until title/crumbs hover; always on `hover: none` — `src/ui/ViewChips.tsx:320`, `src/styles/app.css:2035`, `:2061` | adds to view | every reader |

## Left sidebar & tree

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Sidebar state | panel icon (Show sidebar / Widen sidebar / Hide sidebar) | side head — `src/ui/Sidebar.tsx:205` | cycles state | every reader |
| About mark | logo (About mdhouse) | side head — `src/ui/Sidebar.tsx:209` | About dialog | every reader |
| Project name | project name (What changed here lately) | side head — `src/ui/Sidebar.tsx:210` | goes to `/` | every reader |
| File kind | "MD" / "ALL" (Markdown files — show all files / All files — show Markdown only) | side head, Files tab — `src/ui/Sidebar.tsx:223` | tree lists Markdown only / all files | every reader |
| Search | magnifier (Search (/)) | side head, compact only — `src/ui/Sidebar.tsx:233` | runs `onCycleState` (compact → open); does not focus the field | every reader |
| Project chooser | `<select>` (`<path> — switch project`) | `src/ui/RootSelect.tsx:51`, `src/ui/Sidebar.tsx:248` | switches project | ≥2 projects, or the actions below |
| Chooser action | "＋ Add new Project…" | under "Project actions" — `src/ui/Sidebar.tsx:118` | `/settings#add-project` | admin, not Viewer, not Team (`src/app.tsx:208`) |
| Chooser action | "✦ Create new Project…" | same — `src/ui/Sidebar.tsx:119` | `?new-project` page ("Not available yet") | same |
| Search scope | "Files" \| "RAG Search" | open sidebar — `src/ui/SearchScope.tsx:94`, `src/ui/Sidebar.tsx:263` | file search / index search | open sidebar, not Team |
| Search field | input, placeholder by scope | open sidebar — `src/ui/Sidebar.tsx:269` | live file search; Esc clears; Enter in RAG mode opens `/rag` | open sidebar |
| Clear | × (Clear) | in field — `src/ui/Sidebar.tsx:284` | clears query | while a query is typed |
| Tabs | Files · Recent · My · Favs (icons only when compact; (All files / Uncommitted, then recently committed / My uncommitted work… / Favorites)) | `src/ui/Sidebar.tsx:293` | switches list | every reader |
| View tabs | V1 / V2 icon + count (View V1: n … / View V1 — empty…) | `src/ui/Sidebar.tsx:310` | tree narrowed to the view | every reader; V2 once it holds something |
| Filter chips | "names" · "contents" | query, open sidebar, Files scope — `src/ui/Sidebar.tsx:327`, `:330` | show name hits / content hits | every reader |
| Filter chips | clock "recent" · user "mine" (Only files that are uncommitted… / Only my uncommitted work…) | same — `src/ui/Sidebar.tsx:334`, `:342` | narrows hits | every reader |
| Author filter | `<select>` everyone / mine / names | Recent tab, open, >1 author — `src/ui/Sidebar.tsx:356` | filters recents | every reader |
| Ignored | eye-off "Show ignored" / "Hide ignored" (Show Markdown files git ignores…) | open sidebar, repo has ignored files — `src/ui/Sidebar.tsx:369` | toggles ignored files | every reader |
| Folder row | chevron + folder + name (path) | tree — `src/ui/Tree.tsx:78` | expand / collapse | every reader |
| Folder count | number, `role=link` (Open dir/ — all n files) | folder row — `src/ui/Tree.tsx:95` | folder page; Enter/Space too | every reader |
| File row | name + badges (path · size) | tree — `src/ui/Tree.tsx:130` | opens file (`<a>`) | every reader |
| Favorite | ★ (Favorite / Unfavorite) | file row, open sidebar, on row hover only — `src/ui/Tree.tsx:173`, `src/styles/app.css:497` | toggles favorite mark | not Viewer, Markdown files, pointer hover |
| Mute | mute icon (Mute / Unmute) | same — `src/ui/Tree.tsx:180` | toggles muted mark | same |
| Favorites row (file) | name + path | Favs tab — `src/ui/Sidebar.tsx:483` | opens file | every reader |
| Favorites row (folder) | folder name/ (path / … — not in the current tree) | Favs tab — `src/ui/Sidebar.tsx:479` | switches to Files tab only | every reader |
| Recent / My row | name, ❖, status tag, author, subject | `src/ui/Sidebar.tsx:597` | opens file | every reader |
| Search hit | name hit / content line | `src/ui/Sidebar.tsx:665`, `:695` | opens file (at the line) | every reader |
| Log out | "Log out" (link-styled button) | side foot — `src/ui/Sidebar.tsx:424` | ends Team session | Team, signed in |
| Sign in | "Sign in" `<a>` | side foot — `src/ui/Sidebar.tsx:430` | GitHub login | Team, not signed in / guest |
| Scrim | dimmed page area | ≤720px with sidebar on — `src/app.tsx:883`, `src/styles/app.css:1427` | tap closes sidebar | ≤720px |

## Document page (toolbar, headings, task lists)

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Root crumb | project name (`name/` — every file, as a list) | doc crumbs — `src/ui/Doc.tsx:1275` | project folder page | every reader |
| Folder crumbs | folder names (Open dir/ — every file in it) | `src/ui/Doc.tsx:1298` | folder page | every reader |
| Crumb view chips | ViewChips for the doc's folder | `src/ui/Doc.tsx:1310` | as in Top bar | not phone |
| New file | new-doc icon (New Markdown file in `<dir>/`) | end of crumbs; hover-revealed (`view-add`) — `src/ui/NewFile.tsx:118`, `src/ui/Doc.tsx:1311` | opens New file dialog | Editor (`src/ui/create-file.ts:19`) |
| New file dialog | "File name" input · "Cancel" · "Create" | modal — `src/ui/NewFile.tsx:145`, `:174`, `:177` | creates `.md`, opens it; Esc / backdrop closes | Editor |
| About mark | logo (About mdhouse) | doc h1 — `src/ui/Doc.tsx:1324` | About | not phone |
| Title favorite | ★ (Favorite — click to unfavorite / Add to favorites); outline star hover-only | doc h1 — `src/ui/Doc.tsx:1330` | toggles favorite | not phone, not Viewer |
| Head tabs | GIT · Recent · Mine · Changes · Commits · Files · Run Flow | doc title row — `src/ui/Doc.tsx:1344` | as in Top bar | not phone |
| More actions | ⋯ (More actions) | title row — `src/ui/Doc.tsx:1347` | opens bottom sheet | phone |
| Sheet scrim | — | `src/ui/Doc.tsx:1387` | closes sheet | phone |
| Status chip | "modified · Changes" / "untracked · Changes" (Review and commit this file in Changes) | doc meta — `src/ui/Doc.tsx:1168` | Changes view scoped to the file | dirty file in repo, not Team |
| Width | wide icon "Full width" / "Reading column" (Use the full window width / Back to a reading column) | doc actions — `src/ui/Doc.tsx:1174` | toggles full width | every reader |
| Compare as patch | diff icon (… as a patch / Show the document) | `src/ui/Doc.tsx:1187` | patch view ↔ document | dirty, or history shown, or a diff on |
| Compare marked | diff-doc icon (… marked on the whole document / Show the document) | `src/ui/Doc.tsx:1197` | marked view ↔ document | same, Markdown only |
| HTML source | `</>` (Show the source / Show the page) | `src/ui/Doc.tsx:1210` | HTML file: source ↔ page | `.html` files |
| Favorite | ★ (Favorite / Unfavorite) | doc actions — `src/ui/Doc.tsx:1222` | toggles favorite | not Viewer |
| Mute | mute icon (Mute / Unmute) | `src/ui/Doc.tsx:1231` | toggles muted | not Viewer |
| Ask an agent | bus icon (Ask an agent (a) [— waiting for a reply / — a reply came]) | `src/ui/Doc.tsx:1243` | opens / closes Agent Bus panel | not Viewer, not Team, Markdown, page has `ab`, not reference |
| Copy link | link icon (Copy link) | `src/ui/Doc.tsx:1253` | copies page URL; no feedback | every reader |
| Git view | git mark "Git view" (The git view — what changed, by commit) | phone sheet only — `src/ui/Doc.tsx:1138`, `:1396` | project git view | repo, not Team, phone |
| External edit | ✎ (Edit `<file>` externally (x)) | doc actions / phone sheet — `src/ui/Doc.tsx:1154` | opens `edit:` URL (at landed line) | Settings "Edit link" on, not Viewer, not reference (`src/app.tsx:765`) |
| Edit | code icon "Edit" (Edit the whole source (e)) | doc actions; phone: title row — `src/ui/Doc.tsx:1160` | editor page `?edit` | Editor, or a kept draft (`canOpenEditor`) |
| Draft note link | "Edit to continue" | under head — `src/ui/Doc.tsx:1501` | editor page | kept draft + can edit |
| Dead-mark buttons | "★ Remove from favorites" · "Unmute" | "Can’t open that" notice — `src/ui/Doc.tsx:1074`, `:1079` | clears a mark of a missing file | file missing but marked |
| Context | `<summary>` "Context · n sections · n commits · uncommitted" | `src/ui/Doc.tsx:1414` | folds side panel (closed on phone) | every reader |
| Table of contents | `<summary>` "Table of contents" | `src/ui/Doc.tsx:1427` | folds TOC | >1 heading |
| TOC depth | "H3" (Include H3 headings / Show H1–H2 only) | TOC summary — `src/ui/Doc.tsx:1430` | toggles H3 entries | doc has H3 |
| TOC links | heading texts | `src/ui/Doc.tsx:1448` | scroll to heading | every reader |
| In-body links | document's own links | `src/ui/Doc.tsx:281` | in-app navigation; `#L<n>` to a line; `#id` smooth scroll | every reader |
| Header anchor | `#` after each heading; hover-revealed; always on touch | `src/lib/render.ts:787`, `src/styles/app.css:1098`, `:1722` | link to the heading | every reader |
| Section menu | ⋯ (Section actions) | after heading `#` — `src/ui/Doc.tsx:792` | opens section menu | Editor, touch only (`app.css:1715`, `:1726`) |
| Edit section | ✎ (Edit at line n); "Edit section" in touch menu | heading actions — `src/ui/Doc.tsx:813` | opens `edit:` URL at the heading line | Editor + edit link on; hover-revealed on pointer |
| Add below | ↓ (Add a block right under this heading); "Add below" | `src/ui/Doc.tsx:825` | opens Add editor under the heading | Editor; hover-revealed |
| Add at end | ⇊ (Add a block at the end of this section); "Add at end" | `src/ui/Doc.tsx:825` | opens Add editor at section end | Editor; hover-revealed |
| Copy section link | 🔗 "Copy link" → "Copied" | `src/ui/Doc.tsx:835` | copies `#id` URL | Editor, touch menu only (`app.css:1719`) |
| Accept all | "✓ Accept all n" (Agree to every open 💡 in this section (n)) | after heading — `src/ui/Doc.tsx:846` | ✓ agree/accept each open 💡 bottom-up | Editor, section with ≥2 open 💡 |
| Add editor | textarea; "Add as:" ¶ text · ❝ quote · ✍️ my quote · 💡 tip · ❓ question · ⁉️ disagreement · 💬 answer; "Cancel" (Cancel (Esc)) | `src/ui/AddEditor.tsx:5-12`, `:102`, `:113` | inserts the block as that kind; Ctrl+Enter = last kind used | Editor, after ↓ / ⇊ |
| Form ✎ | pencil (Edit `<file>` (Alt+E)) | Add / Q&A form — `src/ui/ExternalEdit.tsx:10` | opens `edit:` at the line, form set aside | edit link on |
| Opened notice | "Back" (Back to the form, with your text) · "Close" (Close (Esc)) | `src/ui/ExternalEdit.tsx:21`, `:24` | back to form / close it | after form ✎ |
| Task checkbox | `☐` | task lists — `src/lib/render.ts:426`, `src/ui/Doc.tsx:326` | ticks the line in the file | Editor, document view (disabled otherwise) |
| File download | file name link | non-rendered file — `src/ui/Doc.tsx:1522` | downloads raw | every reader |
| Editor: Back | "← Back to document" (← only ≤720px) | editor page — `src/ui/EditorPage.tsx:340` | back to doc, draft kept | editor page |
| Editor: Discard | trash "Discard" (Discard — throw away your changes…) | `src/ui/EditorPage.tsx:353` | confirm, reload file | while dirty / a note shows |
| Editor: Preview | "Preview" / "Edit" (See the unsaved text rendered / Back to editing) | `src/ui/EditorPage.tsx:358` | rendered preview ↔ editor | editor page |
| Editor: Save | "Save" / "Saving…" (Save — Ctrl+S) | `src/ui/EditorPage.tsx:361` | writes file | enabled: dirty + writable |
| Editor: Copy text | "Copy text" | stale note — `src/ui/EditorPage.tsx:372` | copies the draft | after a stale (409) save |

## Q&A items (questions, issues, 💡 suggestions, options, threads)

All rendered by `src/lib/qa-html.ts`, wired in `src/ui/qa-page.ts` only when `answerable` = writable + document view + Markdown (`src/ui/Doc.tsx:374`). On a read-only page they render but do nothing; `.c-btn`, `.c-done`, `.tgt` are `display:none` and `.s-act` hidden (`src/styles/app.css:1306`, `:1278`).

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Item glyph | ❓ ⁉️ (or 🔴 🟠 ⚪ … for issues), `span role=button` [Answer] / [Reply, or set its stage] | item head — `src/lib/qa-html.ts:70`, `:231` | opens the form (`qa-page.ts:143`) | Editor |
| Decision glyph | 📌 [Reply] | decision card — `src/lib/qa-html.ts:158` | opens comment form | Editor |
| Answered mark | green `?` / `!?` [Answered — click to edit the answer] | settled item — `src/lib/qa-html.ts:206` | radio-answered: **unpicks** the option; else edits last reply (`qa-page.ts:133-140`) | Editor |
| Settled glyph | 🚫 / status glyph | settled summary — `src/lib/qa-html.ts:207` | opens form | Editor |
| Settled row | `<summary>` + "▾ show all · n replies" | `src/lib/qa-html.ts:209`, `src/ui/qa-page.ts:202` | fold / unfold | every reader |
| Item body | whole open question / issue | `src/ui/qa-page.ts:153` | click opens the form | Editor |
| Reply | reply text | thread — `src/lib/qa-html.ts:101`, `src/ui/qa-page.ts:148` | click opens edit form (not records) | Editor |
| 🎯 target | 🎯 [Select for the next run (double-click works too)] | item top-right; opacity 0 until item hover; 0.55 on touch — `src/lib/qa-html.ts:66`, `app.css:1316`, `:1735` | toggles 🎯 at once | Editor |
| Double-click | — | item row / glyph — `src/ui/qa-page.ts:168` | toggles 🎯 | Editor, mouse |
| Option | radio / checkbox + text (🌟 suggested, ⭐ runner-up) | `src/lib/qa-html.ts:116` | radio: pick (answers); checkbox: tick | Editor (disabled otherwise) |
| 💬 on option | 💬 [Comment on this option] | option row end; hidden until row hover; visible on touch — `src/lib/qa-html.ts:119`, `app.css:1309`, `:1736` | opens option comment form | Editor |
| 💬 on question | 💬 [Comment on the question] | head, items with options — `src/lib/qa-html.ts:232` | opens comment form | Editor |
| ✓ done | "✓ done" [Done picking: answers the question] | any-of question head — `src/lib/qa-html.ts:225` | settles the question | Editor |
| 💡 issue verdict | "✓ accept" [Accept the solution — the agent does it] · "✗ ignore" [Ignore — the issue is closed 🚫] | newest open 💡 — `src/lib/qa-html.ts:91-92` | writes verdict at once | Editor |
| 💡 question verdict | "✓ agree" [Agree — it is the answer] · "✗ cancel" [Cancel — the question is closed 🚫] | `src/lib/qa-html.ts:93-94` | writes verdict at once | Editor |
| 💡 reply | "💬 reply" [Reply — a form: a reply, or … with a note] | `src/lib/qa-html.ts:95` | opens proposal form | Editor |
| Item id | `B44` link | title start — `src/lib/qa-html.ts:128` | link to itself | every reader |
| Ref chip | `№id` | text — `src/lib/render.ts:647` | link to `#id` | every reader |
| Status pills | "ticket pending" · "waiting on agent" (`span.btn`) | item head — `src/lib/qa-html.ts:227` | nothing (button look, not a control) | every reader |
| Strip chips | total n · 🔴 n · 🟠 n · ⚪ n · ✅ n · 🚫 n · 📌 n · 🎯 n [Show all n / High — n / …] | over the doc — `src/ui/QaStrip.tsx:89` | filters items by level; again = all | every reader, page with items |
| Strip toggle | "Filter · n ▾" / "🔴 n of N ▾" | `src/ui/QaStrip.tsx:104` | shows the chips | touch ≤720px |
| Form textarea | placeholder "Reply — Markdown…" / "Yes — anything to add?" / "No — why?" / "🎫 needs who takes it…" | `src/ui/QaEditor.tsx:184` | the reply; Esc cancels | Editor, open form |
| Form save | "💬" / "💬 reply" (proposal) / "…" [Save — Ctrl+Enter · Ctrl+Shift+Enter: save and open the next] | `src/ui/QaEditor.tsx:208` | saves a plain reply | Editor |
| Question actions | 1 ✅ settled · 2 🚫 drop · 3 ⏸️ defer · 4 ⏳ agent · 5 ⚠️ need more · 6 🎫 ticket · 7 🔍 more · 9 🎯 target | `src/ui/QaEditor.tsx:16-24`, `:47`, `:218` | save + set stage (Alt+n) | Editor, question form |
| Issue actions | 1 ✅ done · 2 🚫 reject · 3 ⏸️ defer · 4 ⏳ agent · 5 ⚠️ partial · 6 🎫 ticket · 7 🔍 more · 9 🎯 target | `src/ui/QaEditor.tsx:25-33` | same | Editor, issue form |
| Option form actions | 7 🔍 more · 8 pick it | `src/ui/QaEditor.tsx:34` | save (+ pick) | Editor |
| Proposal form actions | 1 ✓ agree · 2 ✗ cancel (question) / 1 ✓ accept · 2 ✗ ignore (issue) · 7 🔍 more | `src/ui/QaEditor.tsx:35-46` | verdict with note | Editor |
| Comment form | 💬 · 7 🔍 more | `src/ui/QaEditor.tsx:39` | — | Editor (📌, 💬 on question) |
| Edit form | 💬 only | `src/ui/QaEditor.tsx:126` | rewrites the reply | Editor |
| Form cancel | "ESC" on pointer / "Cancel" on touch [Cancel — Esc] | `src/ui/QaEditor.tsx:230`, `app.css:2370` | closes form, keeps nothing | Editor |
| More | "More ▾" / "More ▴" | `src/ui/QaEditor.tsx:235` | reveals non-primary actions | touch (`app.css:2369`) |
| Sign | ☐ 👤 [Sign the reply: it starts with 👤name] | `src/ui/QaEditor.tsx:245` | prefixes reply with 👤name; per browser | Editor, not edit form |
| Voice | mic (Voice input Ctrl Shift Space tip) · × (Cancel — Esc) · ✓ (Accept — Ctrl+Shift+Space) | textarea corner — `src/ui/VoiceInput.tsx:168`, `:186`, `:189` | dictation start / cancel / accept | every open form, AB panel |

## Comments / annotations

No separate comment or annotation system (no text-selection comments; grep for `annot`, `getSelection`). Comments are Q&A replies and added blocks.

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Comment on option | 💬 | `src/lib/qa-html.ts:119` | see Q&A | Editor |
| Comment on question | 💬 | `src/lib/qa-html.ts:232` | see Q&A | Editor |
| Edit a reply | click on reply text | `src/ui/qa-page.ts:148` | edit form | Editor |
| Add a quote / my quote / answer / tip | ❝ quote · ✍️ my quote · 💬 answer · 💡 tip | Add editor — `src/ui/AddEditor.tsx:7-12` | inserts `>` block (my quote signed with git name) | Editor |
| Sign reply | ☐ 👤 | `src/ui/QaEditor.tsx:245` | signs | Editor |

## Plan dialog bar

Shown when the doc is a plan dialog, Editor and not Viewer (`src/ui/Doc.tsx:1493`).

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Fold skipped | "Hide n unanswered" / "Show n hidden" (Fold the Grill-Me questions you skipped — on this page only…) | `src/ui/DialogBar.tsx:149` | hides/shows untouched questions | Editor, some unanswered |
| Settings link | "set one up in Settings" | `src/ui/DialogBar.tsx:156` | `/settings?tab=instance` | no default agent |
| Send to AI | "Send to AI" (The AI reads your answers…) | `src/ui/DialogBar.tsx:166`, labels `:12` | AI turn `dialog/send` | Ask AI on + agent running; not finished |
| Generate plan | "Generate plan" | same, `:13` | AI turn | no plan yet |
| Ask more questions | "Ask more questions" | same, `:14` | AI turn (next Grill-Me round) | rounds > 0 or plan, not ended (`src/lib/plan-dialog.ts:62`) |
| Finish brainstorm | "Finish brainstorm" | same, `:15` | AI turn, closes brainstorm | plan exists |

While a turn runs the step buttons are disabled and "AI is writing…" shows (`src/ui/DialogBar.tsx:135`).

## Agent Bus panel (Ask AI)

Open from "Ask an agent" / `a` / phone "Ask". Same audience as that button.

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Close | × (Close — Esc) | panel head — `src/ui/AgentBusPanel.tsx:307` | closes panel (jobs keep running) | AB on |
| Recipients | chips (short names, not clickable) + "change" / "done" (Whom to ask) | `src/ui/AgentBusPanel.tsx:315`, `:320` | opens agent picker | AB on |
| Agent checkbox | ☐ name (+ "dead — not running" / "not on the bus") | picker — `src/ui/AgentBusPanel.tsx:266` | adds / removes recipient | while picking |
| Connection | `<summary>` "Connection" | `src/ui/AgentBusPanel.tsx:336` | shows endpoint (closed on phone sheet) | bus enabled |
| Note | textarea "A note — added to the request" | `src/ui/AgentBusPanel.tsx:392` | text sent with the action | AB on |
| Voice | mic / × / ✓ | `src/ui/AgentBusPanel.tsx:399` | dictation | AB on |
| Send | "[1] Send" (The page changed: read it and reply — Ctrl+Enter · Alt+1) | `src/ui/AgentBusPanel.tsx:12`, `:412` | action `updated` | AB on |
| Send note | "[2] Send note" (The note alone) | `:13` | action `note` | AB on |
| Do 🎯 | "[3] Do 🎯" (Do the 🎯 items, then reply) | `:14` | action `target` | AB on |
| Resolve | "[4] Resolve" (Carry the answered questions over, then reply) | `:15` | action `resolve` | AB on |
| Review | "[5] Review" (Review the page in the agent markup, then reply) | `:16` | action `review` | AB on |

## Run Flow page (sections, All flows runner)

`/<root>/?flow=` — `src/ui/FlowRun.tsx`, `src/ui/FlowSections.tsx`. Viewer / read-only / Team: buttons stay, disabled with the reason as tooltip, or replaced by a hint.

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Back | "← Back" | `src/ui/FlowRun.tsx:60` | back to the page it came from | every reader |
| Settings link | "set one up in Settings" | AI note — `src/ui/FlowSections.tsx:118` | `/settings?tab=instance` | no default agent |
| Resume | "Resume `<title>`" (`<a>` styled `flow-go`) | Plans — `src/ui/FlowSections.tsx:165` | opens unfinished brainstorm | every reader, up to 5 |
| Plan template | radio per template | Plans — `src/ui/PlanNew.tsx:62` | picks template | not blocked |
| Plan name | "Name" input, placeholder "Search filters" | `src/ui/PlanNew.tsx:69` | folder name | not blocked |
| Create brainstorm | "Create brainstorm" | `src/ui/PlanNew.tsx:80` | creates `Plans/<name>/BRAINSTORM.md`, opens it | not blocked |
| Open existing | "Open existing brainstorm" | `src/ui/PlanNew.tsx:75` | opens it | name already exists |
| Detect issues | "Detect issues" (The AI reviews the commits…) | Issues — `src/ui/FlowSections.tsx:16`, `:195` | AI turn | enabled: AI available |
| Latest issues | "Latest issues · `<name>`" | `src/ui/FlowSections.tsx:196` | opens issues file | issues file exists |
| Resolve | "Resolve n issues" / "Resolve issues" | `src/ui/FlowSections.tsx:204` | AI turn on the issues file | enabled: ≥1 triaged |
| Write documentation | "Write documentation" | Docs — `src/ui/FlowSections.tsx:95` | AI turn | AI available |
| Update documentation | "Update documentation" | Docs — `src/ui/FlowSections.tsx:96` | AI turn | AI available |
| Work report | "Work report" | `src/ui/FlowSections.tsx:103` | AI turn | AI available |
| Latest report | "Latest report · `<name>`" | `src/ui/FlowSections.tsx:104` | opens report | report exists |
| All flows | "All flows" / "Hide all flows" | `src/ui/FlowRun.tsx:68` | shows catalog runner | every reader |
| Run flow on | radio Page / Directory / Project | `src/ui/FlowRun.tsx:100` | target (disabled with reason) | All flows open |
| Flow | `<select>` (title — open run / — mismatch) | `src/ui/FlowRun.tsx:226` | picks package | not blocked |
| Range | radio "Since the last run" · "From a commit" + commit input | `src/ui/FlowRun.tsx:255-265` | range | not blocked |
| Open run | "open it" | `src/ui/FlowRun.tsx:246` | opens the open run | package has one |
| Preview | "Preview" / "Preview again" / "…" | `src/ui/FlowRun.tsx:280` | previews run | not blocked |
| Confirm run | "Confirm run" | `src/ui/FlowRun.tsx:300` | starts run, opens its document | after Preview |

## Flow run documents

`FlowBar` over a flow run document — `src/ui/FlowBar.tsx`; hidden for a Viewer (`:31`).

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Evidence toggle | "Mark supplied" / "Mark missing" | evidence row — `src/ui/FlowBar.tsx:103` | records evidence with the note | not Viewer, open run |
| Question toggle | "Mark answered" / "Reopen" | question row — `src/ui/FlowBar.tsx:114` | records answer with the note | same |
| Note | textarea "A note for the action you press — required…" | `src/ui/FlowBar.tsx:126` | note for the next action | same |
| Outcomes | "✅ Complete" · "⛔ Blocked" · "❌ Failed" | `src/ui/FlowBar.tsx:8`, `:134` | ends run with outcome | same, as `barOutcomes` allows |
| Cancel run | "Cancel run" → "Confirm cancel" (Uses the note above as the reason) | `src/ui/FlowBar.tsx:139`, `:143` | two-step cancel | same |

## Git views (history, diff, commit)

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Uncommitted chip | "✎ n uncommitted" (Changed and added files — below) | repo line — `src/ui/Home.tsx:293` | scrolls to the list | every reader, git view |
| Ask origin | ↻ (Ask origin again — read-only, nothing is fetched) | `src/ui/GitPanel.tsx:63`, `src/ui/Home.tsx:166` | ls-remote again | every reader, not Changes tab |
| Commit (all) | "Commit (n)" (git commit -a) | `src/ui/GitPanel.tsx:140`, `src/ui/Home.tsx:168` | opens commit row | writable root, not Changes tab |
| Pull | "Pull" / "Pulling…" (git pull --ff-only / Nothing to pull…) | `src/ui/GitPanel.tsx:143` | pull | same |
| Push | "Push" / "Pushing…" (git push / Nothing to push…) | `src/ui/GitPanel.tsx:151` | push | same |
| Pull/Push anyway | "Pull anyway" / "Push anyway" · "Cancel" | `src/ui/GitPanel.tsx:172`, `:175` | confirmed sync | after refusal (uncommitted files) |
| Commit row | ☐ "Commit the files that are not Markdown too" · "Commit message" input · "Commit" | `src/ui/GitPanel.tsx:195`, `:199`, `:210` | `git commit -a`; Enter commits, Esc closes | after Commit (n) |
| Unpushed fold | chevron "Unpushed commits n" (Hide / Show) | `src/ui/GitPanel.tsx:497` | folds list (kept per browser) | unpushed commits |
| All unpushed | "All n" | `src/ui/GitPanel.tsx:517` | shows all | >5 unpushed |
| Changed file row | row + name link | `src/ui/GitPanel.tsx:561`, `:571` | opens file | every reader |
| Commit line | subject · count · age · author (+ "unpushed") | Commits tab — `src/ui/GitPanel.tsx:360` | expands file list | every reader |
| Commit file links | file names | `src/ui/GitPanel.tsx:24` | opens file | every reader |
| More commits | "More" | `src/ui/GitPanel.tsx:398` | next 50 | 50+ commits |
| Files tab links | file names | `src/ui/GitPanel.tsx:444` (`FileLink`) | opens file | every reader |
| Recent table row | row + name link | `src/ui/Home.tsx:236`, `:245` | opens file | every reader |
| Changes: all | "All changes (n)" | file-scoped Changes — `src/ui/Changes.tsx:110` | unscoped Changes | every reader |
| Changes: include | ☐ (Include `<path>`) | `src/ui/Changes.tsx:126` | ticks file for commit | Editor (`src/ui/Home.tsx:178`) |
| Changes: path | file path link | `src/ui/Changes.tsx:133` | opens file | every reader |
| Changes: diff | "Diff" / "Hide diff" | `src/ui/Changes.tsx:142` | inline diff | every reader, not deleted |
| Changes: message | textarea (placeholder `Update <file>` / Commit message) | `src/ui/Changes.tsx:167` | message; Ctrl+Enter commits | Editor, dirty |
| Changes: commit | "Commit `<file>`" / "Commit n files" / "Tick a file to commit" | `src/ui/Changes.tsx:178`, `src/ui/git-state.ts:115` | commits ticked files | Editor, dirty |
| Changes: push | "Push n commits" / "Nothing to push" | `src/ui/Changes.tsx:187` | push | Editor, upstream |
| Changes: push anyway | "Push anyway" | `src/ui/Changes.tsx:200` | confirmed push | after refusal |
| History | git icon "History" + eye (Shown — click to hide / Hidden — click to show), `div role=button` | doc Context — `src/ui/Doc.tsx:1639` | folds commit list (kept per browser) | file has history, not Team |
| Uncommitted row | 🟠 "Uncommitted changes" / "Not committed yet" +n −n (Your uncommitted changes to this file) | `src/ui/Doc.tsx:1650` | diff of working copy ↔ doc | dirty file |
| Commit row | subject · author · age · hash · +n −n (What `<hash>` changed here) | `src/ui/Doc.tsx:1674` | diff at that commit; again = doc | history open |
| Reset file | "Reset file" (Throw away the uncommitted changes…: git checkout HEAD -- file) | diff head — `src/ui/Doc.tsx:1118` | confirm, `git checkout` | Editor, working diff shown |
| DocCommit | "Commit" · "Commit + Push" · message · "Push anyway" | `src/ui/GitPanel.tsx:291`, `:294`, `:312`, `:321` | per-file commit | nobody: exported, no importer |

## Search

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Sidebar search | see Left sidebar (field, ×, names/contents, recent/mine, scope switch) | `src/ui/Sidebar.tsx:263-349` | file search | every reader |
| Scope switch | "Files" \| "RAG Search" | `/rag` page — `src/ui/RagPage.tsx:192` | Files: back to the page with the query in the sidebar | every reader |
| Check again | "Check again" | status error, Enable steps, search error — `src/ui/RagPage.tsx:66`, `:97`, `:202`, `:259` | re-reads status | as state needs |
| Copy | "Copy" → "Copied" | command blocks — `src/ui/RagPage.tsx:39` | copies command | RAG off / unindexed |
| Full guide | "Full guide" | `src/ui/RagPage.tsx:80` | guide URL | unindexed |
| Info | ⓘ (About the sync / About the index) | `src/ui/RagPage.tsx:88`, `:219`; `src/ui/Settings.tsx:971` | toggles help popup | every reader |
| Index query | input "Search the index" + "Search" | `src/ui/RagPage.tsx:233`, `:245` | keyword search | indexed |
| Hit | source link (+ "stale" tag) | `src/ui/RagPage.tsx:276` | opens file | indexed |
| Folder filters | "filter folder" · "filter filename" (Esc clears) + "i" help | folder page — `src/ui/DirPage.tsx:191`, `:196`, `:199`, `:311` | filters the list | every reader, enough files |
| Sort | clock "Newest" / "A–Z" | `src/ui/DirPage.tsx:209` | toggles order | every reader |
| ALL / MD | "ALL" · "MD" | `src/ui/DirPage.tsx:225`, `:228` | file kind | every reader |
| Subfolder | folder path `<button>` (Open dir/) | `src/ui/DirPage.tsx:264` | opens that folder page | every reader |
| File row | row + name link | `src/ui/DirPage.tsx:258`, `:280` | opens file | every reader |
| Choose page | candidate links, "← Back" | `src/ui/ChoosePage.tsx:39` | resolves an ambiguous link | every reader |

## Settings (each tab)

Nav (all tabs): Projects · Access · 👤 Users · 👥 Groups · Instance — `src/ui/SettingsNav.tsx:31-46`. Shared controls are disabled for a non-admin with (Needs the administrator…).

### Projects tab

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Sign out | "Sign out" (link-styled) | admin bar — `src/ui/Settings.tsx:470` | ends admin session | admin signed in by link |
| Info | ⓘ (Why you are the administrator / How to sign in / About …) | throughout — `src/ui/Settings.tsx:971` | help popup | every reader |
| Project list | project names (+ RO tag) | `src/ui/Settings.tsx:526` | selects project | >900px |
| Project picker | `<select>` "Project" | `src/ui/Settings.tsx:545` | selects project | ≤900px (`app.css:2153`), >1 project |
| Project name | name link | detail head — `src/ui/Settings.tsx:561` | opens project | every reader |
| Remove | trash (Remove Project `<name>`) | `src/ui/Settings.tsx:563` | confirm, removes from mdhouse | admin; not the last |
| Access | "[RW]" / "[RO]" (Make it read-only / Make it read and write) | `src/ui/Settings.tsx:505` | confirm, switches mode | admin (Viewer admin: stored mode `:498`) |
| Save project | "[unsaved]" (Save it: serve it on every start) | `src/ui/Settings.tsx:608` | confirm, saves to prefs | admin, unsaved project |
| User Access | "👥 User Access" | `src/ui/Settings.tsx:624` | `/settings/users?project=` | not reference |
| Scheduled runs | "Scheduled runs" | `src/ui/Settings.tsx:625` | Automation page | not reference |
| Name | `<summary>` "Name …" + input + "Save" · "Cancel" | `src/ui/Settings.tsx:630`, `:640`, `:653`, `:656` | renames project | admin |
| Agent Bus | `<summary>` "Agent Bus …" + Endpoint input + Default agent `<select>` + "Save" · "Cancel" · "Use instance defaults" | `src/ui/Settings.tsx:666-730` | project bus settings | admin |
| Add project | `<summary>` "Add project" + "Folder path" + ☐ "Allow editing" + "Add project" / "Try again" | `src/ui/Settings.tsx:744`, `:762`, `:778`, `:781` | serves a folder this session | admin; "Allow editing" not Viewer |

### Instance tab

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Your name | text input | Personal — `src/ui/Settings.tsx:430` | signature name, per browser | not Viewer |
| Edit link | ☐ "Edit link — ✎ beside each title opens the file in your editor" | `src/ui/Settings.tsx:813` | turns ✎ on/off | admin |
| How to set one up | link (new tab) | in ⓘ — `src/ui/Settings.tsx:835` | help page | every reader |
| Scheme | text input | `src/ui/Settings.tsx:844` | edit-link scheme | admin, edit link on |
| Auto-RW | `<summary>` "Auto-RW on/off" + ☐ "Folders under … are writable." | `src/ui/Settings.tsx:866`, `:871` | toggles auto-RW | admin, not Viewer, paths set |
| Agent Bus | `<summary>` "Agent Bus on/off" | `src/ui/Settings.tsx:907` | folds section | every reader |
| Check | "Check again" / "Check connection, list agents" / "Checking…" | `src/ui/Settings.tsx:1156` | checks bus | bus enabled |
| Default agent | `<select>` "— none —" + agents | `src/ui/Settings.tsx:1039`, `:1167` | sets instance default (confirm if several) | admin |
| Names filter | textarea + "Save filter" (Save — Ctrl+Enter) | `src/ui/Settings.tsx:1194`, `:1208` | agent list filter | admin |
| Mode | "Switch to Viewer" (danger) / "Switch to Workspace" | Danger zone — `src/ui/Settings.tsx:932` | confirm, switches instance mode | admin |

### Access · Users · Groups tabs (`/settings/users`) — see Admin / Team.

## Automation page

`src/ui/AutomationPage.tsx`, reached from Settings → "Scheduled runs".

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Review and approve | "Review and approve" / "Review and approve again" | registration — `src/ui/AutomationPage.tsx:198` | opens approval box | `canApproveReg` (admin, bus on, not exposed) |
| Revoke | "Revoke" | `src/ui/AutomationPage.tsx:203` | revokes approval | `canRevokeReg` |
| Approve this file | "Approve this file" / "…" | approval box — `src/ui/AutomationPage.tsx:220` | approves this hash | after Review |
| Cancel | "Cancel" | `src/ui/AutomationPage.tsx:223` | closes box | after Review |

## Admin / Team / login

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Directory links | user / group / project rows | `src/ui/UsersPage.tsx:80`, `:126`, `:132`, `:146` | selects entry | admin (others get an error) |
| Group filter | `<select>` "Filter by group" | `src/ui/UsersPage.tsx:140` | filters users | >1 group |
| Add user | `<summary>` "Add user" + "GitHub username" + "Look up" + "Confirm — add `<login>`" · "Cancel" | `src/ui/UsersPage.tsx:163`, `:507`, `:521`, `:535`, `:538` | adds a GitHub user | admin |
| Grant radios | No Grant · Read-Only · Read-Write per row | `src/ui/UsersPage.tsx:247`, `src/ui/team-model.ts:70` | saves grant at once | admin |
| Reveal | "Grant project access" / "Show configured access only" · "Grant access to a group" / … · "Show all users" / "Show direct grants only" | `src/ui/UsersPage.tsx:296`, `:329`, `:387`, `:432`, `:450` | shows all rows | admin |
| Grant sources | `<summary>` "Grant sources" | `src/ui/UsersPage.tsx:283` | explains effective access | admin |
| Edit groups | `<summary>` + input + "Save groups" | `src/ui/UsersPage.tsx:344`, `:354`, `:356` | sets user's groups | admin |
| Ban | "Ban `<login>`" / "Unban `<login>`" | Account details — `src/ui/UsersPage.tsx:363` | confirm, ban | admin, not the admin user |
| Members | `<summary>` "Members (n)" + member links | `src/ui/UsersPage.tsx:401` | lists members | admin |
| Team access | `<summary>` "Team access · Active/Staged…" + typed words + "Activate / Deactivate Team access" | `src/ui/UsersPage.tsx:581`, `:607`, `:609` | turns Team access on/off | owner |
| Sign in / Log out | see Top bar, Sidebar | `src/app.tsx:741`, `src/ui/Sidebar.tsx:424`, `:430` | — | Team |
| Admin sign out | "Sign out" | `src/ui/Settings.tsx:470` | — | admin by link |
| Signed-out page | "Sign in with GitHub" | server HTML — `src/server.ts:1434` | GitHub login | after sign-out |
| New project page | "← Back" · "Add new Project" | `src/ui/NewProjectPage.tsx:16`, `:25` | back / Settings add | admin (from chooser) |

## Touch-only / mobile (≤720px) controls

| Control | Label / glyph | Where it shows | What it does | Who sees it |
|---|---|---|---|---|
| Phone nav: Files | doc icon "Files" (The project's files) | bottom bar — `src/ui/PhoneNav.tsx:292` | toggles drawer (compact ↔ off) | phone, not editing, hidden while typing |
| Phone nav: Changes | git icon "Changes" + badge (What changed in this project) `<a>` | `src/ui/PhoneNav.tsx:286` | Changes view | phone, not Team |
| Phone nav: Search | magnifier "Search" (Search the files, or the index) | `src/ui/PhoneNav.tsx:292` | opens search | phone |
| Phone nav: Ask | bus "Ask" (Ask an agent about this page) | `src/ui/PhoneNav.tsx:292` | toggles AB panel | phone, AB available, not Team |
| Doc ⋯ | ⋯ (More actions) → sheet with Views chips, all doc actions with labels, Git view, ✎ | `src/ui/Doc.tsx:1347`, `:1388` | — | phone |
| Section ⋯ | ⋯ → ✎ Edit section · ↓ Add below · ⇊ Add at end · 🔗 Copy link | `src/ui/Doc.tsx:792`, `app.css:1721` | — | touch, Editor |
| Q&A form More | "More ▾" | `src/ui/QaEditor.tsx:235` | shows secondary actions | touch |
| Q&A form Cancel | "Cancel" (instead of "ESC") | `app.css:2370` | — | touch |
| Q&A strip toggle | "Filter · n ▾" | `src/ui/QaStrip.tsx:104` | — | touch ≤720px |
| Settings project picker | `<select>` | `src/ui/Settings.tsx:545` | — | ≤900px |
| Scrim | — | `src/app.tsx:883` | closes drawer | ≤720px |
| Always-visible on touch | `#`, 💬 c-btn, 🎯 (0.55), +V view chips, new-file | `app.css:1722-1736`, `:2061` | — | touch |

## Keyboard shortcuts

| Key | Where | What it does | Source | In About dialog |
|---|---|---|---|---|
| Ctrl/⌘+B | anywhere (even in fields) | cycle sidebar | `src/app.tsx:561` | yes |
| `/`, Ctrl/⌘+K, Ctrl/⌘+P | not in a field | open sidebar, focus search | `src/app.tsx:574` | yes |
| `?` | not in a field | toggle About dialog | `src/app.tsx:568` | yes |
| `e` | document | editor page | `src/ui/Doc.tsx:531` | yes |
| `x` | document | external editor (`edit:`) | `src/ui/Doc.tsx:534` | yes |
| `a` | document, AB on | open Agent Bus panel (does not close) | `src/ui/Doc.tsx:501` | yes |
| Esc | sidebar search / folder filters | clear | `src/ui/Sidebar.tsx:276`, `src/ui/DirPage.tsx:318` | yes |
| Enter | sidebar search, RAG scope | open `/rag` | `src/ui/Sidebar.tsx:277` | no |
| Esc | About / New file / AB panel / Info / Project ▾ | close | `src/ui/AboutModal.tsx:14`, `src/ui/NewFile.tsx:88`, `src/ui/AgentBusPanel.tsx:284`, `src/ui/Settings.tsx:994`, `src/ui/PageHead.tsx:117` | yes |
| Tab | New file dialog | focus trapped in dialog | `src/ui/NewFile.tsx:93` | no |
| Enter / Space | tree folder count, History, Info | activate | `src/ui/Tree.tsx:105`, `src/ui/Doc.tsx:1640`, `src/ui/Settings.tsx:997` | no |
| Ctrl/⌘+Enter | Q&A form | save (in a 💡 form: the button it was opened from) | `src/ui/QaEditor.tsx:169` | yes |
| Ctrl/⌘+Shift+Enter | Q&A form | save, open next open question | `src/ui/QaEditor.tsx:171` | yes |
| Alt+1…9 | Q&A form | press numbered action | `src/ui/QaEditor.tsx:174`, `:51` | no |
| Alt+E | Q&A / Add form | open file at the line in `edit:` | `src/ui/ExternalEdit.tsx:5` | yes |
| Esc | Q&A / Add form | cancel | `src/ui/QaEditor.tsx:162`, `src/ui/AddEditor.tsx:84` | yes |
| Ctrl/⌘+Enter | Add form | add as last kind used | `src/ui/AddEditor.tsx:91` | yes |
| Ctrl+Shift+Space | Q&A form, AB panel | voice start / accept | `src/ui/QaEditor.tsx:152`, `src/ui/AgentBusPanel.tsx:252` | no |
| Esc (listening) | voice | cancel dictation | `src/ui/QaEditor.tsx:157` | no |
| Ctrl/⌘+Enter | AB panel | [1] Send | `src/ui/AgentBusPanel.tsx:289` | panel says so |
| Alt+1…5 | AB panel | press numbered action | `src/ui/AgentBusPanel.tsx:294` | panel says so |
| Ctrl/⌘+S | editor page (edit and preview) | save | `src/ui/EditorPage.tsx:129`, `:248` | no |
| Enter / Esc | git commit message inputs | commit / close | `src/ui/GitPanel.tsx:205`, `:307` | no |
| Ctrl/⌘+Enter | Changes message, Settings names filter | commit / save filter | `src/ui/Changes.tsx:175`, `src/ui/Settings.tsx:1201` | no |
| Enter | Settings name / scheme inputs | blur = save | `src/ui/Settings.tsx:441`, `:856` | no |
| double-click | Q&A item row / glyph | toggle 🎯 | `src/ui/qa-page.ts:168` | no (in 🎯 tooltip) |

## Observations

- Duplicate, same screen: doc favorite ★ in the title (`src/ui/Doc.tsx:1330`) and ★ in the actions (`:1222`), both desktop, both toggle the same mark; a third in the tree (`src/ui/Tree.tsx:173`).
- Duplicate About: logo button in top strip, sidebar, folder h1 and doc h1 (`src/app.tsx:801`, `src/ui/Sidebar.tsx:209`, `src/ui/PageHead.tsx:205`, `src/ui/Doc.tsx:1324`); with the sidebar on, two show at once.
- Duplicate commit paths in one git view: "Commit (n)" = `git commit -a` (`src/ui/GitPanel.tsx:140`, not on Changes tab) vs Changes "Commit n files" (`src/ui/Changes.tsx:178`); push labels "Push" / "Push n commits" / "Push anyway". `DocCommit` (`src/ui/GitPanel.tsx:239`) is exported, never imported.
- Same verb, different meaning: "✗ cancel" closes the question as 🚫 (`src/lib/qa-html.ts:94`, `src/ui/QaEditor.tsx:37`) beside the form's "Cancel"/"ESC" that only closes the form (`src/ui/QaEditor.tsx:230`).
- Same 💡 verdict, four words: ✓ agree / ✓ accept / ✓ Accept all n / (form) ✓ agree (`src/lib/qa-html.ts:91-93`, `src/ui/Doc.tsx:847`); "done" means three things: "✓ done" (finish picking, `src/lib/qa-html.ts:225`), "✅ done" (issue fixed, `src/ui/QaEditor.tsx:26`), "✅ settled" (question, `:17`).
- Close a question, three labels: ✅ settled (question form) vs ✅ done (issue form) vs 🚫 drop / 🚫 reject (`src/ui/QaEditor.tsx:17-27`).
- Tab label "My" in the sidebar (`src/ui/Sidebar.tsx:40`) vs "Mine" in head tabs (`src/ui/PageHead.tsx:12`); favorites "Favs" vs "Favorites" vs "★ Remove from favorites" (`src/ui/Doc.tsx:1075`).
- Label ≠ action: sidebar compact "Search (/)" cycles the sidebar, focuses nothing (`src/ui/Sidebar.tsx:233`); green `?` "click to edit the answer" unpicks a radio answer instead (`src/ui/qa-page.ts:137`); Favorites folder row only switches to the Files tab (`src/ui/Sidebar.tsx:479`); folder name `name/` goes to the list or to the git view depending on where you are (`src/ui/PageHead.tsx:206-214`).
- Glyph-only, meaning only in a tooltip: ↻ (`src/ui/GitPanel.tsx:72`), 🎯, 💬, item glyphs (`src/lib/qa-html.ts:66`, `:70`, `:119`), MD/ALL (`src/ui/Sidebar.tsx:229`), H3 (`src/ui/Doc.tsx:1441`), logo = About; Q&A `data-tip` tooltips are turned off on `hover: none` (`src/styles/app.css:1741`).
- Look like buttons, do nothing: "ticket pending", "waiting on agent" pills (`src/lib/qa-html.ts:227`); AB recipient chips (`src/ui/AgentBusPanel.tsx:315`).
- Hover-only, unreachable on touch: tree ★ / mute (`.row:hover .marks`, `src/styles/app.css:498`, no touch rule); "Project ▾" opens on hover for a mouse only, touch has the click (`src/ui/PageHead.tsx:135`).
- Hidden gesture only: double-click = 🎯 (`src/ui/qa-page.ts:168`); Alt+1…9, Ctrl+Shift+Space and Ctrl+S are not in the About shortcut table (`src/ui/AboutModal.tsx:66-140`).
- Buttons that navigate (not `<a href>`): Tree folder count `span role=link` (`src/ui/Tree.tsx:95`), DirPage subfolder `<button>` (`src/ui/DirPage.tsx:264`), sidebar project name (`src/ui/Sidebar.tsx:210`), gear (`src/app.tsx:745`).
- "Copy link" (`src/ui/Doc.tsx:1253`) gives no feedback; section "Copy link" says "Copied" (`src/ui/Doc.tsx:872`) and is touch-only.

## Screenshots

Scratch safe-smoke, fixtures: README, `qa-playground.md`, an issues file, a brainstorm — [shots/](shots/):
Q&A [light](shots/qa-light-0.png) · [light, threads](shots/qa-light-2.png) · [dark](shots/qa-dark-3.png) · [390](shots/qa-390-1.png) ·
issues [light](shots/issues-light-0.png) · [390](shots/issues-390-0.png) · [brainstorm](shots/brainstorm-light-0.png) ·
Run Flow [light](shots/flow-light-0.png) · [390](shots/flow-390-0.png) · [document](shots/readme-light-1.png) ·
[settings](shots/settings-light-0.png) · [git, dark](shots/git-dark-0.png)
