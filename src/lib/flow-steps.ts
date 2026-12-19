/**
 * Run Flow's one-click steps (the Agent Bus action `flow`): which steps exist, where each one writes by default,
 * and how far a day's issues file is triaged. The protocol an agent follows is the shipped `agents/flow-steps.md`.
 */
import { CLOSED, parseQa, SEVERITY, stateOf } from './qa';

export const FLOW_STEPS = ['detect', 'resolve', 'docs-new', 'docs-update', 'report', 'report-week', 'delivery'] as const;
export type FlowStep = (typeof FLOW_STEPS)[number];
export const isFlowStep = (s: unknown): s is FlowStep => FLOW_STEPS.includes(s as FlowStep);

/**
 * The steps an automation may run on a schedule. Never `resolve` (it changes code) or `docs-new` (it adds pages):
 * those run only on a person's button.
 */
export const SCHEDULED_STEPS = ['detect', 'docs-update', 'report', 'report-week', 'delivery'] as const satisfies readonly FlowStep[];
export type ScheduledStep = (typeof SCHEDULED_STEPS)[number];
export const isScheduledStep = (s: unknown): s is ScheduledStep => SCHEDULED_STEPS.includes(s as ScheduledStep);

/** What a scheduled step leaves in the project, in words. */
export const STEP_RESULT: Record<ScheduledStep, string> = {
  detect: 'today’s issues file, Plans/issues/',
  'docs-update': 'each fix as 💡 on the docs page it changes',
  report: 'a code review in Plans/reports/work/ and its errors in today’s issues file',
  'report-week': 'a code review in Plans/reports/work/ and its errors in today’s issues file',
  delivery: 'a feature delivery report in Plans/reports/delivery/',
};

/** Each step's button label and what it does, for its tooltip (Run Flow, the Automation page). */
export const STEP_WORDS: Record<FlowStep, [label: string, tip: string]> = {
  detect: ['Detect issues', 'The AI reviews the commits since the last review and writes today’s issues file — never code'],
  resolve: ['Resolve issues', 'The AI does what you decided on the issues page and records each outcome there'],
  'docs-new': ['Write documentation', 'The AI writes the documentation the project lacks'],
  'docs-update': ['Update documentation', 'The AI finds docs the code no longer matches and proposes each fix as 💡'],
  report: ['Code review', 'The AI reviews every branch since the last review: what each person did, and errors as issues to triage'],
  'report-week': ['This week', 'The AI reviews every branch over the last 7 days: what each person did, and errors as issues to triage'],
  delivery: ['Feature delivery', 'The AI writes what landed on the main branch in the last 7 days — by feature and by person, for everyone'],
};

export const ISSUES_DIR = 'Plans/issues';
/** Code review reports (`report`, `report-week`). */
export const REPORTS_DIR = 'Plans/reports/work';
/** Feature delivery reports (`delivery`). */
export const DELIVERY_DIR = 'Plans/reports/delivery';
/** A day's issues file: `Plans/issues/YYYY-MM/YYYY-MM-DD.md`, the month folder matching the day. */
export const ISSUES_FILE = /^Plans\/issues\/(\d{4}-\d{2})\/\1-\d{2}\.md$/;

const pad = (n: number) => String(n).padStart(2, '0');

/** `<dir>/YYYY-MM/YYYY-MM-DD.md` for the local day of `date`. */
export function dayFile(dir: string, date: Date): string {
  const month = `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
  return `${dir}/${month}/${month}-${pad(date.getDate())}.md`;
}

/**
 * The files a step writes, relative to the project; none when it edits docs in place or acts on a file it is given.
 * The code review writes its report and its errors into the day's issues file, beside **detect**'s runs.
 */
export function flowOutput(step: FlowStep, date: Date): string[] {
  if (step === 'detect') return [dayFile(ISSUES_DIR, date)];
  if (step === 'report' || step === 'report-week') return [dayFile(REPORTS_DIR, date), dayFile(ISSUES_DIR, date)];
  if (step === 'delivery') return [dayFile(DELIVERY_DIR, date)];
  return [];
}

/** The newest day's issues file among project-relative paths; null when there is none. */
export function latestIssues(rels: Iterable<string>): string | null {
  let best: string | null = null;
  for (const rel of rels) if (ISSUES_FILE.test(rel) && (best === null || rel > best)) best = rel;
  return best;
}

export interface IssuesState {
  /** Issues the person decided and the agent has yet to act on: a triaged issue, an answered question, a 🎯. */
  todo: number;
  /** Open issues nobody has triaged. */
  open: number;
  /** Issue questions still waiting on the person. */
  waitMe: number;
}

/** How far an issues file is triaged: what `fix-issues` would act on, and what still waits. */
export function issuesState(src: string): IssuesState {
  const s: IssuesState = { todo: 0, open: 0, waitMe: 0 };
  for (const item of parseQa(src, 0).items) {
    if (!item.glyphs.some((g) => SEVERITY.includes(g))) continue;
    const status = item.glyphs[0] ?? '';
    if (CLOSED.includes(status) || status === '🔵') continue;
    const st = stateOf(item);
    if (st.decision || st.ignored) continue;
    if (st.triaged || st.answered || item.target) s.todo++;
    else if (st.waitMe) s.waitMe++;
    else if (st.finding) s.open++;
  }
  return s;
}
