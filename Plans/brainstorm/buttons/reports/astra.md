# Which mdhouse buttons should stay?

**Start with the buttons that can change a decision by surprise.** Opening a saved answer should preserve it. Cancel should leave the question alone. Accepting a proposed fix should show what still needs to run. These changes matter more than shrinking the toolbar.

## What people come to do

The [inventory at `b26b503`](inventory.md) and 12 [screenshots](shots/) show available controls and sample states. They contain no usage counts, session observations or interviews. **Actual frequency is unknown.** The order below is my proposed day-to-day priority by role. A reviewer and a reader should see different first actions.

- **Find a page and share the right passage.** Readers need Files, Search, Recent, Favorites, contents and Copy section link. Put these on the route to the passage. Keep view membership, width and file filters nearby.
- **Answer a question or leave a comment.** Editors need the choices, Answer and Reply beside the text. A comment on option B must leave option A selected. Editing a reply should change only that reply.
- **Review issues in a batch.** Reviewers need Next open, Accept fix, Reply and Defer. After triage, show the scope of Resolve issues. Keep closing without a fix and assigning work deliberate.
- **Write or revise a document.** Start with Edit or Add to section. Keep Preview, Save, a way back to the draft and recovery after a conflicting edit. Offer the external editor as a distinct choice.
- **Ask for work and return to the result.** Show Resume, Generate plan, Detect issues and Open latest report where relevant. Separate writing in Markdown, sending to an agent and starting a run.
- **Review and publish changes.** Contributors need a diff, selected files, Commit and a separate Push. Administrators need access, project and schedule controls in Settings. These can be daily work for a particular role without occupying every document.

## What the screens reveal

- In the [390 px Q&A capture](shots/qa-390-1.png), the filename breaks across three lines, two stars are visible and the viewport ends before the first question. Collapse History and contents on narrow Q&A pages. Offer **Jump to first open question** above both.
- In the [issues capture](shots/issues-390-0.png), A1 has three readable verdicts. A2 has three identical speech bubbles, one for the question and two for options. Keep the useful placement. Name the target in the editor before anyone types.
- The [brainstorm](shots/brainstorm-light-0.png) says the AI is off and suggests sharing a link. Put **Copy link** in that notice. The [Git screen](shots/git-dark-0.png) shows an origin error beside Pull and Push. Explain the recovery action there.
- The [flow capture](shots/flow-390-0.png) shows the custom runner directly below the new plan form. The inventory describes additional quick actions and a catalog toggle. Verify the build, permissions and agent state before treating this capture as the default. Width alone also doesn’t establish the coarse-pointer phone layout.

## Decisions by control

Rows group controls with the same job. Keep other controls unless testing reveals a problem. A change to behavior is called out in the last column.

| Control | Keep / rename / remove / merge / add | New label | Why |
|---|---|---|---|
| ❓, severity icon, clickable item body | merge | Answer · Reply | Give each item a visible entry point. Keep text selectable and let severity describe the issue. |
| 💬 on question, option or decision | keep | Comment on question · Comment on “B” · Reply to decision | Use the actual option text. Show the target above the draft and in the accessible name. |
| Click reply text | add | Edit reply | Give editable replies an explicit action. Leave records read-only. |
| 💬 form submit, including edits | rename | Save reply · Save changes | Tell people whether they are adding a turn or changing one. |
| Single-choice radio | keep | Choose one · saves immediately | Make the immediate write clear before the first pick. |
| Green ? on answered item | remove | Answered | Remove the click that clears a radio choice. Keep status visible. |
| Change a saved answer | add | Change answer · Clear selection | Open with the current choice intact. Clear only by explicit action. Keep Edit reply for text. |
| Multi-select ✓ done | rename | Finish choosing | The checks record picks. This separate action settles the question. |
| Option form “pick it” | rename | Save comment and select | A plain comment must still be possible without changing the answer. |
| 💡 agree / accept, inline and with note | rename | Accept answer · Accept fix | Use the same verb. One supplies an answer, the other approves work that may still be pending. |
| 💡 ✗ cancel / ignore and 🚫 drop / reject | merge | Close without answer · Close without fix | Both paths close the item. Keep the option to add a reason. Put closure behind More when space is tight. |
| 💡 reply | keep | Reply | Leave an alternative or objection without closing the item. |
| ✓ Accept all n | rename | Accept 3 suggestions in this section | Use the live count. Make any hidden or mixed items visible before applying. Report partial success. |
| ✅ settled / ✅ done | rename | Mark answered · Mark fixed | Record an outcome already reached. Accept fix is a different step. |
| ⏸️ defer, ⏳ agent, ⚠️ need more / partial | rename | Defer · Mark for agent · Mark incomplete | Keep these stages under Change status. Marking a stage must not imply a message went out. |
| 🎫 ticket, 🔍 more | rename | Request ticket · Ask for details | Distinguish a pending request from a created ticket and from opening a menu. |
| 🎯 target, double-click | merge | Select for next run | Show a labeled toggle with its state. Retire double-click after checking existing use. Selecting text should be safe. |
| Form More and numbered actions | merge | More actions | Keep Reply, the relevant decision and Cancel visible. Put other stages and shortcut hints here on desktop and touch. |
| ESC / Cancel in form | rename | Cancel | Show Esc as a key hint. Protect a nonempty draft. Never write a verdict on dismissal. |
| Signature checkbox and voice controls | rename | Sign reply · Dictate · Insert text · Discard dictation | Show whose signature will be used. Inserting text should leave the draft editable. |
| Waiting on agent, Ticket pending, agent chips | remove | Waiting on agent · Ticket pending · To | Remove button styling only. Keep status, recipients and Change recipients visible. |
| Severity, stage and target filters | keep | All · High · Medium · Low · Completed · Dismissed · Selected | Pair counts with names and selected state. Explain overlapping counts. Preserve decision and other existing filters. |
| Title ★ and action ★ | merge | Favorite | One pressed-state star per document header. Keep the tree shortcut for other files. |
| Tree ★ and mute on hover | add | File actions → Favorite · Mute | Offer a persistent touch menu and keyboard focus path. Preserve quick pointer access. |
| Duplicate About logos | remove | About mdhouse | Keep one reachable logo in the app header or sidebar and the ? shortcut. |
| Compact Search, top Search, phone Search, / | merge | Search | All routes should open and focus the same field. Keep sidebar width on its own control. |
| My / Mine, Favs / Favorites | rename | Mine · Favorites | Use the same words across pages. Preserve the scope of each list. |
| Favorite folder, folder title, folder count | keep | Open folder | Actually open the named folder. Use real links. Keep expand and Git history separate. |
| MD / ALL, RAG Search, H3 | rename | Markdown only · All files · Search index · Include level 3 | Describe the filter or scope. Show what is selected. |
| V1 / V2 and + chips in title and path | merge | Views | Put membership toggles in one menu with file or folder names. Keep saved views reachable from the sidebar. |
| Page link, heading # and touch Copy link | add | Copy section link · Copied | Provide section copy on keyboard and desktop too. Confirm clipboard success or show a selectable URL on failure. |
| ↓ / ⇊ and Add as icons | merge | Add to section → After heading · At end | Preview the insertion point and name the selected block type before Ctrl+Enter inserts it. |
| Edit, ✎, Edit section | rename | Edit · Open in editor · Open section in editor | Distinguish the built-in draft from leaving the browser. |
| Editor Back, Preview, Save, Discard, Copy text | keep | Back to document · Preview · Save · Discard draft · Copy draft | Retain draft recovery and confirmation on discard. Say when Back keeps a draft. |
| Compare icons and width | merge | View → Document · Patch · Marked changes · Reading width | Make the current view visible. Keep a direct return to Document while comparing. |
| Phone Files, Changes, Search, Ask, ⋯ | keep | Files · Changes · Search · Ask AI · More actions | Keep the short labeled bar where permitted. Use the sheet for less frequent commands. |
| Plan setup and unfinished plans | keep | Create brainstorm · Open existing brainstorm · Resume [name] | Show the destination. Replace the ambiguous “Search filters” placeholder with “e.g. Weekly exports”. |
| Plan bar | rename | Send answers to AI · Generate plan · Ask more questions · Finish brainstorm | Show one relevant next step first. Keep Hide unanswered reversible and explain what Finish archives. |
| Ask / Ask an agent, recipient change / done | rename | Ask AI · Change recipients · Use selected agents | Show recipients before sending. Closing the panel leaves jobs running. |
| Agent Bus Send / Send note / Review | rename | Send page update · Send note only · Review page | Show what the agent will receive, including any note. Make the Ctrl+Enter default visible. |
| Agent Bus Do 🎯 / Resolve | rename | Work on 3 selected items · Apply answers | Distinguish starting selected work from carrying answers into the document. Show the live count. |
| Detect issues, Latest issues, Resolve n issues | keep | Detect issues · Open latest issues · Resolve 3 issues | Bring Resolve onto the dated page after triage. Show which file and what else the agent may do. Use a count only when it matches scope. |
| Documentation and Work report | rename | Write documentation · Update documentation · Generate work report | Separate starting work from opening the latest report. Show the target alongside. |
| All flows, range, package, preview, confirm | rename | Custom run · Preview run · Start run | Keep advanced settings collapsed until requested. Retain preview, scope and approval. |
| Evidence, answer and run outcomes | keep | Mark supplied · Mark missing · Mark answered · Reopen · End run as… | Keep per-item actions local. Group Complete, Blocked and Failed separately from confirmed Cancel run. |
| GIT and Recent leading to the same view | merge | Recent | Keep Git as a group heading if useful. Preserve Changes, Commits, Mine and Files. |
| Commit (n) and Changes → Commit n files | merge | Review changes → Commit 3 selected files | Route both entries to explicit file selection. Preserve an intentional tracked-files shortcut and show exclusions. Never silently widen scope. |
| ↻, Pull, Push and overrides | rename | Check remote · Pull · Push 3 commits | Show the remote and branch. Keep the warning and explicit “anyway” action. Explain a missing remote separately from a failed check. |
| Reset file | rename | Discard changes to [file] | Show the diff and confirm the exact path. Distinguish this from discarding an editor draft. |
| Add new Project / Create new Project | remove | Add existing folder | Remove the unavailable creation path. Keep adding an existing folder and explain session-only access. |
| [unsaved], [RO] / [RW], trash | rename | Keep on next start · Make read-only · Allow editing · Remove from mdhouse | Separate current state from actions. Explain what happens to files on disk. |
| User grants and Grant sources | keep | No direct grant · Read only · Read and write · Effective access | Indicate immediate saving and inherited access. Removing a direct grant may leave group access. |
| Scheduled runs Review and approve / Approve this file / Revoke | rename | Review schedule · Approve this version · Revoke approval | Opening details does not approve anything. Identify the file version, next run and scope before approval. |
| Ban, Team access, Viewer / Workspace switches | keep | Retain explicit action and scope | Keep confirmations, who is affected and how to recover access. |
| Shortcut help | add | Keyboard shortcuts | Show Alt+number by context, save and next, voice, external edit and Save. Keep numbers stable when moving actions. |

## Five ideas to try

1. **Turn the first screen into the first decision.** On a review page show “2 items · 1 high” and **Jump to A1** above folded context. Keep the full document one tap away.
2. **Make comments point to something.** Put “Replying to A2 › option B” above the field, with a short quote and a way back. Default to **Save reply**. Picking B takes a separate explicit action.
3. **Show what happened in the same row.** After **Accept fix**, replace the buttons with “Accepted · waiting for a run” and a link to the pending work. After verification, show “Fixed” with evidence. Never announce a fix on acceptance.
4. **Offer a review pass.** **Save and next** exposes the existing keyboard path. Keep the selected filter, skip settled items, show position and let people go back. Advance only after a successful save.
5. **Let people inspect the batch.** Next to a section action, show “3 suggestions · 1 hidden”. Expand it to highlight those exact items. If the selection changes, refresh the count before applying.

## Risks and a way to check actual use

- **Closing, sending and running have different consequences.** Test plain replies, replies with verdicts and keyboard submission separately. A saved comment must never trigger a run by accident. Do not promise Undo for an agent action already underway.
- **Compact layouts can hide essential work.** Test a real touch device, a narrow pointer window, keyboard only and both themes. Keep focus visible and return it after closing a form. Check Viewer, Editor, Team and admin separately. When an action is unavailable, show the reason where a touch user can read it.
- **Rare use can mean poor visibility.** Before retiring shortcuts, watch readers, reviewers and contributors perform ordinary tasks unaided. Ask them to comment without picking, change a choice without losing it, close a form without closing an issue, mute a file on touch and commit one of two changed files. Record the first control tried, success, wrong writes and recovery.
- **Measure completed jobs.** If participants opt in, compare a week of local counts before and after. Count opportunities, attempts, successful outcomes and quick reversals by action, input method and role. Separate keyboard use from clicks and menu reveals from completed actions. Keep paths, document text, identities and messages out of the counts. Share sample sizes and retain infrequent safeguards.

The wording follows [GOV.UK’s button guidance](https://design-system.service.gov.uk/components/button/) and [NN/g’s research on icon recognition](https://www.nngroup.com/articles/icon-usability/). For implementation, use [W3C’s button interaction guidance](https://www.w3.org/WAI/ARIA/apg/patterns/button/) and check [target size and spacing](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). Aim for 44 × 44 CSS pixels on prominent touch actions. These references inform the design. The usage check would test the priorities above.
