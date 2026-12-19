#!/bin/bash
# Builds the README screenshot project in $1/mdhouse: this repo's public docs, a release page with
# Q&A items, and a history by two made-up people (ann = you, dana). No global git config is read.
set -euo pipefail
src=$(cd "$(dirname "$0")/../../../.." && pwd)
R=$1/mdhouse
rm -rf "$R"; mkdir -p "$R/doc" "$R/Plans"
cp "$src/README.md" "$src/CHANGELOG.md" "$R/"
cp "$src/doc/access.md" "$src/doc/markdown.md" "$src/doc/qa.md" "$src/doc/cli.md" "$R/doc/"
cp "$src/test/fixtures/qa-playground.md" "$R/doc/"
cp "$src/Plans/TODO.md" "$R/Plans/"
cat > "$R/release.md" <<'MD'
# Release 2.0

## Notes

Release candidates build nightly from `main`.

## Open questions

- ✅ Do we ship the migration in this release?
  > 💬 👤ann Yes, behind a flag:
  > - on for new installs
  > - opt-in for existing ones
- ❓ Who signs off on the security review?
  > 💡👾 Dana — by Friday.
- ❓ Which build goes to staging first?
  - ( ) tonight's nightly 🌟
  - ( ) the last green tag
- ❓ Is the changelog complete?
MD
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
g() { git -C "$R" "$@"; }
at() { local s=$(( $(date +%s) - $1 )); export GIT_AUTHOR_DATE="@$s" GIT_COMMITTER_DATE="@$s"; }
as() { export GIT_AUTHOR_NAME=$1 GIT_AUTHOR_EMAIL=$1@example.com GIT_COMMITTER_NAME=$1 GIT_COMMITTER_EMAIL=$1@example.com; }
g init -q -b main
g config user.name ann; g config user.email ann@example.com
at 86400; as dana; g add -A; g commit -qm 'docs: import the user guide'
step() { at $1; as $2; printf '\n<!-- %s -->\n' "$3" >> "$R/$4"; g add -A; g commit -qm "$3"; }
step 9000 dana 'issues: one folder per month — Plans/issues/YYYY-MM/YYYY-MM-DD.md' doc/qa.md
step 7200 ann 'strip: 🚫 closed, not ✅; ✅ is done only' doc/qa.md
step 5400 dana 'TODO: the buttons wave' Plans/TODO.md
step 3600 ann 'qa: an issue'"'"'s 💡 is ✓ accept / ✗ dismiss' doc/qa.md
step 2400 ann 'markdown: Mermaid renders as an image' doc/markdown.md
step 1200 dana 'release: open questions for 2.0' release.md
step 420 ann 'qa: one 💬 Reply per row, Change answer on settled items' doc/qa.md
step 60 ann 'changelog: Unreleased' CHANGELOG.md
unset GIT_AUTHOR_DATE GIT_COMMITTER_DATE
# Each file's time is its last commit's, as in a checkout that was worked in.
g ls-files -z | while IFS= read -r -d '' f; do touch -d "@$(g log -1 --format=%ct -- "$f")" "$R/$f"; done
echo "$R"
