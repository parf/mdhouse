import { useEffect, useRef, useState } from 'preact/hooks';
import { EditLink, OpenedNotice, isEditKey } from './ExternalEdit';
import { loadSign } from './sign';

type AddAs = { kind: string; glyph: string; label: string; title: string; more?: true };
/**
 * What a block can be added as, with the glyph its button shows — in the order shown; `more`: under ⋯ More. A ❓ and
 * a ⁉️ show as amber `?` and `!?`; the Markdown keeps the emoji.
 */
export const ADD_AS: readonly AddAs[] = [
  { kind: 'text', glyph: '¶', label: 'Text', title: 'A plain paragraph — any Markdown' },
  { kind: 'question', glyph: '?', label: 'Question', title: 'An open question: > ❓ …' },
  { kind: 'tip', glyph: '💡', label: 'Tip', title: 'A tip: > [!TIP]' },
  { kind: 'quote', glyph: '❝', label: 'Quote', title: 'A quote: > … — signed with your name when Settings → Sign my replies is on' },
  { kind: 'issue-high', glyph: '🔴', label: 'High issue', title: 'A 🔴 issue: - 🔴 …' },
  { kind: 'issue-medium', glyph: '🟠', label: 'Medium issue', title: 'A 🟠 issue: - 🟠 …' },
  { kind: 'issue-low', glyph: '⚪', label: 'Low issue', title: 'A ⚪ issue: - ⚪ …' },
  { kind: 'disagreement', glyph: '!?', label: 'Disagreement', title: 'Two sources that disagree: > ⁉️ …', more: true },
  { kind: 'answer', glyph: '💬', label: 'Answer', title: 'An answer: > 💬 …', more: true },
];
const MARKS = new Set(['?', '!?']);

const LS_ADD_AS = 'mdhouse.addAs';

/** The kind last added as, kept in this browser; a quote until there is one. */
function lastKind(): string {
  try {
    const k = localStorage.getItem(LS_ADD_AS);
    if (k === 'my-quote') return 'quote';
    if (k && ADD_AS.some((a) => a.kind === k)) return k;
  } catch {
    /* storage off: the default */
  }
  return 'quote';
}

interface Props {
  /** The draft to start from — a form reopened with what was typed before. */
  initial?: string;
  onText: (text: string) => void;
  /** Add the text as this kind of block. */
  onAdd: (kind: string) => void;
  onCancel: () => void;
  saving: boolean;
  note: string | null;
  /** `edit:/path:line` at the heading, or null when the edit link is off. */
  editHref: string | null;
}

/**
 * A block being added under a heading: a textarea that grows with the text, and rounded tabs on its bottom edge — one
 * per kind, ⋯ More (a second row: !? Disagreement · 💬 Answer · ↗ Open in editor) and Esc at the right. The kind
 * Ctrl/⌘+Enter adds as — the last used, kept in this browser, a quote until there is one — shows its glyph and
 * `Ctrl ↵`. A quote is signed by Settings → Sign my replies. Esc cancels; Alt+E opens the file at the heading instead.
 * The editor keeps its own text — see QaEditor.
 */
export function AddEditor({ initial = '', onText, onAdd, onCancel, saving, note, editHref }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(initial);
  const [last, setLast] = useState(lastKind);
  // Signing is a Settings choice, read when the form opens.
  const [sign] = useState(loadSign);
  const [more, setMore] = useState(false);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [text]);

  const empty = !text.trim();
  const add = (kind: string) => {
    if (empty || saving) return;
    setLast(kind);
    try {
      localStorage.setItem(LS_ADD_AS, kind);
    } catch {
      /* storage off: remembered for this form only */
    }
    onAdd(kind === 'quote' && sign ? 'my-quote' : kind);
  };
  const glyph = (a: AddAs) => (MARKS.has(a.glyph) ? <span class="qa-mark">{a.glyph}</span> : a.glyph);
  /** A kind's tab: the one Ctrl+Enter adds as is its glyph and `Ctrl ↵`, as every form's send; the issues are their glyph; the others keep their word. */
  const kindButton = (a: AddAs) => (
    <button
      key={a.kind}
      type="button"
      class={`add-kind${a.kind === last ? ' add-last default' : ''}`}
      data-kind={a.kind}
      disabled={empty || saving}
      onClick={() => add(a.kind)}
      aria-label={`Add as ${a.label.toLowerCase()}`}
      title={a.kind === last ? `Add as ${a.label.toLowerCase()} — Ctrl+Enter · ${a.title}` : a.title}
    >
      <span aria-hidden="true">{glyph(a)}</span>
      {a.kind === last ? (
        <>
          {' '}
          <kbd class="kb">Ctrl ↵</kbd>
        </>
      ) : a.kind.startsWith('issue-') ? null : (
        ` ${a.label}`
      )}
    </button>
  );

  if (opened) return <OpenedNotice onBack={() => setOpened(false)} onClose={onCancel} href={editHref} />;
  return (
    <div class="add-editor" role="group" aria-label="Add a block">
      <textarea
        ref={area}
        value={text}
        rows={3}
        placeholder="Write it in Markdown, then pick what to add it as — Ctrl+Enter adds it as the last one used"
        onInput={(e) => {
          const value = (e.target as HTMLTextAreaElement).value;
          setText(value);
          onText(value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onCancel();
          } else if (editHref && isEditKey(e)) {
            e.preventDefault();
            location.href = editHref;
            setOpened(true);
          } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            add(last);
          }
        }}
      />
      <div class="bar qa-tabs add-buttons">
        {ADD_AS.filter((a) => !a.more).map(kindButton)}
        <button type="button" class="more-toggle" aria-label="More" aria-expanded={more} title="⁉️ disagreement · 💬 answer · Open in editor" onClick={() => setMore((v) => !v)}>
          ⋯ <span class="lbl">More</span>
        </button>
        <button type="button" class="cancel" disabled={saving} onClick={onCancel} aria-label="Cancel" title="Cancel — Esc">
          <kbd class="kb">Esc</kbd>
        </button>
      </div>
      <div class="bar more-row" hidden={!more}>
        {ADD_AS.filter((a) => a.more).map((a) => (
          <button key={a.kind} type="button" class="add-kind" data-kind={a.kind} disabled={empty || saving} onClick={() => add(a.kind)} title={a.title}>
            {glyph(a)} {a.label}
          </button>
        ))}
        {editHref && <EditLink href={editHref} onOpen={() => setOpened(true)} labeled />}
      </div>
      {note && <p class="answer-note">{note}</p>}
    </div>
  );
}
