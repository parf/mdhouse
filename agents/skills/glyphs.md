# Glyphs

These are the shared meanings; rows marked **new** are additions our processes need. The glyph
is the **first symbol of the line** — status first, then severity
(`- ✅ 🔴 …`). Default is no glyph: an ordinary line takes none.

## Severity — how much it matters

| Glyph | Meaning | Use | Renders |
|---|---|---|---|
| 🔴 | high — wrong, unsafe, breaks something now | a finding; the first line of an item | loud, never folded |
| 🟠 | medium — attention, not now | a finding | strong |
| ⚪ | low | a finding | normal |
| 🔵 | info / not applicable — skipping it costs nothing | a note in a review | quiet |

## Open — someone must act

| Glyph | Meaning | Use | Renders |
|---|---|---|---|
| ❓ | open question — needs an answer and has none; **waiting on me** | a question; a finding that needs my call (`- ❓ 🟠 …`) | amber `?` until answered, then green `?` (display only) |
| ⁉️ | disagreement — two sources contradict | name both sources | amber `!?` until answered, then green `!?` (display only) |
| ⏳ | **new** — in progress: the agent is on it, waiting on the agent | after my answer, until the agent replies | normal |

## Status — what happened (settled)

| Glyph | Meaning | Use | Renders |
|---|---|---|---|
| ✅ | done / fixed / decided | proof or the commit in the 💬 under it | muted, folded |
| 🚫 | cancelled / rejected — by decision, nothing failed | the deciding evidence in the 💬 | muted, folded |
| ⏸️ | deferred / on hold | why it waits | muted |
| 📌 | a decision that matters — a rule much other work keeps following; a usual decision is ✅ | `- 📌 <id> <title>`, the body under it, `- 🚫 …` under it a rejected alternative | a card, never folded; the 🚫 lines muted |
| 🎫 | a ticket requested — the agent files it | the user's 💬 names who: `👤name` / `👥team` (required); the agent then sets ✅ + `🎫[<ID>](<url>) → 👤name` with the URL its tracker tool returned (none → `🎫<ID> → 👤name`) | open, "ticket pending" |
| ⛔ | cannot be done — blocked, nothing ran | name the obstacle | strong |
| ❌ | failed — it ran and did not pass. Nothing else | the output | loud |
| ⚠️ | partial — follow-up required | what is missing | strong |

## Answers and threads

| Glyph | Meaning | Use | Renders |
|---|---|---|---|
| 💬 | answer / reply — and nothing else | one 💬 per turn, under the ❓ / ⁉️ / item | bubble: a person's on the right, blue; 👾's on the left, purple |
| 💡 | a suggested answer — proposed, not yet the answer | `💡👾 …` under a ❓; **✓ Accept** → `✅ 💡` + `💬 👤parf agree — …`; **✗ Dismiss** → `🚫 💡` + `💬 👤parf cancel — …`, the question `🚫`; **💬 Reply** just replies — the text optional; on an issue **✓ Accept** (`💬 👤parf accept`) / **✗ Dismiss** (`💬 👤parf ignore`, the issue `🚫`) | 👾's purple bubble, Accept / Dismiss / Reply; decided: muted |
| 💬 ⚠️ | partial answer | the line after it says what is missing; the item stays ❓ | its author's bubble, ⚠️ first |

<a id="badges--a-glyph-glued-to-a-name"></a>

## Badges — a glyph glued to a name

A badge glyph with the name right after it, **no space**, becomes a chip: `👤parf`. With a space
it is just a glyph — `🎫 …` is the handed-off status, `🎫RLM-412` a ticket badge. The name runs
to the next space or punctuation; inner dots and dashes stay (`📅2026-10-06`, `🏷️v1.4`).
First in a 💬 it is the author.

| Badge | Kind | Example | Chip |
|---|---|---|---|
| 👤 | person | `💬 👤parf …` | neutral |
| 👥 | team / group | `👥platform` | blue |
| 👾 | AI agent — bare, no name: any agent (Claude, Codex) signs the same | `💬👾 …`, `💡👾 …` | purple |
| 📡 | source — where it came from: a channel, a ticket system, mail | `📡slack` | teal |
| 🎫 | ticket | `🎫RLM-412` | orange |
| 🏷️ | tag / area | `🏷️ui` | quiet |
| 📅 | date | `📅2026-10-06` | quiet |

## Selection

| Glyph | Meaning | Use | Renders |
|---|---|---|---|
| 🎯 | **new** — selected for the next run: when any item has it, the agent processes those only | first in the line, before the stage: `- 🎯 🔴 …`; a click on a line's 🎯 (right, on hover) — at once, no form; also a double-click or Alt+9 in the form; the agent removes it once it acted | blue right edge, dashed top and bottom, 🎯 lit, ➤ in wide margins. Left edge keeps its severity. Strip filter `🎯 N` |

## Options — choosing

| Glyph / markup | Meaning | Use | Renders |
|---|---|---|---|
| `- ( )` / `- (x)` under a ❓ | one of — an option / the picked one | radio; a pick settles the ❓ | radio |
| `- [ ]` / `- [x]` under a ❓ | any of — an option / a picked one | GFM task items | checkbox |
| 🌟 | recommended option | at most one for pick-one, each recommended option for pick-many | highlighted |
| ⭐ | runner-up (rank 2) | optional, at most one for pick-one | slightly highlighted |

## Requests on existing text (not this iteration)

| Glyph | Meaning | Use | Renders |
|---|---|---|---|
| 👉 | **new** — a request about the block above: ask, why, elaborate, rewrite, remove | `> 👉 **rewrite:** …` right after the block | request block |
| ✅ 👉 | the request is done | the agent flips it | muted |

## Callouts (already rendered)

| Glyph | Meaning |
|---|---|
| ‼️ | important — must not be missed |
| 💡 | tip, suggestion |
| ℹ️ | note, FYI |
| 🟢 | OK — nothing to worry about, always |

Never: yellow anything, a bare `?`, ❌ for anything but a failure, green on something that needs action.
