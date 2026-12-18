# UX reviews — 📅2026-12-18

Sources for the [UX proposal](../README.md#ux-proposal). Recorded as received.

## #mmx/astra — second pass

**Best path**

- **Must · PF.7 → PF.2** — Keep the three main buttons. Under **Plan something new**, offer **Feature** and **Business idea**. Show **Resume [name]** above them when there's unfinished work.
- **Must · PF.2–3** — Choose a template → name it → preview the folder → **Create brainstorm**. For a feature, offer **Link to existing plan** so the parent is clear without changing Q2's folder rule.
- **Should · PF.1** — Open with three prompts about the problem, audience and desired outcome. Let people expand the rest or **Generate plan** now. Twelve or thirteen questions can look like a prerequisite.
- **Must · PF.4–5** — Save answers before generation. Show **Generating plan…** and offer **Retry** on failure so a second attempt keeps the answers and creates no duplicate files.
- **Must · Q5–Q7** — Put the plan in `Plans/<name>/README.md`, with tasks inline for small plans and a separate `TODO.md` for larger ones. Append each question round to `BRAINSTORM.md`. Link both ways so the plan stays readable.
- **Must · PF.6** — The missing step is getting new answers into the plan. Offer **Update plan → Review changes → Apply changes** to preserve manual edits. Let people **Finish for now** with open questions.
- **Should · PF.6** — Ask up to three questions per round, most consequential first. **Ask more questions** adds a round. **Hide 3 unanswered questions** replaces my earlier removal suggestion so skipped questions are recoverable.

**Template wording**

- **Must · Both** — "Answer what you can. Skip a question or choose 'I don't know' to leave it open." Show unresolved points in the draft so AI guesses don't become decisions.
- **Should · Feature Q1–3** — "What's hard to do today?" "Who needs to do it?" "Walk through one example, from the first action to the result." This removes the repeated audience question.
- **Should · Feature Q6, Q8, Q10** — Move file layout to **Plan format** with **Suggest a format** as default. Change "docs only" to "documentation" so choices can overlap. Ask "What can we test to show this works?"
- **Should · Business Q5–7** — "Who uses it? Who pays?" Make "Not decided" exclusive. Replace "How big can it get?" with "How many paying customers could you reach in year one, and what would each pay?" Give estimates a time frame.
- **Should · Business Q10–11** — "Which assumption would sink the idea if it were wrong?" "How will you test it? What result would make you continue, change course or stop?" This ties the first test to a decision.

**Gaps and extras**

- **Must · Roadmap** — Reconcile "not started" with PF.1–4 checked. Verify folder creation and generation before marking them done. The notes describe an empty-file action and non-runnable packages.
- **Nice** — Add **Find a flow** across all groups so repeat users can jump straight to a familiar review.
- **Nice** — Add **Show source answer** beside a plan decision so a reader can check what prompted it.

## Fable — review

Framed on the main idea: live AI dialogs on rendered pages, not a chat box.

**Strong**

- The main idea fits what mdhouse already has. `doc/qa.md` gives `( )`, `[ ]`, 💡 with ✓ agree / ✗ cancel, and 💬 replies, so the dialog needs a loop around existing markup, not a new widget set.
- Files are the state: resumable, diffable in git, readable by any agent. A chat box gives none of that.
- Templates as plain Markdown, one flow for feature and plan, `BRAINSTORM.md` as a meta file.

**Weak or risky**

- 🔴 The dialog has no turn-taking rule. An AI that reacts to every click rewrites the page under the user and hits the stale-write check (409). The AI should react only on an explicit action (Generate, Grill more).
- 🔴 User and AI writing the same file is the real constraint behind Q5 and Q6.
- 🔴 Question IDs collide. Templates use Q1–Q12; Grill-Me rounds and the plan's own questions will reuse them, which breaks `№Q` links and makes "unanswered follow-ups" indistinguishable from template questions. Use round-scoped IDs (`G1.1`, `G2.3`).
- 🟠 "Features within plans" (Goal) has no home: Q2 chose `Plans/<feature>/` and rejected the in-plan location.
- 🟠 Two question mechanisms will exist: the flow runtime's questions and evidence in `FlowBar.tsx`, and file Q&A. Pick file Q&A as the single surface.
- 🟠 Three buttons orphan the `feature-delivery` family (4 packages). The "Run flow on" target selector sits above everything today and is meaningless for "Plan new".
- 🟠 Nothing covers Ask AI being off or unreachable, regenerating over a hand-edited plan, or how a brainstorm ends.
- ⚪ PF.2–PF.4 are ticked under "draft, not started", and `src` has no `BRAINSTORM` reference.

**Q5–Q7**

- Q5: plan in `README.md` (+ `TODO.md` if larger) beside `BRAINSTORM.md`; keeps AI output out of the file the user is answering.
- Q6: Grill-Me rounds appended to `BRAINSTORM.md` as `## Round N`, linked both ways. The AI only appends.
- Q7: always a folder. Drop "Small — one file" from New Feature Q6, or let the AI propose size as a 💡.

**Recommended UX**

- First screen: Plan something new, Review work, Write documentation, plus Build / deliver for feature-delivery. In-place expand, Change, Resume brainstorm, Find a flow. Target selector only inside Review and Docs.
- Plan new: kind → name → preview path → Create; Open existing.
- Answering: the user writes three free answers, then the AI pre-fills the remaining questions as 💡 suggestions and options, so the rest is ✓ / ✗ / pick.
- Generate plan: one sticky action bar on brainstorm pages — progress, Generate plan, AI state ("AI is writing…", "AI is waiting for you"). Every plan decision links back to its source answer.
- Update plan: the AI's changes arrive as 💡 suggestions on the plan page, accepted or rejected per item — instead of a separate diff screen; protects manual edits.
- Grill-Me: at most 3 questions per round, each with options or a 💡 so one click answers it. "Ask more questions" adds a round.
- Clean up: "Hide N unanswered", scoped to Grill-Me rounds; hidden questions fold into a collapsed block; never template questions or "don't know".

**Ideas to add**

- must — explicit turn model and "whose move" indicator.
- must — round-scoped question IDs.
- must — graceful state when Ask AI is off; the file flow still works by hand.
- must — an end state: "Finish brainstorm" carries answers into the plan and archives the thread.
- should — "What's waiting for me" inbox across pages (open ❓ and 💡).
- should — "Changed since your last visit" highlights after an AI turn.
- should — "Accept all suggestions in this section".
- should — "Plan a feature inside an existing plan" entry.
- should — undo of the last AI turn (one git-level revert).
- nice — confidence mark on 💡.
- nice — "Challenge this answer" on any answered question.
- nice — grill personas (skeptic, customer, security) per round.
- nice — save a finished brainstorm as a new template.
- nice — voice answers for the first three prompts (voice input exists in the Q&A editor).
