/**
 * Run Flow's one-click steps (the Agent Bus action `flow`): which steps exist, where each one writes by default,
 * and how far a day's issues file is triaged. The protocol an agent follows is the shipped `agents/flow-steps.md`.
 */
import { CLOSED, parseQa, SEVERITY, stateOf } from './qa';

export const FLOW_STEPS = ['detect', 'resolve', 'docs-new', 'docs-update', 'report', 'report-week', 'delivery'] as const;
export type FlowStep = (typeof FLOW_STEPS)[number];
export const isFlowStep = (s: unknown): s is FlowStep => FLOW_STEPS.includes(s as FlowStep);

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
