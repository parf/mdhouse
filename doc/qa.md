# Questions and answers in mdhouse

[Approved design for in-page forms](qa-ask.md#in-page-forms)

Plain GFM that reads well on GitHub and in an editor; mdhouse adds the behavior (buttons,
muting, folding) on render — never markup that only mdhouse understands. Glyph first in the line
(status, then severity).

Everything else mdhouse renders
beyond CommonMark is in [Markdown in mdhouse](markdown.md).

---

## Questions → answers, with a thread

```markdown
> ❓ Do we keep the old URLs?
> 💬 Yes, redirect for a year.
```

A thread — one 💬 per turn, the author as a badge (`👤parf`, `👾`, `📡slack`), a blank `>` between
turns so GitHub keeps them apart:

```markdown
- ❓ Do we keep the old URLs?
  > 💬👾 Redirect `/d/<root>/x.md` → `/d/x.md` for a year?
  >
  > 💬 ⚠️ 👤parf need more — which links are out there?
  >
  > 💬👾 14 in README files, 2 in issues.
```

- the item glyph is the state: `❓` waiting on me · `⏳` waiting on the agent · `✅` settled
- a `❓` / `⁉️` item is answered when its last 💬 is whole (not ⚠️) and from a person — a reply
  from 👾 / 📡 asks me again
- a partial answer = my `💬 ⚠️` while the glyph stays `❓`
- GitHub: a list item with a quote under it — readable as a chat

## A question with a suggested answer

```markdown
> ❓ Should the summary strip stay visible while scrolling a long findings file?
> 💡👾 Keep it sticky: the counts are what you come back to.
```

- 💡 is a proposed answer — the question still waits on me
- **✓ Accept** (shown as ✓ `Ctrl ↵`; Ctrl+Enter with focus on the row's buttons) — at once: `💡` → `✅ 💡`, and an answer `💬 👤parf agree` — signed, always
- **✗ Dismiss** — at once: `💡` → `🚫 💡`, an answer `💬 👤parf cancel`, and the question `🚫`
- **💬 Reply** — the field under the row: a reply, the question stays open; the row's ✓ Accept / ✗ Dismiss stay and take the typed text as the reason

## Findings — stages

An issue's 💡: **✓ Accept** (accept solution) → `✅ 💡` + `💬 👤parf accept`; **✗ Dismiss** — it
auto-ignores the issue: `🚫 💡` + `💬 👤parf ignore`, the issue `🚫`.

```markdown
- 🔴 `src/cli.ts:536` --fg hands over on a busy port — the unit "succeeds", nothing retries. Fix: exit 1
- ❓ 🟠 `package.json:46` dev script feeds `.` to the live instance
  > 💬👾 pin `:7790` + own config, or drop it?
- ⏸️ ⚪ `src/lib/search.ts:174` ReDoS without rg
  > 💬👾 needs a design — later
- ✅ 🟠 `test/control.test.ts:8` sockets in the real config dir
  > 💬👾 `112b307` — temp config via preload
```

| Line starts with | Stage | Looks |
|---|---|---|
| `🔴` `🟠` `⚪` | open, not processed | loud by severity |
| `❓` + severity | waiting on **me** | loudest |
| `⏳` + severity | waiting on the agent | normal |
| `⏸️` + severity | deferred | muted |
| `🎫` + severity | a ticket requested (who: `👤name` / `👥team`, required) — the agent files it, then `✅` + `🎫<ID>` | open, "ticket pending"; filed: "🎫 Ticketed to 👥team · ID", the ID a link when the agent wrote `🎫[ID](https://…)` |
| `✅` `🚫` + severity | settled | muted, folded |
| `🔵` | informational — treated as done or not relevant | muted, folded |

An issue id first in the claim (`- 🔴 D1 …`) is the item's anchor: `issues/2026-10/2026-10-07.md#D1`.
`№D1` in the text — a badge linking to it.

## Decisions — 📌

Use 📌 to make a decision stand out on the page. Use ✅ for a resolved question in the archive.

```markdown
- 📌 Q-R1 `/p/F/L/NJ/` — keep the 301 to `/p/F/L/`
  The name page filters NJ people itself.
  [History](RESOLVED.md#Q-R1)
- 📌 Q-R9 ClickHouse down → 503 + `Retry-After`
```

- `- 🚫 …` under a decision renders a muted alternative in an archived thread.
- `Q-R1` is the rule's anchor. `№Q-R1` links to it.
- Keep current rules in `DECISIONS.md` under topic headings and link to their archived history.
  See the [planning guide](../agents/plans.md#decisions-and-resolved-questions).
- A 📌 stays expanded. Open a question to propose a change to it.

## Pick one, or several

The markup decides: `( )` / `(x)` — one of (radio), `[ ]` / `[x]` — any of (checkboxes, GFM).

```markdown
- ❓ Dev server port:
  - ( ) `7790`, own config 🌟
  - ( ) `port: 0`, printed at start
  - ( ) keep `7777`
```

- Pick-one takes at most one 🌟 and one ⭐. Pick-many takes 🌟 on each recommended option.
- a click on `( )` writes `(x)` and clears the others — my answer: the question shows answered
  (green ?); `✅` is set by the agent once it carried the pick over
- the green ? is status only; **Change answer** at the row end opens the form, the pick kept
- a click on `[ ]` writes `[x]`; **✓ Confirm picks** (on its line, shown as ✓ `Ctrl ↵`; Ctrl+Enter with focus on an option) answers `💬 👤parf done`
- a comment on one option goes indented under it, as under any item

## 🎯 Selecting what to process

A click on the **🎯** at the right of a line (faint until hovered; tooltip `just doubleclick`) selects it at
once — no form; a double-click on the item's row — any item, a 📌 decision too — or **Alt+9** in the form do the
same. Written first in the line:

```markdown
- 🎯 🔴 `src/cli.ts:536` --fg hands its folders over …
- 🎯 ❓ 🟠 `package.json:46` the dev script …
```

- when any item carries `🎯`, `/fix-issues` and `/resolve-questions` act on those only
- the agent removes the `🎯` from each item it acted on

## Summary strip — filters by level

The strip starts with `? 3` and `All 6`. Hover over the question count or focus it to see
“3 waiting on you”. Severity filters include higher levels.

| Button | Shows |
|---|---|
| **? n** | open questions and disagreements |
| **All N** | everything, resets the filter |
| **🔴** | high only |
| **🟠** | medium and up, plus ❓ ⁉️ with no severity of their own |
| **⚪** | every open line, any severity |
| **✅** | done: ✅, an answered ❓ |
| **🚫** | closed, not as ✅: 🚫 ⏸️ 🔵 |
| **📌** | decisions |
| **🎯** | selected for the next run |

In a writable folder the strip ends with **Next ? (n)**: n open questions and issues; a click opens the next one
below the item you last opened or answered, after the last one the first. After each save, a line under the item:
**✓ Saved** On this page only (the tooltip names the file: not sent to the AI) · **Next ? (n)** · **Ask AI** (when on) — until the next action.

A level with 0 is not shown.

## Glyphs

| Glyph | Meaning |
|---|---|
| 🔴 | high — wrong, unsafe, breaks something now |
| 🟠 | medium — attention, not now |
| ⚪ | low |
| 🔵 | informational — treated as done or not relevant |
| ❓ | open question — needs an answer and has none; **waiting on me** |
| ⁉️ | disagreement — two sources contradict |
| ⏳ | in progress: the agent is on it, waiting on the agent |
| ✅ | done / fixed / decided |
| 🚫 | cancelled / rejected — by decision, nothing failed |
| ⏸️ | deferred / on hold |
| 📌 | a decision — settled, applies |
| 🎫 | a ticket requested — the agent files it |
| ⛔ | cannot be done — blocked, nothing ran |
| ❌ | failed — it ran and did not pass. Nothing else |
| ⚠️ | partial — follow-up required |
| 💬 | answer / reply — and nothing else |
| 💡 | a suggested answer — proposed, not yet the answer |
| 🎯 | selected for the next run |

A badge glyph with the name right after it, **no space**, becomes a chip: `👤parf` person,
`👥platform` team, `👾` AI agent (bare), `📡slack` source, `🎫RLM-412` ticket, `🏷️ui` tag,
`📅2026-10-06` date. First in a 💬 it is the author.

## Answering in the browser

In a folder served with `--rw`, in the plain document view (not a diff): a click on an item's
first glyph, on **💬 Reply** at the end of every open item's row, or anywhere on an unanswered question or an
open finding opens its form; 💬 beside an option comments on it; **✎** at the end of a reply (or a click on it)
edits it — the agent's records (`→ <sha>`) are read-only. "waiting on agent" and "ticket pending" are plain tags.

A question's or an issue's form: the field with the mic inside at its bottom right; rounded tabs on its bottom edge, at the left
edge — **💬** `Ctrl ↵` (Reply, the default — Ctrl+Enter; Ctrl+Shift+Enter saves and opens the next open question, named in
its tooltip) · **✕ Dismiss** · **🔍 Elaborate** · **⋯ More** (a second row: 🎫 Ticket · ⏸️ Defer · ↗ Open in editor) — and
`Esc` at the right edge (Cancel — the button and its key; a draft asks "Discard draft?" first). Signing: Settings → Sign
my replies. Every send button is its icon and key: 💬 `Ctrl ↵` is Reply, Comment or Save changes, by the form. An empty Reply answers as
it is: a 💡 accepted, else the question ✅; an issue without a 💡 needs a reply or Dismiss. A 💡's form: **✓ Accept**
(the default) · **✕ Dismiss** · **🔍 Elaborate**. Every action takes the note when one is typed. The
microphone or Ctrl+Shift+Space starts voice input; press it again to accept, or Esc to cancel and
restore the draft. The name: this browser's own (Settings → Your name; a cookie, attribution only — it gives no
access), else `"me"` in prefs.json settings; default from git — the local part of `user.email`,
else `user.name` without spaces. ↗ Open in editor (or Alt+E) opens the file at the
item in your editor.

Each action has one number, the same in every form, shown beside its label; **Alt+number** presses it — a key with
no button too. A form without an action leaves its number unused. Nothing in the form sets ⏳: that is the AI's state.

| # | Action | Question | Finding | 💡 suggestion | Option comment |
|---|---|---|---|---|---|
| 1 | 🚫 | Dismiss | Dismiss | ✕ Dismiss | |
| 2 | 🔍 | Elaborate | Elaborate | Elaborate | Elaborate |
| 3 | 🎫 | Ticket (⋯) | Ticket (⋯) | | |
| 4 | ⏸️ | Defer (⋯) | Defer (⋯) | | |
| 9 | 🎯 | key: select | key: select | | |
| E | | Open in editor (⋯) | Open in editor (⋯) | | Open in editor (⋯) |

✓ Accept is the 💡 form's Ctrl+Enter.

Each change touches only its item's lines. If the file changed since the page was loaded, the
save is refused or the form says so, and the text you typed is kept; leaving the page keeps it
too. A file with uncommitted changes says so under its title (**uncommitted file**); a click shows the diff.

A plain `- [ ]` checkbox (not under a ❓) is ticked with a click, not answered.

## The old forms

mdhouse used to read these too. They are now read as the markup above — the page shows them
converted, and the next write to the file writes them converted:

| Written as | Read as |
| --- | --- |
| `> ? q` · `> Q: q` · `> q: q` · `> Q q` | `> ❓ q` |
| `> ?! …` · `> !? …` | `> ⁉️ …` |
| `> A: a` · `> a: a` | `> 💬 a` |
| `> T: t` · `> t: t` · `> [!TIP] t` | `> 💡 t` |
| `> ! x` · `> !! x` | `> 🟠 x` · `> 🔴 x` |
| `> [!QUESTION]` + `> q` · `> [!ANSWER]` + `> a` | `> ❓ q` · `> 💬 a` |
| `**Q:** q` · `**A:** a` | `> ❓ q` · `> 💬 a` |
| `- **Q:** q` · `- **A:** a` | `- ❓ q` · `  > 💬 a` under it |
| `::: q` … `:::` · `::: a` … `:::` | `> ❓ …` · `> 💬 …` |
| `- ☐` · `- ☑` `- ✔️` · `- ☒` | `- ❓` · `- ✅` · `- 🚫` |

An answer block after its question (blank lines between) joins the question's quote.

## A typical Q&A session

How a plan gets worked through with an agent (Claude Code or alike), in a folder served `--rw`:

1. **Ask** — the agent writes each open question as `- ❓ <ID> …` in the owning plan's
   `QUESTIONS.md`, with a `💡` proposal or choices when useful
2. **Answer** — you open the file in mdhouse, click each ❓ and answer; Ctrl+Shift+Enter saves
   and opens the next open one
3. **Decide** — the agent archives the thread verbatim, verifies the anchor and leaves a link in
   `QUESTIONS.md`. It updates `README.md` when the target changes and `DECISIONS.md` for current
   rules that extend the specification
4. **Track** — the agent updates tasks in `TODO.md` with stable IDs, acceptance criteria and a link
   to the answer
