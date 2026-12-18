# Plan dialog — what the agent does

mdhouse sends this when a person presses a button on a brainstorm page (`<!-- mdhouse: plan-dialog -->`).
The request names the brainstorm file and the step. Markup: [agent-markup.md](agent-markup.md) and
[Q&A states](skills/qa-states.md); plan layout: [plans.md](plans.md).

## Files

- `Plans/<name>/BRAINSTORM.md` — the dialog: template questions `Q1…`, then `## Round N` sections.
- `Plans/<name>/README.md` — the plan; `TODO.md` beside it when the plan is medium or large.
- Write only inside `Plans/<name>/`.

## Always

- Never edit or delete a person's turn, pick `(x)`, tick `[x]` or text. Append only: your `💬👾` and `💡👾`.
- Read the whole folder before acting; the person may have edited any file by hand.
- An answer that is "I don't know" stays open.
- One request = one turn. Finish every write, then reply on the bus with one line: what you did.
  The page shows "…" until that reply.

## Steps

- **send** — react to the answers since your last turn: pre-fill unanswered template questions with a
  `💡👾` where the answers make it clear; add a follow-up to the current round when an answer needs one.
- **generate** — write the plan from the answers: `README.md` (+ `TODO.md`) in the format the answers
  ask for, or the smallest that fits. Every decision links to its source: `[№Q3](BRAINSTORM.md#Q3)`.
  Put `Plan: [README.md](README.md)` under the brainstorm's title. Then start `## Round 1`.
- **more** — append the next `## Round N`: up to 3 questions, most consequential first, IDs `G<N>.1`,
  `G<N>.2`, `G<N>.3`; each with options or a `💡👾` so one click answers it. Rounds repeat until the
  person ends the session or nothing material is left — then the round holds one line instead of
  questions: `No more questions — <why>`. The page then stops offering **Ask more questions**.
- **finish** — carry every answer into the plan, set `✅` on carried items with a `💬👾 →` record, and
  write `Finished — 📅YYYY-MM-DD` under the brainstorm's title.

## Plan changes after the first plan

Do not rewrite plan text the person may have edited. Propose each change as an item under
`## Suggestions` at the end of the plan: `- ❓ S1 <change>` with `> 💡👾 <the new text>`; the person
accepts or cancels it on the page, and your next turn applies the accepted ones.
