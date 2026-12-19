# Buttons browser checks

```sh
S=/var/tmp/bt; mkdir -p $S/shots
AUDIT=$PWD/scripts/touch-audit.js bun scripts/safe-smoke.ts --fixtures Plans/brainstorm/buttons/scripts/fixtures --rw --cdp --timeout 280 -- \
  bun Plans/brainstorm/buttons/scripts/bt6-check.ts $S/shots rw
```

- `bt-check.ts <shots> rw|ro` — BT.5 labels, BT.8 Next ❓ (ro: without `--rw`)
- `bt6-check.ts <shots> rw` — BT.6 form, keys, empty Reply, touch 44px
- `fixtures/bt.md` — the items both use
