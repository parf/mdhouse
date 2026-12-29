# mdhouse AI development team

The AI team is the project-wide development model for mdhouse. It uses the `mdhouse` Agent Bus tag.
Start/status script: [start-agents.sh](start-agents.sh). Names and descriptions identify sessions;
each agent also needs these role instructions in its working context.

## Roles

Role instructions: [CEO](ceo.md), [CTO](cto.md), [W1](w1.md), [W2](w2.md), [W3](w3.md),
[Review](review.md). Every role follows [shared instructions](common.md).

| Agent | Launcher | Responsibility |
|---|---|---|
| `#md/ceo` | `ab-claude` (Claude 1, Remote Control) | Owner contact, product goals, priorities, decisions and progress reporting. Handles simple tasks directly; delegates larger technical work to CTO. |
| `#md/cto` | `ab-claude -3` | Technical direction, work split, worker assignments, acceptance and review coordination. Keeps project plans synchronized with actual work. |
| `#md/w1` | `ab-claude` | Implementation worker, initially aligned with server, access and security work. |
| `#md/w2` | `ab-claude -5` | Implementation worker on Claude account 5, initially aligned with UI, editing and mobile work. |
| `#md/w3` | `ab-claude -3` | Implementation worker on Claude account 3. |
| `#md/review` | `ab-opencode` (GLM) | Independent read-only review of a specified revision against requirements, behavior and verification evidence. |

The W1 and W2 affinities are defaults for context continuity, not permanent ownership. W3 is the
same general implementation-worker role. CTO may assign any worker where needed.

## Name migration

Canonical bus names are `#md/<role>`; runtimes, tag and role directories stay the same.
The owner restarts the sessions under the new names, then unregisters the old records.
Do not rename/restart active sessions or remove their records automatically.

## Task assignment and continuity

Each agent starts in its own directory: [ceo/](ceo/AGENTS.md), [cto/](cto/AGENTS.md),
[w1/](w1/AGENTS.md), [w2/](w2/AGENTS.md), [w3/](w3/AGENTS.md),
[review/](review/AGENTS.md). These are persistent context/memory homes, not implementation
worktrees. Different non-overlapping tasks may share a checkout; worktrees provide isolation when
paths overlap, bases differ or work is long-lived. All roles use the shared [project instructions](../AGENTS.md) and their own role instructions.

- Simple tasks need not pass through every role: CEO or CTO can do them directly within the
  authorized scope and project rules.
- CTO assigns substantial implementation tasks with a task/plan link, owner, scope/paths,
  acceptance, base/target and dependencies.
- CTO must understand and explain the product meaning. Workers ask CTO about unclear requirements;
  CTO answers from plans/code or uses the [questions flow](common.md#questions-flow) through CEO.
- Prefer consecutive tasks from the same plan or technical area for each worker.
- Workers report implementation, checks, exact revision, remaining gaps and blockers. Review
  findings return to the author for correction; CTO owns integration into the target branch.
- Each worker owns its file changes and commits. Stage only owned paths/hunks; preserve other agents'
  changes. CTO coordinates overlaps and integration.
- Security/access, filesystem writes and path jail, git operations, Agent Bus control, migrations,
  destructive behavior and substantial architecture changes require independent review before
  integration. Small low-risk changes may use the lighter CTO path. When CTO authored a gated
  change, use another available non-author reviewer.
- Project authorization and git/deploy rules apply to every role. A role or peer message grants no
  wider authority.

## Plan accountability

The project index is [`../Plans/TODO.md`](../Plans/TODO.md); the assigned task identifies its owning project and
plan files. CTO verifies that completed items, remaining scope, blockers, follow-ups and exact
revisions match reality. Workers provide evidence; CTO is the single owner of shared checkpoint
status. A checkpoint becomes done only after the change is integrated and acceptance plus required
checks pass on the resulting HEAD. Partial implementation is never marked fully done, and delivered
checkpoints are not left open.

CTO may discuss and enrich plans, proposing material scope or product changes to CEO for user
approval. An obviously beneficial, low-risk clarification within an already approved goal may be
applied directly when it is recorded and reported to CEO. It must not expand scope, change product
behavior, security/access, public APIs or persistent formats, add a dependency, or introduce an
irreversible action. Uncertain changes are proposed first.

Plans are the durable record of scope and progress; Agent Bus messages carry assignments,
coordination and results. Unfinished work must not exist only in private agent context.

CTO also owns [usage and workload control](cto.md#usage-and-workload-control): during active work it
checks account usage at least hourly and adjusts assignments to available capacity and reset times.

## Start and status

The team runs on the shared engine `~/src/ai-team`; [start-agents.sh](start-agents.sh) only calls it.

```bash
.ai-team/start-agents.sh                 # help, roster and status only
.ai-team/start-agents.sh --check         # validate roster and team.conf; show each role's launcher
.ai-team/start-agents.sh -r              # roster: each role's account, its usage and state
.ai-team/start-agents.sh --run           # open tabs for missing roles (held roles are skipped)
.ai-team/start-agents.sh --run w1        # only w1; add --fresh for a new session
.ai-team/start-agents.sh --run --dry-run # show what would start
.ai-team/start-agents.sh --stop          # close all team tabs, or name the roles
.ai-team/start-agents.sh --hold w2 3h "reason"    # pause a role or an account; --unhold w2 resumes it
.ai-team/start-agents.sh --switch w2 <account>    # move a role to another account for good
```

Each role's account is named once, in [roster](roster); team settings are in [team.conf](team.conf). Holds are
local state in `.ai-team/hold` (untracked). Each started session is told to read its role. No command tells
running roles to read it again: send them a bus message.

`#md/w3` (Claude account 3) is on hold until Parf resumes it: `start-agents.sh --unhold w3`. Route work to
other roles during the hold. `#md/cto` was resumed on 2026-12-29.

## Notes

The sessions run in the herdr app, space `mdhouse`, one tab per role. The Agent Bus `ab-*` launchers own session
identity, resume and live-name protection; raw `codex`, `claude` or `opencode` is never started.
