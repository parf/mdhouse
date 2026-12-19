# TODO — Buttons

Proposal: [reports/proposal.md](reports/proposal.md) · rules: [DECISIONS.md](DECISIONS.md) ([BT-D1](DECISIONS.md#answers)).
Each step: labels in the code, the docs that name them (`doc/`, `agents/`, README), the browser checks that find them
by label (`scripts/`, `Plans/*/scripts/`) — in one commit. Alt+1…9 keep their actions.

## Wave B1 — Q&A items and the form

- [x] BT.5 Verdict words: ✓ Accept · ✗ Dismiss (tooltip: closes the item) · ✅ Done · 💬 Reply; the file keeps today's
  words (BTQ1, BTQ2)
  - also: ✓ Confirm picks · 🔍 Elaborate · `Esc` — the Cancel button is the key itself, no "Cancel" text
    ([BT-D8](DECISIONS.md#answers); a non-empty draft asks)
  - the option comment form: Reply (default) only — "Save comment and select" goes ([BT-D9](DECISIONS.md#answers))
  - [BT-D2](DECISIONS.md#answers): no ⏳ button (the AI's status only), no Partial, no Done in the form
- [x] BT.6 The form, desktop and touch: **Reply** (default; it answers) · **Dismiss** · **Elaborate** · ⋯ More (🎫 Ticket ·
  ⏸️ Defer); form 🎯 goes ([BT-D2](DECISIONS.md#answers), replaces BTQ8)
  - Reply: 💬 + `Ctrl ↵`, no text ([BT-D5](DECISIONS.md#answers)); `aria-label`/`title` "Reply"
  - every form's send button the same: icon + key hint, no text; `aria-label`/`title` its words — Reply and next ❓ ·
    Comment · Save changes ([BT-D7](DECISIONS.md#answers))
  - a 💡 row: 💬 Reply opens the field under it, ✓ Accept · ✗ Dismiss stay and take the typed reason
    ([BT-D6](DECISIONS.md#answers))
  - the 💡 form: **Accept** (default) · **Dismiss** · **Elaborate** — no "with note" labels; every action takes the
    note when typed, none needs it — an empty Reply answers as is ([BT-D3](DECISIONS.md#answers))
  - Gate: touch 44px targets inside ⋯; keyboard reaches every action
- [x] BT.6a [B · Rounded tabs](qa-ask/reports/comparison/reply-rounded.png) — compact field, the mic inside at bottom right;
  the actions as rounded tabs on the field's bottom edge: blue 💬 Reply · red ✕ Dismiss · Elaborate · More, Esc at the right edge. Signing in Settings. Check full width, touch and
  Reply tooltip on hover and focus, including Ctrl+Shift+Enter ([BT-D11 and BT-D12](DECISIONS.md#answers)).
- [x] BT.7 Item rows: visible 💬 Reply at the row end of every open item · ✎ Edit reply · green `?` status only +
  Change answer (BTQ4) · keep item double-click · row 🎯 tooltip `just doubleclick`, 0.4 on pointer ·
  "waiting on agent" / "ticket pending" plain tags · ❓ n waiting on you, first strip filter
  - [BT-D14](DECISIONS.md#answers) Check item double-click, 🎯 click and Alt+9 each toggle once.
  - one 💬 on a question's row: Reply replaces the row's comment 💬 (options keep theirs); double-click on every
    interactive item kind, 📌 too; BTQ10 saved line `Saved to <file> · not sent to the AI` + Next ❓ + Send
- [x] BT.8 Next ❓ (n) in the strip and after each save

## Wave B2 — document page, top bar, sidebar

- [x] BT.9 Head tabs: Changes n · Flows · ⋯; tab Run Flow → Flows (BTQ6) · GIT + Recent → Recent · Files → Tracked
- [x] BT.10 Tree rows: ⋯ File actions on every row (★, Mute), touch and keyboard (BTQ7)
- [x] BT.11 Document toolbar: one ★ on the title · one ★ ▾ Views menu · one About logo · ✎ Edit with the word, first ·
  ↗ Open in editor · Ask AI with the word · one Changes toggle (patch | marked) · Width, Mute behind ⋯ · ＋ Add ▾
  (after heading · at end) · Add kinds ¶ ❓ 💡 ❝, ⁉️ 💬 behind ⋯, 🔴🟠⚪ issue · `#` copies everywhere, says
  "Copied" · Unfavorite
- [x] BT.12 Sidebar and search: Mine · Favorites · compact Search opens the sidebar and focuses the field · .md | All
  switch · Files | Index · "Create new Project…" goes · Add project… · Sign out · navigating buttons → `<a href>` ·
  gear Close returns to the previous page

## Wave B3 — Agent Bus, dialog, Run Flow, Git, Settings

- [x] BT.13 Agent Bus panel: one **Send** button, `Ctrl ↵` — the page URL, the note, the 🎯 when any; no Send note
  only · Do selected · Resolve questions · Review page ([BT-D10](DECISIONS.md#answers)) · the chips open the picker ·
  `a` toggles · phone nav Ask AI
  - [BT-D13](DECISIONS.md#answers) Recipient once at top. 🎯 count beside Send only when positive. No page name or IDs.
- [x] BT.14 Dialog and Run Flow: the next step is the one filled button · Send answers · ⁉️ Write work report (BTQ5) waits on the owner ·
  All flows → Custom run → Preview → Run · target Folder · FlowBar ✅ Done
- [x] BT.15 Git: Commit n files… → the Changes tab · Push n, off with "Nothing to push" · no remote → off with the
  reason · ↻ Check origin · Discard changes to <file> · `DocCommit` and phone "Git view" go
  - [ ] Gate: independent review (commit and push paths)
- [x] BT.16 Settings: Allow editing switch · Save project · Approve this version · Revoke approval · About shortcut
  table (Alt+1…9, Ctrl+S, Ctrl+Shift+Space)
- [x] BT.18 Refresh README screenshots after B3
- [x] BT.19 After B3: remove the git write routes without UI (`/api/git/commit`, `/api/git/commit-file`): authz, tests, docs
  - [ ] Gate: security review
- [x] BT.20 Touch-walk at 390 (from main): heading menu flagged covered (it is a popup — the audit lists it as one) ·
  13px 👤 sign box in the add form → 44px label · the 21×18 ❓ after a tap (the hover-tip rule hid its hit area) ·
  touch-walk's stale `button.uncommitted` → `button.commit.local`
