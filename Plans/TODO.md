# TODO — mdhouse

<!-- Items in the suggested syntax — [agent-markup.md](../agents/agent-markup.md): a glyph, an ID (`T1`, `T2` …), a one-line title -->

What is done is in [`DONE.md`](DONE.md); user-facing history in
[`CHANGELOG.md`](../CHANGELOG.md).

Development model: [AI team](ai-team/README.md) — the project-wide roles, Agent Bus coordination,
Kitty launcher and plan-accountability rules used to deliver work across releases.

## Active projects

- [R3 — Paradigm Shift](R3/README.md) ([TODO](R3/TODO.md)) — the next release: mdhouse changes from a Markdown viewer/tool
  into a project, collaboration and agent-workflow environment
  - [Workspaces](R3/workspaces/README.md) — personal/team access, directories, installation,
    project flows, full Markdown editing and Agent Bus control
- [Buttons](brainstorm/buttons/README.md) — review every interactive button: what we have, what we should have,
  what people use; rename or remove — research and brainstorm with Fable and Astra first
- [Project Flow](project-flow/README.md) ([TODO](project-flow/TODO.md)) — plan new work as a live AI
  dialog: templates, `BRAINSTORM.md`, generated plan, Grill-Me rounds, grouped Run Flow page

## Open items

- [ ] T1 Mermaid 13 — the served bundle carries its own DOMPurify 3.4.12 (`mermaid/dist/chunks/mermaid.esm.min/chunk-*.mjs`);
  unreachable under `securityLevel: strict` with `dompurifyConfig` in `secure`, but only a Mermaid upgrade replaces it
- [ ] T4 Save while a path is swapped — `Registry.writeFile()` checks the path, then renames by name: a small window is
  left in which a local process swapping the file or its folder could redirect the write. Older than ENV1; shows no hidden content
