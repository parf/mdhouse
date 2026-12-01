# MW.2.3 — Connect Ask AI on first launch

[№MW.2.3](TODO.md#MW.2.3) · [Workspace spec](README.md#workspace)

## Scope

On daemon startup, connect Ask AI to a dedicated local assistant when Agent Bus is active and the
instance has no configured endpoint or default agent. Respect explicit Bus off and project overrides.

## TODO

- [ ] Probe local account sockets at standard Linux and macOS paths. Require a response from Agent Bus.
- [ ] Create `~/mdhouse` and missing `README.md`, `AGENTS.md` and `CLAUDE.md`. In `AGENTS.md`, tell
  the agent to read and follow the installed reference `README.md` by absolute file path.
  `CLAUDE.md` contains `Read AGENTS.md.`
- [ ] Reuse a working assistant in the dedicated `mdhouse` tmux session or start one available
  Agent Bus launcher for Codex, Claude or OpenCode there, with `~/mdhouse` as its working directory.
  Give a newly started assistant the same installed-reference instruction once.
- [ ] When the assistant is reachable on the selected bus, make that endpoint and agent the
  instance defaults so Ask AI can send to it without setup. Update the install runbook.
- [ ] In the starter instructions, require answers to user requests received through Agent Bus to
  go back through Agent Bus on the request's return route. Keep the rule in the installed guide.
- [ ] In Settings → Instance → Agent Bus, show how to attach to the managed `mdhouse` tmux session.

## Acceptance

- Fresh configuration reaches a working default in Ask AI. Verify a round trip through an isolated
  bus, plus the generated files and the instruction's absolute path from the installed package.
- The starter instruction includes the reply route rule. The attach command shown in Settings
  targets the same tmux server and session the bootstrap creates.
- Repeated and concurrent starts leave one session and one agent. Existing files and explicit
  settings are preserved. Client-only commands do not bootstrap.
- Bus absent or stale, launcher unavailable, or agent fails to register: mdhouse still serves;
  no broken default is saved. Existing access rules still apply.
- Run focused and combined checks plus independent review on the integrated revision.
