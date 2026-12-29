/**
 * Markdown -> HTML.
 *
 * markdown-it was chosen for one structural reason: every block token carries
 * `token.map = [startLine, endLine]`. A core rule copies that onto the rendered element as
 * `data-line`, so every paragraph, list item and checkbox in the DOM knows which source line
 * it came from. The marked-up diff view and every write from the page — a tick, an answer, a
 * block added under a heading — address the file by it.
 *
 * There is exactly one anchor scheme, generated server-side and used unchanged by the contents
 * list, so a link to a heading and the contents entry for it can never disagree.
 */

import { randomBytes } from 'node:crypto';
import MarkdownIt from 'markdown-it';
import type { PluginWithOptions } from 'markdown-it';
import type Token from 'markdown-it/lib/token.mjs';
import anchor from 'markdown-it-anchor';
import footnote from 'markdown-it-footnote';
import attrs from 'markdown-it-attrs';
import { inQuote, lineHash, looseThread, qaItems, quotedTasks, type QaItem } from './qa';
import { qaHtml } from './qa-html';

export { lineHash };
import type { DiffHunk } from './git';
import { createHighlighter, bundledLanguages, type Highlighter } from 'shiki';
import { parseWiki, wikiTargets, type WikiTarget } from './wikilinks';
import { bmlSchema } from './bml-schema';
import { MD_EXT } from './filetypes';
import { authored, passive } from './passive';

/** The renderer's own raw-HTML tokens; every other `html_block` / `html_inline` is a document's — `authored()`. */
const ours = new WeakSet<Token>();
/** A raw-HTML token the renderer made itself. */
function own(token: Token): Token {
  ours.add(token);
  return token;
}

export interface RenderContext {
  /** Root id the document lives in, for building asset and raw-file URLs. */
  rootId: string;
  /** Root-relative path of the document being rendered. */
  docPath: string;
  /** Root-relative path -> its page (`/<rootId>/<rel>`). Supplied by the registry. */
  docUrl: (rel: string) => string;
  /** Which of these root-relative paths are files: a file named in the text becomes a link to it. */
  exists?: (rels: string[]) => Promise<Set<string>>;
  /** What each wikilink target names in this project (`resolveWiki`); without it `[[…]]` stays text. */
  wiki?: (targets: string[]) => Promise<Map<string, WikiTarget>>;
  /** The choosing page for a link that names several pages or none (`target` as written, `hash` the anchor). */
  chooseUrl?: (target: string, hash?: string) => string;
}

export interface Heading {
  level: number;
  text: string;
  slug: string;
  line: number;
}

export interface Rendered {
  html: string;
  headings: Heading[];
  /** The document has wikilinks: a page added, removed or renamed elsewhere may change what they name. */
  wikilinks: boolean;
  /** Rendered content contains at least one mermaid block — client loads mermaid lazily. */
  hasMermaid: boolean;
  /** Checkbox counts, for the progress badge in the tree. */
  tasks: { done: number; total: number };
  /**
   * This render's token, fresh each time: every control it made carries it as `data-act`, with
   * what it acts on in its own `data-act-*`. A node without it is the document's own markup.
   * It proves where a node came from on the page, nothing more — no route reads it. Empty for a
   * render without controls.
   */
  actToken: string;
}

/** The env of a top-level render: `act` marks the controls it makes. A nested render has none. */
interface ActEnv {
  act?: string;
}

/** The provenance attributes of a control that acts on one source line. */
const lineAct = (act: string, line: number, hash: string) => ` data-act="${act}" data-act-line="${line}" data-act-hash="${hash}"`;

/** GitHub's five alerts. */
const ALERTS = ['note', 'tip', 'important', 'warning', 'caution'] as const;
/** Alerts shown as one line — icon, then text — rather than under a title row. */
const ONE_LINE_ALERTS = new Set<string>(['note', 'tip']);
/** A fence longer than this is shown plain: highlighted, it grows ~15× into HTML and takes seconds. */
const HIGHLIGHT_MAX = 100_000;
const PRELOAD_LANGS = ['bash', 'json', 'ts', 'js', 'tsx', 'php', 'sql', 'yaml', 'go', 'python', 'diff', 'html', 'css', 'md'];

let highlighterPromise: Promise<Highlighter> | null = null;
const loadedLangs = new Set<string>(PRELOAD_LANGS);

function highlighter(): Promise<Highlighter> {
  highlighterPromise ??= createHighlighter({
    themes: ['github-light', 'github-dark'],
    langs: PRELOAD_LANGS,
  });
  return highlighterPromise;
}

/** Past this a file's page is a plain `<pre>`: highlighting is synchronous, grows the page ~15× and takes
 *  seconds near 1 MB (950 kB: 3.8 s, the server stalled). */
const HIGHLIGHT_FILE_MAX = 300_000;

/**
 * A whole file as its page shows it: Shiki-highlighted in `lang` (else plain), one
 * `<span class="line" id="L<n>" data-line="<n>">` per line — the target of `#L<n>`.
 */
export async function highlightFile(file: string, lang: string | null): Promise<string> {
  return passive(await highlighted(file, lang));
}

async function highlighted(file: string, lang: string | null): Promise<string> {
  // The newline that ends the last line starts no line of its own.
  const text = file.endsWith('\n') ? file.slice(0, -1) : file;
  const hl = await highlighter();
  if (lang && needsLanguage(lang)) await loadLanguage(hl, lang);
  if (lang && loadedLangs.has(lang) && text.length <= HIGHLIGHT_FILE_MAX) {
    try {
      return hl.codeToHtml(text, {
        lang,
        themes: { light: 'github-light', dark: 'github-dark' },
        defaultColor: false,
        transformers: [
          {
            line(node, line) {
              node.properties.id = `L${line}`;
              node.properties['data-line'] = line;
            },
          },
        ],
      });
    } catch {
      /* fall through to plain */
    }
  }
  const body = text.split('\n').map((l, i) => `<span class="line" id="L${i + 1}" data-line="${i + 1}">${escapeHtml(l)}</span>`).join('\n');
  return `<pre class="shiki plain"><code>${body}</code></pre>`;
}

function needsLanguage(lang: string): boolean {
  return !loadedLangs.has(lang) && (lang === bmlSchema.name || Object.hasOwn(bundledLanguages, lang));
}

async function loadLanguage(hl: Highlighter, lang: string): Promise<void> {
  try {
    // JSON and YAML are preloaded. CSV is needed only when the schema grammar is loaded.
    if (lang === bmlSchema.name) await hl.loadLanguage('csv', bmlSchema);
    else await hl.loadLanguage(lang as keyof typeof bundledLanguages);
    loadedLangs.add(lang);
  } catch {
    /* show plain text */
  }
}

/**
 * markdown-it's `highlight` hook is synchronous but shiki loads grammars asynchronously, so
 * every language used by this document is loaded before rendering starts.
 */
async function preloadLanguages(src: string): Promise<void> {
  const wanted = new Set<string>();
  for (const m of src.matchAll(/^[ \t]*(?:```|~~~)[ \t]*([A-Za-z0-9_+#-]+)/gm)) {
    const lang = m[1]!.toLowerCase();
    if (needsLanguage(lang)) wanted.add(lang);
  }
  if (!wanted.size) return;

  const hl = await highlighter();
  await Promise.all([...wanted].map((lang) => loadLanguage(hl, lang)));
}

function slugify(text: string): string {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/<[^>]+>/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '') || 'section'
  );
}

/**
 * A href is URL text; a path on disk is not. markdown-it hands back `My%20Notes/doc.md` even
 * when the source said `My Notes/doc.md`, and every caller here re-encodes what it gets — so
 * without decoding first, a space round-trips to `%2520` and the file is never found.
 */
const decodeSegment = (seg: string): string => {
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg; // a lone `%` is a filename character here, not a bad escape
  }
};

/** A whole href path decoded for display and lookup; a bad escape stays as written. */
const decodeURIComponentSafe = (p: string): string => p.split('/').map(decodeSegment).join('/');

/**
 * Resolves a link relative to the document, inside the root. Decodes per segment, after the split;
 * null — the link left as written — when it climbs out of the root or a segment decodes to a `/`.
 */
function resolveRelative(docPath: string, href: string): string | null {
  const docDir = docPath.includes('/') ? docPath.slice(0, docPath.lastIndexOf('/')) : '';
  const stack = docDir ? docDir.split('/') : [];

  for (const raw of href.split('/')) {
    const seg = decodeSegment(raw);
    if (seg === '' || seg === '.') continue;
    if (seg.includes('/')) return null; // an encoded `/` names no file — leave the link alone
    if (seg === '..') {
      if (!stack.length) return null; // escapes the root — leave the link alone
      stack.pop();
    } else stack.push(seg);
  }
  return stack.join('/');
}

function isExternal(href: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//');
}

/** Copy every block token's source line onto the rendered element. */
function lineMapPlugin(md: MarkdownIt): void {
  md.core.ruler.push('mdhouse_line_map', (state) => {
    for (const token of state.tokens) {
      applyLine(token);
      // A heading of the document itself (not inside a list or a quote) carries a fingerprint of
      // its line: a block can be added under it, and the server checks it is still the same one.
      if (token.type === 'heading_open' && token.level === 0 && token.map) {
        const hash = lineHash(bodyLinesOf(state.src)[token.map[0]] ?? '');
        token.attrSet('data-hash', hash);
        const act = (state.env as ActEnv).act;
        if (act) {
          token.attrSet('data-act', act);
          token.attrSet('data-act-line', String(token.map[0] + 1));
          token.attrSet('data-act-hash', hash);
        }
      }
    }
  });

  function applyLine(token: Token): void {
    if (token.map && token.type.endsWith('_open')) token.attrSet('data-line', String(token.map[0] + 1));
    if (token.type === 'fence' || token.type === 'code_block') {
      if (token.map) token.attrSet('data-line', String(token.map[0] + 1));
    }
    if (token.children) for (const child of token.children) applyLine(child);
  }
}

/**
 * GitHub alerts: `> [!NOTE]` and the quoted lines under it.
 *
 * The class names follow GitHub's (`markdown-alert-note`), so the styling reads as theirs.
 */
function alertPlugin(md: MarkdownIt): void {
  md.core.ruler.after('block', 'mdhouse_alerts', (state) => {
    const tokens = state.tokens;
    for (let i = 0; i < tokens.length - 2; i++) {
      if (tokens[i]!.type !== 'blockquote_open') continue;
      const inline = tokens[i + 2];
      if (tokens[i + 1]?.type !== 'paragraph_open' || inline?.type !== 'inline') continue;

      const match = new RegExp(`^\\[!(${ALERTS.join('|')})\\]\\s*\\n?`, 'i').exec(inline.content);
      if (!match) continue;
      const kind = match[1]!.toLowerCase() as (typeof ALERTS)[number];

      const open = tokens[i]!;
      open.tag = 'div';
      open.attrSet('class', `markdown-alert markdown-alert-${kind}`);
      const close = tokens.findIndex((t, n) => n > i && t.type === 'blockquote_close' && t.level === open.level);
      if (close !== -1) tokens[close]!.tag = 'div';

      // Strip the marker and turn the first paragraph into the alert's title.
      inline.content = inline.content.slice(match![0].length);
      if (inline.children?.length) {
        const first = inline.children[0]!;
        if (first.type === 'text') first.content = first.content.replace(/^\[!\w+\]\s*/i, '');
        if (inline.children[1]?.type === 'softbreak') inline.children.splice(0, 2);
      }

      const title = `${kind[0]!.toUpperCase()}${kind.slice(1)}`;
      // A note or a tip is one line: the icon sits in front of the text (CSS), with no title row
      // above it — the name is still there for a screen reader.
      if (ONE_LINE_ALERTS.has(kind)) {
        open.attrSet('role', 'note');
        open.attrSet('aria-label', title);
        i += 1;
        continue;
      }

      const titleToken = own(new state.Token('html_block', '', 0));
      titleToken.content = `<p class="markdown-alert-title">${title}</p>\n`;
      tokens.splice(i + 1, 0, titleToken);

      // If the marker line was the whole paragraph, drop the now-empty paragraph.
      if (inline.content.trim() === '') tokens.splice(i + 2, 3);
      i += 2;
    }
  });
}

/** The document body as lines, `\r` removed — what qa.ts measures questions in. */
const bodyLines = (src: string) => src.split('\n').map((l) => l.replace(/\r$/, ''));
/** The same, split once per document however many task items ask for it. */
let lastSrc = '';
let lastLines: string[] = [];
function bodyLinesOf(src: string): string[] {
  if (src !== lastSrc) {
    lastSrc = src;
    lastLines = bodyLines(src);
  }
  return lastLines;
}


/**
 * Q&A items (doc/qa.md): a list item or a quote that opens with a glyph, and its thread, options
 * and sub-items, become one `qa_item` token rendered by qa-html.ts — its children are never parsed
 * inline here. A quote that is only a thread (`> 💬 …`) becomes replies with nothing to answer.
 * The items are qa.ts's `qaItems`, the very parse the server writes with.
 */
function qaPlugin(md: MarkdownIt): void {
  md.core.ruler.after('block', 'mdhouse_qa', (state) => {
    const lines = bodyLinesOf(state.src);
    const found = qaItems(state.tokens, lines).filter((f) => f.at >= 0);
    for (const f of found.reverse()) {
      const t = new state.Token('qa_item', '', 0);
      t.block = true;
      t.meta = f.item;
      t.map = [f.item.start, f.item.end];
      state.tokens.splice(f.at, f.close - f.at + 1, t);
    }
    for (let i = state.tokens.length - 1; i >= 0; i--) {
      const t = state.tokens[i]!;
      if (t.type !== 'blockquote_open' || !t.map) continue;
      // inside another quote (a reply under `> - [ ] x`, quoted as `>   > 💬 …`): read past the outer quote marks
      let nested = false;
      for (let k = i - 1, level = t.level; k >= 0 && !nested; k--) {
        const o = state.tokens[k]!;
        if (o.nesting !== 1 || o.level >= level) continue;
        nested = o.type === 'blockquote_open';
        level = o.level;
      }
      const [from, to] = t.map;
      const own = nested ? lines.map((l, k) => (k >= from && k < to ? l.replace(/^[\s>]*(?=>)/, '') : l)) : lines;
      const replies = looseThread(t, own);
      if (!replies?.length) continue;
      let close = i + 1;
      while (!(state.tokens[close]!.type === 'blockquote_close' && state.tokens[close]!.level === t.level)) close++;
      const th = new state.Token('qa_thread', '', 0);
      th.block = true;
      th.meta = { replies, line: t.map[0] + 1 };
      state.tokens.splice(i, close - i + 1, th);
    }
  });
  let html: ReturnType<typeof qaHtml> | null = null;
  const view = () => (html ??= qaHtml({ inline: (s) => md.renderInline(s), block: (s) => md.render(s) }));
  md.renderer.rules.qa_item = (tokens, idx, _options, env: ActEnv) => {
    const item = tokens[idx]!.meta as QaItem;
    const one = view().itemHtml(item, env.act ?? null);
    return `${item.kind === 'quote' ? `<ul class="items qa-quote">${one}</ul>` : one}\n`;
  };
  md.renderer.rules.qa_thread = (tokens, idx) => {
    const { replies, line } = tokens[idx]!.meta;
    return `${view().looseThread(replies, line)}\n`;
  };
}


/** A task's marker, through the bracket: `- [ ]`, `1. [x]`, `> * [X]`, and in a quote without one, `> [ ]`. */
const TASK_LINE = /^(\s*(?:(?:>\s*)*(?:[-*+]|\d+[.)])\s+|(?:>\s*)+))\[([ xX])\]/;

/**
 * Tick or untick the task on one line of a file — one of the three edits mdhouse makes to a
 * document, with answering a Q&A item (qa.ts) and adding a block under a heading (insert.ts).
 *
 * `line` is the 1-based line within the body (what `data-line` says); front matter is counted
 * back in here. `hash` is the fingerprint the page rendered with: if the line no longer matches
 * it, the page is older than the file and the click is refused rather than applied to whatever
 * now sits on that line. Everything but the one bracket is kept byte for byte, `\r\n` included.
 */
export function toggleTask(
  src: string,
  line: number,
  hash: string,
): { src: string; checked: boolean } | { error: 'stale' | 'not-a-task' } {
  const lines = src.split('\n');
  const index = splitFrontmatter(src).offset + line - 1;
  const raw = lines[index];
  if (raw === undefined || line < 1) return { error: 'stale' };

  const cr = raw.endsWith('\r');
  const text = cr ? raw.slice(0, -1) : raw;
  if (lineHash(text) !== hash) return { error: 'stale' };

  const match = TASK_LINE.exec(text);
  if (!match) return { error: 'not-a-task' };

  const checked = match[2] === ' ';
  const at = match[1]!.length + 1; // the character inside the brackets
  lines[index] = `${text.slice(0, at)}${checked ? 'x' : ' '}${text.slice(at + 1)}${cr ? '\r' : ''}`;
  return { src: lines.join('\n'), checked };
}

/**
 * Task list items become real checkboxes carrying their source line and a fingerprint of it
 * (`data-hash`), which is what lets a click be checked against the file before it is written.
 * They are rendered disabled here; the client enables them only for a writable root. A checkbox
 * under a Q&A item is an option, rendered with the item — not counted here.
 */
function taskListPlugin(md: MarkdownIt, counts: { done: number; total: number }): void {
  md.core.ruler.after('mdhouse_alerts', 'mdhouse_tasks', (state) => {
    const tokens = state.tokens;
    const source = state.src.split('\n');
    for (let i = 0; i < tokens.length - 2; i++) {
      if (tokens[i]!.type !== 'list_item_open') continue;
      const inline = tokens[i + 2];
      if (tokens[i + 1]?.type !== 'paragraph_open' || inline?.type !== 'inline') continue;

      const line = tokens[i]!.map ? tokens[i]!.map![0] + 1 : 0;
      const match = /^\[([ xX])\]\s+/.exec(inline.content);
      if (!match) continue;
      const done = match[1] !== ' ';

      counts.total++;
      if (done) counts.done++;
      tokens[i]!.attrJoin('class', 'task-item');
      inline.content = inline.content.slice(match![0].length);
      if (inline.children?.length && inline.children[0]!.type === 'text') {
        inline.children[0]!.content = inline.children[0]!.content.replace(/^\[[ xX]\]\s+/, '');
      }

      const raw = (source[line - 1] ?? '').replace(/\r$/, '');
      const act = (state.env as ActEnv).act ? lineAct((state.env as ActEnv).act!, line, lineHash(raw)) : '';
      const box = own(new state.Token('html_inline', '', 0));
      box.content =
        `<input class="task-checkbox" type="checkbox" disabled` +
        `${done ? ' checked' : ''} data-line="${line}" data-hash="${lineHash(raw)}"${act}>`;
      inline.children?.unshift(box);
      if (act) inline.meta = { ...inline.meta, taskReply: act };
      i += 2;
    }
  });
  // `> [ ] a` — a task in a quote, the list marker left out (it is only how the line looks): the list item it means,
  // its turns as its thread. A quote's paragraph may hold several, and lines before the first.
  md.core.ruler.before('mdhouse_tasks', 'mdhouse_quoted_tasks', (state) => {
    const tokens = state.tokens;
    for (let i = tokens.length - 2; i >= 0; i--) {
      const p = tokens[i]!;
      if (p.type !== 'paragraph_open' || !p.map || !inQuote(tokens, i)) continue;
      const content = tokens[i + 1]!.content.split('\n');
      const tasks = quotedTasks(content);
      if (!tasks.length) continue;
      const at = p.map[0];
      const block = (type: string, tag: string, nesting: -1 | 0 | 1, level: number, map: [number, number], hidden = false) => {
        const t = new state.Token(type, tag, nesting);
        Object.assign(t, { level, map, block: true, hidden, markup: tag === 'ul' || tag === 'li' ? '-' : '' });
        return t;
      };
      const inline = (content: string, level: number, map: [number, number]) => {
        const t = new state.Token('inline', '', 0);
        Object.assign(t, { content, level, map, children: [] });
        return t;
      };
      const L = p.level;
      const out: Token[] = [];
      const first = tasks[0]!.start;
      if (first > 0) {
        const map: [number, number] = [at, at + first];
        out.push(block('paragraph_open', 'p', 1, L, map), inline(content.slice(0, first).join('\n'), L + 1, map), block('paragraph_close', 'p', -1, L, map));
      }
      out.push(block('bullet_list_open', 'ul', 1, L, [at + first, at + content.length]));
      for (const t of tasks) {
        const map: [number, number] = [at + t.start, at + t.end];
        out.push(
          block('list_item_open', 'li', 1, L + 1, map),
          block('paragraph_open', 'p', 1, L + 2, map, true),
          inline(`[${t.done ? 'x' : ' '}] ${t.text}`, L + 3, map),
          block('paragraph_close', 'p', -1, L + 2, map, true),
        );
        if (t.replies.length) {
          const th = new state.Token('qa_thread', '', 0);
          Object.assign(th, { block: true, level: L + 2, meta: { replies: t.replies, line: at + t.replies[0]!.start + 1 } });
          out.push(th);
        }
        out.push(block('list_item_close', 'li', -1, L + 1, map));
      }
      out.push(block('bullet_list_close', 'ul', -1, L, [at + first, at + content.length]));
      tokens.splice(i, 3, ...out);
    }
  });
  // 💬 at the end of the task's text, once inline parsing has filled it in: a reply under it, the box left as it is.
  md.core.ruler.after('inline', 'mdhouse_task_reply', (state) => {
    for (const t of state.tokens) {
      const act = t.type === 'inline' ? (t.meta?.taskReply as string | undefined) : undefined;
      if (!act) continue;
      const reply = own(new state.Token('html_inline', '', 0));
      reply.content = `<button class="c-btn t-reply" type="button" aria-label="Reply" data-tip="Reply — the box stays as it is"${act}>💬</button>`;
      t.children?.push(reply);
    }
  });
}

/**
 * `{…}` is an attribute list for markdown-it-attrs only when every part of it is one — `#id`,
 * `.class`, `key=value`; any other `{word}` (`GET /users/{id}`, a `{placeholder}`) is text. Its
 * braces are hidden from markdown-it-attrs and put back after it.
 */
const ATTR_PART = /^(?:[#.][^\s{}#.=]+|[^\s{}="']+=(?:"[^"]*"|'[^']*'|[^\s{}"']*))$/;
const OPEN = '\u{E000}';
const CLOSE = '\u{E001}';
function curlyTextPlugin(md: MarkdownIt): void {
  const texts = (tokens: Token[], f: (t: Token) => void) => {
    for (const t of tokens) if (t.type === 'inline') for (const c of t.children ?? []) if (c.type === 'text') f(c);
  };
  md.core.ruler.before('curly_attributes', 'mdhouse_curly_text', (state) =>
    texts(state.tokens, (c) => {
      if (!c.content.includes('{')) return;
      c.content = c.content.replace(/\{([^{}]*)\}/g, (whole, inner: string) => {
        const parts = inner.trim().split(/\s+/).filter(Boolean);
        return parts.length && parts.every((p) => ATTR_PART.test(p)) ? whole : `${OPEN}${inner}${CLOSE}`;
      });
    }),
  );
  md.core.ruler.after('curly_attributes', 'mdhouse_curly_back', (state) =>
    texts(state.tokens, (c) => {
      if (c.content.includes(OPEN)) c.content = c.content.replaceAll(OPEN, '{').replaceAll(CLOSE, '}');
    }),
  );
}

/**
 * `\ ` — a backslash before a space — is a line break, like `\` at the end of a line. Q&A text
 * is joined into one line, where that end-of-line `\` becomes `\ `. Code spans are untouched.
 */
function backslashBreakPlugin(md: MarkdownIt): void {
  md.inline.ruler.before('escape', 'mdhouse_backslash_space', (state, silent) => {
    if (state.src.charCodeAt(state.pos) !== 0x5c || state.src.charCodeAt(state.pos + 1) !== 0x20) return false;
    if (!silent) state.push('hardbreak', 'br', 0);
    state.pos += 2;
    while (state.src.charCodeAt(state.pos) === 0x20) state.pos++;
    return true;
  });
}

/** A root-relative file's page — every kind of file, images too; `dir`: a folder's page. */
function localHref(ctx: RenderContext, target: string, hash?: string, dir = false): string {
  return `${ctx.docUrl(target)}${dir && target ? '/' : ''}${hash ? `#${hash}` : ''}`;
}

/** A root-relative file's bytes — what `<img src>` loads. */
const rawSrc = (ctx: RenderContext, target: string): string => `/api/raw?p=${encodeURIComponent(`${ctx.rootId}/${target}`)}`;

/**
 * Files named in the text become links to them: a code span that is a whole path
 * (`src/cli.ts`, `src/server.ts:557`) and a word in text that is a path with a `/` or a Markdown
 * name (`Plans/README.md`, `CHANGELOG.md`) — when the file exists, from the document's folder,
 * else from the root. Never inside a link, never in a code block.
 */
const PATH = String.raw`(?:\.{1,2}\/)?(?:[\w@.-]+\/)*[\w@-][\w@.-]*\.[A-Za-z]\w{0,7}`;
const CODE_PATH = new RegExp(String.raw`^(${PATH})(?::(\d+)(?:-\d+)?)?$`);
const TEXT_PATH = new RegExp(String.raw`(?<![\w@/.:\\-])(${PATH})(?=$|[\s),;:!?'"\]]|\.(?:\s|$))`, 'g');
const mentionable = (p: string) => p.includes('/') || MD_EXT.test(p);
/** The root-relative paths a mention may mean, nearest first. */
const meanings = (docPath: string, p: string) =>
  [...new Set([resolveRelative(docPath, p), resolveRelative('', p)])].filter((x): x is string => !!x);

/** Every path the source mentions that is a file: mention → its root-relative path. */
async function fileMentions(src: string, ctx: RenderContext): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  if (!ctx.exists) return found;
  const said = new Set<string>();
  for (const m of src.matchAll(/`([^`\n]+)`/g)) {
    const c = CODE_PATH.exec(m[1]!.trim());
    if (c) said.add(c[1]!);
  }
  for (const m of src.matchAll(TEXT_PATH)) if (mentionable(m[1]!)) said.add(m[1]!);
  const wanted = [...said].slice(0, 500);
  const files = await ctx.exists([...new Set(wanted.flatMap((p) => meanings(ctx.docPath, p)))]);
  for (const p of wanted) {
    const rel = meanings(ctx.docPath, p).find((r) => files.has(r));
    if (rel) found.set(p, rel);
  }
  return found;
}

function fileLinkPlugin(md: MarkdownIt, opts: { ctx: RenderContext; files: Map<string, string> }): void {
  const { ctx, files } = opts;
  md.core.ruler.after('linkify', 'mdhouse_file_links', (state) => {
    const text = (content: string) => Object.assign(new state.Token('text', '', 0), { content });
    const link = (rel: string, inner: Token[], line?: string): Token[] => {
      const open = new state.Token('link_open', 'a', 1);
      open.attrs = [['href', `${localHref(ctx, rel)}${line ? `#L${line}` : ''}`], ['class', 'md-local-link md-file-link']];
      return [open, ...inner, new state.Token('link_close', 'a', -1)];
    };
    for (const t of state.tokens) {
      if (t.type !== 'inline' || !t.children) continue;
      const out: Token[] = [];
      let depth = 0;
      const kids = t.children;
      for (let i = 0; i < kids.length; i++) {
        const c = kids[i]!;
        if (c.type === 'link_open') depth++;
        if (c.type === 'link_close') depth--;
        if (depth > 0 || c.type === 'link_close') {
          out.push(c);
          continue;
        }
        if (c.type === 'code_inline') {
          const m = CODE_PATH.exec(c.content.trim());
          const rel = m && files.get(m[1]!);
          out.push(...(rel ? link(rel, [c], m[2]) : [c]));
        } else if (c.type === 'text') {
          let at = 0;
          for (const m of c.content.matchAll(TEXT_PATH)) {
            const rel = mentionable(m[1]!) && files.get(m[1]!);
            if (!rel) continue;
            if (m.index! > at) out.push(text(c.content.slice(at, m.index)));
            out.push(...link(rel, [text(m[1]!)]));
            at = m.index! + m[1]!.length;
          }
          out.push(...(at === 0 ? [c] : at < c.content.length ? [text(c.content.slice(at))] : []));
        } else out.push(c);
      }
      t.children = out;
    }
  });
}

/**
 * `[[page]]`, `[[path/page]]`, `[[page|label]]`, `[[page#heading]]`, `[[#heading]]`: a link to the page the target
 * names (`resolveWiki`), at the heading's anchor; a target that names no page, or several, is a marked span that says
 * which — never a guess, never a new file. Not in code (the code rules run first), not escaped (`\[[`), not `![[…]]`,
 * not a Markdown link whose text has brackets (`[[x]](url)`).
 */
function wikiPlugin(md: MarkdownIt, opts: { ctx: RenderContext; found: Map<string, WikiTarget>; seen: { any: boolean } }): void {
  const { ctx, found, seen } = opts;
  md.inline.ruler.before('link', 'mdhouse_wikilink', (state, silent) => {
    const at = state.pos;
    const src = state.src;
    if (src.charCodeAt(at) !== 0x5b || src.charCodeAt(at + 1) !== 0x5b) return false;
    if (at > 0 && src.charCodeAt(at - 1) === 0x21) return false; // ![[embed]]: not this task
    const end = src.indexOf(']]', at + 2);
    if (end === -1 || src.charCodeAt(end + 2) === 0x28) return false;
    const inner = src.slice(at + 2, end);
    const w = parseWiki(inner);
    if (!w) return false;
    const got: WikiTarget | undefined = w.target ? found.get(w.target) : { rel: ctx.docPath };
    if (!got) return false; // not resolved (no resolver, or past the limit): left as text
    seen.any = true;
    if (!silent) {
      const shown = w.label ?? inner.split('|')[0]!.trim();
      if ('rel' in got) {
        const open = state.push('link_open', 'a', 1);
        open.attrs = [['href', localHref(ctx, got.rel, w.heading ? slugify(w.heading) : undefined)], ['class', 'md-local-link wikilink']];
        state.push('text', '', 0).content = shown;
        state.push('link_close', 'a', -1);
      } else if (ctx.chooseUrl) {
        // A real link to the page that lists where it could go — never a pick made here.
        const why = 'missing' in got ? `No page “${w.target}” in this project — see similar names` : `“${w.target}” names ${got.ambiguous.length} pages — choose one`;
        const open = state.push('link_open', 'a', 1);
        open.attrs = [
          ['href', ctx.chooseUrl(w.target, w.heading ? slugify(w.heading) : undefined)],
          ['class', `md-local-link wikilink ${'missing' in got ? 'wikilink-missing' : 'wikilink-ambiguous'}`],
          ['title', why],
        ];
        state.push('text', '', 0).content = shown;
        state.push('link_close', 'a', -1);
      } else {
        const why = 'missing' in got
          ? `No page “${w.target}” in this project`
          : `“${w.target}” names ${got.ambiguous.length} pages — write the path: ${got.ambiguous.slice(0, 5).join(', ')}${got.ambiguous.length > 5 ? ', …' : ''}`;
        const open = state.push('wikilink_open', 'span', 1);
        open.attrs = [['class', `wikilink ${'missing' in got ? 'wikilink-missing' : 'wikilink-ambiguous'}`], ['title', why]];
        state.push('text', '', 0).content = shown;
        state.push('wikilink_close', 'span', -1);
      }
    }
    state.pos = end + 2;
    return true;
  });
}

/** An issue reference in the text: `№A2`, `№D1`, `№H`. */
const REF = /№(\p{L}[\p{L}\d]*(?:[.-][\p{L}\d]+)*)/gu;

/**
 * `№A2` in the text becomes a badge linking to `#A2` — never inside a link, never in code. A link
 * whose whole text is `№A2` (`[№A2](other.md#A2)`) is the same badge, to its own target.
 */
function refPlugin(md: MarkdownIt): void {
  md.core.ruler.push('mdhouse_refs', (state) => {
    for (const t of state.tokens) {
      if (t.type !== 'inline' || !t.children) continue;
      const kids = t.children;
      for (let i = 0; i + 2 < kids.length; i++) {
        const [open, txt, close] = [kids[i]!, kids[i + 1]!, kids[i + 2]!];
        if (open.type !== 'link_open' || txt.type !== 'text' || close.type !== 'link_close') continue;
        if (!new RegExp(`^${REF.source}$`, 'u').test(txt.content)) continue;
        open.attrSet('class', 'who');
        open.attrSet('data-kind', 'ref');
      }
      const out: Token[] = [];
      let depth = 0;
      for (const c of kids) {
        if (c.type === 'link_open') depth++;
        if (c.type === 'link_close') depth--;
        if (depth > 0 || c.type !== 'text' || !c.content.includes('№')) {
          out.push(c);
          continue;
        }
        let at = 0;
        for (const m of c.content.matchAll(REF)) {
          if (m.index! > at) out.push(Object.assign(new state.Token('text', '', 0), { content: c.content.slice(at, m.index) }));
          const id = md.utils.escapeHtml(m[1]!);
          out.push(own(Object.assign(new state.Token('html_inline', '', 0), { content: `<a class="who" data-kind="ref" href="#${id}">№${id}</a>` })));
          at = m.index! + m[0].length;
        }
        if (at < c.content.length) out.push(Object.assign(new state.Token('text', '', 0), { content: c.content.slice(at) }));
      }
      t.children = out;
    }
  });
}

function linkPlugin(md: MarkdownIt, ctx: RenderContext, missing: Set<string> = new Set()): void {
  const defaultLink =
    md.renderer.rules.link_open ??
    ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx]!;
    const href = token.attrGet('href');

    if (href && !isExternal(href) && !href.startsWith('#') && !href.startsWith('/')) {
      const [pathPart, hash] = href.split('#');
      const target = pathPart ? resolveRelative(ctx.docPath, pathPart) : null;

      if (target && missing.has(target) && ctx.chooseUrl) {
        // A file that is not there: the choosing page, by its name and type — candidates, or a way back.
        token.attrSet('href', ctx.chooseUrl(decodeURIComponentSafe(pathPart!), hash));
        token.attrJoin('class', 'md-local-link md-link-missing');
        token.attrSet('title', `No page ${target} — see similar names`);
      } else if (target) {
        token.attrSet('href', localHref(ctx, target, hash, pathPart!.endsWith('/')));
        token.attrJoin('class', 'md-local-link');
      }
    } else if (href && isExternal(href)) {
      token.attrSet('target', '_blank');
      token.attrSet('rel', 'noopener noreferrer');
      token.attrJoin('class', 'md-external-link');
    }

    return defaultLink(tokens, idx, options, env, self);
  };

  const defaultImage =
    md.renderer.rules.image ??
    ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx]!;
    const src = token.attrGet('src');
    if (src && !isExternal(src) && !src.startsWith('/')) {
      const target = resolveRelative(ctx.docPath, src);
      if (target) token.attrSet('src', rawSrc(ctx, target));
    }
    token.attrSet('loading', 'lazy');
    return defaultImage(tokens, idx, options, env, self);
  };
}

/**
 * Rewrite `src` on raw-HTML `<img>` tags, which markdown-it passes through untouched.
 *
 * A README that centres its logo with `<p align="center"><img src="doc/logo.png"></p>` is
 * ordinary on GitHub, and without this the picture is a broken icon here: the browser resolves
 * that path against the page's address, which is a page, not the file's bytes. The Markdown image
 * syntax is handled by the renderer rule above; this is the same rewrite for the tags written
 * by hand.
 */
function rewriteHtmlImages(html: string, ctx: RenderContext): string {
  return html.replace(/(<img\b[^>]*?\bsrc=)(["'])([^"']+)\2/gi, (whole, head, quote, src: string) => {
    if (isExternal(src) || src.startsWith('/') || src.startsWith('data:')) return whole;
    const target = resolveRelative(ctx.docPath, src);
    if (!target) return whole;
    return `${head}${quote}${rawSrc(ctx, target)}${quote}`;
  });
}

/**
 * The zones a link with no scheme may end in (`github.com/parf/mdhouse`): the common ones, never a
 * file extension — `CHANGELOG.md`, `setup.py`, `run.sh` are files, not Moldova, Paraguay, St Helena.
 */
const LINK_TLDS = (
  'com org net edu gov mil int io co ai app dev me info biz xyz tech site online cloud page blog ' +
  'ru de uk us eu fr it nl jp cn in ca au ch se no fi be at cz es pt ua by kz il kr br tv su рф'
).split(' ');

/** `controls: false` makes no controls: nothing in the output carries `data-act` (a preview of unsaved text). */
export async function render(src: string, ctx: RenderContext, opts: { controls?: boolean } = {}): Promise<Rendered> {
  await preloadLanguages(src);
  const files = await fileMentions(src, ctx);
  const targets = ctx.wiki ? wikiTargets(src) : [];
  const wikiFound = targets.length && ctx.wiki ? await ctx.wiki(targets) : new Map<string, WikiTarget>();
  const wikiSeen = { any: false };
  const hl = await highlighter();

  const headings: Heading[] = [];
  const tasks = { done: 0, total: 0 };
  let hasMermaid = false;

  const md: MarkdownIt = new MarkdownIt({
    html: true, // a document's HTML is rendered, then made passive with everything else — `passive()`
    linkify: true,
    breaks: false,
    highlight(code: string, lang: string): string {
      const language = lang.toLowerCase().split(/[\s{]/)[0] ?? '';

      // Mermaid is rendered in the browser; hand the source through untouched.
      if (language === 'mermaid') {
        hasMermaid = true;
        return `<pre class="mermaid">${md.utils.escapeHtml(code)}</pre>`;
      }

      if (language && loadedLangs.has(language) && code.length <= HIGHLIGHT_MAX) {
        try {
          return hl.codeToHtml(code, {
            lang: language,
            themes: { light: 'github-light', dark: 'github-dark' },
            defaultColor: false,
          });
        } catch {
          /* fall through to plain rendering */
        }
      }
      return `<pre class="shiki plain"><code>${md.utils.escapeHtml(code)}</code></pre>`;
    },
  });

  md.linkify.tlds(LINK_TLDS);
  md.use(lineMapPlugin);
  md.use(alertPlugin);
  md.use(taskListPlugin, tasks);
  md.use(qaPlugin);
  // markdown-it-attrs ships its own (older) @types/markdown-it, so its declared plugin type
  // does not line up with ours. The runtime contract is a plain markdown-it plugin.
  md.use(attrs as unknown as PluginWithOptions<{ allowedAttributes: string[] }>, {
    allowedAttributes: ['id', 'class'],
  });
  md.use(curlyTextPlugin);
  md.use(backslashBreakPlugin);
  md.use(footnote);
  md.use(anchor, {
    slugify,
    permalink: anchor.permalink.linkInsideHeader({ symbol: '#', placement: 'after', class: 'header-anchor', renderAttrs: () => ({ title: 'Copy link' }) }),
    callback(token: Token, info: { title: string; slug: string }) {
      headings.push({
        level: Number(token.tag.slice(1)),
        text: info.title,
        slug: info.slug,
        line: token.map ? token.map[0] + 1 : 0,
      });
    },
  });
  md.use(wikiPlugin, { ctx, found: wikiFound, seen: wikiSeen });
  md.use(fileLinkPlugin, { ctx, files });
  md.use(refPlugin);
  const missingLinks = new Set<string>();
  md.use(linkPlugin, ctx, missingLinks);

  // A document's own raw HTML loses what only the renderer may write; the renderer's passes as made.
  md.renderer.rules.html_block = (tokens, idx) => (ours.has(tokens[idx]!) ? tokens[idx]!.content : authored(tokens[idx]!.content));
  md.renderer.rules.html_inline = (tokens, idx) => (ours.has(tokens[idx]!) ? tokens[idx]!.content : authored(tokens[idx]!.content));

  const actToken = opts.controls === false ? '' : randomBytes(16).toString('hex');
  const env: ActEnv = actToken ? { act: actToken } : {};
  const tokens = md.parse(src, env);
  // A relative link to a file (any type) that is not a file of this root goes to the choosing page instead.
  if (ctx.exists && ctx.chooseUrl) {
    const wanted = new Set<string>();
    const walk = (list: Token[]) => {
      for (const t of list) {
        if (t.children) walk(t.children);
        if (t.type !== 'link_open') continue;
        const href = t.attrGet('href');
        if (!href || isExternal(href) || href.startsWith('#') || href.startsWith('/')) continue;
        const target = resolveRelative(ctx.docPath, href.split('#')[0]!);
        // a file — any type, named with an extension; a folder link (`dir/`) is left to its page
        if (target && !href.split('#')[0]!.endsWith('/') && /\.[^./]+$/.test(target) && wanted.size < 500) wanted.add(target);
      }
    };
    walk(tokens);
    if (wanted.size) {
      const there = await ctx.exists([...wanted]);
      for (const t of wanted) if (!there.has(t)) missingLinks.add(t);
    }
  }
  const html = passive(rewriteHtmlImages(md.renderer.render(tokens, md.options, env), ctx));
  return { html, headings, hasMermaid, tasks, actToken, wikilinks: wikiSeen.any };
}

/** A YAML key, the line right after the opening `---`: `title:`, `"a b":`, `tags:`. */
const YAML_KEY = /^["']?[\w-][^:]*:(?:[ \t]|$)/;

/**
 * Front matter is not parsed as Markdown; strip it and report it separately. It is a first line
 * `---`, a YAML key right after it, through a line `---` or `...` — a doc that opens with a rule
 * and a paragraph has none.
 */
export function splitFrontmatter(src: string): { frontmatter: string | null; body: string; offset: number } {
  const lines = src.split('\n');
  const bare = (i: number) => (lines[i] ?? '').replace(/[ \t\r]+$/, '');
  const close = bare(0) === '---' && YAML_KEY.test(bare(1)) ? lines.findIndex((_, i) => i > 1 && /^(?:---|\.\.\.)$/.test(bare(i))) : -1;
  if (close === -1) return { frontmatter: null, body: src, offset: 0 };
  return { frontmatter: lines.slice(1, close).join('\n'), body: lines.slice(close + 1).join('\n'), offset: close + 1 };
}

/* ── patch lines, with their markdown applied ────────────────────────────── */

/**
 * A patch of a Markdown file is still Markdown, and reading `**bold**` and `[text](url)` as
 * source is a needless tax on someone who came to see what a document says. The diff view
 * keeps its gutters and its `+`/`-` column — those are the patch — and renders the line
 * content instead of printing it.
 *
 * Inline only, one line at a time: a patch row is a line, not a block, and a line pulled out
 * of its list or its table cannot be parsed as one anyway. What block context there is comes
 * from the line's own prefix — `##`, `-`, `>` — which is kept, muted, so the source shape is
 * still visible beside its rendering.
 */
const inlineMd = new MarkdownIt({ html: false, linkify: false });

// A link in a patch row is decoration, not navigation: a relative href would not resolve from
// here, and nothing in a diff view should be clickable into somewhere else.
inlineMd.renderer.rules.link_open = () => '<span class="md-link">';
inlineMd.renderer.rules.link_close = () => '</span>';
// An image would blow the row height up; its alt text says what it was.
inlineMd.renderer.rules.image = (tokens, idx) =>
  `<span class="md-img">🖼 ${escapeHtml(tokens[idx]!.content)}</span>`;

const escapeHtml = (s: string): string => inlineMd.utils.escapeHtml(s);

const FENCE = /^[ \t]*(?:```|~~~)/;

/** Render one patch line. `raw` is for lines inside a fenced code block, which stay as typed. */
export function markupLine(text: string, raw = false): string {
  const indent = /^[ \t]*/.exec(text)![0]!;
  const rest = text.slice(indent.length);
  const pad = indent.replace(/\t/g, '    ').length;
  const style = pad ? ` style="padding-left:${pad}ch"` : '';
  const wrap = (cls: string, body: string) => `<span class="dl${cls ? ` ${cls}` : ''}"${style}>${body || '&nbsp;'}</span>`;
  const mark = (s: string) => `<span class="mk">${escapeHtml(s)}</span>`;

  if (raw) return wrap('dl-code', escapeHtml(rest));

  const heading = /^(#{1,6})([ \t]+)(.*)$/.exec(rest);
  if (heading) {
    return wrap(`dl-h dl-h${Math.min(heading[1]!.length, 3)}`, mark(heading[1]! + heading[2]!) + inlineMd.renderInline(heading[3]!));
  }

  const quote = /^(>[ \t]?)(.*)$/.exec(rest);
  if (quote) return wrap('dl-q', mark(quote[1]!) + inlineMd.renderInline(quote[2]!));

  const item = /^([-*+]|\d+[.)])([ \t]+)(.*)$/.exec(rest);
  if (item) {
    const task = /^\[([ xX])\][ \t]+(.*)$/.exec(item[3]!);
    const marker = mark(item[1]! + item[2]!);
    if (task) {
      const done = task[1] !== ' ';
      return wrap(
        `dl-li${done ? ' dl-done' : ''}`,
        `${marker}<span class="tick">${done ? '☑' : '☐'}</span> ${inlineMd.renderInline(task[2]!)}`,
      );
    }
    return wrap('dl-li', marker + inlineMd.renderInline(item[3]!));
  }

  if (/^([-*_])(?:[ \t]*\1){2,}[ \t]*$/.test(rest)) return wrap('dl-rule', escapeHtml(rest));

  return wrap('', inlineMd.renderInline(rest));
}

/**
 * Render every line of a patch.
 *
 * Fence tracking is per hunk and best-effort: a hunk starts wherever git chose to start it, so
 * a document whose code fence opened above the hunk is read as prose. Getting that right would
 * mean parsing the whole file for the sake of a handful of rows.
 */
export function markupHunks(hunks: DiffHunk[]): DiffHunk[] {
  return hunks.map((hunk) => {
    let fenced = false;
    return {
      ...hunk,
      lines: hunk.lines.map((line) => {
        const fence = FENCE.test(line.text);
        const html = markupLine(line.text, fenced || fence);
        if (fence) fenced = !fenced;
        return { ...line, html: passive(html) };
      }),
    };
  });
}
