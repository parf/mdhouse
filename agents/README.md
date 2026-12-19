# mdhouse for agents

Read the writing rules before writing plans, questions, issues or decisions.
Apply [UI/UX Principles](skills/ui-ux.md) to every new UI element, from design through review.

When a user request arrives through Agent Bus, always send the answer through Agent Bus. Use the
request's full return route, including its topic and tag.

## Writing rules

- [Plans](plans.md) — plan files, task IDs, decisions, sprints, reviews and archiving
- [Glyphs](skills/glyphs.md) and [Q&A states](skills/qa-states.md) — meanings and who acts
- [Agent markup](agent-markup.md) — forms for questions, issues and decisions
- [Suggested markup](skills/markup.md)
- [Markdown syntax mdhouse reads](https://raw.githubusercontent.com/parf/mdhouse/main/doc/syntax.md)

## Skills

Claude Code: copy `skills/` to `.claude/skills/`. Any other AI: read a `SKILL.md` and follow it.

- [ask-questions](skills/ask-questions/SKILL.md) — ask a question for the user to answer on the page
- [resolve-questions](skills/resolve-questions/SKILL.md) — carry answers into plans
- [find-issues](skills/find-issues/SKILL.md) — review changes and write findings
- [fix-issues](skills/fix-issues/SKILL.md) — act on triaged findings
- [What we check](skills/review-checklist.md)

## Reference

- [Install — runbook for an AI](install.md)
- [mdhouse-rag-sync](rag-sync.md)
- [Flow authoring packages](flows/README.md) · [catalog.json](flows/catalog.json)
- [Plan dialog](plan-dialog.md) — what to do on a brainstorm page's button · templates: [New feature](templates/plan/new-feature.md), [Business idea](templates/plan/business-idea.md), [Project](templates/plan/project.md)
- [Run Flow steps](flow-steps.md) — what to do on a Run Flow button: detect · resolve · docs-new · docs-update · report
- [Docs for people](https://github.com/parf/mdhouse/tree/main/doc)

This folder is the installed, read-only reference served as `_mdhouse`. Never write here.

Fetch `/agents/README.md` from your mdhouse host. Follow relative links under `/agents/`.
For a project document URL, use `curl -fLsS -H 'Accept: text/markdown' "$URL"` to read its source.
