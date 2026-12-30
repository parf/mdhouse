# DONE

The engineering record: how things work, what was measured, and the traps found on the way.
What each release changed for users is in [`CHANGELOG.md`](../CHANGELOG.md); why things are
the way they are is in [`DECISIONS.md`](DECISIONS.md).

Test trees named below: **the docs tree** — ~1 000 `.md` files in one large repository, with
tables, nested lists, task lists and Cyrillic text; **the scratch tree** — a directory its own
repository ignores; `~/src` — ~30 sibling repositories.

## Syntax highlighting

- [x] BML1 BML files and fences — [render tests](../test/bml-schema.test.ts), 138 schemas checked for unchanged text and line anchors, Chrome in both themes at 1280 and 390 px.

## Hidden files

- [x] ENV1 Hide secret files — `073ba6e..bad7a7a2f1cea2eadfddc0ea71e233c8c8b9164c`, [tests](../test/hidden-files.test.ts), [rules](../doc/access.md)
  - Full gate: 1904 pass / 0 fail, `tsc` clean
  - Chromium → HTTPS nginx → mdhouse without a login: Q&A opened by link, answered and kept after reload; `.env` and a nested config file 404; mask edit 401
  - Non-author security review by `#md/cto`: PASS. File and folder swaps on content routes 0 leaks, 19 cases leak on `c60c8e1`; lists, Git history, diffs and commits checked against the base
  - Not checked: the non-Linux branch of `checkedOpen`, a Team account with real grants. Follow-up: T4 in [TODO](TODO.md)

## Scanning and roots

- `git ls-files -co --exclude-standard` per repository: the docs tree is 1 036 files in 51 ms;
  `~/src` is 1 051 files from 30 repos in 172 ms, found in one shallow pass.
- **A root its own repository ignores** listed nothing, because git correctly reports zero files.
  `scanRoot()` asks `git check-ignore -q .` for the root and falls back to the directory walk;
  such a root has no repos and therefore no history, which is accurate.
- **The path jail** walks up to the nearest ancestor that exists, `realpath`s it and rebuilds the
  tail — otherwise a new file under a symlink out of the tree was judged by its spelling and
  `writeFile` would have landed outside the root.
- Read-only proof: after a full browsing session on the docs tree, `git status --porcelain` is
  empty.

## Rendering

- `data-line` on every block element; nested lists and multi-line blockquotes render.
- Mermaid is served from `/vendor/mermaid/` behind a runtime import; inlined, it made the bundle
  5.4 MB. The app bundle is ~60 KB.
- `<img src>` inside raw HTML is rewritten through `/api/asset`, like Markdown images.
- Links with spaces or non-ASCII were double-encoded (`%2520`); decoding happens once, per path
  segment, in `resolveRelative`, the funnel every rewrite shares.
- Q&A blocks in five forms (quote glyphs, alerts, bold lines, `:::` containers, checkbox and
  status items) all render as the same one-line blocks, with `data-qa-form` / `data-hash` on
  questions. `::: q` / `::: a` are markdown-it-container blocks; their open token has a `map`, so
  the line-map rule tags them with no extra work.

## Search

- ripgrep `--json`, streamed and capped, with an in-process fallback. On the docs tree a query
  matched `rg -l` exactly.
- **ripgrep reports byte offsets; JavaScript indexes UTF-16.** Highlights slid off matches on
  Cyrillic lines until `byteOffsetMapper()` converted them per line.
- The fallback used to be silent: `degraded` came back and the page showed nothing. "In contents"
  now says `no ripgrep` (checked with `PATH` holding only `bun` and `git`).

## Git

- **A NUL cannot travel inside an argv string**, so a `\x00` record separator truncated
  `--format` and every query returned nothing. Git's own `%x00` / `%x1f` escapes fixed it.
- **`diff.external` (difftastic, delta) is honoured by `git diff`**, which handed the parser a
  side-by-side rendering with no `@@`. Every diff passes `--no-ext-diff --no-textconv`.
- **Non-ASCII filenames** come back quoted and octal-escaped unless `core.quotepath=false`, now
  set in the one git wrapper.
- **The creating commit** needs `git log --follow --diff-filter=A --reverse`, and `--reverse`
  cannot stop early: 930 ms on a 108 000-commit repository. It moved off `/api/doc` onto the
  history request and is cached per file — `/api/doc` went from 950 ms to 10 ms.
- **A repository inside the root** had no history: `repoFor` measured from the repo to the
  *root*, which came out as `..`. It measures from the repo to the file.
- A deletion-only hunk has no new-side line; its position is in the hunk header (`+4,0`), which
  `DiffHunk.b` now carries.
- The front page's last-pull time is `FETCH_HEAD`'s mtime, checked in both the git dir and the
  common dir for linked worktrees.

## The marked-up diff

Each block's span runs from its own `data-line` to the next block's, so an added line resolves
to the **deepest** element that owns it — a changed list item, not the whole list. Front matter
is offset by `doc.lineOffset`. The marks are applied to the live DOM and removed on the way out,
so mermaid diagrams, link handlers and scroll position survive the toggle. An older revision's
diff describes a text the page is not showing, so that view falls back to the patch.

The patch view renders each line's inline Markdown server-side (`markupHunks`), with links inert
and raw HTML escaped — in a diff, the markup is the content.

## Client

- `ui/tree.ts` collided case-insensitively with `ui/Tree.tsx` and broke the bundler's resolver;
  it is `tree-model.ts`.
- `VoiceInput` shares browser speech recognition between the Agent Bus note and every Q&A reply
  form: `Ctrl+Shift+Space` starts and accepts; `Esc` cancels and restores the draft.
- The WebSocket was torn down on every data load because the effect listed changing values; the
  handler lives in a ref and the socket opens once.
- `buildTree` walked the *uncollapsed* children after collapsing a single-child chain, so every
  collapsed folder contained a copy of itself.
- Two layout traps on the folder page: a path inside a button never truncates, because the button
  grows to fit it; and a file name of underscores cannot wrap. Either one pushed the table past
  the page. Separately, a class named `filters` collided with the sidebar's own.

## Daemon and CLI

- `setsid` gives the daemon a session of its own, so it outlives its terminal; without it
  (macOS) a detached child still outlives its parent.
- **Bun reports a dead unix socket as `FailedToOpenSocket`,** not `ECONNREFUSED`. A stale socket
  is removed only on that code; any other error belongs to a live daemon, and deleting its socket
  would cut it off.
- `-o` opened two tabs, because the launcher passed it on to the daemon; the launcher strips it.
- A port held by something other than mdhouse is detected by binding it for a moment *before*
  detaching, so the answer reaches the terminal rather than syslog.
- **prefs.json used to be lost** two ways: a file that failed to parse loaded as empty and the
  next save wrote that over it; and every process held its own copy, so the CLI, the service and
  a second daemon each undid the others' changes. Now: read–apply–write per change, temp file +
  rename, and an unreadable file is moved aside. **Then the fix had its own bug:** two changes
  at once in one process (two quick ★ clicks) both read the same file, and the later write
  dropped the earlier change — or failed renaming a shared temp file. Changes now queue
  in-process, and every temp file has its own name. Found by the 1.0 pre-release review.
- The systemd unit copies `PATH` from the installing shell (systemd's has no git, rg or bun) and
  `XDG_CONFIG_HOME` when set; another port gets `mdhouse-<port>.service`, which is also how it was
  tested without touching the real one.

## Security

- **DNS rebinding** read every served file and changed settings: under rebinding `Origin`,
  `Host` and `Sec-Fetch-Site` all say same-origin. `trustedHost()` refuses any `Host` that is not
  `localhost`, an IP literal or (with `--host`) the machine's name. Reproduced with
  `Host: evil.example` before the fix (200) and after (421).
- **Behind nginx (2.0.1)**: the proxy passes `Host: <its name>`, which 2.0.0 refused (421) — 0.5.0
  had no guard. `--host-name` lets only those names in; checked on :7793 — localhost / IP 421,
  `Host: rdvp` 200, `/ws` same-origin 101, cross-site 403.
- `/api/marks` and the WebSocket took cross-site requests — Bun parses a `text/plain` body as
  JSON regardless. Both now check `sameOrigin()`.
- **Wrapping Bun's `routes`**: the HTML bundle is an object with no enumerable values, so "every
  value is a function" was vacuously true and the guard replaced it with `{}` — the server would
  not start. Method maps are now recognised by their upper-case HTTP-method keys, and a test
  starts a real server so a startup failure cannot pass the suite again.

## Checkbox write-back (1.1)

- `--rw` became per folder: `Registry.create([{ path, writable }])`, a `writable` list in prefs
  (only saved folders can be in it), and `/add` with `rw` upgrading a served root in place.
  Before, the daemon built every root, saved ones included, with the one process flag.
- A tick is `POST /api/task { p, line, hash }` → `toggleTask()` → `Registry.writeFile()`; the
  watcher's push reloads every tab. The page also refetches after every click, so a box always
  carries the fingerprint of the file as it now is.
- **Trap:** the document page re-decided its view whenever the file's git status changed. A
  tick makes the file "modified", which threw the reader out of the document into the patch
  view, where boxes are disabled. The view is now decided once per document, when it arrives.
- **Trap:** a refused click reloads identical HTML (nothing was written), so the effect that
  re-enables boxes never re-ran and the box stayed disabled; the handler re-enables it itself.
- Verified on scratch git repos on a spare port: one tick → one changed line (`git diff`), a
  second tab followed live, a read-only folder's boxes stay disabled and a forced POST gets
  `403`, a stale fingerprint gets the note and no write.

## Answering and adding in the browser (1.2)

- `src/lib/qa.ts` finds a question's and its answer's line ranges per form and writes the
  answer in the question's own syntax; `src/lib/insert.ts` adds a block under a heading. Both go
  `POST` → pure function → `Registry.writeFile()`, on the per-file queue ticks use. The page's
  `data-hash` and the server's are the same `lineHash` over the same lines; a test checks every
  form.
- **Traps:**
  - A controlled textarea whose text went through `Doc` state lost keys typed faster than the
    re-render. The editor owns its text, and its element is made once and moved on reload, so the
    caret and undo survive another program writing the file.
  - The markdown-it rule that marks task items runs before inline parsing: `children` is still
    empty, so a status glyph is cut from `inline.content`.
  - A question found by fingerprint alone put the answer under the first of two alike questions;
    it now matches fingerprint and line first.
  - Answer text could become markup (`?` → a new question, `:::` → the end of a container, `---`
    → a heading); such lines are escaped on write and read back as typed.
  - Ranges must match the page: follow-on paragraphs, context quotes and lazy lines belong to the
    question; a bold answer's list belongs to the answer.
- A deep review before 1.2 found ten such bugs; a fuzzer (about 12k random documents, kept out of
  the repo) then checked that page and server agree on every question and that every answer
  reads back unchanged.
- Verified in headless Chrome on a scratch repo: every form inserted and replaced, Check & Save on
  a box and a glyph, a question changed and an answer written on disk under an open editor, and
  each heading action. A modified file opens on its diff, where editing is off.

## 2.0 — every file a page, one Q&A markup, agent skills

- **Addresses without `/d/`:** `/<rootId>/<rel>`, built and parsed by `lib/urls.ts` on server and
  page alike; a root id never takes a reserved name (`-2`); `/d/…` → 301, query kept.
- **Every file a page:** `kindOf()` by name, an unknown name by a NUL in its first 8 kB; Shiki line
  spans `id="L<n>"`, plain over 300 kB, no body over 5 MB. `/api/raw` sandboxes every reply (an SVG
  opened alone ran its script as mdhouse); HTML `allow-scripts` at an opaque origin; `.git` is 404.
- **One Q&A markup:** five forms with their own range rules → one item model on markdown-it's block
  parse (`qaItems`), shared by renderer and server; old forms converted on every read
  (`legacy.ts`), so a write writes them converted. `applyQa`: say · verdict · pick · tick · done ·
  target · edit, each against the item's fingerprint → 409.
- **File mentions:** a code span that is a whole path, a text word with a `/` or a Markdown name;
  existence asked in one batch, at most 500 per document.
- **Agent skills** in `.claude/skills/`: `/ask-questions` → `/resolve-questions`, `/find-issues` →
  `/fix-issues`; one `qa-states.md` so the four skills and the renderer read the same states.
  `/review` and `/resolve-findings` dropped.
- **First full `/find-issues` run** (`16c3fb5..b34933b`, subsystems A–I): 82 issues — 78 ✅, 3 🚫;
  each fix its own commit naming its id.
- **prefs.json, several writers:** one read (a rename is never seen half), `O_EXCL`
  `prefs.json.lock` (2 s stale → taken over), 0600 / 0700, symlink target kept, unknown keys kept,
  a newer `version` never written.
- **Writes whole or not at all:** temp file beside the document, renamed over it. Line endings
  from the neighbouring line. ⇊ finds its section on the block parse.
- **Measured:** the show-ignored scan off when the setting is off (big ignored trees ~240 ms → 0);
  40 repos asked in parallel (~225 → ~50 ms); the Files tab capped at 5000 (100k files: 2.7 s,
  1.9 MB → 0.4 s, 94 kB); a fence over 100 KB plain; the npm package without PNGs (833 → 184 kB).

## Agent Bus

Plan: [ab-integration.md](ab-integration.md). `mdhouse --agent-bus`; a page asks an AI session
(`<!-- AB: name -->`, else the default agents, else a pick) and shows its answer.

- Checked end to end against the real daemon: a page on a scratch server asked this repo's own
  Claude session; it went `→ sent` → `✓ read — working` → the answer.
- The `sent` event used to be lost: it is published before the page has its job id. The panel
  now fetches `/api/ab/job` right after it subscribes and merges by (to, kind, at).
- `<!-- AB: … -->` inside a code span counted — `Plans/TODO.md` named `agent-bus` and `name`.
  Code spans and fences are stripped before matching.
- The daemon refuses with `{"error": …}`; the panel showed the raw JSON — now its words.
- A restart drops every job, and their replies stayed queued in `#mdhouse@<host>`'s inbox for
  good. On connect mdhouse drains its own inbox.

## macOS (2.3.1)

Checked on macOS 26, Apple silicon, bun 1.4.4 from Homebrew: install, background start, hand-over,
exit, live updates, the page over an ssh tunnel; the whole suite.

- The suite hung: the C3 test starts a second server on `127.0.0.2`, which macOS does not have; the
  process exited and the stdout reader spun on `done`. It now stops at end of stream, and uses `::1`.
- Bun on macOS reports an address no interface has as EADDRINUSE ("Is port in use?"), Linux as
  EADDRNOTAVAIL — mdhouse said "in use by something that is not mdhouse" there, and threw on Linux.
  `hostIsLocal()` tells them apart.
- A plain file at the control socket's path: ENOTSOCK on macOS, ECONNREFUSED on Linux.
- `tmpdir()` is under the `/var` → `/private/var` symlink: tests built roots from the link, while
  served roots and git paths are real. Config paths written through a symlink missed their folder.
- `~/.bun/bin` is not on `PATH` with a Homebrew bun — `doc/mac.md`.

## Views, root switch, tab title (2.3)

- T3 the tab's title `FileName - PATH - Root - MDHOUSE` — `pageTitle()` in `src/ui/format.ts`, tested; a
  PATH like the root merges into it (one inside the other → the longer; the root's last folder
  starting the PATH → written once). A document that does not load is named from its address.
- T1 a root switch goes back to the page last open there — `mdhouse.lastByRoot`. First cut saved the
  address bar, which during navigation already held the next page — the old root got the new
  root's URL; a document is now saved by its own `url`. A page gone → nothing changes (`HEAD /api/raw`).
- T2 views V1 / V2 — `src/ui/views.ts`; started as an `All · V1 · V2` row narrowing every list, then,
  as asked, tabs after Mine narrowing the tree only (Files is "all"); `+` on titles and breadcrumbs;
  a layers-and-number icon. Checked in headless Chrome, wide / compact, light / dark.

## Packaging

- **Every npm release before 1.0.0 served `500 Build Failed` at `/`.** Bun bundles the UI at
  request time, and its JSX settings (`jsx: react-jsx`, `jsxImportSource: preact`) live in
  `tsconfig.json` — which `package.json` `files` did not include. A clone has the file, so it
  only failed for people who installed the package. Found by the 1.0 release check: `npm pack`,
  install into a temporary prefix, start it, load the page in a browser. That check is now part
  of every release.

## Verification habits

- `tsconfig.json` covers `src/` and `test/`; before 0.4.0 the tests were never typechecked.
- UI changes are checked in headless Chrome against the real trees, including at narrow widths
  and with a root of ~1 800 files.
- Anything that writes config is tested against a temporary `XDG_CONFIG_HOME` and a spare port,
  never against the live instance. 275 tests.
- Restarting the live instance re-adds folders that were added for the session only — a bare
  restart brings back just the saved ones.

## Sidebar directory counts

- Expanded folders retain their file-count link to the folder page; the name still toggles children.
- Verified expand/collapse and count navigation in a scratch browser; light/dark and 700px captures checked. Tree/view tests and TypeScript pass.

## R3

[`done/R3.md`](done/R3.md) — completed R3 Workspace items.

- [ARL.1](done/AgentReadableLinks.md) — project document links serve Markdown to agents.
