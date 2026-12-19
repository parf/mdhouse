# Git write routes — superseded wording

Withdrawn 2026-12-18 (BT.19, after B3 / BT.15): the UI commits only through the Changes tab
(`/api/git/commit-files`); `/api/git/commit` and `/api/git/commit-file` are removed. Current rule:
[DECISIONS.md](../DECISIONS.md#commit-only-through-the-changes-tab--2026-12-18).

Prior wording, verbatim from `Plans/DECISIONS.md`:

## Commit from a document's own page — 2026-10-28

- `Commit` / `Commit + Push` under the title commit **that file only** —
  `POST /api/git/commit-file`, `git commit -- <file>`, untracked added first. The repo-wide
  `git commit -a` stays on the git view; `Reset file` beside them is per-file too.
- No non-Markdown tick, unlike `/api/git/commit`: that tick guards files the user never looked
  at, and this is the file on screen. The route takes any file; the buttons show only for
  Markdown, because `/api/doc` reports `status` for Markdown alone.
- Push is the existing `/api/git/push` — its rules (refuses over uncommitted non-Markdown, asks
  over uncommitted Markdown) are unchanged, and a push refused after the commit landed says so.
