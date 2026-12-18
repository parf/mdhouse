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
/** The steps a page may ask the agent for; the protocol (`agents/plan-dialog.md`) names each. */
export const DIALOG_STEPS = ['send', 'generate', 'more', 'finish'] as const;
export type DialogStep = (typeof DIALOG_STEPS)[number];

const TITLE_MAX = 120;

/** Text with code removed — a fenced block or a `code span` shows an example, never a mark. */
const withoutCode = (src: string): string =>
  src.replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[^\n]*$|(?![\s\S]))/gm, '').replace(/(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g, '');

/** True when the document carries `<!-- mdhouse: plan-dialog -->` outside code. */
export const isPlanDialog = (src: string): boolean => /<!--\s*mdhouse:\s*plan-dialog\s*-->/.test(withoutCode(src));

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
