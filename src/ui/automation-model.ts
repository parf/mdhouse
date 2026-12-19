/** The Automation page's contract with the server (MW.11 slice 2) and the words it shows. */
import { isScheduledStep, SCHEDULED_STEPS, STEP_RESULT, STEP_WORDS, type ScheduledStep } from '../lib/flow-steps';

/** `no-timer`: approved, but the bus schedule is gone or was made with an older body, so nothing fires it. `unknown`: the bus's key-value store could not be read, so what this machine approved cannot be said (the state's `busError` says why). */
export type ApprovalState = 'none' | 'approved' | 'changed' | 'no-timer' | 'unknown';
export type RunOutcome = 'started' | 'skipped' | 'refused' | 'failed' | 'ok' | 'held';

export interface AutoRun {
  at: string;
  outcome: RunOutcome;
  why?: string;
  runPath?: string;
  status?: string;
}

export type AutoWhen = { cron: string } | { at: string };
/** The server writes the range as the registration's own object (`{kind:'since-last-run'}`); the bare string is accepted too. */
export type AutoRange = 'since-last-run' | { kind: 'since-last-run' } | { kind: 'baseline'; commit: string };

export interface AutoRegistration {
  id: string;
  file: string;
  /** A package over a range — or a Run Flow step (`step`), which has neither. */
  flow?: string;
  range?: AutoRange;
  step?: string;
  when: AutoWhen;
  maxLate: string;
  maxLateMs?: number;
  overlap: 'skip';
  notify?: string;
  /** sha256 of the file's bytes — what an approval is of. */
  hash: string;
  approval: ApprovalState;
  approvedHash?: string;
  /** Who approved the file as it is, and when; the bus schedule that was made for it. */
  approved?: { at: string; by: string; scheduleId: string };
  schedule?: { id: string; enabled: boolean; next?: string; last?: string } | null;
  disabled: boolean;
  failures: number;
  startedToday: number;
  lastStartAt?: string;
  /** Newest first, at most five. */
  runs: AutoRun[];
}

/** `GET /api/automation?root=` */
export interface AutomationState {
  root: string;
  /** An administrator session, and not a Viewer: the only case the page offers Approve and Revoke. */
  canApprove: boolean;
  registrations: AutoRegistration[];
  errors: Array<{ file: string; error: string }>;
  /** Why approving would be refused now; absent when it would pass. */
  canApproveWhy?: string;
  /** Why the approvals could not be read, when they could not. */
  busError?: string;
}

export type AutoReason = 'viewer' | 'admin' | 'exposed' | 'no-root' | 'no-git' | 'read-only' | 'not-found' | 'stale' | 'invalid';

// ---------------------------------------------------------------- words

const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const num = (s: string): number | null => (/^\d{1,2}$/.test(s) ? Number(s) : null);
const hhmm = (h: number, m: number): string => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

/** A cron in words, in UTC — the common shapes; anything else is shown as the expression itself. */
export function cronWords(expr: string): string {
  const f = expr.trim().split(/\s+/);
  const raw = `cron ${expr.trim()} (UTC)`;
  if (f.length !== 5) return raw;
  const [min, hour, dom, mon, dow] = f as [string, string, string, string, string];
  const every = /^\*\/(\d{1,2})$/.exec(min);
  if (every && hour === '*' && dom === '*' && mon === '*' && dow === '*') return `every ${Number(every[1])} minutes`;
  if (min === '0' && hour === '*' && dom === '*' && mon === '*' && dow === '*') return 'every hour, on the hour';
  const m = num(min);
  const h = num(hour);
  if (m === null || h === null || dom !== '*' || mon !== '*' || m > 59 || h > 23) return raw;
  const at = `at ${hhmm(h, m)} UTC`;
  if (dow === '*') return `every day ${at}`;
  if (dow === '1-5') return `weekdays ${at}`;
  if (dow === '0,6' || dow === '6,0') return `weekends ${at}`;
  const d = num(dow);
  if (d !== null && d <= 7) return `${DAYS[d % 7]} ${at}`;
  return raw;
}

/** `when` in words with its UTC reading. */
export function whenWords(when: AutoWhen): string {
  if ('cron' in when) return cronWords(when.cron);
  const d = new Date(when.at);
  return Number.isNaN(d.getTime()) ? `once, ${when.at}` : `once, ${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export const rangeWords = (r: AutoRange): string => (r === 'since-last-run' || r.kind === 'since-last-run' ? 'since the last run' : `from commit ${r.commit}`);

export const APPROVAL_WORDS: Record<ApprovalState, string> = {
  none: 'not approved on this machine — it will not run',
  approved: 'approved on this machine',
  changed: 'the file changed since it was approved — it will not run until approved again',
  'no-timer': 'approved, but nothing fires it — approve again',
  unknown: 'not known — the bus that keeps the approvals cannot be reached; nothing runs meanwhile',
};

export const OUTCOME_GLYPH: Record<RunOutcome, string> = { started: '▶', ok: '✅', held: '⏸', skipped: '↷', refused: '🚫', failed: '❌' };

/** The bus schedule of an approved registration, in a line; nothing when there is none. */
export function scheduleLine(reg: Pick<AutoRegistration, 'schedule'>): string {
  const sc = reg.schedule;
  if (!sc) return '';
  const next = sc.next ? `next ${sc.next.slice(0, 16).replace('T', ' ')} UTC` : 'no next time';
  return `bus schedule ${sc.id} — ${sc.enabled ? next : 'disabled on the bus'}`;
}

/** One line of a registration's history. */
export function runLine(r: AutoRun): string {
  const when = r.at.slice(0, 16).replace('T', ' ');
  const detail = r.why ?? r.status ?? '';
  return `${OUTCOME_GLYPH[r.outcome]} ${when} UTC · ${r.outcome}${detail ? ` — ${detail}` : ''}`;
}

const WHY_WORDS: Record<string, string> = {
  viewer: 'This mdhouse is a Viewer: it accepts no changes, so nothing here can be approved.',
  exposed: 'This mdhouse is open to the network with no users and no allow list, so it is read-only — add a user (mdhouse user-add) or an allow list (mdhouse --allow).',
  'bus-off': 'The Agent Bus integration is off: approvals and timers live on the bus (mdhouse --agent-bus).',
  'no-git': 'This mdhouse runs without git (--no-git), so no run can be made.',
  'read-only': 'This project is read-only: a run would write its document here.',
};
/** The server's reason approving is not possible, in words; a reason this page does not know is shown as sent. */
export const approveWhyWords = (why: string | undefined): string | null => (why ? (WHY_WORDS[why] ?? `Approving is not possible now: ${why}.`) : null);

/** A scheduled step's name: its Run Flow button's, the week's code review said in full. */
export const stepName = (step: ScheduledStep): string => (step === 'report-week' ? 'Code review, last 7 days' : STEP_WORDS[step][0]);

/** What a registration runs, in a line. */
export const whatWords = (reg: Pick<AutoRegistration, 'flow' | 'range' | 'step'>): string =>
  reg.step ? (isScheduledStep(reg.step) ? `Run Flow: ${stepName(reg.step)}` : `step ${reg.step}`) : `${reg.flow ?? '?'} over the commits ${reg.range ? rangeWords(reg.range) : '?'}`;

/** What a firing of this registration will do, as the Approve confirmation says it. */
export function willRun(reg: AutoRegistration): string[] {
  if (reg.step) {
    const step = isScheduledStep(reg.step) ? reg.step : null;
    return [
      `Send the Run Flow step ${step ? stepName(step) : reg.step} ${whenWords(reg.when)} to the project's default Ask AI agent; a run later than ${reg.maxLate} is skipped`,
      `the agent writes ${step ? STEP_RESULT[step] : 'what the step says'} — never code`,
      ...(reg.notify ? [`and tell ${reg.notify} that it was sent`] : []),
    ];
  }
  return [
    `Start the flow ${reg.flow} ${whenWords(reg.when)}`,
    `over the commits ${reg.range ? rangeWords(reg.range) : '?'}; a run later than ${reg.maxLate} is skipped`,
    'analysis only: it writes its run document under Plans/flows/runs/ and nothing else',
    ...(reg.notify ? [`and tell ${reg.notify} how it went`] : []),
  ];
}

export const shortHash = (hash: string): string => hash.slice(0, 12);

/** Approve is for an administrator, for a registration that is not already approved at its current hash. */
export const canApproveReg = (state: Pick<AutomationState, 'canApprove'>, reg: Pick<AutoRegistration, 'approval' | 'schedule'>): boolean =>
  state.canApprove && (reg.approval === 'none' || reg.approval === 'changed' || needsReapprove(reg));
/** Revoking only removes: a project that became read-only, or runs without git, can still be revoked. A Viewer, an exposed bind and a bus that is off cannot. */
export const canRevokeNow = (state: Pick<AutomationState, 'canApprove' | 'canApproveWhy'>): boolean => state.canApprove || state.canApproveWhy === 'no-git' || state.canApproveWhy === 'read-only';
export const canRevokeReg = (state: Pick<AutomationState, 'canApprove' | 'canApproveWhy'>, reg: Pick<AutoRegistration, 'approval'>): boolean =>
  canRevokeNow(state) && (reg.approval === 'approved' || reg.approval === 'changed' || reg.approval === 'no-timer');

const REASON_WORDS: Partial<Record<AutoReason, string>> = {
  stale: 'The file changed while you were reviewing it. It is shown again below — review it, then approve.',
  admin: 'Only the administrator sees and approves scheduled runs — sign in with mdhouse admin.',
  exposed: 'This mdhouse is open to the network: scheduled runs are managed only from the machine it runs on.',
  'no-root': 'That project is not served.',
  'no-git': 'This mdhouse runs without git, so no run can be made.',
  'read-only': 'This project is read-only: a run would write its document here.',
  'not-found': 'That registration is gone.',
};
/** The page's words for a refusal; the server's own text for the rest (a bus that is off, a schedule it refused). */
export const autoReasonText = (reason: string | undefined, fallback: string): string => (reason && REASON_WORDS[reason as AutoReason]) || fallback;

/** The page: a flag on the project's own address, like `?git`, so it needs no server route. */
/** What the page does with a refused approve or revoke: `stale` means the file changed under the open review, so that review is dropped and the page reads again — keeping the message. */
export function actionFailure(reason: string | undefined, message: string): { text: string; reset: boolean } {
  return { text: autoReasonText(reason, message), reset: reason === 'stale' };
}

/** Approved, but the bus has no timer for it (the schedule was removed or lost): it will not fire until approved again. */
export const needsReapprove = (reg: Pick<AutoRegistration, 'approval' | 'schedule'>): boolean => reg.approval === 'no-timer' || (reg.approval === 'approved' && !reg.schedule);
export const REAPPROVE_WORDS = 'approved, but nothing fires it — approve again';

/** What a revoke leaves to say: the bus timer that could not be removed. */
export const revokeNote = (r: { scheduleError?: string }): string | null => (r.scheduleError ? `Revoked here, but the bus timer could not be removed: ${r.scheduleError}` : null);

/** The latest request wins: a project switch or a newer load makes an older answer stale. */
export function latest() {
  let n = 0;
  return { next: (): number => ++n, current: (k: number): boolean => k === n };
}

export const automationUrl = (rootId: string): string => `/${rootId}/?automation`;
/** Whether an address's query asks for it. */
export const onAutomation = (search: string): boolean => new URLSearchParams(search).has('automation');

// ---------------------------------------------------------------- New automation (PF.27)

/** The clocks New automation offers; `custom` takes a cron as typed (UTC). */
export type Clock = 'weekdays' | 'friday' | 'daily' | 'custom';
export const CLOCKS: Array<[Clock, string]> = [
  ['weekdays', 'Weekdays at'],
  ['friday', 'Fridays at'],
  ['daily', 'Every day at'],
  ['custom', 'Custom cron (UTC)'],
];
const CLOCK_DAYS: Record<Exclude<Clock, 'custom'>, number[] | null> = { weekdays: [1, 2, 3, 4, 5], friday: [5], daily: null };

/** Each scheduled step's suggested clock: Detect on weekday mornings, the rest Friday evening. */
export const STEP_CLOCK: Record<ScheduledStep, { clock: Clock; time: string }> = {
  detect: { clock: 'weekdays', time: '08:00' },
  'docs-update': { clock: 'friday', time: '17:00' },
  report: { clock: 'friday', time: '17:00' },
  'report-week': { clock: 'friday', time: '17:00' },
  delivery: { clock: 'friday', time: '17:00' },
};

export { SCHEDULED_STEPS };

/**
 * A clock at a local `HH:MM` as the bus's cron, in UTC: `offset` is `Date#getTimezoneOffset()` (minutes UTC is ahead of
 * local); a time that crosses midnight moves the days with it. Null for a time that is not `HH:MM`.
 */
export function clockCron(clock: Exclude<Clock, 'custom'>, time: string, offset: number): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  const total = Number(m[1]) * 60 + Number(m[2]) + offset;
  const shift = Math.floor(total / 1440);
  const at = ((total % 1440) + 1440) % 1440;
  const days = CLOCK_DAYS[clock];
  const dow = days ? [...new Set(days.map((d) => (((d + shift) % 7) + 7) % 7))].sort((a, b) => a - b) : null;
  const field = !dow ? '*' : dow.join(',') === '1,2,3,4,5' ? '1-5' : dow.join(',');
  return `${at % 60} ${Math.floor(at / 60)} * * ${field}`;
}

/** New automation's link from a Run Flow button: the Automation page with that step picked. */
export const newAutomationUrl = (rootId: string, step: ScheduledStep): string => `/${rootId}/?automation&new=${step}`;
/** The step an address asks New automation to start with; null when none or not a scheduled step. */
export const newStepOf = (search: string): ScheduledStep | null => {
  const s = new URLSearchParams(search).get('new');
  return isScheduledStep(s) ? s : null;
};
