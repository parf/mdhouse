import type { RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { api, type AbRootInfo } from './api';
import { useAiTurn } from './ai-turn';
import { resolveTargets, type Targets } from './ab-targets';
import { follow } from './PageHead';
import { settingsUrl } from './SettingsNav';
import { barSteps, hideable, NO_MORE, type DialogRow, type DialogState, type DialogStep } from '../lib/plan-dialog';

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

/**
 * Why the bar cannot send, or null when it can: Ask AI off, the bus off or unreachable, `'none'` for no
 * agent to ask (the bar then links to Settings), or the named agents that are not running.
 */
export function barBlock(canSend: boolean, info: AbRootInfo | null, targets: Targets | null): string | null {
  if (!canSend || (info && !info.enabled)) return 'Ask AI is off — answer here and hand the file over by link';
  if (info?.enabled && info.connected === false) return 'The Agent Bus is not reachable — answer here and hand the file over by link';
  if (targets && !targets.targets.length) return 'none';
  if (targets?.unavailable.length) return `Not running: ${targets.unavailable.join(', ')}`;
  return null;
}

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
 * The bar over a plan dialog page: progress, the AI's state, and the buttons that start an AI turn. The AI acts
 * only on a button; while it works the buttons wait and "…" shows; its edits reach the page by the file watcher.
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
  const { working, failed, start } = useAiTurn(storeKey(p));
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

  const ask = async (step: DialogStep) => {
    if (sending || working || !targets?.targets.length || targets.unavailable.length) return;
    setSending(true);
    setError(null);
    try {
      const got = await api.abSend({ p, targets: targets.targets, action: 'dialog', note: step });
      start({ job: got.job, targets: targets.targets });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div class="dialog-bar" role="region" aria-label="Plan dialog">
      <span class="dialog-progress">
        {progress.answered} of {progress.total} answered
      </span>
      {working ? (
        <span class="dialog-state" aria-live="polite">
          AI is writing<span class="ab-dots" aria-hidden="true" />
        </span>
      ) : (
        <span class="dialog-state" aria-live="polite">
          {failed
            ? 'No answer from the AI — it may still be writing; the page updates when it does'
            : state.finished
              ? 'Finished — the answers are in the plan'
              : 'Waiting for you'}
        </span>
      )}
      {unanswered > 0 && (
        <button type="button" class="dialog-fold" aria-pressed={hide} onClick={toggleHide} title={hide ? 'Show the Grill-Me questions you skipped' : 'Fold the Grill-Me questions you skipped — on this page only, the file stays as it is'}>
          {hide ? `Show ${unanswered} hidden` : `Hide ${unanswered} unanswered`}
        </button>
      )}
      {state.finished && !working ? null : blocked === 'none' ? (
        <span class="dialog-note">
          No default agent —{' '}
          <a href={instance} onClick={(e) => follow(e, () => onNavigate(instance))}>
            set one up in Settings
          </a>
        </span>
      ) : blocked ? (
        <span class="dialog-note">{blocked}</span>
      ) : (
        <span class="dialog-actions">
          {state.ended && <span class="dialog-ended">{NO_MORE}</span>}
          {/* the next step is the one filled button */}
          {steps.map((step, i) => (
            <button
              type="button"
              class={`flow-go${i === 0 ? ' primary' : ''}`}
              title={step === 'send' && state.plan ? SEND_PLANNED : LABELS[step][1]}
              disabled={!info || sending || working}
              onClick={() => void ask(step)}
            >
              {LABELS[step][0]}
            </button>
          ))}
        </span>
      )}
      {error && <span class="dialog-error">{error}</span>}
    </div>
  );
}
