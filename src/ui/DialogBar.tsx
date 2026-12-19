import type { RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { api, type AbRootInfo } from './api';
import { useAiTurn } from './ai-turn';
import { resolveTargets, type Targets } from './ab-targets';
import { CopyLink } from './CopyLink';
import { IconAlert } from './icons';
import { follow } from './PageHead';
import { settingsUrl } from './SettingsNav';
import { barSteps, hideable, NO_MORE, primaryStep, type DialogRow, type DialogState, type DialogStep } from '../lib/plan-dialog';

/** Each step's button — which ones show is `barSteps`. */
const LABELS: Record<DialogStep, [label: string, tip: string]> = {
  send: ['Send answers', 'The AI reads your answers and adds suggestions and follow-ups'],
  generate: ['Generate plan', 'Ask AI drafts a plan from your answers and adds follow-up questions'],
  more: ['Ask more questions', 'The AI adds the next Grill-Me round: up to 3 questions'],
  finish: ['Finish brainstorm', 'The AI carries your answers into the plan and closes this brainstorm'],
};
/** Send answers once a plan exists: the AI does not rewrite it. */
const SEND_PLANNED = 'The AI reads your new answers and proposes plan changes as 💡 on the plan page';
const storeKey = (p: string) => `mdhouse.dialog.${p}`;
const hideKey = (p: string) => `mdhouse.dialogHide.${p}`;

function loadHide(p: string): boolean {
  try {
    return localStorage.getItem(hideKey(p)) === '1';
  } catch {
    return false;
  }
}

function saveHide(p: string, on: boolean): void {
  try {
    if (on) localStorage.setItem(hideKey(p), '1');
    else localStorage.removeItem(hideKey(p));
  } catch {
    /* unavailable */
  }
}

/** Why the bar cannot send: its kind picks the words and the way on; `unreachable` and `offline` are errors. */
export interface BarBlock {
  kind: 'off' | 'unreachable' | 'none' | 'offline';
  text: string;
}

/**
 * Why the bar cannot send, or null when it can: Ask AI off, the bus off or unreachable, no agent to ask (the bar
 * then links to Settings), or the agents that would be asked not running.
 */
export function barBlock(canSend: boolean, info: AbRootInfo | null, targets: Targets | null): BarBlock | null {
  if (!canSend || (info && !info.enabled)) return { kind: 'off', text: 'Ask AI is off — answer here and hand the file over by link.' };
  if (info?.enabled && info.connected === false) return { kind: 'unreachable', text: 'Agent Bus is unreachable.' };
  if (targets && !targets.targets.length) return { kind: 'none', text: 'No default agent.' };
  if (targets?.unavailable.length) {
    const names = targets.unavailable.map(who);
    return { kind: 'offline', text: `${names.join(', ')} ${names.length > 1 ? 'are' : 'is'} offline.` };
  }
  return null;
}

/** `#md/cto@host` → `#md/cto`. */
const who = (name: string) => name.replace(/@.*$/, '');

/** What the agent is doing, after its name, while a step runs. */
const DOING: Record<DialogStep, string> = {
  send: 'is reading your answers',
  generate: 'is drafting the plan',
  more: 'is writing more questions',
  finish: 'is finishing the brainstorm',
};

/** A question row as `hideable` reads it: a person's reply or a picked option under the row itself, not a nested item. */
function rowOf(r: HTMLElement): DialogRow {
  const replies = [...r.querySelectorAll<HTMLElement>(':scope > .q-thread > .reply:not(.proposal):not(.record), :scope > details > .thread > .reply:not(.proposal):not(.record)')];
  const person = replies.some((x) => !['agent', 'source'].includes(x.querySelector<HTMLElement>('.who')?.dataset.kind ?? ''));
  return { id: r.id || null, key: (r.dataset.k ?? '').split(' '), touched: person || !!r.querySelector(':scope > .opts .opt.picked') };
}

/** Questions on the page and how many are answered: every ❓ / ⁉️ item, answered when it is no longer open. */
export function progressOf(keys: string[][]): { answered: number; total: number } {
  const asks = keys.filter((k) => k.includes('❓') || k.includes('⁉️'));
  return { answered: asks.filter((k) => !k.includes('open')).length, total: asks.length };
}

/**
 * The bar over a plan dialog page: where the answers stand, the AI's state, and the tabs that start an AI turn. The
 * AI acts only on a tab — or Ctrl+Enter, which sends the answers; while it works the tabs wait and its name says
 * what it does; its edits reach the page by the file watcher. A 3px amber edge while it waits on the reader.
 */
export function DialogBar({ p, root, named, body, html, state, canSend, onNavigate }: {
  p: string;
  root: string;
  named: string[];
  body: RefObject<HTMLDivElement>;
  html: string;
  /** Rounds, plan, ended — from the server's read of the file. */
  state: DialogState;
  /** The page may ask agents: the bus integration is on and this reader may send. */
  canSend: boolean;
  onNavigate: (url: string) => void;
}) {
  const [info, setInfo] = useState<AbRootInfo | null>(null);
  const { turn, working, failed, start } = useAiTurn(storeKey(p));
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState({ answered: 0, total: 0 });
  const [hide, setHide] = useState(() => loadHide(p));
  const [unanswered, setUnanswered] = useState(0);

  // the count, and the fold: open Grill-Me questions nobody touched, view only
  useEffect(() => {
    const rows = [...(body.current?.querySelectorAll<HTMLElement>('[data-k]') ?? [])];
    setProgress(progressOf(rows.map((r) => (r.dataset.k ?? '').split(' '))));
    const fold = rows.filter((r) => hideable(rowOf(r)));
    setUnanswered(fold.length);
    for (const r of rows) r.classList.toggle('dialog-hidden', hide && fold.includes(r));
  }, [html, hide]);
  const toggleHide = () => {
    setHide(!hide);
    saveHide(p, !hide);
  };

  const namedKey = named.join(' ');
  useEffect(() => {
    if (!canSend) return;
    let live = true;
    api.abRootInfo(root, named).then(
      (got) => live && setInfo(got),
      (err: Error) => live && setError(err.message),
    );
    return () => {
      live = false;
    };
  }, [canSend, root, namedKey]);

  const targets = info?.enabled ? resolveTargets({ picked: null, named, spaceDefault: info.spaceDefault, instanceDefault: info.default, agents: info.agents }) : null;
  const instance = settingsUrl('instance');
  const blocked = barBlock(canSend, info, targets);

  const steps = barSteps(state);
  const primary = primaryStep(state, progress);
  const ready = !!info && !blocked && !sending && !working;

  const ask = async (step: DialogStep) => {
    if (sending || working || !targets?.targets.length || targets.unavailable.length) return;
    setSending(true);
    setError(null);
    try {
      const got = await api.abSend({ p, targets: targets.targets, action: 'dialog', note: step });
      start({ job: got.job, targets: targets.targets, step });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  // Ctrl+Enter sends the answers from anywhere on the page but a field: a field's own Ctrl+Enter comes first
  useEffect(() => {
    if (!ready || state.finished) return;
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable], .ab-panel, .modal-backdrop')) return;
      e.preventDefault();
      void ask('send');
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [ready, state.finished, targets?.targets.join(' ')]);

  const settings = (label: string) => (
    <a href={instance} onClick={(e) => follow(e, () => onNavigate(instance))}>
      {label}
    </a>
  );
  const asking = turn?.step && turn.step in DOING ? DOING[turn.step as DialogStep] : DOING.send;
  const waitsOnYou = !state.finished && !working && (!blocked || blocked.kind === 'none');
  const title = working ? (
    <>
      <span class="dialog-agent">{(turn?.targets ?? []).map(who).join(', ')}</span> {asking}
    </>
  ) : state.finished ? (
    'Finished — the answers are in the plan'
  ) : state.plan ? (
    'Plan ready'
  ) : progress.total > 0 && progress.answered === progress.total ? (
    'Draft the plan'
  ) : (
    'Answer the questions'
  );

  return (
    <section class={`dialog-bar${waitsOnYou ? ' wait-me' : ''}${working ? ' working' : ''}`} aria-label="Plan dialog">
      <div class="dialog-head">
        <h2 class="dialog-title" aria-live="polite">
          {title}
        </h2>
        {unanswered > 0 && (
          <button type="button" class="link-btn" aria-pressed={hide} onClick={toggleHide} title={hide ? 'Show the Grill-Me questions you skipped' : 'Fold the Grill-Me questions you skipped — on this page only, the file stays as it is'}>
            {hide ? `Show ${unanswered} hidden` : `Hide ${unanswered} unanswered`}
          </button>
        )}
      </div>
      {!(state.finished && !working) && (
        <div class="dialog-field">
          {working ? (
            'Keep answering while the agent writes.'
          ) : (
            <>
              {progress.answered} of {progress.total} answered
              {state.rounds > 0 && <span class="dialog-dim"> · Round {state.rounds}</span>}
              {state.ended && <span class="dialog-dim"> · {NO_MORE}</span>}
            </>
          )}
        </div>
      )}
      {state.finished && !working ? null : blocked ? (
        <div class={`dialog-note${blocked.kind === 'unreachable' || blocked.kind === 'offline' ? ' error' : ''}`} role={blocked.kind === 'unreachable' || blocked.kind === 'offline' ? 'alert' : undefined}>
          <span class="dialog-note-text">
            {(blocked.kind === 'unreachable' || blocked.kind === 'offline') && <IconAlert size={15} />}
            {blocked.text}
            {blocked.kind === 'none' || blocked.kind === 'offline' ? <> {settings('Choose an agent in Settings')}</> : blocked.kind === 'unreachable' ? <> {settings('Connection settings')}</> : null}
          </span>
          <CopyLink />
        </div>
      ) : (
        /* the next step is the one filled tab; Send answers is its key only (BT-D20) */
        <div class="field-tabs">
          {steps.map((step) => {
            const tip = step === 'send' && state.plan ? SEND_PLANNED : LABELS[step][1];
            return (
              <button
                type="button"
                key={step}
                data-step={step}
                class={step === primary && !working ? 'primary' : ''}
                aria-label={step === 'send' ? LABELS.send[0] : undefined}
                title={step === 'send' ? `${LABELS.send[0]} — ${tip} — Ctrl+Enter` : tip}
                disabled={!ready}
                onClick={() => void ask(step)}
              >
                {step === 'send' ? <kbd class="kb">Ctrl ↵</kbd> : LABELS[step][0]}
              </button>
            );
          })}
        </div>
      )}
      {failed && !working && (
        <p class="dialog-error" role="alert">
          <IconAlert size={15} />
          No answer from the agent — it may still be writing; the page updates when it does.
        </p>
      )}
      {error && (
        <p class="dialog-error" role="alert">
          <IconAlert size={15} />
          {error}
        </p>
      )}
    </section>
  );
}
