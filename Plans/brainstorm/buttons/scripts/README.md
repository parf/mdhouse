# Buttons browser checks

```sh
S=/var/tmp/bt; mkdir -p $S/shots
AUDIT=$PWD/scripts/touch-audit.js bun scripts/safe-smoke.ts --fixtures Plans/brainstorm/buttons/scripts/fixtures --rw --cdp --timeout 280 -- \
  bun Plans/brainstorm/buttons/scripts/bt6-check.ts $S/shots rw
```

- `bt-check.ts <shots> rw|ro` — BT.5 labels, BT.8 Next ❓ (ro: without `--rw`)
- `bt6-check.ts <shots> rw` — BT.6 form, keys, empty Reply, touch 44px
- `bt-empty-check.ts <shots> mouse|touch` — BT-D21 an empty Reply is on only with an open 💡; question, issue, option, task
- `bt21-check.ts <shots>` — BT.21 Discard draft?, External editor notice, mic error, saved line (mouse Chrome; bus and speech faked)
- `bt21-focus-check.ts` — BT.21 a refused save (409 / 403) keeps focus in the field, Esc works (mouse Chrome; /api/qa, /api/insert faked)
- `fixtures/bt.md` — the items both use
- `bt22-check.ts <shots>` — BT.22 Ask AI panel states and the flow run bar (bus and run faked); `CHROME` = `chrome-mouse.sh`
- `bt23-check.ts <shots> mouse|touch` — BT.23 a reply under a checked / unchecked task, quoted tasks, reveal, amber edge, 409 / 403 (faked)
- `bt25-check.ts <shots> mouse|touch` — BT.25 attention edges, glyphs, filtering and zero-count state.
  Use `--rw` and set `CHROME` to the absolute path of `chrome-mouse.sh` or `chrome-touch.sh` respectively.

README pictures (`doc/screenshot|recent|rw-add|rw-answer|agent-bus.png`):

```sh
S=/var/tmp/readme; mkdir -p $S/out
Plans/brainstorm/buttons/scripts/readme-fixture.sh $S
GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 CHROME=$PWD/Plans/brainstorm/buttons/scripts/chrome-mouse.sh \
  bun scripts/safe-smoke.ts $S/mdhouse --rw --cdp --timeout 180 -- bun Plans/brainstorm/buttons/scripts/readme-shots.ts $S/out
```

- the project: this repo's public docs, `release.md` with Q&A items, a history by ann (you) and dana; no global git config
