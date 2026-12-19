# Syntax — everything mdhouse reads

One page, every form. Details: [Markdown in mdhouse](markdown.md) · [Questions and answers](qa.md).

## Markdown

| Write | Get |
| --- | --- |
| `\| a \| b \|` + `\| --- \| --- \|` | table |
| `- [ ]` · `- [x]` | task — tickable with `--rw` |
| `> [ ]` · `> - [ ]` | task in a quote — the same task |
| `~~text~~` | ~~text~~ |
| `https://bun.sh` | a link |
| `text[^1]` … `[^1]: note` | footnote |
| `` `code` `` · ` ```ts ` fence | code, highlighted |
| ` ```mermaid ` fence | diagram |
| `> [!NOTE]` `[!TIP]` `[!IMPORTANT]` `[!WARNING]` `[!CAUTION]` | alert |
| `## Heading` | `#heading` anchor |
| `{#id .class}` after a heading / paragraph | id, classes |
| `---` YAML block at the top | front matter, not shown |
| `<details>`, `<p align="center">`, `<br>` … | raw HTML |
| `\` at the end of a line · `\ ` | line break |
| `[x](other.md#section)` · `[x](src/cli.ts)` | the file's page |
| `![x](logo.png)` | image |
| `src/cli.ts:557` · `Plans/README.md` in the text | green link to the file (at that line) |

Not supported: `:smile:`, `==highlight==`, `H~2~O`, `x^2^`, `$math$`, `[[page]]`.

## Q&A

| Write | Get |
| --- | --- |
| `- ❓ q` · `> ❓ q` | question — waiting on me |
| `- ⁉️ …` · `> ⁉️ …` | disagreement — two sources contradict |
| `> 💬 a` | answer / reply |
| `> 💬 ⚠️ …` | a partial answer — the question stays open |
| `> 💡 …` | suggested answer — ✓ Accept / ✗ Dismiss |
| `> 💬👾 …` · `> 💬 👤parf …` | reply with its author |
| `>` (blank) between turns | thread |
| `- 🔴 …` `- 🟠 …` `- ⚪ …` · `> 🟠 …` | finding: high · medium · low |
| `- 🔵 …` | informational |
| `❓` `⏳` `⏸️` `🎫` `✅` `🚫` + severity | waiting on me · on the agent · deferred · ticket · done · cancelled |
| `- 📌 Q-R1 …` · `- 🚫 …` under it | decision · rejected alternative |
| `- 🔴 D1 …` · `Q-R1` · `RW.2` | item id — anchor `#D1` |
| `№D1` · `№H` in the text · `[№Q3](DECISIONS.md#Q3)` | badge, a link to `#D1` |
| `- ( )` · `- (x)` under a question | pick one |
| `- [ ]` · `- [x]` under a question | pick several — ✓ Confirm picks |
| `🌟` · `⭐` on an option | suggested · runner-up |
| `- 🎯 …` first in the line | selected for the next run |
| `> 👉 **rewrite:** …` after a block | request: `ask` `why` `elaborate` `rewrite` `remove` |
| `👤parf` `👥team` `👾` `📡slack` `🎫RLM-412` `🏷️ui` `📅2026-10-06` | badge chip |

## Short forms — read as the above

| Write | Read as |
| --- | --- |
| `> Q: q` · `> q: q` · `> Q q` · `> ? q` | `> ❓ q` |
| `> A: a` · `> a: a` | `> 💬 a` |
| `> T: t` · `> t: t` · `> [!TIP] t` | `> 💡 t` |
| `> ! x` · `> !! x` | `> 🟠 x` · `> 🔴 x` |
| `> ?! …` · `> !? …` | `> ⁉️ …` |
| `> [!QUESTION]` · `> [!ANSWER]` | `> ❓` · `> 💬` |
| `**Q:** q` · `**A:** a` | `> ❓ q` · `> 💬 a` |
| `- **Q:** q` · `- **A:** a` | `- ❓ q` · `  > 💬 a` under it |
| `::: q` … `:::` · `::: a` … `:::` | `> ❓ …` · `> 💬 …` |
| `- ☐` · `- ☑` `- ✔️` · `- ☒` | `- ❓` · `- ✅` · `- 🚫` |
