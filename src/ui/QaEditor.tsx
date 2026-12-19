import { useEffect, useRef, useState } from 'preact/hooks';
import { EditLink, OpenedNotice, isEditKey } from './ExternalEdit';
import { IconAlert } from './icons';
import { VoiceInputControls, useVoiceInput } from './VoiceInput';
import { loadSign } from './sign';

/** What is being written: a question's answer, an issue's reply, a comment on an option, a verdict on a 💡, an edit, a reply under a task. */
export type QaKind = 'question' | 'finding' | 'option' | 'proposal' | 'comment' | 'edit' | 'task';

/** An action button: what it does, its label, its tooltip. */
type Action = [string, string, string?];

/**
 * The actions each form offers besides 💬 Reply (save) and Cancel, in order; ⋯ More holds the rest
 * (`MORE`). A stage saves the note and moves the item to that stage; `yes` / `no` decide a 💡. On an option,
 * 💬 Reply saves the comment and selects the option. Every action takes the note when one is typed; none needs it, but 🎫 needs
 * who takes it.
 */
const ACTIONS: Record<QaKind, Action[]> = {
  question: [
    ['🚫', '✕ Dismiss', 'Closes the item 🚫 — the note says why'],
    ['elaborate', '🔍 Elaborate', "Ask for details: a reply 'elaborate — …'; the item stays open"],
    ['🎫', '🎫 Ticket', 'File a ticket — name who takes it: 👤name or 👥team'],
    ['⏸️', '⏸️ Defer', 'Deferred — later'],
  ],
  finding: [
    ['🚫', '✕ Dismiss', 'Closes the item 🚫 — the note says why'],
    ['elaborate', '🔍 Elaborate', "Ask for details: a reply 'elaborate — …'; the item stays open"],
    ['🎫', '🎫 Ticket', 'File a ticket — name who takes it: 👤name or 👥team'],
    ['⏸️', '⏸️ Defer', 'Deferred — later'],
  ],
  option: [
    ['elaborate', '🔍 Elaborate', "Ask for details: a reply 'elaborate — …'; the item stays open"],
  ],
  proposal: [
    ['yes', '✓ Accept', 'It is the answer: 💡 becomes ✅ 💡'],
    ['no', '✕ Dismiss', 'Closes the item — the question becomes 🚫'],
    ['elaborate', '🔍 Elaborate', "Ask for details: a reply 'elaborate — …'; the item stays open"],
  ],
  comment: [['elaborate', '🔍 Elaborate', "Ask for details: a reply 'elaborate — …'; the item stays open"]],
  edit: [],
  task: [],
};
/** An issue's 💡: accepted — the agent does it — or dismissed, which closes the issue. */
const ISSUE_PROPOSAL: Action[] = [
  ['yes', '✓ Accept', 'Accept the solution — the agent does it'],
  ['no', '✕ Dismiss', 'Closes the item — the issue becomes 🚫'],
  ['elaborate', '🔍 Elaborate', "Ask for details: a reply 'elaborate — …'; the item stays open"],
];
/** Behind ⋯ More: rare stages. Every button stays in the page, so Alt+number presses it either way. */
const MORE = new Set(['🎫', '⏸️']);
/**
 * One number per action, the same in every form and shown beside its label — Alt+number presses it. A form without
 * an action leaves its number unused. ✓ Accept has none: it is the 💡 form's Ctrl+Enter.
 */
const NUM: Record<string, number> = { '🚫': 1, no: 1, elaborate: 2, '🎫': 3, '⏸️': 4 };
/**
 * Keys with no button of their own: in a question's or an issue's form Alt+9 selects it for the next run (the item's
 * own 🎯 is the button). Nothing sets ⏳.
 */
const KEYS: Partial<Record<QaKind, Record<string, string>>> = {
  question: { '9': '🎯' },
  finding: { '9': '🎯' },
};

interface Props {
  kind: QaKind;
  /** A 💡 on an issue: the tooltips speak of the issue rather than the question. */
  issue?: boolean;
  /**
   * The item has an open 💡: an empty 💬 Reply takes it as it is (`'answer'`).
   * Otherwise Reply needs text, and `needs` says what in its tooltip.
   */
  answers?: boolean;
  needs?: string;
  /** The draft to start from; from then on the editor keeps the text itself. */
  initial: string;
  /** Every change, so the draft outlives this editor (the page re-renders after a reload). */
  onText: (text: string) => void;
  /** Save, with the action pressed (null: a plain 💬; 'answer': an empty Reply on an open 💡); `next` then opens the next open question. */
  onAct: (action: string | null, sign: boolean, next: boolean) => void;
  onCancel: () => void;
  saving: boolean;
  /** Why the last save did not go through, or anything else worth saying. */
  note: string | null;
  /** `edit:/path:line` at the item, or null when the edit link is off. */
  editHref: string | null;
}

/**
 * The form under a Q&A item: a field that grows with the text, the mic inside it at the bottom right, then one row
 * at its left edge — 💬 Reply (the default), the actions that fit (✓ Accept first on a 💡), ⋯ More, which opens a
 * second row (the rare ones and Open in editor), and Esc. Signing is a Settings choice. Ctrl/⌘+Enter presses the default, with Shift it also opens the next open question; Alt+1…9
 * press an action, buttons or not (`KEYS`); Alt+E opens the file at the item instead; Esc cancels.
 * Cancel and Esc with a draft that would be lost ask first, in the form.
 */
export function QaEditor({ kind, issue, answers, needs, initial, onText, onAct, onCancel, saving, note, editHref }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(initial);
  // Signing is a Settings choice, read when the form opens.
  const [sign] = useState(loadSign);
  const [need, setNeed] = useState(false);
  const [opened, setOpened] = useState(false);
  const [more, setMore] = useState(false);
  const [asking, setAsking] = useState(false);
  // The text the form opened with: the page re-renders the editor with the current draft as `initial`.
  const start = useRef(initial);
  const keep = useRef<HTMLButtonElement>(null);
  const voice = useVoiceInput(
    text,
    (value) => {
      setText(value);
      onText(value);
    },
    area,
  );

  useEffect(() => {
    const el = area.current;
    el?.focus();
    if (el) el.selectionStart = el.selectionEnd = el.value.length;
  }, []);
  // A save that came back refused (stale, read-only, an error) leaves the form open with its note: the page around it
  // was re-rendered meanwhile, so focus may be on nothing — give it back to the field, never take it from elsewhere.
  useEffect(() => {
    if (saving || note === null) return;
    const active = document.activeElement;
    if (!active || active === document.body) area.current?.focus();
  }, [saving, note]);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [text]);

  const actions = kind === 'proposal' && issue ? ISSUE_PROPOSAL : ACTIONS[kind];
  const shown = actions.filter(([a]) => !MORE.has(a));
  const extra = actions.filter(([a]) => MORE.has(a));
  const act = (action: string | null, next = false) => {
    if (saving) return;
    // 🎫 asks the agent to file a ticket: it needs at least who takes it
    if (action === '🎫' && !/(👤|👥)[^\s👤👥]+/u.test(text)) {
      setNeed(true);
      if (!text) {
        setText('👤');
        onText('👤');
      }
      area.current?.focus();
      return;
    }
    if (action === null && !text.trim()) {
      if (answers) onAct('answer', sign, next);
      return;
    }
    onAct(action, sign, next);
  };
  /** A form that does not answer says what it does above its field; a question's or a 💡's form stands under it. */
  const title = kind === 'edit' ? '✎ Edit reply' : kind === 'comment' ? '💬 Comment' : kind === 'option' ? '💬 Comment and select' : kind === 'task' ? '💬 Reply' : null;
  /** The send button's words — it shows only 💬 and its key; they are its name and tooltip. */
  const send = kind === 'edit' ? 'Save changes' : kind === 'comment' ? 'Comment' : 'Reply';
  /** The default: Ctrl+Enter, the filled button. A 💡's form has no plain reply — its default is ✓ Accept. */
  const save = kind === 'proposal' ? 'yes' : null;
  /** Cancel: a draft that would be lost — typed, or changed from the reply being edited — asks first. */
  const cancel = () => {
    if (text.trim() && (kind !== 'edit' || text !== start.current)) setAsking(true);
    else onCancel();
  };
  const resume = () => {
    setAsking(false);
    area.current?.focus();
  };
  useEffect(() => {
    if (asking) keep.current?.focus();
  }, [asking]);

  const button = ([a, label, tip]: Action) => (
    <button
      type="button"
      key={a}
      class={`${a === save ? 'default' : ''}${a === '🚫' || a === 'no' ? ' dismiss' : ''}`.trim() || undefined}
      disabled={saving}
      data-n={NUM[a]}
      data-tip={`${tip ? `${tip} — ` : ''}${a === save ? 'Ctrl+Enter' : `Alt+${NUM[a]}`}`}
      onClick={() => act(a)}
    >
      {label}
      {NUM[a] && <span class="n">{NUM[a]}</span>}
    </button>
  );

  if (opened) return <OpenedNotice onBack={() => setOpened(false)} onClose={onCancel} href={editHref} />;
  return (
    <div
      class={`qa-edit${need ? ' need' : ''}`}
      role="group"
      aria-label="Reply"
      onKeyDown={(e) => {
        if (e.ctrlKey && e.shiftKey && !e.altKey && e.code === 'Space') {
          e.preventDefault();
          e.stopPropagation();
          if (!saving) voice.toggle();
        } else if (asking) {
          if (e.key === 'Escape') {
            e.preventDefault();
            resume();
          }
        } else if (voice.listening) {
          if (e.key === 'Escape') {
            e.preventDefault();
            voice.cancel();
          }
        } else if (e.target === area.current) {
          if (e.key === 'Escape') {
            e.preventDefault();
            cancel();
          } else if (editHref && isEditKey(e)) {
            e.preventDefault();
            location.href = editHref;
            setOpened(true);
          } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            act(save, e.shiftKey);
          } else {
            // Alt+1…9: the action with that number, if this form has it (the key's code, so any layout works)
            const n = e.altKey && !e.ctrlKey && !e.metaKey && /^Digit([1-9])$/.exec(e.code);
            if (n) {
              e.preventDefault();
              const keyed = KEYS[kind]?.[n[1]!];
              if (keyed !== undefined) act(keyed);
              else (e.currentTarget as HTMLElement).querySelector<HTMLButtonElement>(`[data-n="${n[1]}"]`)?.click();
            }
          }
        }
      }}
    >
      {title && <div class="qa-edit-title">{title}</div>}
      {/* The mic sits inside the field at its bottom right; the actions hang from the field's bottom edge as tabs —
          at the left 💬, the actions, ⋯ More; Esc alone at the right. */}
      <div class={`voice-entry${voice.listening ? ' listening' : ''}`}>
        <textarea
          ref={area}
          value={text}
          rows={2}
          placeholder={
            need
              ? '🎫 needs who takes it: 👤name or 👥team (and what, if not obvious)'
              : kind === 'proposal'
                ? 'A note — optional; it goes with the button you press'
                : 'Reply — Markdown; a line starting with - is a bullet'
          }
          onInput={(e) => {
            const value = (e.target as HTMLTextAreaElement).value;
            setText(value);
            onText(value);
          }}
        />
        <VoiceInputControls voice={voice} disabled={saving} />
      </div>
      <div class="bar qa-tabs" hidden={voice.listening || asking}>
        {kind !== 'proposal' && (
          <button
            type="button"
            class="save default"
            aria-label={send}
            disabled={saving || (!text.trim() && !answers)}
            onClick={() => act(null)}
            data-tip={
              !text.trim() && !answers
                ? `${send} — ${needs ?? 'write it first'}`
                : `${send}${!text.trim() && answers ? ' — takes the 💡 as it is' : kind === 'option' ? ' — comment and select' : ''} · Ctrl+Enter · ${send} and next · Ctrl+Shift+Enter`
            }
          >
            {saving ? '…' : (
              <>
                💬 <kbd class="kb">Ctrl ↵</kbd>
              </>
            )}
          </button>
        )}
        {shown.map(button)}
        {(extra.length > 0 || editHref) && (
          <button type="button" class="more-toggle" aria-label="More" aria-expanded={more} onClick={() => setMore((v) => !v)}>
            ⋯ <span class="lbl">More</span>
          </button>
        )}
        <button type="button" class="cancel" aria-label="Cancel" data-tip="Cancel — Esc; a draft asks first" disabled={saving} onClick={cancel}>
          <kbd class="kb">Esc</kbd>
        </button>
      </div>
      {/* ⋯ More opens a second row in place; its buttons stay in the page while closed, so Alt+number presses them. */}
      <div class="bar more-row" hidden={!more || voice.listening || asking}>
        {extra.map(button)}
        {editHref && <EditLink href={editHref} onOpen={() => setOpened(true)} labeled />}
      </div>
      {note && <p class="answer-note">{note}</p>}
      {voice.error && (
        <p class="form-error" role="alert">
          <IconAlert size={15} /> {voice.error}
        </p>
      )}
      {asking && (
        <div class="discard" role="alertdialog" aria-label="Discard draft?">
          <strong>Discard draft?</strong>
          <span class="discard-text">{text}</span>
          <span class="discard-acts">
            <button type="button" class="keep" ref={keep} onClick={resume}>
              Keep
            </button>
            <button type="button" class="drop" onClick={onCancel}>
              Discard
            </button>
          </span>
        </div>
      )}
    </div>
  );
}
