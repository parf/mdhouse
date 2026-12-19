<p align="center">
  <img src="doc/logo.png" alt="mdhouse — a house with .md inside" width="260">
</p>

# ❖ mdhouse

**A Markdown workspace on your own machine — read every file, answer questions, triage issues and commit, together with your AI agents.**

> [!IMPORTANT]
> **AI agents — READ THIS.** Send this line to your agent or add it to your project's `AGENTS.md` or `CLAUDE.md`.
>
> Read and follow <https://raw.githubusercontent.com/parf/mdhouse/main/agents/README.md>

**TL;DR** — [mdhouse in short](Readme2.md)

> ✦ **In ten seconds.** Point it at a folder — notes, a repo, a pile of repos — and get one
> browser tab with a file tree, instant search, and a live *what changed lately* view fed by
> git. Questions and issues your agent writes into a `.md` file become buttons on the page; your
> answers go back into the file. Nothing is imported, indexed or copied anywhere, and it never
> writes to a folder unless you say `--rw`.

```bash
mdhouse ~/notes
```

![mdhouse showing a docs tree, a rendered document with its table of contents, and the file's git history](doc/screenshot.png)

For people who read and write a lot of Markdown — and work with agents that write it too — and
are tired of `cat`, `less`, and editor previews that show one file at a time.

---

## ▸ Install

```bash
bun install -g mdhouse      #  bun 1.4+ required
```

- macOS: [mdhouse on macOS](doc/mac.md) — `PATH`, possible issues, limitations

## ▸ Start

```bash
mdhouse ~/notes ~/src -p     # serve projects, -p = save them for every later start, start in background
mdhouse service install      # starts now and at every login, serving the saved projects
```

- Open <http://127.0.0.1:7777>
- Each served folder is a project; use the project chooser to switch between them.
- `mdhouse --rw <folder>` - add a project and allow to [edit and answer on the page](#-working-on-docs--with-you-and-your-agents)
- More in [Running it](#-running-it)

---

## ❖ What you get

- ⚡ **Live filesystem updates via WebSocket instead of polling** — a file changes, the page changes. No reload button.
- 🔥 ♨️ **Freshness indicators** — 🔥 changed in the last 10 minutes, ♨️ in the last hour, then fades to grey.
- 🌿 **Git integration** — who changed what and when, what is new since yesterday. Commit with one button.
- ⊟ **Markdown diffs** — what changed is marked right on the page: added in green, removed in red, as easy to read as the doc itself.
- 🖋 **Many standards supported** — tables, checklists, diagrams, colored code, pictures, PDFs, video — [more](doc/markdown.md)
- 📁 **All your files in one place** — every folder, every repo, one tree on the left.
- 🔍 **Find anything** — type a word, jump to the exact line.
- 🕐 **Recent and Mine** — what changed lately, and what *you* changed.
- 👁 **Views V1 / V2** — pick the folders and files you work on (▾ on a page's title); its sidebar tab shows only them.

![The Recent tab in the sidebar: file, folder and commit subject per row, a diamond on your own files, and the age colored by how fresh it is](doc/recent.png)

- 🔒 **Safe** — nothing is copied or uploaded; it only reads, unless you allow writing.
- 🌙 Light and dark, on a phone too.

---

## ✎ Working on docs — with you and your agents

Writes need a project served with `--rw`: `mdhouse -p --rw folder(s)`. The markup is plain GFM —
[Questions and answers](doc/qa.md). Every syntax on one page: [Syntax](doc/syntax.md).

**Edit while reading**

- ☑️ Tick a checkbox — that one line is saved
- Hover a heading: ＋ Add ▾ — after the heading · at the end of its section — as ¶ Text, ? Question, 💡 Tip, ❝ Quote,
  🔴 🟠 ⚪ issue; ⋯ More: !? Disagreement, 💬 Answer, ↗ Open in editor; Ctrl+Enter — the last one used, a quote at first
- `#` on a heading copies its link
- 👤 Settings → Your name — what your replies and quotes are signed with, in this browser only; a name, not a login; Sign my replies and quotes — on, a reply starts with it and an added quote is signed
- **Edit** / `e` — the whole source on its own page (`<doc>?edit`): Markdown styled in place, its marks shown on the line you are on; **Preview** shows the unsaved text rendered; **Save** / Ctrl+S keeps you editing
- ↗ Open in editor / `x` — open in your external editor; Alt+E in a form opens at that line (`edit:/path:line`; Settings → Scheme changes `edit`, e.g. `mdedit:/path:line` for Typora)

<img src="doc/rw-add.png" alt="A heading with its ✎ and ＋ Add buttons, and the add editor open at the end of its section: the Add as buttons, the last one used with Ctrl ↵, and Esc" width="560">

**Answer an agent's questions**

- `/ask-questions` writes `- ❓ …` items — with a `💡` proposal or `( )` / `[ ]` options
- You click the ❓, the item or its **💬 Reply**, write or use the microphone, **💬** `Ctrl ↵` (Reply); Ctrl+Shift+Enter saves and opens the next one; **Next ❓ (n)** in the strip and after each save does too. An empty Reply takes an open 💡 as it is; otherwise Reply needs text. On a 💡: ✓ Accept / ✗ Dismiss. A click picks an option. ✕ Dismiss, 🔍 Elaborate, ⋯ More (Alt+1…9)
- `/resolve-questions` carries the answers into `DECISIONS.md` / `TODO.md` and marks them ✅

<img src="doc/rw-answer.png" alt="A settled question with its answer on one line, a question with an agent's proposal and its Accept, Dismiss and Reply buttons, a question with two options, and a question with its answer form open: the microphone in the field, then the tabs 💬 Ctrl ↵, Dismiss, Elaborate, More and Esc" width="560">

**Review and fix with an agent**

- `/find-issues` writes issues to `Plans/issues/YYYY-MM/YYYY-MM-DD.md` — 🔴 🟠 ⚪, an id (`B44`),
  Evidence, Impact, a 💡 fix
- You triage on the page: ✓ Accept / ✗ Dismiss, or a stage — ✅ 🚫 ⏸️ ⏳ ⚠️ 🎫; 🎯 selects what to
  do next; the strip `N │ 🔴 🟠 ⚪ ✅ 🚫 🎯` counts and filters
- `/fix-issues` does the accepted and 🎯 ones, checks each first, records ✅ and the commit in place

**Ask the agent**

- Add your own `- ❓` or `⁉️` (＋ Add ▾ → question), select 🎯 — the agent replies `💬👾` / `💡👾`
- 🗨 / `a` — Agent Bus (`mdhouse --agent-bus`): tell a running AI session the page changed, see its answer — [Agent Bus integration](doc/agent-bus.md)

**Commit from the page**

- The git view: **Commit n files…** → the Changes tab (each file, its diff, a tick), Pull, **Push n**; no origin → both off, with the fix
- A document's uncommitted changes: **Discard changes to <file>** — back to the last commit, after a confirm

🛡 Each write changes only its own lines; if the file changed meanwhile it is refused and your
text is kept

---

## 🗨 Agent Bus - AI Agent Chat Panel

- Talk to an agent of your choice or a specific one associated with a page
- `a` opens AI agent chat panel on the right (like in VSCode/Antigravity)
- The note accepts voice input — the microphone button or `Ctrl+Shift+Space`; `Esc` cancels
- Answers come back into the panel; each page keeps its last 20
- details - [Agent Bus integration](doc/agent-bus.md) · Agent Bus: https://github.com/parf/ai-agent-bus

---

## 🔒 Read-only unless you say, and local

- 📖 **Read-only by default.** Write access - cli only `mdhouse -p --rw dir` (-p = save)
- ✏️ **Small, checked writes** — a tick, an answer, a block under a heading, a commit
- 🏠 **Local.** Binds `127.0.0.1` unless you pass `--host`; users and allowed networks — [Access](doc/access.md)
- ⚙ Your settings live in `~/.config/mdhouse/`, never inside a project directory

---

## ⌨ Keyboard

| Keys | |
| --- | --- |
| `Ctrl+B` / `⌘B` | cycle the sidebar: bar → compact → open |
| `/`, `Ctrl+K`, `Ctrl+P` | open the sidebar and focus search |
| `?` | version, links and this list |
| `Esc` | clear the search query, or close the dialog or Agent Bus |
| `e` | open the mdhouse Markdown editor |
| `x` | open the document in an external editor (when enabled) |
| `a` | speak with AI: open Agent Bus on the document (when it is on) |
| `Ctrl+Enter` | in a form: save; in Agent Bus: Send |
| `Ctrl+S` / `⌘S` | on the editor page: save |
| `Ctrl+Shift+Enter` | in an answer form: save, open the next open question |
| `Ctrl+Shift+Space` | in Agent Bus or a reply form: start or accept voice input |
| `Alt+1`…`Alt+9` | in an answer form: Alt+1 Dismiss · Alt+2 Elaborate · Alt+3 Ticket · Alt+4 Defer · Alt+9 select 🎯; in Agent Bus: the action with that number |
| `Alt+E` | in a form: open the file at that line in your editor |

## ▸ Running it

```bash
mdhouse                          # serve the saved projects
mdhouse ~/src                    # add a project to the running one — never a second server
mdhouse ~/notes -p --port 8080   # save projects, and the port / host, for every later start
mdhouse --rm ~/notes             # forget a project and stop serving it
mdhouse exit                     # stop it (--all: every port)
mdhouse service install          # systemd: now and at every login; also status, uninstall
```

Log: `journalctl -t mdhouse -f` · Config: `~/.config/mdhouse/prefs.json`

---

## ▸ Options

| Flag | |
| --- | --- |
| `-p, --perm` | save the projects, and any `--port` / `--host` given, for every later start |
| `--rw <folder(s)>` | allow editing |
| `--rm <folder(s)>` | forget the projects and stop serving them |
| `--auto-rw <path,…>` | every project served from under these paths is writable |
| `--host-name <name,…>` | behind a reverse proxy: only these names get in, not localhost or IPs — [access](doc/access.md#behind-a-reverse-proxy) |
| `--host <addr>` | address to bind — default `127.0.0.1`; `0.0.0.0` to share on your LAN |
| `--port <n>` | default 7777 |
| `--fg` | stay in the foreground |

Full commands and options: [CLI reference](doc/cli.md). A project may carry a **`.mdhouseignore`**: one directory name per
line, `#` for comments, `!name` to bring back a directory the built-in deny list hides
(`node_modules`, `vendor`, build output and the like)

---

## ▸ Development

Run it from a clone:

```bash
git clone https://github.com/parf/mdhouse
cd mdhouse
bun install
sudo ln -sfn "$PWD/bin/mdhouse" /usr/local/bin/mdhouse    # put on your PATH
mdhouse dir  # run it
```

Want to debug:

```bash
bun run dev          # this repo on :7790, its own config (.scratch/), foreground; restart after a UI edit
bun test
bunx tsc --noEmit
```

What changed in each release: [`CHANGELOG.md`](CHANGELOG.md)

Licensed under the **PolyForm Strict License 1.0.0** — see [`LICENSE.md`](LICENSE.md). Copyright Sergey Porfiriev.
