import { useEffect, useRef, useState } from 'preact/hooks';
import { EditLink, OpenedNotice, isEditKey } from './ExternalEdit';
import { PopMenu } from './PopMenu';

type AddAs = { kind: string; glyph: string; label: string; title: string; more?: true };
/** What a block can be added as, with the glyph its button shows — in the order shown; `more`: behind ⋯. A signed quote is ❝ with 👤 ticked. */
export const ADD_AS: readonly AddAs[] = [
  { kind: 'text', glyph: '¶', label: 'text', title: 'A plain paragraph — any Markdown' },
  { kind: 'question', glyph: '❓', label: 'question', title: 'An open question: > ❓ …' },
  { kind: 'tip', glyph: '💡', label: 'tip', title: 'A tip: > [!TIP]' },
  { kind: 'quote', glyph: '❝', label: 'quote', title: 'A quote: > … — with 👤 ticked, signed with your name: > **name:** …' },
  { kind: 'issue-high', glyph: '🔴', label: 'high issue', title: 'A 🔴 issue: - 🔴 …' },
  { kind: 'issue-medium', glyph: '🟠', label: 'medium issue', title: 'A 🟠 issue: - 🟠 …' },
  { kind: 'issue-low', glyph: '⚪', label: 'low issue', title: 'A ⚪ issue: - ⚪ …' },
  { kind: 'disagreement', glyph: '⁉️', label: 'disagreement', title: 'Two sources that disagree: > ⁉️ …', more: true },
  { kind: 'answer', glyph: '💬', label: 'answer', title: 'An answer: > 💬 …', more: true },
];

const LS_ADD_AS = 'mdhouse.addAs';
const LS_ADD_SIGN = 'mdhouse.addSign';

/** The kind last added as and whether a quote is signed, kept in this browser; a signed quote until there is one. */
function lastKind(): { kind: string; sign: boolean } {
  try {
    const k = localStorage.getItem(LS_ADD_AS);
    const sign = localStorage.getItem(LS_ADD_SIGN);
    if (k === 'my-quote') return { kind: 'quote', sign: true };
    if (k && ADD_AS.some((a) => a.kind === k)) return { kind: k, sign: sign !== '0' };
  } catch {
    /* storage off: the default */
  }
  return { kind: 'quote', sign: true };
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
 * A block being added under a heading: a textarea that grows with the text, and one button per
 * kind of block below it (⁉️ and 💬 behind ⋯); the kind Ctrl+Enter adds as shows its glyph and `Ctrl ↵`. Ctrl/⌘+Enter adds it as the kind last used — kept in this browser, a signed
 * quote until there is one; Esc cancels; Alt+E opens the file at the heading instead. The editor
 * keeps its own text — see QaEditor.
 */
export function AddEditor({ initial = '', onText, onAdd, onCancel, saving, note, editHref }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(initial);
  const [last, setLast] = useState(() => lastKind().kind);
  const [sign, setSign] = useState(() => lastKind().sign);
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
  /** A kind's button: the one Ctrl+Enter adds as is its glyph and `Ctrl ↵`, as every form's send; the issues are their glyph; the others keep their word. */
  const kindButton = (a: AddAs) => (
    <button
      key={a.kind}
      class={`add-kind${a.kind === last ? ' add-last' : ''}`}
      data-kind={a.kind}
      disabled={empty || saving}
      onClick={() => add(a.kind)}
      aria-label={`Add as ${a.label}`}
      title={a.kind === last ? `Add as ${a.label} — Ctrl+Enter · ${a.title}` : a.title}
    >
      <span aria-hidden="true">{a.glyph}</span>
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

  if (opened) return <OpenedNotice onBack={() => setOpened(false)} onClose={onCancel} />;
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
      {editHref && <EditLink href={editHref} onOpen={() => setOpened(true)} />}
      {note && <p class="answer-note">{note}</p>}
      <div class="add-buttons">
        <span class="add-as">Add as:</span>
        {ADD_AS.filter((a) => !a.more).map((a) => (
          <>
            {kindButton(a)}
            {a.kind === 'quote' && (
              <label class="add-sign" title="Sign the quote with your name: > **name:** …">
                <input
                  type="checkbox"
                  checked={sign}
                  onChange={(e) => {
                    const on = (e.target as HTMLInputElement).checked;
                    setSign(on);
                    try {
                      localStorage.setItem(LS_ADD_SIGN, on ? '1' : '0');
                    } catch {
                      /* storage off: this form only */
                    }
                  }}
                />{' '}
                👤
              </label>
            )}
          </>
        ))}
        <PopMenu label="More kinds: disagreement, answer" title="⁉️ disagreement · 💬 answer" btnClass="add-kind add-more">
          {ADD_AS.filter((a) => a.more).map((a) => (
            <button key={a.kind} type="button" disabled={empty || saving} onClick={() => add(a.kind)} title={a.title}>
              {a.glyph} {a.label}
            </button>
          ))}
        </PopMenu>
        <button class="answer-cancel" disabled={saving} onClick={onCancel} aria-label="Cancel" title="Cancel — Esc">
          <kbd class="kb">Esc</kbd>
        </button>
      </div>
    </div>
  );
}
