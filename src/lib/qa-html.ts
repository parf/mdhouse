/**
 * Q&A items as HTML — the markup of doc/qa.md, as qa.ts parses it. Every item carries its first
 * line (`data-line`), the fingerprint of its lines (`data-hash`) and what the strip filters on
 * (`data-k`); every reply, option and 💡 its own line, so a change on the page names exactly what it
 * is about. Buttons are always written; the client enables them in a writable folder.
 */

import { ASK, CLOSED, DECISION, ITEM_ID, isIssue, isRecord, lastTurn, stateOf, type QaItem, type QaNode, type Reply } from './qa';

/** How the document renders a span of Markdown (inline) and a block — with its own links and code. */
export interface QaRender {
  inline(src: string): string;
  block(src: string): string;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * Badges: a badge glyph glued to a name — `👤parf`, `👥backend`, `👾`, `📡slack`, `🏷️ui`,
 * `📅2026-10-07`, `🎫RLM-412`. With a space after it the glyph is just a glyph (`🎫 …` is a stage).
 */
const BADGES: Record<string, string> = { '👤': 'person', '👥': 'team', '👾': 'agent', '📡': 'source', '🏷️': 'tag', '🏷': 'tag', '📅': 'date', '🎫': 'ticket' };
// the name may hold inner dots and dashes (`v1.4.0`, `2026-10-06`), never a trailing `.` `,` `!` …
const BADGE = /(👤|👥|👾|📡|🏷️?|📅|🎫)([^\s<>:,;.!?)&"]+(?:[.\-/][^\s<>:,;.!?)&"]+)*)/gu;
const badge = (g: string, name: string) => `<span class="who" data-kind="${BADGES[g]}">${g.replace(/^🏷$/, '🏷️')}${name}</span>`;
/** Badges in rendered HTML: in text only — not in code, not inside a tag. */
export const badges = (html: string) =>
  html
    .split(/(<code[\s\S]*?<\/code>|<[^>]+>)/)
    .map((part, i) => (i % 2 ? part : part.replace(BADGE, (_, g: string, n: string) => badge(g, n))))
    .join('');
/** The author chip: a named badge, or a bare one (`👾` — the agent). */
const whoChip = (who: string) => (/^(👤|👥|👾|📡)$/u.test(who) ? `<span class="who" data-kind="${BADGES[who]}">${who}</span>` : badges(esc(who)));

/** 🌟 / ⭐ in an option's text: the glyph alone, its meaning in the tooltip and accessible name. */
const labels = (html: string) =>
  html
    .replace(/\s*🌟/gu, ' <span class="suggest" role="img" aria-label="recommended" title="Recommended">🌟</span>')
    .replace(/\s*⭐/gu, ' <span class="suggest" role="img" aria-label="runner-up" title="Runner-up">⭐</span>');
/** A body with paragraphs or a list is rendered as blocks; a run of lines is one inline paragraph. */
const blocky = (body: string) => /\n\s*\n|\n\s*[-*+]\s|\n\s*\d+[.)]\s|\n\s*(```|~~~)/.test(body);

/**
 * What a control acts on, written on the control itself: this render's token (`data-act`), the
 * item's line, hash, state and kind, and the option or reply it is about. The page acts only on
 * a node carrying the token it was sent with, and reads nothing from the node's ancestors — a
 * document's own markup can neither carry the token nor move a control onto another item.
 */
export interface Act {
  token: string;
  qa: string;
  line: number;
  hash: string;
  k: string;
  sev?: string;
}

/** A control's provenance attributes; nothing when the render marks no controls. */
function actAttrs(a: Act | null, extra: { opt?: number; reply?: number } = {}): string {
  if (!a) return '';
  return (
    ` data-act="${a.token}" data-act-qa="${esc(a.qa)}" data-act-line="${a.line}" data-act-hash="${esc(a.hash)}" data-act-k="${esc(a.k)}"` +
    `${a.sev ? ` data-act-sev="${esc(a.sev)}"` : ''}` +
    `${extra.opt !== undefined ? ` data-act-opt="${extra.opt}"` : ''}${extra.reply !== undefined ? ` data-act-reply="${extra.reply}"` : ''}`
  );
}

const tgt = (a: Act | null) => `<button class="tgt" type="button" aria-label="Select for the next run" data-tip="just doubleclick"${actAttrs(a)}>🎯</button>`;

function glyphButton(g: string, tip: string, a: Act | null): string {
  // Keep the source glyph in the action key. Use themeable text for the visible mark.
  const ask = ASK.includes(g);
  const mark = ask ? (g === '⁉️' ? '!?' : '?') : g;
  const cls = ask ? ' qa-mark' : ' sev';
  return `<span class="g-btn${cls}" role="button" data-tip="${esc(tip)}"${actAttrs(a)}>${mark}</span>`;
}

export function qaHtml(r: QaRender) {
  /** One run of text; a `\` that ends it is a line break at a line that ends anyway — dropped. */
  const inline = (s: string) => badges(r.inline(s.replace(/\s*\n\s*/g, ' ').replace(/[ \t]*\\$/, '')));
  /** The whole reply as one run of text — a folded item shows its first lines. */
  const firstLine = (rep: Reply) => `${rep.who ? whoChip(rep.who) : ''}${inline(rep.body.replace(/^\s*[-*+]\s+/gm, '• '))}`;

  /**
   * `issue`: the tooltips name the issue rather than the question; both take ✓ Accept / ✗ Dismiss. Each turn says
   * who wrote it: `by-ai` (👾, or an unsigned 💡) sits on the left, `by-person` (any other author, unsigned too) on
   * the right; an agent's record (`→ <sha>`) is neither.
   */
  function replyHtml(rep: Reply, quiet: boolean, issue: boolean, a: Act | null): string {
    const line = ` data-line="${rep.start + 1}"`;
    const at = actAttrs(a, { reply: rep.start + 1 });
    const who = rep.who ? whoChip(rep.who) : '';
    const by = /^👾/u.test(rep.who ?? '') || (rep.suggest && !rep.who) ? ' by-ai' : ' by-person';
    if (rep.suggest && rep.verdict) {
      return `<div class="reply proposal decided ${rep.verdict === '✅' ? 'taken' : 'declined'}${by}"${line}>${rep.verdict} 💡 ${who}<span class="txt">${inline(rep.body)}</span></div>`;
    }
    if (rep.suggest && quiet) return `<div class="reply proposal decided${by}"${line}>💡 ${who}<span class="txt">${inline(rep.body)}</span></div>`;
    if (rep.suggest) {
      const acts =
        `<span class="s-act"><button class="accept" type="button" aria-label="Accept" data-tip="Accept — ${issue ? 'the agent does it' : 'it is the answer'} · Ctrl+Enter"${at}>✓ <kbd class="kb">Ctrl ↵</kbd></button>` +
        `<button class="reject" type="button" data-tip="Closes the item — the ${issue ? 'issue' : 'question'} becomes 🚫"${at}>✗ Dismiss</button>` +
        `<button class="s-reply" type="button" data-tip="A form — a reply, or Accept / Dismiss with a note"${at}>💬 Reply</button></span>`;
      return `<div class="reply proposal${by}"${line}>💡 ${who}<span class="txt">${inline(rep.body)}</span>${acts}</div>`;
    }
    // A filed ticket (`🎫ID → 👥team`, or `🎫[ID](url) → …` when the tracker gave a URL): who has it and its ID.
    // The ID links to the ticket only for an http(s) URL, through the inline renderer; any other URL leaves it text (BT-D18).
    const filed = isRecord(rep) ? /^🎫(?:\[([^\]\s]+)\]\((\S+)\)|(\S+))\s*→\s*(.+)$/u.exec(rep.body.trim()) : null;
    if (filed) {
      const [, id, url, bare, to] = filed;
      const href = url === undefined ? null : URL.parse(url);
      // One link with exactly that URL: the parsed href has < > and spaces encoded, so it fits a <…> destination;
      // the ID stays text, every ASCII punctuation mark backslash-escaped for Markdown.
      const tid =
        href && /^https?:$/.test(href.protocol)
          ? inline(`[${id!.replace(/[!-/:-@[-`{-~]/g, '\\$&')}](<${href.href}>)`)
          : esc((id ?? bare)!);
      return `<div class="reply record ticketed"${line}>🎫 Ticketed to ${badges(esc(to!))} · <span class="tid">${tid}</span></div>`;
    }
    const cls = `reply${rep.partial ? ' partial' : ''}${isRecord(rep) ? ' record' : by}`;
    const lead = `${rep.partial && !/^elaborate\b/i.test(rep.body) ? '⚠️ ' : ''}${who}`;
    // a plain reply opens its own form when clicked, and ends with ✎ Edit reply; a record does neither
    const open = `${line}${isRecord(rep) ? '' : at}`;
    const pen = isRecord(rep) || !a ? '' : `<button class="e-btn" type="button" aria-label="Edit reply" data-tip="Edit reply"${at}>✎</button>`;
    // a long reply: the author opens its first paragraph rather than standing on a line of its own
    if (blocky(rep.body)) return `<div class="${cls}"${open}>${badges(r.block(rep.body)).replace(/^<p([^>]*)>/, `<p$1>${lead}`)}${pen}</div>`;
    return `<div class="${cls}"${open}>${lead}<span class="txt">${inline(rep.body)}</span>${pen}</div>`;
  }

  /** `quiet`: a closed item — no 💡 buttons; an older 💡, superseded by a newer one, is always quiet. */
  function threadHtml(rs: Reply[], cls: string, a: Act | null, quiet = false, issue = false): string {
    if (!rs.length) return '';
    const newest = rs.filter((x) => x.suggest).at(-1);
    return `<div class="${cls}">${rs.map((x) => replyHtml(x, quiet || (x.suggest && x !== newest), issue, a)).join('')}</div>`;
  }

  function optionHtml(o: QaNode, name: string, a: Act | null): string {
    const at = actAttrs(a, { opt: o.start + 1 });
    const input = `<input type="${o.option === 'radio' ? 'radio' : 'checkbox'}" name="${name}"${o.picked ? ' checked' : ''} disabled${at}>`;
    return (
      `<div class="c-wrap" data-line="${o.start + 1}"><div class="c-row"><label class="opt${o.picked ? ' picked' : ''}">${input} <span>${labels(inline(o.head))}</span></label>` +
      `<button class="c-btn" type="button" data-tip="Comment on this option"${at}>💬</button></div>` +
      `${threadHtml(o.replies, 'thread opt-thread', a)}</div>`
    );
  }

  /** The first line is the title — an id first (`B44`) is the item's anchor, a link to itself; the lines after it the body. */
  function titleOf(head: string): { title: string; body: string; id: string | null } {
    const [line = '', ...rest] = head.split('\n');
    const id = ITEM_ID.exec(line)?.[1] ?? null;
    const title = id ? `<a class="iid" href="#${id}">${id}</a>${inline(line.slice(id.length))}` : inline(line);
    return { title, body: rest.join('\n').trim(), id };
  }

  /** A `🚫` under a decision (📌 or ✅): a rejected alternative — a muted line, not an item of its own. */
  function rejectedHtml(n: QaItem): string {
    return `<li class="rejected" data-line="${n.start + 1}"><span class="g">🚫</span><span class="t">${inline(n.head)}</span>${threadHtml(n.replies, 'thread', null, true)}</li>`;
  }

  /** The claim: its title, the body on a line of its own; Evidence / Impact on lines of their own. */
  function text(node: QaNode, more: string[]): { html: string; id: string | null } {
    const [claim = '', ...meta] = node.head.split(/\n(?=\s*(?:Evidence|Impact):)/);
    const { title, body, id } = titleOf(claim);
    const claimHtml = `${title}${body ? `<span class="i-body">${inline(body)}</span>` : ''}`;
    const metaHtml = meta.map((m) => `<span class="meta">${inline(m.trim())}</span>`).join('');
    const cases = node.children.filter((c) => c.kind === 'case');
    const casesHtml = cases.length ? `<ul class="cases">${cases.map((c) => `<li data-line="${c.start + 1}">${inline(c.head)}</li>`).join('')}</ul>` : '';
    const context = node.context.map((c) => `<blockquote class="context">${r.block(c)}</blockquote>`).join('');
    return { html: `${more.length ? `${more.join(' ')} ` : ''}${claimHtml}${metaHtml}${casesHtml}${context}`, id };
  }

  /** A 📌 decision: a card — the title, the body under it, its rejected alternatives. */
  function decisionHtml(item: QaItem, attrs: string, nested: QaItem[], opts: string, a: Act | null, token: string | null): string {
    const { title: titleHtml, body } = titleOf(item.head);
    const bodyHtml = body ? `<div class="d-body">${blocky(body) ? badges(r.block(body)) : inline(body)}</div>` : '';
    const cases = item.children.filter((c) => c.kind === 'case');
    const casesHtml = cases.length ? `<ul class="cases">${cases.map((c) => `<li data-line="${c.start + 1}">${inline(c.head)}</li>`).join('')}</ul>` : '';
    const context = item.context.map((c) => `<blockquote class="context">${r.block(c)}</blockquote>`).join('');
    const kids = nested.map((n) => (n.glyphs[0] === '🚫' ? rejectedHtml(n) : itemHtml(n, token)));
    return (
      `<li class="item decision"${attrs}><div class="head c-row"${actAttrs(a)}><span class="g">${glyphButton(DECISION, 'Reply', a)}</span>` +
      `<span class="h-t"${actAttrs(a)}><span class="d-title"${actAttrs(a)}>${titleHtml}</span>${bodyHtml}${casesHtml}${context}</span>${tgt(a)}</div>` +
      `${opts}${threadHtml(item.replies, 'thread q-thread', a)}${kids.length ? `<ul class="items alts">${kids.join('')}</ul>` : ''}</li>`
    );
  }

  let uid = 0;

  /**
   * One item, as a list item of its own list: `<li class="item …">`. With a `token` its controls
   * carry what they act on (`Act`); without one — a fragment rendered inside a reply, whose lines
   * are not the file's — nothing is marked.
   */
  function itemHtml(item: QaItem, token: string | null = null): string {
    const st = stateOf(item);
    const [status = '', ...more] = item.glyphs;
    const ask = ASK.includes(status);
    // Keep the original severity in the action key. On a closed item it is history.
    const labelsForHead = st.closed && st.severity
      ? more.map((g) => g === st.severity ? `<span class="past-severity">${g}</span>` : g)
      : more;
    const { html, id } = text(item, labelsForHead);
    const options = item.children.filter((c) => c.option);
    const a: Act | null = token ? { token, qa: item.kind, line: item.start + 1, hash: item.hash, k: st.key, ...(st.severity ? { sev: st.severity } : {}) } : null;
    const radio = options.some((o) => o.option === 'radio');
    const name = `qa-o${++uid}`;
    const opts = options.length
      ? `<div class="opts${st.closed || st.decision || (radio && options.some((o) => o.picked)) ? ' done' : ''}${radio ? ' radio' : ''}">${options.map((o) => optionHtml(o, name, a)).join('')}</div>`
      : '';
    const nested = item.children.filter((c) => c.kind === 'item') as QaItem[];
    const nestedHtml = nested.length ? `<ul class="items">${nested.map((n) => itemHtml(n, token)).join('')}</ul>` : '';
    // a ✅ is a decision too: its 🚫 children are rejected alternatives
    const alts = status === '✅' ? nested.filter((n) => n.glyphs[0] === '🚫') : [];
    const kept = nested.filter((n) => !alts.includes(n));
    const settledKids =
      (alts.length ? `<ul class="items alts">${alts.map(rejectedHtml).join('')}</ul>` : '') +
      (kept.length ? `<ul class="items">${kept.map((n) => itemHtml(n, token)).join('')}</ul>` : '');
    const tip = ask ? 'Answer' : 'Reply, or set its stage';
    const attrs =
      ` data-qa="${item.kind}" data-line="${item.start + 1}" data-hash="${item.hash}" data-k="${esc(st.key)}"` +
      `${st.severity ? ` data-sev="${st.severity}"` : ''}${id ? ` id="${id}"` : ''}`;

    if (st.decision) return decisionHtml(item, attrs, nested, opts, a, token);
    if (st.closed) {
      const last = lastTurn(item.replies) ?? item.replies.at(-1);
      // folded: the answer line is the pick when there are options, else the last reply
      const pick = options
        .filter((o) => o.picked)
        .map((o) => `${o.option === 'radio' ? '◉' : '☑'} ${labels(inline(o.head))}`)
        .join(' · ');
      const answer = options.length ? (pick ? `<span class="t-a"${actAttrs(a)}>${pick}</span>` : '') : last ? `<span class="t-a"${actAttrs(a)}>💬 ${firstLine(last)}</span>` : '';
      // an answered question: the green ? is its status (marked for a double-click only); Change answer opens the form, the pick kept
      const mark = st.answered
        ? `<span class="g g-answered" title="Answered"${actAttrs(a)}>${status === '⁉️' ? '!?' : '?'}</span>`
        : `<span class="g">${glyphButton(st.ignored ? '🚫' : status, tip, a)}</span>`;
      const change = st.answered ? `<button class="ch-ans" type="button" data-tip="Open the form — the pick stays"${actAttrs(a)}>Change answer</button>` : '';
      return (
        `<li class="item settled${status === '🔵' ? ' qa-info' : ''}"${attrs}><details class="settled"><summary${actAttrs(a)}>${mark}` +
        `<span class="t"${actAttrs(a)}><span class="t-q"${actAttrs(a)}>${html}</span>${answer}</span>${change}${tgt(a)}</summary>` +
        `${opts}${threadHtml(item.replies, 'thread', a, CLOSED.includes(status) || status === '🔵')}${settledKids}</details></li>`
      );
    }
    const cls = [
      'item',
      st.waitMe ? 'wait-me' : '',
      st.finding ? 'finding' : '',
      st.severity === '🔴' ? 'sev-h' : '',
    ]
      .filter(Boolean)
      .join(' ');
    // checkboxes (any of): ticking does not settle the question — ✓ done does
    const doneBtn = options.some((o) => o.option === 'check')
      ? `<button class="c-done" type="button" aria-label="Confirm picks" data-tip="Confirm picks — answers the question with the ticked options · Ctrl+Enter"${actAttrs(a)}>✓ <kbd class="kb">Ctrl ↵</kbd></button>`
      : '';
    const chip = status === '🎫' ? '<span class="tag">ticket pending</span>' : status === '⏳' || st.triaged ? '<span class="tag">waiting on agent</span>' : doneBtn;
    // an open question or finding opens its form when its body is clicked (`opens`), and ends with a visible 💬 Reply;
    // the row and its text carry the item's own marking, so a double-click on them selects it
    const waits = st.waitMe || st.finding;
    const open = waits ? actAttrs(a) : '';
    const row = waits ? ' opens' : '';
    const reply = waits
      ? `<button class="r-btn" type="button" data-tip="Reply"${actAttrs(a)}>💬 Reply</button>`
      : options.length
        ? `<button class="c-btn" type="button" data-tip="Comment on the question"${actAttrs(a)}>💬</button>`
        : '';
    return (
      `<li class="${cls}"${attrs}${open}><div class="head c-row${row}"${actAttrs(a)}><span class="g">${glyphButton(status || '🎯', tip, a)}</span><span class="h-t${row}"${actAttrs(a)}>${html}</span>${chip}` +
      `${reply}${tgt(a)}</div>` +
      `${opts}${threadHtml(item.replies, 'thread q-thread', a, false, isIssue(item))}${nestedHtml}</li>`
    );
  }

  /** A standalone thread — `> 💬 …` with no question over it: shown as replies, nothing to answer. */
  function looseThread(replies: Reply[], line: number): string {
    return `<div class="thread loose" data-line="${line}">${replies.map((x) => replyHtml(x, true, false, null)).join('')}</div>`;
  }

  return { itemHtml, looseThread };
}
