import { useEffect, useRef, useState } from 'preact/hooks';
import { EditLink, OpenedNotice, isEditKey } from './ExternalEdit';
import { VoiceInputControls, useVoiceInput } from './VoiceInput';

/** What is being written: a question's answer, an issue's reply, a comment on an option, a verdict on a 💡, an edit. */
export type QaKind = 'question' | 'finding' | 'option' | 'proposal' | 'comment' | 'edit';

/** An action button: what it does, its label, its tooltip. */
type Action = [string, string, string?];

/**
 * The actions each form offers besides 💬 Reply (save) and Cancel. A stage saves the reply and moves the
 * item to that stage; `partial` saves it as 💬 ⚠️ (Partial); `pick` saves and picks the option.
 */
const ACTIONS: Record<QaKind, Action[]> = {
  question: [
    ['✅', '✅ Done', 'Close it, nothing to carry over'],
    ['🚫', '🚫 Dismiss', 'Closes the item 🚫 — say why'],
    ['⏸️', '⏸️ Defer', 'Deferred — later'],
    ['⏳', '⏳ To agent', 'Waiting on the agent'],
    ['partial', '⚠️ Partial', 'A partial answer: it stays open'],
    ['🎫', '🎫 Ticket', 'File a ticket — name who takes it: 👤name or 👥team'],
    ['🎯', '🎯 Target', 'Select it for the next run — the agent then acts on the 🎯 ones only'],
  ],
  finding: [
    ['✅', '✅ Done', 'Fixed / done'],
    ['🚫', '🚫 Dismiss', 'Closes the item 🚫 — say why'],
    ['⏸️', '⏸️ Defer', 'Deferred — later'],
    ['⏳', '⏳ To agent', 'Waiting on the agent'],
    ['⚠️', '⚠️ Partial', 'Partly done — follow-up needed'],
    ['🎫', '🎫 Ticket', 'File a ticket — name who takes it: 👤name or 👥team'],
    ['🎯', '🎯 Target', 'Select it for the next run — the agent then acts on the 🎯 ones only'],
  ],
  option: [['pick', 'Save comment and select', 'Save the comment and select this option']],
  proposal: [
    ['yes', '✓ Accept', 'It is the answer: 💡 becomes ✅ 💡'],
    ['no', '✗ Dismiss', 'Closes the item: the question becomes 🚫'],
  ],
  comment: [],
  edit: [],
};
/** An issue's 💡: accepted — the agent does it — or dismissed, which closes the issue. */
const ISSUE_PROPOSAL: Action[] = [
  ['yes', '✓ Accept', 'Accept the solution — the agent does it'],
  ['no', '✗ Dismiss', 'Closes the item: the issue becomes 🚫'],
];
const ELABORATE: Action = ['elaborate', '🔍 Explain', "Ask for details: a reply 'elaborate — …'; the item stays open"];
/** On touch the form shows 💬 and these; the rest sit behind More ▾ (a CSS matter: every button stays in the page for Alt+number). */
const PRIMARY = new Set(['✅', 'yes', '🚫', 'no', 'pick']);
/** One number per action, the same in every form — Alt+number presses it. */
const NUM: Record<string, number> = { '✅': 1, yes: 1, '🚫': 2, no: 2, '⏸️': 3, '⏳': 4, partial: 5, '⚠️': 5, '🎫': 6, elaborate: 7, pick: 8, '🎯': 9 };

/** "Sign as me": remembered per browser. */
const SIGN_KEY = 'mdhouse.qa.sign';
const loadSign = () => {
  try {
    return localStorage.getItem(SIGN_KEY) === '1';
  } catch {
    return false;
  }
};
const saveSign = (on: boolean) => {
  try {
    localStorage.setItem(SIGN_KEY, on ? '1' : '0');
  } catch {
    /* storage unavailable: kept for this page only */
  }
};

interface Props {
  kind: QaKind;
  /** A 💡's form: the button it was opened from — what Ctrl+Enter does. */
  first?: 'yes' | 'no' | 'reply';
  /** A 💡 on an issue: the tooltips speak of the issue rather than the question. */
  issue?: boolean;
  /** The draft to start from; from then on the editor keeps the text itself. */
  initial: string;
  /** Who a signed reply is from. */
  me: string;
  /** Every change, so the draft outlives this editor (the page re-renders after a reload). */
  onText: (text: string) => void;
  /** Save, with the action pressed (null: a plain 💬); `next` then opens the next open question. */
  onAct: (action: string | null, sign: boolean, next: boolean) => void;
  onCancel: () => void;
  saving: boolean;
  /** Why the last save did not go through, or anything else worth saying. */
  note: string | null;
  /** `edit:/path:line` at the item, or null when the edit link is off. */
  editHref: string | null;
}

/**
 * The form under a Q&A item: a textarea that grows with the text, then 💬 Reply (save), the actions
 * that fit, Cancel and `[ ] 👤` (sign as me). Ctrl/⌘+Enter saves, with Shift it also opens the next
 * open question; Alt+1…9 press an action; Alt+E opens the file at the item instead; Esc cancels.
 * Cancel and Esc with a draft that would be lost ask first, in the form.
 */
export function QaEditor({ kind, first, issue, initial, me, onText, onAct, onCancel, saving, note, editHref }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(initial);
  const [sign, setSign] = useState(loadSign);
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
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [text]);

  const actions = (kind === 'edit' ? [] : [...(kind === 'proposal' && issue ? ISSUE_PROPOSAL : ACTIONS[kind]), ELABORATE]).sort((a, b) => NUM[a[0]]! - NUM[b[0]]!);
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
    const plain = action === null || action === 'reply';
    if (plain && !text.trim()) return;
    onAct(plain ? null : action, sign, next);
  };
  const save = first && first !== 'reply' ? first : null;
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

  if (opened) return <OpenedNotice onBack={() => setOpened(false)} onClose={onCancel} />;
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
              bar.current?.querySelector<HTMLButtonElement>(`[data-n="${n[1]}"]`)?.click();
            }
          }
        }
      }}
    >
      <div class={`voice-entry${voice.listening ? ' listening' : ''}`}>
        <textarea
          ref={area}
          value={text}
          rows={2}
          placeholder={
            need
              ? '🎫 needs who takes it: 👤name or 👥team (and what, if not obvious)'
              : first === 'yes'
                ? 'Yes — anything to add? (optional)'
                : first === 'no'
                  ? 'No — why? (optional)'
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
      {note && <p class="answer-note">{note}</p>}
      {voice.error && <p class="answer-note">{voice.error}</p>}
      {asking && (
        <p class="answer-note discard" role="alertdialog" aria-label="Discard draft?">
          Discard draft?{' '}
          <button type="button" onClick={onCancel}>
            Discard
          </button>{' '}
          <button type="button" ref={keep} onClick={resume}>
            Keep
          </button>
        </p>
      )}
      <div class={`bar${more ? ' more-open' : ''}`} ref={bar} hidden={voice.listening || asking}>
        <button
          type="button"
          class={`save${save ? '' : ' default'}`}
          disabled={saving || !text.trim()}
          onClick={() => act(null)}
          data-tip="Save — Ctrl+Enter · Ctrl+Shift+Enter: save and open the next open question"
        >
          {saving ? '…' : '💬 Reply'}
        </button>
        {actions.map(([a, label, tip]) => (
          <button
            type="button"
            key={a}
            class={`${a === save ? 'default' : ''}${PRIMARY.has(a) ? '' : ' xtra'}`.trim()}
            disabled={saving}
            data-n={NUM[a]}
            data-tip={`${tip ? `${tip} — ` : ''}Alt+${NUM[a]}`}
            onClick={() => act(a)}
          >
            <span class="n">{NUM[a]}</span> {label}
          </button>
        ))}
        <button type="button" class="cancel" disabled={saving} onClick={cancel}>
          Cancel <kbd class="kb">Esc</kbd>
        </button>
        {actions.some(([a]) => !PRIMARY.has(a)) && (
          <button type="button" class="more" aria-expanded={more} onClick={() => setMore((v) => !v)}>
            More {more ? '▴' : '▾'}
          </button>
        )}
        {editHref && (
          <span class="xtra">
            <EditLink href={editHref} onOpen={() => setOpened(true)} />
          </span>
        )}
        {kind !== 'edit' && (
          <label class="sign xtra" data-tip={`Sign the reply: it starts with 👤${me}`}>
            <input
              type="checkbox"
              checked={sign}
              onChange={(e) => {
                const on = (e.target as HTMLInputElement).checked;
                setSign(on);
                saveSign(on);
              }}
            />{' '}
            👤
          </label>
        )}
      </div>
    </div>
  );
}
