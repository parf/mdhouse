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
| **report** | the [code review](#code-review) since the last one; the first one: the last 7 days | `Plans/reports/work/YYYY-MM/YYYY-MM-DD.md` (today); its errors in today's issues file |
| **report-week** | the [code review](#code-review) for the last 7 days | the same files |
| **delivery** | the [feature delivery report](#feature-delivery) for the last 7 days | `Plans/reports/delivery/YYYY-MM/YYYY-MM-DD.md` (today) |

- **detect** and the reports append to today's file when it exists; a run opens with its own `#` heading.
- **resolve** is sent only when the newest issues file holds something triaged; an untriaged issue gets AUTO
  at most, as fix-issues says.
- **docs-update** never rewrites a page itself: the person accepts each 💡.

## Docs

- Every line a claim the code backs: read the code, run it where you can; no plans, no history.
- A new page is a whole file; its link goes into the docs index — the folder's `README.md`, else the project's
  `README.md` docs section — as `> 💡👾 [Title](doc/page.md) — <one line>`. ✗ on it: delete the page in your next turn.
- Never rewrite a page a person wrote; propose the change as `💡👾` under the paragraph.

## Code review

What the team did — per person and overall; every branch, not only the main one — and what is wrong in it. Heading:
`# Code review — <Mon D, YYYY> · <from>..<HEAD short sha>`; **report** starts at the `<sha>` after `..` in the last
review's heading (`Plans/reports/work/*/*.md`), **report-week** at the first commit of the last 7 days.

```markdown
# Code review — Dec 18, 2026 · b34933b..7bb6875

- [Serg Parf](#serg-parf) — 12 commits, +840/−210, 31 files
- [Anna K](#anna-k) — 3 commits, +96/−12, 4 files

## Overall

- Where the project moved: two to four lines, by feature or plan.
- Added: <feature> — [plan task](../../../project-flow/TODO.md#PF.20); <feature> — …

## Serg Parf

12 commits, +840/−210, 31 files

- Run Flow: one screen of buttons in sections; Detect → Resolve issues.
- …

## Errors

- [Issues 2026-12-18](../../../issues/2026-12/2026-12-18.md): R1–R3 — 1 🔴, 2 🟠 — or "none found"
```

- People sorted by volume, largest first; the numbers exactly from `git log --numstat`, generated files
  (lock files, `dist/`, `*.min.*`) left out.
- Under each person, what changed for the product, the users or the team — grouped by feature or task, not by
  file; detail in proportion to the volume: a large contribution several lines, a small one one line.
- No file paths under a person; task ids and module names are fine. Never invent a commit or a number. Keep a large
  piece of work that spans many commits even when its diff is too long to read whole.
- **Errors**: read the diffs. Look for bugs, regressions, typos, unchecked null, unsafe input, broken invariants,
  missed edge cases, dead code, breaches of the project's own rules. Each one is an issue in today's issues file
  (`Plans/issues/YYYY-MM/YYYY-MM-DD.md`, appended when it exists) under the run's own heading
  `# Code review errors — <Mon D, YYYY> · <from>..<sha>`, ids `R<n>` after the file's highest `R`, in the
  [find-issues format](skills/find-issues/SKILL.md#format) — the first line ends with the author, `👤name`. Only what
  the diff shows — never invent a line or a file. The person triages them; **Resolve** fixes the accepted ones.
- No tests here.

## Feature delivery

What landed on the main branch in the last 7 days — for everyone on the team, including people who do not read
code. Not a review: no errors, no tests. Heading: `# Feature delivery — <Mon D, YYYY> · <from>..<HEAD short sha>`.

```markdown
# Feature delivery — Dec 18, 2026 · b34933b..7bb6875

23 commits, +1210/−340 by 3 people.

## Delivered

- **Run Flow** — one screen of buttons: detect issues, resolve them, write docs and reports.
- **Plan the project** — a brainstorm that becomes the project's plan.

## Serg Parf

12 commits, +840/−210, 31 files

- Run Flow sections and one-click steps.
```

- Only commits reachable from the main branch (`main`, else `master`) in the window, merges counted once.
- **Delivered** first: one line per feature, what a user can now do — in plain words, no code terms.
- Then people by volume, largest first, the numbers exactly from `git log --numstat`, generated files left out;
  under each, what they delivered, detail in proportion to the volume.
- No file paths; task ids and module names are fine. Never invent a commit or a number.
