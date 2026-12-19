/**
 * Plan dialog documents: a brainstorm file made from a shipped template, answered on the page, with
 * AI turns only on a button. Pure helpers shared by the server routes.
 */

/** Shipped templates, relative to the reference root (`agents/`). */
export const PLAN_TEMPLATE_DIR = 'templates/plan';
/** The brainstorm file inside a plan's folder. */
export const BRAINSTORM_FILE = 'BRAINSTORM.md';
/** The folder new plans go in, under a project root. */
export const PLANS_DIR = 'Plans';
/** The template of the whole project's plan: Run Flow's **Plan the project**, not a choice in Plan something new. */
export const PROJECT_TEMPLATE = 'project';
/** The steps a page may ask the agent for; the protocol (`agents/plan-dialog.md`) names each. */
export const DIALOG_STEPS = ['send', 'generate', 'more', 'finish'] as const;
export type DialogStep = (typeof DIALOG_STEPS)[number];

const TITLE_MAX = 120;

/** Text with code removed — a fenced block or a `code span` shows an example, never a mark. */
const withoutCode = (src: string): string =>
  src.replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[^\n]*$|(?![\s\S]))/gm, '').replace(/(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g, '');

/** True when the document carries `<!-- mdhouse: plan-dialog -->` outside code. */
export const isPlanDialog = (src: string): boolean => /<!--\s*mdhouse:\s*plan-dialog\s*-->/.test(withoutCode(src));

/** Where a dialog stands: its Grill-Me rounds, whether a plan was written, whether the AI's last round ended the rounds, whether the brainstorm is finished. */
export interface DialogState {
  rounds: number;
  plan: boolean;
  ended: boolean;
  finished: boolean;
}

/** A line starting with this in the AI's last round ends the session (`agents/plan-dialog.md`, step more). */
export const NO_MORE = 'No more questions';

/**
 * A dialog's state from its source: `## Round N` headings, `Plan: [` anywhere, `No more questions` in the last round,
 * `Finished — 📅YYYY-MM-DD` above the first `## ` section; code never counts.
 */
export function dialogState(src: string): DialogState {
  const text = withoutCode(src);
  const parts = text.split(/^## +Round +\d+[^\n]*$/m);
  const last = parts.length > 1 ? parts.at(-1)!.split(/^#{1,2} /m)[0]! : '';
  const head = text.split(/^## /m)[0]!;
  return {
    rounds: parts.length - 1,
    plan: /^Plan: \[/m.test(text),
    ended: new RegExp(`^${NO_MORE}\\b`, 'm').test(last.trim()),
    finished: /^Finished [—-] 📅\d{4}-\d{2}-\d{2}\b/m.test(head),
  };
}

/**
 * The AI steps the bar offers: none once finished; **Send answers** until then; **Generate plan** until a plan exists —
 * later plan changes come as 💡; **Ask more questions** once a plan or round exists, until the AI ends the rounds;
 * **Finish brainstorm** once there is a plan to carry the answers into.
 */
export function barSteps(s: DialogState): DialogStep[] {
  if (s.finished) return [];
  const steps: DialogStep[] = ['send'];
  if (!s.plan) steps.push('generate');
  if ((s.rounds > 0 || s.plan) && !s.ended) steps.push('more');
  if (s.plan) steps.push('finish');
  return steps;
}

/**
 * The one filled step: **Send answers** while questions wait for an answer; then **Generate plan** until a plan
 * exists; then **Finish brainstorm**. Null once finished.
 */
export function primaryStep(s: DialogState, progress: { answered: number; total: number }): DialogStep | null {
  const steps = barSteps(s);
  if (!steps.length) return null;
  if (progress.answered < progress.total) return 'send';
  if (steps.includes('generate')) return 'generate';
  return steps.includes('finish') ? 'finish' : 'send';
}

/** The project's brainstorms, `Plans/<name>/BRAINSTORM.md`, newest first, at most `max`. */
export function brainstormFiles(files: Array<{ rel: string; mtime: number }>, max = 5): string[] {
  const re = new RegExp(`^${PLANS_DIR}/[^/]+/${BRAINSTORM_FILE.replace('.', '\\.')}$`);
  return files
    .filter((f) => re.test(f.rel))
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, max)
    .map((f) => f.rel);
}

/** A Grill-Me question's id: `G<round>.<k>`. */
export const isGrillId = (id: string | null | undefined): boolean => !!id && /^G\d+\.\d+$/.test(id);

/** One question on the page, as the bar reads it: its id, its `data-k`, and whether a person replied under it or picked an option. */
export interface DialogRow {
  id: string | null;
  key: string[];
  touched: boolean;
}

/**
 * Hideable: an open Grill-Me ❓ / ⁉️ a person has not touched. Never a template `Q…` item, never one with a reply or a
 * pick — a "don't know" reply keeps the question open and on the page.
 */
export const hideable = (r: DialogRow): boolean =>
  isGrillId(r.id) && r.key.includes('open') && (r.key.includes('❓') || r.key.includes('⁉️')) && !r.touched;

/** A template file name: `new-feature.md` → its id `new-feature`; anything else → null. */
export function templateId(file: string): string | null {
  const m = /^([a-z][a-z0-9-]{0,63})\.md$/.exec(file);
  return m ? m[1]! : null;
}

/** The title a person typed, trimmed; null when empty, too long or holding control characters. */
export function planTitle(name: unknown): string | null {
  if (typeof name !== 'string' || !name.isWellFormed()) return null;
  if (/\p{Cc}/u.test(name)) return null;
  const t = name.trim().replace(/ +/g, ' ');
  if (!t || t.length > TITLE_MAX) return null;
  return t;
}

/** Folder names the planning guide gives a meaning under `Plans/` (`agents/plans.md`): never a plan's folder. */
export const RESERVED_FOLDERS = new Set(['brainstorm', 'done', 'flows', 'issues', 'reports', 'research', 'resolved', 'scripts', 'sources', 'sprint', 'templates', 'tmp']);

/** The plan folder for a title: lowercase, hyphenated, letters and digits of any script; null when nothing is left or the name is reserved. */
export function planFolder(title: string): string | null {
  const slug = title
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/, '');
  return slug && !RESERVED_FOLDERS.has(slug) ? slug : null;
}

/** The template with its first `# ` heading replaced by the title — the heading is added when there is none. */
export function fillTemplate(template: string, title: string): string {
  const lines = template.split('\n');
  const i = lines.findIndex((l) => /^# /.test(l));
  if (i < 0) return `# ${title}\n\n${template}`;
  lines[i] = `# ${title}`;
  return lines.join('\n');
}

/** A template's display title: its first `# ` heading, else its id. */
export function templateTitle(src: string, id: string): string {
  const m = /^# +(.+?)\s*$/m.exec(src);
  return m ? m[1]! : id;
}
