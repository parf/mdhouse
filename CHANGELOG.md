# Changelog

## Unreleased

- Documents: click an image shown smaller than its size to open it full width (a tall one scrolls); a click, Esc or × closes it.
- Documents: links inside a document open in the app again instead of reloading the page, and `#heading` links scroll smoothly — the click handler was never attached when the page first loaded.
### Added

- **Plan something new** on the Run Flow page: pick New feature or Business idea, name it, and **Create brainstorm** makes `Plans/<name>/BRAINSTORM.md` from the template and opens it. A name already taken offers **Open existing brainstorm**.
- A brainstorm page shows a bar with "N of M answered", **Send to AI** and **Generate plan**. The AI acts only on a button; while it works the bar shows "AI is writing…", and the page refreshes with its changes. Without Agent Bus, a default agent or a running agent, the bar says so — with a link to set up a default agent.
- Brainstorm bar: **Ask more questions** adds a Grill-Me round of up to 3 questions once a plan or round exists; rounds repeat until the AI writes "No more questions", which the bar then shows. **Hide N unanswered** folds Grill-Me questions you skipped — never template questions or ones you answered, "don't know" included; the file stays as it is.
- Brainstorm bar: **Finish brainstorm** once a plan exists — the AI carries the answers into the plan, keeps the brainstorm as the archive and marks it Finished; the bar then shows it finished and offers no more AI steps. **Generate plan** goes once a plan exists; **Send to AI** then proposes plan changes as 💡.
- **✓ Accept all N** on a section heading with two or more open 💡 agrees to each of them. If the file changed meanwhile it stops, says how many were accepted and reloads the page.
- **Run Flow** is one screen of buttons in sections — Plans · Issues · Docs · Work report. **Detect issues** has the AI review the commits since the last review into today's issues file; once you ✓ / ✗ them, **Resolve N issues** has it act on your decisions. **Write documentation**, **Update documentation** and **Work report** start in one click. A button that cannot run says why. The catalog's runner stays behind **All flows**.
- Run Flow: **Plan the project** starts (or opens) a brainstorm for the whole project's plan, `Plans/README.md` and `Plans/TODO.md`, from a new Project template. **Work report** covers what the team did since the last report, per person and overall; **This week** covers the last 7 days.
- [UI/UX Principles](agents/skills/ui-ux.md) now ship with the agent guide and review checklist.
- Agent docs: `agents/flow-steps.md` tells the agent what each Run Flow step does and where it writes.
- Automation: **New automation** sets up a Run Flow step on a schedule — Detect issues, Update documentation, Code review or Feature delivery, at a time of day (weekdays, Fridays, every day) or a custom cron. It writes `.mdhouse/automation/<step>.json` and runs once an administrator approves it; each run sends the step to the project's default Ask AI agent, as its button does. Resolve and Write documentation never run on a schedule. Run Flow's ⏰ beside a step opens it with that step picked.
- Run Flow → Plans: **Plan the project**, the new plan's name — a large field — and **Create brainstorm** share one line; New feature / Business idea and the plan's path sit under it.
- Run Flow: **Work report** has two kinds. **Code review** (since the last one, or **This week**) says what each person did on every branch and puts the errors it finds into today's issues file to triage and resolve. **Feature delivery** says what landed on the main branch in the last 7 days, in plain words, into `Plans/reports/delivery/`.
- Agent docs: `agents/plan-dialog.md` tells the agent what each brainstorm step does; plan templates ship in `agents/templates/plan/`.
- Help shows the local URL for agent instructions.
- **Ask AI sets itself up on first launch**: with Agent Bus on and no default endpoint or agent, mdhouse starts an assistant (the first Agent Bus launcher whose runtime is installed: Claude, Codex or OpenCode) in `~/mdhouse`, in the tmux session `mdhouse` on its own server (`tmux -L mdhouse attach -t mdhouse`), and makes it Ask AI's default once it is reachable on the bus. Explicit settings are kept; without the bus, a launcher or tmux nothing changes.
- **Settings → Instance → Agent Bus** shows the command that attaches to the local assistant's tmux session (`tmux -L mdhouse attach -t mdhouse`). Before first launch has set the session up, it says so.
- Agent Bus: the macOS socket directory `/usr/local/var/run/agent-bus` is searched too.

- Server: Team projects can be set Public (read-only) for visitors without GitHub sign-in: `POST /api/team` `action: 'public'`. Guests read only Public projects — documents, tree, search, files and live updates — and nothing else; without a Public project sign-in works as before.
- **New Markdown file** appears beside the view shortcuts when you hover over a document's breadcrumb. Name the file and it opens in the editor. `.md` is added when the name has no Markdown suffix.
- **Public** in **Settings → Access → project → Groups**: No Grant or Read-Only for visitors without sign-in. A visitor of a public project reads it with a **Sign in** link where Settings would be, and no write controls.
- Server: `POST /api/new-file` creates an empty Markdown file in an existing folder, with the document write checks; an existing name is never overwritten.
- **Next ❓ (n)** at the end of the Q&A strip and under an item after each save — a reply, Accept, Dismiss, a pick, Confirm picks: n open questions and issues; it opens the next one below, then from the top. Ctrl+Shift+Enter also starts from the top after the last one.

### Changed

- Q&A options show 🌟 and ⭐ alone (Recommended / Runner-up on hover); forms that do not answer say what they do above the field — ✎ Edit reply, 💬 Comment, 💬 Comment and select, 💬 Reply under a task.
- A 💡's **✓ Accept** and an any-of question's **✓ Confirm picks** show as ✓ `Ctrl ↵` (the name is in the tooltip); Ctrl+Enter presses them while focus is on that item's buttons or options.
- A filed ticket (`💬👾 🎫FAC-123 → 👥team`) reads **🎫 Ticketed to 👥team · FAC-123**; the ID is text until a tracker address is configured.
- Q&A forms: **Discard draft?** shows the draft with **Keep** first; handing the file to your editor shows **External editor · Opened <file>** with Back and Close; a microphone that fails says so in red with an alert triangle and keeps your text; after a save the line reads **✓ Saved** On this page only, with Next ? (n) and **Ask AI** at the right.
- Q&A replies are chat bubbles without a colored side rail: a person's (👤, 👥, 📡, or unsigned) on the right in blue, an agent's 👾 and its 💡 on the left in purple; an agent's record (`→ abc1234`) stays a plain grey line.
- ＋ Add form: rounded tabs under the field like the Q&A form — ¶ Text · ? Question · 💡 Tip · ❝ Quote · 🔴 🟠 ⚪, ⋯ More (!? Disagreement · 💬 Answer · ↗ Open in editor) and Esc. Questions and disagreements show as amber `?` and `!?`; the file still gets ❓ and ⁉️. The 👤 box is gone: a quote is signed when Settings → **Sign my replies and quotes** is on (off by default, so new quotes are unsigned until you turn it on).
- Checklists: **💬** at the end of a task — checked or not — opens a reply form under it; the reply is saved as a quoted 💬 under the task and the box stays as it is. In a quote, `> [ ] x` is a task too — the same as `> - [ ] x`; a reply turns a one-line `> - [ ] x` into `> [ ] x` with the reply on the next line. It shows on hover and keyboard focus, always on touch. An unchecked task has an amber left edge. A page older than the file says so and keeps your text; a read-only folder refuses.
- Ask AI matches the approved design: **To #agent ▾** once at the top (Choose agent when nobody is picked; an offline agent listed greyed), Send is `Ctrl ↵` hanging under the note with `🎯 n` beside it. Your messages sit on the right in blue with the time and 👤, agent replies on the left in purple starting with the robot. Waiting is grey text; errors are red with an alert triangle and a way on — Connection settings, Choose another agent, Copy link — and the note is kept.
- Brainstorm bar: a card with the step's title (Answer the questions · Draft the plan · Plan ready), "N of M answered · Round N", and tabs under it — **Ctrl ↵** sends the answers (Ctrl+Enter on the page too), Generate plan, Ask more questions, Finish brainstorm; the next step is the filled one. While the agent works its name says what it does. An amber left edge while it waits on you.
- Flow run bar: the step and its state in words; a required item still missing or unanswered gets an amber left edge, with Mark supplied / Mark answered as links. ✓ Done · ⛔ Blocked · ✕ Failed hang under the note, Cancel run at the far right; it then asks "Cancel this run?" with Confirm cancel and Esc. A finished run shows ✓ Done and the step.
- Q&A uses amber `?` and `!?` for open questions and disagreements. The question count comes first. Selecting an item keeps its severity visible on the left.
- Q&A form keys: **Alt+1 now dismisses** (it used to close the question ✅ or accept a 💡); Alt+2 Elaborate · Alt+3 Ticket · Alt+4 Defer. Each action shows its digit beside the label, and ⋯ More spells out **↗ Open in editor** `E`. Ctrl+Enter stays the default (Reply, or ✓ Accept on a 💡). Alt+5 (partial answer) and Alt+8 (an option's Reply) are gone; Alt+9 still selects 🎯.
- README and the Agent Bus page: new screenshots of the current buttons (the Q&A form's tabs, ✎ · ＋ Add, Ask AI's one Send).
- Git: the server no longer offers `POST /api/git/commit` (`git commit -a`) or `/api/git/commit-file`; every commit goes through the Changes tab (`/api/git/commit-files`), which commits only the files it listed and you ticked.
- Settings: per project an **Allow editing** switch (was `[RW]` / `[RO]`) and **Save project** (was `[unsaved]`). Automation: **Approve this version** · **Revoke approval** (were Approve this file · Revoke). About: the shortcut table adds `Alt+1…9`, `Ctrl+Shift+Space` and the editor's `Ctrl+S`.
- Git view: **Commit n files…** opens the Changes tab — each file seen, with its diff and tick, before it goes (was Commit (n), `git commit -a`); **Push n** (was Push / Push n commits), off with "Nothing to push"; a repo with no origin turns Pull and Push off and says how to add one; **↻ Check origin** (was ↻). A document's **Discard changes to <file>** (was Reset file). The phone ⋯ sheet's Git view is gone — the bar's Changes covers it.
- Plan dialog bar: **Send answers** (was Send to AI); the next step is the one filled button. Run Flow: **Custom run** → Preview → **Run** (were All flows, Confirm run); the run target **Folder** (was Directory); the flow bar's outcome **✅ Done** (was ✅ Complete).
- Ask AI panel: one **Send** (`Ctrl ↵`) — the page URL and the note; the page's 🎯 items go with it by themselves, `🎯 n` beside Send (nothing at 0). Send note, Do 🎯, Resolve and Review are gone, with Alt+1…5. The recipient shows once at the top; a chip opens the picker; an agent not running cannot be picked. `a` opens and closes the panel; the phone bar says **Ask AI**.
- Q&A item rows: a visible **💬 Reply** at the end of every open item's row (on a question with options it replaces the row's comment 💬; options keep theirs); **✎** edits a reply, the agent's records stay read-only; an answered question's green ? is status only, **Change answer** opens the form with the pick kept; "waiting on agent" / "ticket pending" are plain tags; the row 🎯 shows faint, tooltip `just doubleclick`; a double-click selects every interactive item kind again, 📌 decisions too. The strip starts with **❓ n waiting on you**. After a save, a line under the item: `Saved to <file> · not sent to the AI` · Next ❓ (n) · Send.
- The Q&A form: the mic stays inside the field at its bottom right; the actions hang from the field's bottom edge as rounded tabs, at the left — blue 💬 `Ctrl ↵` · red **✕ Dismiss** · 🔍 Elaborate · ⋯ More — and `Esc` at the right edge; on a narrow screen one row still (⋯ for More). ⋯ More opens a second row (🎫 Ticket · ⏸️ Defer, ✎). The Reply tooltip names Ctrl+Shift+Enter (Reply and next), on hover and on focus. The `[ ] 👤` sign box leaves the form: Settings → Sign my replies.
- Sidebar and search: tabs **Mine** · **Favorites**; a **.md | All** switch (sidebar and folder page) replaces MD / ALL; search scope **Files | Index**; compact's Search opens the sidebar with the field focused; the project chooser keeps **＋ Add project…** (Create new Project… goes until the page exists); **Sign out**. The tree's folder count, the sidebar's project name, a folder page's subfolder and the ⚙ gear are real links (new tab, middle click); the gear's Close returns to the page before Settings (`/` when Settings was the first page).
- An option's comment form: **💬 Reply** only — with text it writes the comment and selects the option; Alt+8 does the same. "Save comment and select" goes.
- A heading: **＋ Add ▾** (after heading · at end) replaces ↓ ⇊. `#` copies the section's link on every device and says **Copied**; the touch-only 🔗 Copy link goes. Add as: ¶ text · ❓ question · 💡 tip · ❝ quote with a 👤 sign box (my quote is ❝ + 👤, still the first default) · new **🔴 🟠 ⚪ issue** (`- 🔴 …`); ⁉️ disagreement and 💬 answer behind ⋯.
- A page's title: **★ ▾** — a plain ★ click favorites the document; ▾ puts the page (and a document's folder) in view 1 or 2 and shows the views that hold it. The V1 / V2 chips on the title and the breadcrumbs go. One About logo, in the sidebar head (the top strip when the sidebar is off). A missing favorite's button says **Unfavorite**.
- Document toolbar: **✎ Edit** first, with its word · **↗ Open in editor** (was a second pencil) · **Ask AI** with its word · one **Changes** toggle, patch | marked beside it when on · Copy link · **⋯** with Width and Mute. The title's ★ is the only star on a desktop.
- Every form's send button is its icon and key, no word: **💬** `Ctrl ↵` is Reply, Comment or Save changes (its name and tooltip say which; 💬 alone on touch); the add editor's default kind is its glyph and `Ctrl ↵`. Cancel is one **`Esc`** button; a draft still asks first. On a 💡, 💬 Reply opens the field under the row and the row's ✓ Accept / ✗ Dismiss stay: each takes the typed text as the reason.
- Tree rows: **⋯ File actions** (★ Favorite · Mute) on every Markdown row, in the compact sidebar too, by touch and keyboard (↓ ↑ in the menu, Esc closes); it replaces the ★ and Mute that showed only on hover in the open sidebar.
- Head tabs: a document's title row shows **Changes n** · **Flows** · **⋯** (Recent, Mine, Commits, Tracked) instead of **Project ▾**; on a folder page **GIT** is a group mark, not a link (Recent opens the git view), **Files** is **Tracked** and **Run Flow** is **Flows**. The addresses stay.
- Q&A buttons say one word per verdict: **✓ Accept** · **✗ Dismiss** (closes the item) · **💬 Reply**; **✓ Confirm picks** on a pick-several question; an option's **Save comment and select**. The file keeps the words it had (`agree`, `cancel`, `accept`, `ignore`, `done`).
- The Q&A form, desktop and touch: **💬 Reply** (the default; empty, it answers as it is — a 💡 accepted, else the question ✅) · **🚫 Dismiss** · **🔍 Elaborate** · **⋯ More** (🎫 Ticket · ⏸️ Defer, ✎, sign). A 💡's form: **✓ Accept** (the default) · **✗ Dismiss** · **🔍 Elaborate**; every action takes the typed note. No button or key sets ⏳ any more (Alt+4 is gone); Done, Partial and 🎯 stay as Alt+1, Alt+5 and Alt+9.
- The Q&A form's **Cancel** (Esc) asks "Discard draft?" when the text would be lost.
- Access tables put grant names in column headers. One click on a radio saves, with separate colours for Read-Only and Read-Write.
- A project's Access page shows its folder path beside the name; the separate Folder details section is gone.
- On a document, `e` opens the mdhouse Markdown editor and `x` opens the external editor.

- **Edit** opens the whole source on its own page (`<doc>?edit`) instead of in the document: Markdown styled in place, with its marks and link targets shown only on the line you are on. **Preview** shows the unsaved text rendered — tables, diagrams, wikilinks and Q&A — read-only; back in the editor the cursor and scroll are where you left them. **Save** / Ctrl+S keeps you on the page; **Back to document** keeps unsaved text as before. Ticks, answers and section inserts stay on the document page.

- The project README and `mdhouse docs` now point agents to one guide, `agents/README.md`.
- The planning guide for agents covers project layouts, naming, feature brainstorming, tasks, archives, and large-project constitutions.

### Fixed

- Q&A form: after a refused save (the file changed, or the project is read-only) focus returns to the field, so Esc works without clicking back into it.
- Phones: a tapped ❓ keeps its full touch area (the hover tooltip took it); the add form's 👤 sign box is 44px tall; hover tooltips show only where hover is real.
- `mdhouse <dir> --name …` on a fresh start: the launcher and the first page show the name, not the folder's (a slow disk let the daemon answer first).
- Agents can read project Markdown at the same document URLs that open the app in a browser.
- Installed agent docs start at `/agents/README.md` and return Markdown with working relative links.
- Agent Bus uses the bare `#mdhouse` name. RAG sync accepts bare provider names and uses the daemon's canonical names to verify replies and existing source bindings.
- The project chooser shows Add and Create only to instance administrators in Workspace mode.
- File and Git changes refresh only the tabs showing the affected project.
- Long document titles get the space they need. The project links move into a Project dropdown when the full row would wrap.
- Blue 🔵 notes in Markdown Q&A use the full row width and no longer overlap the next item.

## 2.3.4 — 2026-11-20

### Added

- Team access: **Settings → Users** manages GitHub accounts, bans and per-project RO/RW. **Settings → Groups** shows each group's members and project grants. The permissions editor shows configured grants and effective access. **Use group access** restores inheritance. The first confirmed user becomes the Team administrator. The owner activates Team access after configuring GitHub sign-in and grants.

- Nested Team projects have independent grants. Each separately served child opens through its own project and stays out of the parent listing and URLs. Team preserves the boundary when the child is unserved or the server restarts.

- Wikilinks: `[[page]]`, `[[path/page]]`, `[[page|label]]`, `[[page#Heading]]` link to a page of the same project — from the document's folder, then the root, `.md` optional; a bare name is the one page of that name anywhere in it. A page that is missing, or a name several pages share, is marked, and a click opens **Where to go?** — every file of that name in the project, by place: this folder, its parent, its subfolders (`done/` and `wiki/` first), the root, elsewhere; then same name, any case, similar — or none and the way back; nothing guessed or created; a relative link to a missing file of any type opens it too and offers that type only; a page added or renamed shows at once. Not in code; `![[embeds]]` stay text

- Project chooser: `Add new Project…` (Settings' Add project, its path field focused) and `Create new Project…` under a separator, apart from the projects; Create opens a page that says what creating a project will ask — not available yet, it creates nothing

- Changes: one place per project for uncommitted files (`?git=changes`) — each file's state and diff, a tick each (untracked files start unticked), a message and a button that says what it commits ("Commit 2 files" / "Commit README.md"); Push is its own step, shown only when the branch has a remote branch. A document shows one status chip ("modified · Changes") that opens Changes for that file, in place of Commit / Commit+Push and "uncommitted file". Read-only projects and a Viewer see files and diffs only

- Edit complete Markdown source with CodeMirror, atomic stale-checked saves and retained drafts when the file changes or becomes read-only

- Viewer mode: `mdhouse --viewer` makes every project read-only and refuses every write from the web (documents, git, marks, author name, Agent Bus send); `--workspace` or `mode` in Settings' API (a `mdhouse admin` session — a Viewer has no local administrator) switches back; projects keep their RW/RO; an unreadable prefs.json counts as a Viewer. A Viewer's prefs.json is version 3 — an older mdhouse finds no write grant in it ([Viewer](doc/access.md#viewer--read-only-for-everyone))

- Viewer UI: while mdhouse is a Viewer the page drops every control that changes anything — marks, the Agent Bus button and panel, the ✎ edit links, "Your name", the per-project RW/RO toggle — shows a `Viewer — read-only` badge instead of per-project RO, and a refused write says so; Settings has a Workspace/Viewer switch for the administrator (a Viewer needs `mdhouse admin`)

- Run Flow: the last tab of every page header (document, folder, git view) opens the Run Flow page — `Run flow on: Page · Directory · Project` from where it was opened, then a package, a range (since the last run or from a commit), a preview and Confirm; the run is on that target (its commits only, recorded in the run), and a flow made for another target says so before any preview; a Viewer or a read-only project is told why there. The run document has a bar to supply evidence, answer questions and Complete, Block, Fail or Cancel it; a finished run records its last commit so the next one starts there

- Run flow lists every analysis-only package that names a commit range in its evidence, not one hard-coded flow: `docs-refresh-verify` (docs drift over a commit range), `project-review` and `engineering-delivery-sync` run beside `recent-commits-review`; a run that is not the host's own says why instead of showing a bar

- Flows (server): `/api/flow/catalog`, `/api/flow/preview`, `/api/flow/start`, `/api/flow/event` — start a flow on a project (Review recent commits, Review a project or subsystem, Refresh and verify documentation, Compare requirements and delivery); the run document lands in `Plans/flows/runs/<flow>/`; a first run asks for a baseline commit; one open run per flow; the run page records evidence, outcomes and cancel, keeps your Findings and Checks, and a complete run moves its `Plans/flows/<flow>.md` `last-commit-id` so the next run starts there. A run document edited by hand can't be acted on; one started on another machine (or before its key was lost) is read-only

- Scheduled flow runs: a project's `.mdhouse/automation/<id>.json` runs its analysis flow on a timer once this machine's administrator approves the file (`POST /api/automation/approve`) — an Agent Bus schedule on `#mdhouse@<host>`; a changed file stops firing until approved again; approvals and run history live in that record's bus KV

- Automation page: `/<project>/?automation` (and Settings → the project → Automation) lists a project's scheduled runs — the pipelines its team keeps in `.mdhouse/automation/`, when each runs in words and UTC, whether this machine approved the file as it is now, the last five runs; an administrator reviews what an approval lets run before approving, and can revoke; everyone else reads

- Agent Bus out of the box: a new mdhouse config starts with `--agent-bus auto` — on while the login's Agent Bus socket exists, checked again on every request; an existing config keeps its value and an older mdhouse reads `auto` as off; the start line says `agent-bus: on — <socket> (found)`, `auto — not installed (no <path>)` or `off — found <socket>: mdhouse --agent-bus on`

- Agent Bus control: an owner's agent can list the projects and open browser tabs, and send one tab to a Markdown document (topic `mdhouse.ctl`, `inventory` / `open`); reads only, one tab only, a tab with unsaved editor text stays; `mdhouse --ab-control <regexes|off|reset>` narrows who may

- Per-project Agent Bus endpoint/default editors with server-only credentials, root-aware routing and visible unavailable targets; Settings reads config without connecting

- Local browser administration through `mdhouse admin`: single-use terminal sign-in links, session logout/revocation, and administrator-only instance settings and project removal

- Add an existing project from administrator Settings with an explicit RW/RO choice; new projects stay session-only until separately saved

- Confirm project RW/RO in Settings with live write controls; explicit RO overrides automatic write access, with conservative version-2 prefs migration preserving existing access

- Save an already open session Project from Settings with confirmation, retaining its name and direct access; automatic write access stays conditional

- Optional Project names through `--name` and administrator Settings, with live labels and reset; unsaved-project names stay temporary until the project is explicitly saved

- Settings now groups Projects with selection/details, current access and persistence; browser and all-project options are clearly separate, and served-project terminology is consistent

- One search with a scope switch: `Files | RAG Search` on the sidebar's search box and on the `/rag` page — Files is the search as before, RAG Search searches the project's RAG index (Enter opens `/rag?q=…`, which still works as an address); on a phone the search box, results and the switch are 44px targets

- RAG search page: the search scope switch opens `/rag` — the project's index status (source, last sync, confirmed/total) and a keyword search with cited hits (file, lines, heading, query words marked); when RAG is not set up it explains step by step how to enable it

- Standalone `mdhouse-rag-sync` previews local Markdown coverage, explicitly applies finite owner-configured sync and runs scoped searches; paid queries require an explicit flag; each sync resends files with no confirmation; `sync --until-done` repeats with back-off until every file is confirmed; no background sync

- `mdhouse-rag-sync sync` registers its source (one folder per namespace/table) and keeps its latest run and the last 200 runs in the KV of `#mdhouse@<host>`, with one agent-log line per run; a sync for another folder, FileScan or RAG is refused before anything is sent

- `mdhouse-rag-sync sync --until-done` gives up after three rounds in a row at its 15 min wait with nothing more confirmed, and lists the root, plans and reads the owner configuration again every round, so a changed or incomplete listing stops it

- `mdhouse-rag-sync search` cites a small file's record with `lines` and `heading_path` computed from the local file; a file changed since indexing marks the record `stale` instead

- Phone navigation: below 900px on a touch screen a bar at the bottom has four labelled places — Files, Changes, Search, Ask — the current one marked, Changes with the number of changed files; Ask appears only on a page an agent can be asked about, the bar steps aside while you type, and the top strip's magnifier moves into the bar as Search

- Sidebar `MD | ALL`: the button appears on the Files tab and switches the tree between Markdown and every project file (as the folder page's ALL lists them). Other files open in their own viewers, folder counts follow, added and removed files show at once, and the choice is remembered

- Browse gitignored Markdown with Show ignored, direct folder navigation, or folders selected in V1/V2; selected folders also appear in main/default while each V tab keeps its own selection

- A document's title row has its project's tabs, as a folder page does: GIT · Recent · Mine · Changes · Commits · Files beside ⚙ (not on a phone, which has its bottom bar)

- A document's title has a ★ beside its +1/+2 view chips: filled and yellow when the file is a favorite, an outline on hover otherwise; the ★ in its actions is yellow when set, as in the sidebar

- Settings → Your name: each browser signs its Q&A replies and quotes with its own name (a cookie, attribution only — no access); with none set, signing works as before

- Settings → Edit link has a Scheme field: the ✎ link opens `<scheme>:/path:line`, `edit` by default — e.g. `mdedit` for Typora next to `edit:` for your common editor; web and executable schemes (`javascript`, `http`, `file` …) are refused

- mdhouse's own documentation is always served, read-only, as `_mdhouse` (`mdhouse reference` in Settings): no write controls, edit link or agent requests on it, and it cannot be removed or added as a project

- The reference also carries the plan convention (`plans.md`), an index (`README.md`) and the shareable Q&A skills and markup references (`skills/`)

- Agent reference guide for plans, glyphs and markup. Start at `/agents/README.md`.

- `mdhouse docs` prints the one line to paste into a project's `AGENTS.md` (it points at `for-agents.md` on GitHub), then the installed reference path and the local raw URL for offline use (`--path`: the path alone)

- Shared flow-package validation and loading, with four Feature/delivery authoring packages and synthetic examples; flow execution is not included

- Pure analysis-run state transitions and deterministic unsaved Markdown previews validate bounded caller assertions; no analysis execution, filesystem writes, real approvals or scheduling are included

- Recent-commits and incoming-change authoring packages include factual summaries, risk/task reports, PR feedback/readiness and separate merge-approval declarations; execution remains future work

- Four Engineering authoring packages cover release readiness, architecture/ownership, project health and onboarding/handoff, preserving missing evidence and unknown status; execution remains future work

- Engineering authoring packages now also cover incident/regression, delivery sync, API/schema impact and maintenance/debt, with evidence-limited synthetic examples and no execution

- Five Documentation authoring packages cover deep subsystem docs, refresh/verify, audience overviews, documentation architecture and trust reports, with synthetic examples; execution remains future work

- Five Business authoring packages cover overview, strategy, market/customer evidence, KPI review and decision memos, separating evidence, assumptions and pending decisions; execution remains future work

- Five Ideas authoring packages cover clarification, research/synthesis, prioritization, experiment design and project proposals while retaining source history, assumptions and unresolved questions; execution remains future work

- Five Finance authoring packages cover budget/forecast, variance, unit economics, cash/runway and document review with inspectable scenario formulas and evidence gaps; no financial actions or execution are included

- Five Legal authoring packages cover contracts, obligations/renewal, policy comparisons, change impacts and counsel briefs with supplied-source uncertainty and qualified-review stops; execution and legal actions are not included

### Changed

- Settings opens on Projects. Project settings show the folder, file access and startup first. Add project opens on request, including from the project picker. Instance includes Personal browser settings and a Danger zone for Mode with the recovery command.
- Users, Groups and project Access are directly available from the Settings menu. The details show configured grants first, with effective limits beside them. Expand to find a project or person without a grant. Permission edits have Save and Cancel, and Team setup details open from the status line.

- Settings shows **Administrator** once, with the local access explanation behind ⓘ.

- Agent Bus panel: the default button reads `[1] Send` (every button `[n] …`, Alt+n as before); a sent message shows its note without an "Updated — reply" heading — other actions still name themselves

- R3 and later distributions use the PolyForm Strict License 1.0.0, copyright Sergey Porfiriev; earlier releases retain their distributed licenses

- Local install = administrator: with no users configured, a request reaching mdhouse from this computer (loopback, a local proxy included) needs no `mdhouse admin` sign-in

- Served on a network address (`--host 0.0.0.0`, a LAN IP) with no users and no `--allow` list: every project is read-only — edits, git, flow runs, Agent Bus sends, author and marks are refused — and the start line says why. To write again, add a user (`mdhouse user-add <login>`) or an allow list (`mdhouse --allow <cidr,…>`); `--host-name` and a `/0` allow entry don't count. A reverse proxy on this host binds loopback and works as before ([Access](doc/access.md#network-address--read-only-without-a-policy))

- Secrets leave `prefs.json`: the Agent Bus token, project Agent Bus credentials and Basic users' password hashes are kept in `secrets.json` (0600) beside it, moved on the next save; an older mdhouse then still asks for a login and admits nobody, and has no Agent Bus token

- The control socket (`mdhouse exit`, a second `mdhouse <dir>`) moves from the config dir to `$XDG_RUNTIME_DIR/mdhouse/`; this mdhouse still reaches and stops an older one listening in the config dir, an older `mdhouse` command cannot reach a newer daemon

- Document HTML is passive on the server and at browser sinks. Passive classes, IDs, tables, details and code colours stay; scripts, handlers, frames, forms, inline SVG/MathML and unsafe URLs/styles are removed. Raw HTML opens sandboxed without scripts

- Q&A write controls use generated-action provenance; double-click selection is on an item's glyph or row. Mermaid uses constrained inert images: diagram labels are no longer selectable and diagram links/callbacks are inactive

- The installed reference `_mdhouse` is `agents/` — what agents need: start file `README.md`, `for-agents.md`, `plans.md`, `agent-markup.md`, the install runbook, `rag-sync.md`, `skills/`, `flows/`. Docs for people stay in `doc/` (GitHub, npm). `mdhouse docs` prints the new AGENTS.md line (`…/main/agents/for-agents.md`); the old `doc/for-agents.md` URL points there

- `agents/skills/markup.md` is folded into `agents/agent-markup.md` (section “Suggested markup”); the old path stays as a short pointer

- `agents/plans.md` is the portable Plans convention only; this repository's own commit rules are in `CLAUDE.md`

- The Q&A playground is a test fixture (`test/fixtures/qa-playground.md`), no longer part of the installed reference

- Agent Bus traffic (page requests and `mdhouse-rag-sync`) goes through the `ai-agent-bus-sdk` client

- Agent Bus client 1.0.59: no busy polling while waiting

- Header tabs (folder page, git view, document): no Favs tab — favorites are the sidebar's Favorites tab; `?git=favs` still opens

- Sidebar tabs: Files · Recent · My · Favs · 1 · 2 — Favs beside the views; Mine reads My

- Sidebar tree: at every level folders first, then favorite files, other files, muted files — a favorite no longer rises above the folders

- Document header: Edit becomes a `</>` icon, rightmost in the actions row next to ✎ (external edit); while the source is open it shows the page icon; on a phone it stays in the title row

### Fixed

- The Settings header and menu stay aligned when switching between Projects, Access, Users, Groups and Instance.

- Sidebar content search ignores case for all queries, including those with uppercase letters. Filename search and the directory panel's folder and filename filters also ignore case.

- Sidebar tabs stay available during search, even in the compact panel. Select Files to clear the search and return to the tree without leaving the open document.

- `mdhouse admin --workspace` (and `--viewer`) switches the mode from the terminal — it asked for a browser sign-in link instead, refused under `--host-name`; with no users it says to reload the page, with users it prints a sign-in link. Settings, after an administrator refusal: `run  mdhouse admin --workspace from cli`

- Discard changes (`git reset` of one file) reached a file inside a read-only folder through a writable folder around it — now refused, as commit already was

- RAG search: a cross-site page can no longer start a search from a browser that sends no `Sec-Fetch-Site`; concurrent status reads share one lookup; a project's source is found however many are registered; query marks no longer shift after letters like `İ`

- mdhouse's own config folder (prefs, password hashes, control sockets, the flow seal key) is never served, even when a served folder holds it (`mdhouse ~`)

- Tree metadata and folder ALL listings preserve explicit exclusions, `.git` protection and Registry path jail, including symlink aliases

- Agent Bus: mdhouse no longer reads its inbox when it connects, so it can never take a reply meant for another process talking as `#mdhouse` (another mdhouse, `mdhouse-rag-sync`)

- Agent Bus connection uses the canonical Personal tag instead of the retired record field, preserving create-only registration and existing owner settings

- Favorites: a favorite saved through a symlinked folder (`.claude/skills/…` → `agents/skills/…`) is no longer listed as missing — it shows as the file, starred in the tree and on its page, and one ☆ clears it; a file that is really gone still reads missing

- Direct opening of ignored Markdown reveals its parent and selects the file in the left tree; Gitignored and Untracked have distinct orange/blue colors and right-panel badges, while tracked and no-repo files stay neutral

- File Git history and empty comparison actions stay hidden for Gitignored files and Untracked files without confirmed history; tracked history and useful current-change actions remain

- Mermaid diagrams with HTML line breaks remain valid inert SVG images and update on real source changes; metadata-only Git refresh and conditional unchanged-source responses preserve body/token/images without flicker

- `mdhouse-rag-sync` works with newer RAG/FileScan agents: it accepts RAG 0.4.2 or later and ignores reply fields a newer agent adds

- The sidebar tab is remembered across a reload (per browser); a V1/V2 tab whose view is empty opens as All files

- Views: on a phone the bottom bar's Files no longer turns a V1/V2 tab into every file — the drawer keeps the tab it was left on (a V tab lists only its own selection; a unit test now holds that for files and folders, with the open document inside or outside it)

- Sidebar: a folder’s file count stays visible and opens its folder page when the folder is expanded

- Document header: a long title no longer pushes the edit controls to their own line — ✎ (external editor) sits in the actions row; in a Viewer a phone's top strip shows a short `Viewer` badge with the full words in its tooltip

- Viewer: a project stored as RW shows a gray `RW (stored)` tag (headers, Settings) — it takes effect in Workspace; the administrator still switches the stored RW/RO in Settings, everyone stays read-only

- Access indicators hide normal RW and emphasize read-only project exceptions across the sidebar and Settings; default controls and reference statuses stay neutral

- Copying from a rendered document leaves out mdhouse's own controls — heading `#`, `✎ ↓ ⇊`, Q&A buttons; glyphs written in the Markdown still copy

- Copy: a folded Q&A item's "▾ show all" no longer lands in the copied text

- Touch: the primary journey (open, document, tick, Q&A, editor, diff, commit, Agent Bus, RAG search) is usable on a phone and a tablet — 44px buttons, links and rows, 16px fields so the page does not zoom, wrapping page chrome, and the sidebar drawer closes when you choose a page

- Touch: a document on a phone or a portrait tablet starts with its text — title, Edit and one ⋯ (a sheet with every other action, in words), one line of facts, then the page; the contents, history and Commit are behind one Context row

- Touch: a drawer row is its name and one git badge (a small file is muted, not struck through); the Q&A form shows 💬, ✅, 🚫 and Cancel with the other actions behind More ▾; the Agent Bus panel is a bottom sheet and the bus address sits behind Connection

- Touch: each heading has one ⋯ button instead of four (Edit section, Add below, Add at end, Copy link); with a mouse nothing changes

- Touch: a task's checkbox is a 44px target (the native input, so the keyboard and screen readers still work), and on a phone the Q&A filter strip is one row with its chips behind a `Filter · N` toggle

- On touch screens the heading `#` `✎ ↓ ⇊` and the Q&A 🎯 `💬` controls are always visible and at least 44 px, no hover needed; the hover tooltips are off there

- Settings and RAG search on a phone or tablet: the sidebar drawer no longer covers them on load (it starts closed at 720px and below), the ⓘ tips open as a sheet along the bottom of the screen instead of running off it, controls are 44px high on touch, and the project list stacks above its details up to 900px

- Settings: every help moved into an ⓘ tooltip (mouseover or keyboard focus), rewritten to say what each setting does; only statuses and errors stay on the page

- Settings: an ⓘ also opens on a click or tap and closes on Escape, without moving focus to the field; a stored list of several default agents is shown and dropping names asks first; the instance pick no longer snaps back while saving; saving the names filter refreshes the agent lists; the local administrator is shown as such

- Settings: a project's Agent Bus has its own row; the default agent (project and instance) is one, picked from a drop-down of running agents, listed when Settings opens; buttons look like buttons

- Settings › Add project fits one line: path, an `RW` checkbox (unticked = read-only) and the button

- Align page-header first rows across documents, folders, Git, Settings and notices with a shared sidebar/topstrip header band, including narrow screens

## 2.3.3 — 2026-11-02

### Changed

- `mdhouse --help` names the two `exit` options and links the full CLI reference

## 2.3.2 — 2026-11-02

### Added

- Browser voice input in the Agent Bus note and every Q&A reply form — the microphone or `Ctrl+Shift+Space`; `Esc` cancels without changing the draft

### Fixed

- A system service (`/etc/systemd/system`) was told to stop with `systemctl --user stop` — now `sudo systemctl stop`, in the start banner and from `mdhouse exit`

## 2.3.1 — 2026-11-01

### Fixed

- macOS: `--host` an address the machine does not have (`127.0.0.2`) said "port is in use by something that is not mdhouse" — now "not an address of this machine" (on Linux: no stack trace)
- macOS: a plain file left where the control socket goes was never cleared
- Saved folders, `--rw` and auto-rw paths written through a symlink (`/tmp`, `/var` on macOS) now match the folder they name

### Added

- `doc/mac.md` — install on macOS, possible issues, limitations
- A document with uncommitted work has `Commit` and `Commit + Push` buttons under its title: one
  message row, pre-filled `Update <name>`, and the commit takes that file alone — the rest of the
  repository is left as it was

### Changed

- Sidebar tree: one level of nesting is 18px instead of 13, so a folder's `>` sits right under its parent's folder icon
- Sidebar tree: a file's name starts under the `>` of the folders beside it — on the drawn left edge of the parent folder's icon — instead of 17px further in; a favourite's star stands in that spot

## 2.3.0 — 2026-10-14

### Added

- Views V1 / V2: pick folders and files with `+` and the view's icon (two stacked sheets, its number on the front) on a page's title or a document's breadcrumbs; a view's tab in the sidebar shows the tree of just them, muted files hidden; V2 shows once it holds something; kept in this browser
- Sidebar tabs: icons only when a wide sidebar is too narrow for their labels

### Changed

- Switching roots goes back to the page last open in that root, when it is still there
- The tab's title: `FileName - PATH - Root - MDHOUSE` — the last two folders; a PATH like the root merges into it

## 2.2.1 — 2026-10-13

### Changed

- A file with uncommitted changes opens as the document, not its diff; a flashing **uncommitted file** under the title shows the diff on a click
- Table cells align to the top

### Added

- Agent Bus over TCP: `mdhouse --agent-bus http://host:6767` asks for the token and keeps it in the config
- `doc/agent-bus.md`: a remote Agent Bus (TCP, or the socket over ssh); README links github.com/parf/ai-agent-bus

## 2.2.0 — 2026-10-13

### Added

- Agent Bus integration (`mdhouse --agent-bus`): on any Markdown page, the 🗨 button or `a` opens a chat panel on the right (the left sidebar closes): ask an AI session to read the page — Updated / Do 🎯 / Resolve / Review / a note — and see its answers; `<!-- AB: name -->` in the doc names whom to ask; the default agents on the settings page
- Agent Bus panel: each page keeps its last 20 requests and answers in the browser; one cut off by a restart says so
- Agent Bus settings: a names filter — a regex per line, `^claude` `^codex` `^opencode` by default
- Search: `no ripgrep` beside "In contents" when the built-in search ran instead of ripgrep

### Changed

- An item's first line is its title; the lines after it — on a line of their own under it
- `- 🚫 …` under a `✅` — a rejected alternative, as under `📌`: a muted line, not counted in the strip
- `doc/agent-markup.md`: a decision is `✅`, `📌` only for the few that matter; a blank `>` between turns; `№` and a link in every file
- README: a TL;DR, "What you get" in short; `Readme2.md` — mdhouse in short; `doc/agent-bus.md`

## 2.1.0 — 2026-10-08

### Changed

- Add a block (↓ / ⇊): Ctrl+Enter adds it as the kind last used, kept in this browser — my quote at first

### Added

- `doc/agent-markup.md` — the markup for agents, self-contained: questions, issues, decisions, IDs, `№` references; README: ask your AI to use it, or copy the skills
- `- 📌 Q-R1 …` — a decision: settled, applies; `- 🚫 …` under it — a rejected alternative
- Item ids `Q-R1`, `RW.2`, `A.4` — anchors, as `D1`
- `№A2`, `№D1`, `№H` in the text — a badge linking to `#A2`; `[№Q3](DECISIONS.md#Q3)` — the same badge

### Fixed

- A glyph needs no space after it: `- 🔴+ RW.2 …` reads as `- 🔴 + RW.2 …`
- A file's header authors could fail (`s.authors.set`) when its repository changed mid-request

## 2.0.3 — 2026-10-08

### Fixed

- A finding's line ending in `\` showed the `\` (`… terminal \` before `Evidence:`)
- `> t:` / `> a:` … inside a quote opening with a glyph (`> ⚪ A17 …`) are read too

## 2.0.2 — 2026-10-08

### Added

- `> q:` / `> a:` read as `> Q:` / `> A:`; `> T:` / `> t:` / `> [!TIP] t` (text on the line; a bare `[!TIP]` stays an alert) → `> 💡` (a tip); `> ! x` → `> 🟠 x`, `> !! x` → `> 🔴 x`
- A quote opening with a severity — `> 🟠 …` — is an issue, as a list item is
- [Syntax](doc/syntax.md) — every syntax mdhouse reads, on one page

### Fixed

- `\` at the end of a line or `\ ` is a line break — in questions and answers too

## 2.0.1 — 2026-10-08

### Added

- `--host-name <name,…>` — behind a reverse proxy (nginx → `notes.example`): only these names get
  in, localhost and IP addresses are refused; saved. `--host-name reset` undoes it

### Changed

- `--allow reset`, `--auto-rw reset` clear the saved list (`none` still works)

## 2.0.0 — 2026-10-08

Breaking: addresses lose `/d/` — `/d/…` links redirect (301); a folder can no longer be named
`api`, `ws`, `vendor`, `settings`, `d` … as a root id (it gets `-2`). 1.5.0 was never published: its
changes are here.

### Changed

- **Breaking — addresses without `/d/`:** `/<root>/<path>` — `/mdhouse/doc/access.md`,
  `/mdhouse/doc/`; the root's id always leads. Old `/d/…` links → 301 to the new address. A folder
  named `api`, `settings`, `d` … gets a suffixed id (`api-2`)
- **Every file opens at its own address** — `/mdhouse/src/cli.ts` highlighted with line numbers
  (`#L557` lands on and marks the line), `/mdhouse/doc/logo.png`, PDFs, video, audio; HTML
  rendered sandboxed, ⟨/⟩ shows its source; anything else: type, size, Download. Header, ★ / mute,
  copy link, ✎ (at the line), History and the patch work for every file; a file over 300 kB is shown
  plain, not highlighted
- Links in a document to any file — `cli.ts`, `logo.png` — open its page; a mention `src/x.ts:3`
  opens it at line 3
- Folder page ALL and the git view (Files, commit files, changed files) open every file's page;
  the links to GitHub & co. are gone
- Nothing under `.git` is shown
- A document's meta line no longer shows `RW` — the sidebar has it
- **One Q&A markup** (`.claude/skills/markup.md`): a list item opening with a glyph — `- ❓ …`,
  `- 🔴 D1 …`, `- ✅ 🟠 …` — or a `> ❓` quote; its thread quoted under it, one `💬` per turn,
  badges `👤name` `👾`; options `( )` / `[ ]`; `💡` proposals; 🎯 selected
- Settled items (✅ 🚫 ⏸️, an answered ❓, 🔵 notes) fold, muted; open questions and 🔴 / 🟠 issues
  are tinted; an issue id (`B44`) is the item's anchor
- A strip over a page with items: the total, 🔴 🟠 ⚪ ✅ 🚫 🎯 — counts and a filter; ✅ done, 🚫 closed
  not as ✅ (🚫 ⏸️ 🔵); a level with 0 is not shown
- An issue's 💡: ✓ accept (the agent does it) / ✗ ignore (the issue closes 🚫); a question's: ✓ agree / ✗ cancel (the question closes 🚫)
- The old forms — `> ?`, `> [!QUESTION]` / `[!ANSWER]`, `**Q:**` / `**A:**`, `::: q` / `::: a`,
  ☐ ☑ ☒ — are read as the new markup; the next write to the file writes it converted
- Answering on the page (`--rw`): an item's first glyph, its 💬 / 💡 buttons and its replies open
  a form — 💬 save, then ✅ 🚫 ⏸️ ⏳ ⚠️ 🎫 🔍 🎯 (Alt+1…9), ESC, `[ ] 👤` signs the reply; ✓ agree / ✗ cancel on a
  💡 answer at once (💬 reply opens the form); a click picks `( )` or ticks `[ ]`; ✓ done; 🎯 and a double-click select; a click on a reply edits
  it. Alt+E and ✎ open the file at the item. The signer: `settings.me`, else git, else the login
- A file named in a document — `Plans/README.md`, `src/server.ts:557`, `CHANGELOG.md` — is a green link to it
  when the file exists; `:557` goes to that line
- `CHANGELOG.md`, `setup.py`, `run.sh` are no longer linked as web addresses (.md is a country zone);
  `github.com/…` still is
- With the sidebar closed, the top strip has no folder dropdown (it did not work there)
- A link to a folder without its trailing slash (`[x](sub)`) opens the folder page, not "not found"
- A document's History panel stays hidden (or shown) for every document, kept per browser like wide mode
- Leaving a document with a form open keeps the draft; back on it, the form opens again with it
- A tick or an answer always goes to the document on screen, even when the previous one had the
  same HTML
- Check & Save is gone: closing an item is ✅ in its form; a plain `- [ ]` is ticked, not answered
- `mdhouse user-add <login>` asks for the password (echo off) or reads it from stdin — not in
  shell history or the process list; `<login:pwd>` still works
- A folder page and its git view share one header: logo; the folder name (folder page → its
  git view, git view → the folder page); GIT / Favs / Recent / Mine / Commits / Files and ⚙ on
  the right, links each — the tab is in the url (`?git=favs|mine|commits|files`)
- A folder page and its git view honor wide mode
- A folder page: **ALL | MD** over the size column — every file under the folder, or Markdown only;
  images and text files open in a tab, the rest are listed
- Folder page table sized by its content: age and size right after the names
- Git view: Unpushed commits fold (▸ in its heading), remembered
- Commits tab: an `unpushed` badge on each commit not on origin; the Unpushed commits block is
  left out there
- History: a file changed locally has an **Uncommitted changes** row on top (+x −y), shown
  even with the panel hidden; a click shows the changes
- **Reset file** in the head of a document's uncommitted changes (`--rw`): back to the last
  commit, after a confirm — `POST /api/git/reset`
- A document's header: a git button before ✎, to the root's git view (inside a repo only)
- A document's title: the folder page's size and logo, in the same dark green
- Settings: each folder's name links to its folder page
- The ❓ / ⁉️ / 💬 / heading-add buttons close their open form when clicked again, as Cancel does
- List items opening with a severity glyph — `🔴 🟠 ⚪ 🟢` — can be answered too
- A linked `.html` file opens rendered, sandboxed — its scripts run, but cannot reach mdhouse;
  `.css`, `.scss`, `.sass`, `.less` open as text
- The npm package leaves out the README screenshots (833 kB → 184 kB); npmjs shows them from GitHub

### Fixed

- A favorite or muted file that no longer exists: its "Can’t open that" page offers ★ Remove from
  favorites / Unmute
- A read of `prefs.json` while another mdhouse process saves it no longer sees half a file and
  moves the config aside (saved folders, users and the allow list kept)
- A hand-edited `prefs.json` root entry without all three mark lists no longer makes that folder
  fail to open (500)
- A save keeps `prefs.json` keys this version does not know; a `prefs.json` from a newer mdhouse
  (`version` above 1) is read, never written over
- `prefs.json` is written 0600 (its folder created 0700): other local users can no longer read the
  password hashes
- A symlinked `prefs.json` (stow, chezmoi) stays a link; a save writes its target
- Two mdhouse processes saving `prefs.json` at once (the service and `-p`, `--allow`, `user-add`)
  no longer lose a change: `prefs.json.lock`; one left by a killed process is taken over after 2 s
- A root inside a repo lists the repos nested below it, and a repo lists its submodules — was an
  empty tree
- The ALL view of a folder its repo ignores lists its files, as the tree does
- Search finds what the tree lists: dot-folders (`.github/`, `.claude/`) and `.Md` / `.MDX` in,
  denied folders (`dist/`, `vendor/`, `.mdhouseignore`) out
- A History row older than a rename shows its change, not "No changes"; the rename commit shows
  the rename, not the whole file as added
- A root in a linked worktree (`git worktree add`) updates on a commit — badges and recents were
  stale
- An edited `.mdhouseignore` or `.gitignore` applies at once — was on restart / the next `.md` change
- A document open no longer runs the show-ignored scan when the setting is off (big ignored trees:
  ~240 ms → 0); a root of many repos asks them in parallel (40 repos: ~225 → ~50 ms)
- The git view's Files tab lists the first 5000 files and says so — 100k tracked files froze it
  (2.7 s, 1.9 MB → 0.4 s, 94 kB)
- A folder or file named `:memo` or `notes[1]` shows in every git view; Reset of `notes[1]/b.md`
  no longer also resets `notes1/b.md` (nor `:memo/a.md` → `memo/a.md`)
- A `{word}` at the end of a line stays on the page (`GET /users/{id}`, a `{placeholder}`, a table
  cell); only `{#id .class key=value}` is an attribute list
- A tick, an answer or an added block is written whole or not at all: a write cut short (disk
  full, a crash) leaves the document as it was
- An SVG in a served folder, opened on its own, can no longer run its scripts as mdhouse — every
  `/api/asset` reply is sandboxed
- A tick, an answer or an add on a document that is gone (renamed, deleted, another branch) says
  404 "not a document" instead of "internal error"
- **Reset file** throws away only the changes it showed: a file saved again since is kept, and the
  page says so
- Commit and pull no longer write past a `--rw` folder: commit refuses a change outside it or in a
  read-only folder, pull a repo that holds a read-only folder or files outside it (409)
- A document URL renders Markdown only: `/d/<root>/.git/config` and other non-Markdown files are 404
- `mdhouse <dir> --rw` for a folder already writable by auto-rw keeps it writable when auto-rw is
  turned off
- `--host ::1` prints and opens `http://[::1]:<port>`, a valid URL
- ⇊ (add at the end of a section) finds the section as the page shows it: a `#` in an HTML comment
  or a fence is no heading, a setext heading ends a section, a two-line setext heading takes a block
- A document that opens with a `---` rule shows its text: front matter is a `---` line, a YAML key
  right after it, through `---` or `...`
- An alert that quotes something keeps the rest of its text inside the box
- A code block over 100 KB is shown plain, not highlighted: a pasted log or dump no longer takes
  seconds and tens of MB per view
- An added block that starts with Enter no longer opens with an empty line
- A file with mixed line endings: an answer or an added block takes the ending of the line next
  to it and changes no other line; answering at the end of a CRLF file without a final newline
  writes CRLF
- A link with an encoded slash (`a%2Fb.md`) is left as written, not turned into a path
- `--rw` and `-p` apply to the folders named only: `mdhouse -p --port <n>` keeps each saved
  folder writable or read-only as it was saved
- `-p` on a port held by something else saves nothing — neither the folders nor the port
- Handing folders to a running mdhouse names the flags it did not apply (`--host`, `--no-git`,
  `--git-log`, `-a`): they take effect after `mdhouse exit` and a fresh start
- A stopped (Ctrl+Z) or hung mdhouse no longer hangs `mdhouse exit`, `exit --all` or a start:
  they say "not answering" within 2 s and exit 1
- A `--fg` on another host but the same port no longer takes the running mdhouse's control socket
  (which left that one reachable only by `kill`); it says `mdhouse exit` cannot reach it
- `journalctl -t mdhouse -f` shows the systemd service too (`SyslogIdentifier=mdhouse`; it was
  tagged `bun`) — an installed unit: `mdhouse service install`, then
  `systemctl --user restart mdhouse`
- `service install` with `MDHOUSE_PORT` set, or `--port 7777` over a saved port, pins that port into
  the unit: it listens where install stops and pings, not on the saved port
- `service install` stops a hand-started mdhouse only after `systemctl daemon-reload` succeeded:
  a failing systemctl leaves it running
- `--git-log` takes a positive whole number, else exits 2 — `abc` silently turned git recents off
- Under systemd the start banner says `systemctl --user stop <unit>`, not `mdhouse exit` (which
  refuses the unit)
- Without journald, a syslog file this user cannot read (`/var/log/messages` on Fedora) is no longer
  offered as the log; the hint says to run it with `--fg`
- A slow refresh of the open document no longer replaces the page you moved to; an older search
  answer no longer replaces the one for the query in the box
- A commit from a terminal or an agent updates the open document: its "Uncommitted changes" row
  goes, its History shows the commit
- A document's ★ / mute marks the document's own folder, not the one picked in the switcher
- The front page keeps its scroll when a file changes — was thrown to the top on each write
- A folder page filter's `_` matches an emoji too
- The folder switcher writes `~` for the home folder when `$HOME` ends in `/`
- At ≤720px the sidebar lies over the page, which keeps the whole width (a 400px phone had an 80px
  text column); a tap beside it closes it
- Every file in the tree, search, Favs / Recent / Mine, the front page, folder pages and the git
  view, and a document's breadcrumb folders, is a real link: middle-click, Ctrl-click and copy link work
- `mdhouse exit` no longer stops the systemd service — it would stay down, and the next
  `mdhouse <dir>` started a copy outside systemd; it names `systemctl --user stop …` instead
- The service, with its port taken, fails so systemd retries, instead of handing its folders to
  whatever copy holds the port and ending "successfully"
- A login that does not exist answers as slowly as a wrong password — the delay no longer tells
  which logins exist
- `limit` that is not a number (`/api/search`, recents, digest, history) falls back to the default
  cap instead of no cap
- **Reset file** waits for a commit / pull / push in the same repo, as they wait for each other
- A favorite path and a commit message have a length cap (413)

## 1.4.0 — 2026-10-07

### Added

- **The git view of a folder** — `/d/<root>/<dir>/?git`, and `/` goes to the root's:
  - branch, HEAD, the repo on its host (`origin`); origin is asked whether it moved (`git ls-remote`, no fetch)
  - **Commits** — every commit that touched the folder, any file type; a click lists its files,
    Markdown opening here, the rest on the host (GitHub, GitLab, Bitbucket, Gitea, or a likely url)
  - **Files** — every file git tracks under the folder
  - in `--rw`: **Commit** (`git commit -a`, the files listed first, non-Markdown ones confirmed),
    **Pull** (`--ff-only`), **Push** — with uncommitted files only when all Markdown, and confirmed
  - a **GIT** link on every folder page inside a repo
  - how the branch stands with origin, from the last exchange either way: **pulled** or
    **pushed** and when; **unpushed** in yellow on red when the branch is not on origin; ↑N
    unpushed, ↓N to pull, ✎ N uncommitted. The line is green when all is committed and
    pushed, yellow when not
  - two lists: **Unpushed commits**, and **Changed / added files** of any type — folder, file,
    age, size, as a folder page shows them
  - origin is asked by itself once the page is up (ls-remote, kept 30 seconds); ↻ asks again
  - **Pull** is off when origin has nothing new, and stands out when it has; **Push** is off
    when there is nothing to push
  - file links go by branch (`…/blob/main/src/cli.ts`); a commit not on origin yet is not linked
  - a merge, rebase or conflict under way is said, and commit / pull / push wait for it
  - git over ssh finds your ssh agent even under the systemd service, which does not inherit
    `SSH_AUTH_SOCK` (`/run/user/<uid>/ssh-agent.socket`, `gcr/ssh`, `keyring/ssh`)
- **Access control** — [doc/access.md](doc/access.md): `mdhouse user-add login:passwd` turns
  on a login (Basic auth, the password kept as an argon2id hash); `mdhouse --allow <cidr,…>`
  lets in only those networks, this machine always. Both off by default; changes apply to a
  running mdhouse at once
- **[doc/prefs.json.dist](doc/prefs.json.dist)** — every config key, with comments; prefs.json
  may hold comments now (a save writes plain JSON)
- **auto-rw paths** — `mdhouse --auto-rw ~/src`: every folder served from under one is
  writable without `--rw`; a switch on the settings page turns it off and on, at once
- **`e` opens the document in the editor**, as the ✎ beside the title does
- **The answer and add forms have a ✎** (and Alt+E) that opens the file at that line in the
  editor; the form gives way to an "Opened in external editor" notice, with Back to return to
  your text
- **Ctrl+Shift+Enter in the answer form** saves and opens the next unanswered question
- **The History panel shows its state** — a grey eye when shown, crossed out when hidden
- **Wide mode is remembered** in this browser, one setting for all documents

### Changed

- **The answer button of a checkbox item is a small grey 💬**, not ❓ — an item is not a
  question; it turns green once the item has an answer

### Fixed

- **Checkbox items hang:** a wrapped line and a nested item start under the item's text, not
  under the box

## 1.3.0 — 2026-10-06

### Changed — the command line

- **`-p` is now save** (`--perm`); `-P` is gone. The short forms `-p` (port), `-h` (host) and
  `-f` (foreground) are gone too: use `--port`, `--host`, `--fg`. The old spellings say what
  replaced them instead of doing anything.
- **`MDHOUSE_ROOT` is gone, and so is serving the current folder by default.** With no folder
  named and none saved, `mdhouse` asks for one (`mdhouse <dir> -p`); with one already running,
  it says what that one serves.
- **`--help` and the README are much shorter.**

### Fixed

- A list item opening with a status glyph (`- ✅ …`) keeps its bullet, as on GitHub.

## 1.2.1 — 2026-10-06

The same as 1.2.0, published again while the registry was still processing 1.2.0.

## 1.2.0 — 2026-10-06

**Read/Write support added.** In folders served with `--rw`: answer questions and add notes
right on the page. **`--rw` is still in testing** — writing is guarded (a fingerprint check per
save, read-only folders refused), but new: use it on folders under git.

1.1.0 and 1.1.1 were never published; their changes, below, are part of this release.

### Added

- **Answer questions on the page.** In a folder served with `--rw`, every ❓ and ⁉️ is a
  button: click it and an editor opens under the question, loaded with the existing answer if
  there is one. Save (or Ctrl+Enter) writes the answer into the file **in the question's own
  syntax** — `> 💬` lines in a quote, a `> [!ANSWER]` block, an `**A:**` line, a `::: a` block,
  an indented `> 💬` inside a list item — replacing the old answer in place and touching nothing
  else. Esc cancels. If the question or its answer changed on disk meanwhile, the editor says so
  or the server refuses (`409`); the text you typed is kept either way.
- **Checkbox and status items are questions.** Every `- [ ]` / `- [x]` item, and every list
  item opening with a status glyph — `✅ ⚠️ ⏳ 🎫 ❌ 🚫 ⛔ ❓ ⁉️ ☐ ☑️ ☒ ✔️` — can be answered the
  same way. **Check & Save** also ticks the box, or turns the glyph into ✅.
- **`- **Q:**` / `- **A:**` list items** are full question and answer blocks.
- **[Q&A playground](doc/qa-playground.md)** — every form, answered and not, to try it on.
- **Add under a heading.** Hovering a heading shows ✎ ↓ ⇊ after its `#`: ✎ opens the file at
  that line in your editor (`edit:/path:line`), ↓ adds a block right under the heading, ⇊ at the
  end of its section — after its subsections, before the next heading of its level. The block is written as ¶ text, ❝ a quote, ✍️ a quote signed with your git name
  (`> **name:** …`), 💡 a tip, ❓ a question, ⁉️ a disagreement or 💬 an answer, separated by
  blank lines; refused if the heading changed since the page was loaded.

### Fixed

- Bullets and further paragraphs after an answer (`> 💬 Yes:` then `> - a`, or `**A:** Yes:`
  then `- a`) render inside the answer instead of falling out under it.

## 1.1.1 — never published

The first release that writes — tick a checkbox in a `--rw` folder and that line is saved — and
a much richer Markdown: docs-viewer-style alerts, question / disagreement / answer blocks in four
forms, and two new docs. Neither 1.1.0 nor 1.1.1 reached npm: they shipped in 1.2.0.

### Added

- **Tick a checkbox and the file is saved.** In a folder served with `--rw`, task checkboxes in
  a document are live: a tick changes `[ ]` ↔ `[x]` on that one line and nothing else, and every
  open tab follows. The page sends the line with a fingerprint of it; if the file changed since
  the page was loaded, the server refuses (`409`), the page reloads, and nothing is written.
- **`--rw` belongs to a folder, not to mdhouse.** It applies to the folders named on that
  command only — saved folders are no longer made writable by it. `-P --rw` saves a folder
  writable (`writable` in `prefs.json`); saving it again without `--rw` takes write access
  away. `mdhouse <served folder> --rw` makes it writable on the running mdhouse, no restart. The
  systemd service writes only to folders saved writable.

- **`> [!QUESTION]` and `> [!ANSWER]`** alerts, coloured like GitHub's five (❓ teal, 💬 green)
  but one line each — the icon in front of the text, no title row. Lines starting with `**Q:**` /
  `**A:**` render as the same blocks, and so does a quote opening with a Q&A glyph: `> ?` / `❓`
  / `Q:` / `Q` a question, `> ?!` / `!?` / `⁉️` a **disagreement** (two sources that contradict,
  orange), `> 💬` / `A:` the answer. A bare `> A …` stays a quote.
- **One bright palette for Q&A**: every question, disagreement and answer — whichever form it
  was written in, `::: q` blocks included — has the same bright red / orange / green fill and
  4px edge, from shared `--qa-*` tokens; an answer is indented a little under what it settles.
- **[Markdown in mdhouse](doc/markdown.md)** — every syntax mdhouse supports beyond CommonMark,
  with live examples, and what it does not support. Linked from the README.
- **[Questions and answers in mdhouse](doc/qa.md)** — every Q&A form, what ❓ / ⁉️ / 💬 mean, and
  the shared palette, on a page of its own; linked from the Markdown page and the README.

### Changed

- **GitHub alerts** (`> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`) look like
  the earlier docs viewer's: an icon on the title (ℹ️ 💡 📣 ⚠️ 🛑, added in CSS), GitHub's colours, a
  tinted background and a 4px edge — with darker-theme colours in dark mode. NOTE and TIP are
  one line (icon, then text, no title row); IMPORTANT, WARNING and CAUTION keep their title.

### Fixed

- Opening a document with uncommitted changes shows its diff, as before — but a file that
  becomes modified while it is open (by a tick) no longer throws the page into the diff view.
- The About box puts the author on a line of its own.

## 1.0.1 — 2026-10-06

### Fixed

- **Installed with npm on a machine without Bun**, `mdhouse` failed with the shell's
  `env: 'bun': No such file or directory`. It now says it needs Bun ≥ 1.4 and where to get it,
  and names the version when an older Bun is found. The README says Bun is needed with npm too.
- **The "watch what it does" hint fits the machine.** It said `journalctl -t mdhouse -f`
  everywhere, including macOS and containers with no journald. Now it is `log stream` on macOS,
  `journalctl` only where journald runs, a `grep` of `/var/log/syslog` or `/var/log/messages`
  where that is the log, and — where nothing keeps the output — a pointer to `--fg`.

### Added

- **Question and answer blocks**: `::: q` / `::: question` and `::: a` / `::: answer`, closed by
  `:::` — the VuePress / VitePress container syntax, via markdown-it-container. A block holds
  any Markdown, carries `data-line` like every other block, and text on the opening line
  (`::: q Do we keep it?`) becomes its first line, in bold for a question. The inline
  `**Q:**` / `**A:**` form still works.

## 1.0.0 — 2026-10-06

The first stable release, and a **read-only** one: nothing in 1.0 writes to the folders it
serves. `--rw` is reserved for 1.1, where ticked checkboxes will be saved.

### Security

- **Requests addressed to a foreign host name are refused** (`421`). A web page could re-point
  its own domain at 127.0.0.1 (DNS rebinding) and then read every served file and change
  settings — the browser treats that as same-origin, so no origin check could tell. Only
  `localhost`, IP addresses and, with `--host`, the machine's own name are accepted.
- **Favourite / mute / ignore changes and the live-update channel** now refuse other sites, as
  removing a folder and changing settings already did.

### Fixed

- **Installed from npm, mdhouse could not show its page** — `/` answered `500 Build Failed`.
  The package left out `tsconfig.json`, which tells Bun to compile the UI's JSX for Preact; a
  clone has it, which is why this went unseen. Every earlier npm release is affected; upgrade.
- **`prefs.json` can no longer be wiped.** A file that fails to parse is moved aside as
  `prefs.json.broken-<time>` rather than written over; every save is a temp file renamed into
  place, so no reader sees half a file; and each change is made against the file as it is now,
  so the CLI, the service and a second daemon no longer undo each other's changes.
- Picking a root in the dropdown on a folder page left the page waiting on a spinner; it now
  moves to that root's folder page. On a document page the breadcrumb stays with the document's
  own root.
- The ✎ link cut a path at `#` or `?`.
- `mdhouse <folder>` run just after the service started said the port was held by "something
  that is not mdhouse": the port is bound a moment before the control socket. It now waits for
  the socket before deciding.
- `mdhouse service --port 8080 install` failed when the flag came before the action.
- Paths with `'`, `%` or `$` broke the systemd unit; they are escaped the way systemd expects.
- In a linked git worktree the front page never showed when it last pulled.
- The ✎ no longer flashes on pages where it is turned off; the tab title no longer keeps the
  last folder page's name; the count on a folder in the tree can be opened from the keyboard.

### Added

- **The port and host can be saved.** `-P` with `--port` / `--host` stores them in `prefs.json`,
  and plain `mdhouse`, `mdhouse exit` and the systemd service all use them — so the service
  comes up exactly where a start by hand does. Order: flag, then `MDHOUSE_PORT` /
  `MDHOUSE_HOST`, then the saved value, then `127.0.0.1:7777`. `mdhouse service install` now
  writes an unpinned `mdhouse.service` that follows the config; `service install --port <n>`
  still makes a pinned `mdhouse-<n>.service`.
- **✎ Edit link** beside each document's title, opening `edit:/full/path` in whatever handles
  `edit:` URLs. On by default; **Settings → Documents** turns it off.
- A leading `**Q:**` / `**A:**` renders as ❓ / 💬, each on its own line. Raw `<pre>` blocks are
  left alone.

## Before 1.0

The 0.x betas: [`Plans/done/CHANGELOG-beta.md`](Plans/done/CHANGELOG-beta.md).
