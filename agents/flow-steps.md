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
| **docs-new** | write the documentation the project lacks for what it does now | new pages beside the project's docs, each line a claim the code backs |
| **docs-update** | find docs the code no longer matches | each fix as a `💡👾` on the page it changes, for ✓ / ✗ |
| **report** | the team's work: a ToC by person, a summary per person, then the whole — where the project moved and what was added, by feature; a week, or since the last report | `Plans/reports/work/YYYY-MM/YYYY-MM-DD.md` (today) |

- **detect** and **report** append to today's file when it exists; a run opens with its own `#` heading.
- **resolve** is sent only when the newest issues file holds something triaged; an untriaged issue gets AUTO
  at most, as fix-issues says.
- **docs-update** never rewrites a page itself: the person accepts each 💡.
