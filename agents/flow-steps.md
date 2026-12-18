# Run Flow steps — what the agent does

mdhouse sends this when a person presses a button on the Run Flow page (`/<project>/?flow=`). The request
names the step, the project (for **resolve**: the issues file) and, when the step has one, the file to write.
Markup: [agent-markup.md](agent-markup.md) and [Q&A states](skills/qa-states.md).

## Always

- Write only the step's output below — nothing else in the project, unless the step says so.
- Never edit or delete a person's turn, pick `(x)`, tick `[x]`, ✓ / ✗ or text. Append only.
- One request = one turn. Finish every write, then reply on the bus with one line: what you did.
  The page shows "…" until that reply.

## Steps

| Step | Do | Writes |
| --- | --- | --- |
| **detect** | [find-issues](skills/find-issues/SKILL.md), default scope: since the last review | `Plans/issues/YYYY-MM/YYYY-MM-DD.md` (today), `Plans/subsystems.md` |
| **resolve** | [fix-issues](skills/fix-issues/SKILL.md) on the named file — act only on what the person triaged | code and docs the triage approved; the outcome in place, ✅ + commit |
| **docs-new** | write the documentation the project lacks for what it does now | new pages in the docs folder — the first of `doc/`, `docs/`; neither → `docs/`; each new page as a `💡👾` link in the docs index ([below](#docs)) |
| **docs-update** | find docs the code no longer matches | each fix as a `💡👾` on the page it changes, for ✓ / ✗ |
| **report** | the [work report](#work-report) since the last report; the first one: the last 7 days | `Plans/reports/work/YYYY-MM/YYYY-MM-DD.md` (today) |
| **report-week** | the [work report](#work-report) for the last 7 days | the same file |

- **detect** and the reports append to today's file when it exists; a run opens with its own `#` heading.
- **resolve** is sent only when the newest issues file holds something triaged; an untriaged issue gets AUTO
  at most, as fix-issues says.
- **docs-update** never rewrites a page itself: the person accepts each 💡.

## Docs

- Every line a claim the code backs: read the code, run it where you can; no plans, no history.
- A new page is a whole file; its link goes into the docs index — the folder's `README.md`, else the project's
  `README.md` docs section — as `> 💡👾 [Title](doc/page.md) — <one line>`. ✗ on it: delete the page in your next turn.
- Never rewrite a page a person wrote; propose the change as `💡👾` under the paragraph.

## Work report

What the team did — per person and overall; every branch, not only the main one. Heading:
`# Work report — <Mon D, YYYY> · <from>..<HEAD short sha>`; **report** starts at the `<sha>` after `..` in the last
report's heading (`Plans/reports/work/*/*.md`), **report-week** at the first commit of the last 7 days.

```markdown
# Work report — Dec 18, 2026 · b34933b..7bb6875

- [Serg Parf](#serg-parf) — 12 commits, +840/−210, 31 files
- [Anna K](#anna-k) — 3 commits, +96/−12, 4 files

## Overall

- Where the project moved: two to four lines, by feature or plan.
- Added: <feature> — [plan task](../../../project-flow/TODO.md#PF.20); <feature> — …

## Serg Parf

12 commits, +840/−210, 31 files

- Run Flow: one screen of buttons in sections; Detect → Resolve issues.
- …

## Problems

- Found in this range: [issues 2026-12-18](../../../issues/2026-12/2026-12-18.md) — or "not reviewed; run Detect issues".
```

- People sorted by volume, largest first; the numbers exactly from `git log --numstat`, generated files
  (lock files, `dist/`, `*.min.*`) left out.
- Under each person, what changed for the product, the users or the team — grouped by feature or task, not by
  file; detail in proportion to the volume: a large contribution several lines, a small one one line.
- No file paths under a person; task ids and module names are fine. Never invent a commit or a number.
- Problems are not reviewed here: link the issues files that cover the range, or say none does.
