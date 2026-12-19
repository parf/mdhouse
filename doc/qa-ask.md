**Approved design · 2026-12-18** · [UI/UX Principles](../agents/skills/ui-ux.md)

# Ask AI

## Send a page

**Ctrl+Enter** sends the 🎯 selection by default. With nothing selected, it sends the page. A note is optional.

![Send with zero or two marked items, choose a recipient and continue a conversation](qa-ask/ask.png)

## Connection states

Show each author once. User messages sit on the right in blue, agent replies on the left in purple.
Keep the robot on AI contributions only. Waiting is grey. Errors use a red alert triangle and text.

![Waiting for a reply, no recipient, unreachable bus, offline agent and AI turned off](qa-ask/connection.png)

# In-page forms

**A colored left edge marks each item waiting for you.** Amber means an answer, choice or action is due.
Use amber for `?` and `!?`. Reserve red for critical alerts and errors. Findings keep their severity color. The action marker clears when you respond.

## Reply to a question

Attach rounded tabs below the field. Put the primary action first, Esc at the far right and the
mic inside the bottom-right corner. Show Reply and next (Ctrl+Shift+Enter) in the Reply tooltip.

Shortcuts — **Alt+1** Dismiss · **Alt+2** Elaborate · **Alt+3** Ticket · **Alt+4** Defer.

![Reply, expand More, follow up and see keyboard shortcuts](qa-ask/reply.png)

## Answer choices

![Three choices with 🌟 for the top recommendation and ⭐ for the runner-up, comments and a multiple-choice example](qa-ask/choices.png)

## Comment on a suggestion

Reply opens the note field below the suggestion. Ctrl+Enter accepts. Keep the action row below
the field. Accepting a solution leaves the fix pending.

![Accept a suggestion with an optional note while the fix remains pending](qa-ask/suggestions.png)

## Findings and decisions

[Glyphs](../agents/skills/glyphs.md) · 🔴 Critical · 🟠 Important · ⚪ Minor · ✅ Fixed · 🔵 FYI

A filed ticket reads 🎫 Ticketed to 👥team · ID — the ID links to the ticket when the agent wrote its http(s) URL.

A verified fix turns the edge light green. 🟢 means all is well. Optional actions alone leave the edge clear.

![Severity colors, a verified fix, an informational note and status labels without edges](qa-ask/findings.png)

## Replies and drafts

![Edit a reply, keep or discard a draft and move to the next question](qa-ask/thread.png)

## Voice input

![Dictate, review the transcript and continue typing if the microphone is unavailable](qa-ask/voice.png)

# Page actions

## Review a page

Show the question count first. Hover or focus for “N waiting on you”. Double-click an item to
toggle 🎯. Name hidden selections before bulk acceptance.

![Filter items, double-click to mark them and review hidden suggestions before accepting all](qa-ask/review.png)

## Add a block

Hover over any checklist item to **Reply**, even after checking it off. On touch screens, Reply stays visible.

![Reply to an unchecked item or comment on a completed task without changing its checkbox](qa-ask/insert.png)

# Planning and flows

## Plan dialog

![Send answers, generate a plan and finish a brainstorm](qa-ask/plan.png)

## Flow run

![Check evidence, report an outcome or confirm cancellation](qa-ask/run.png)
