import type { RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { api, liveListeners, type AbEvent, type AbRootInfo, type LiveMessage } from './api';
import { resolveTargets } from './ab-targets';
import { follow } from './PageHead';
import { settingsUrl } from './SettingsNav';
import { barSteps, hideable, NO_MORE, type DialogRow, type DialogState, type DialogStep } from '../lib/plan-dialog';

/** Each step's button — which ones show is `barSteps`. */
const LABELS: Record<DialogStep, [label: string, tip: string]> = {
  send: ['Send to AI', 'The AI reads your answers and adds suggestions and follow-ups'],
  generate: ['Generate plan', 'Ask AI drafts a plan from your answers and adds follow-up questions'],
  more: ['Ask more questions', 'The AI adds the next Grill-Me round: up to 3 questions'],
  finish: ['Finish brainstorm', 'The AI carries your answers into the plan and closes this brainstorm'],
};
/** Send to AI once a plan exists: the AI does not rewrite it. */
const SEND_PLANNED = 'The AI reads your new answers and proposes plan changes as 💡 on the plan page';
const FINAL = new Set(['answer', 'done', 'timeout', 'error', 'lost']);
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

/** A question row as `hideable` reads it: a person's reply or a picked option under the row itself, not a nested item. */
function rowOf(r: HTMLElement): DialogRow {
  const replies = [...r.querySelectorAll<HTMLElement>(':scope > .q-thread > .reply:not(.proposal):not(.record), :scope > details > .thread > .reply:not(.proposal):not(.record)')];
  const person = replies.some((x) => !['agent', 'source'].includes(x.querySelector<HTMLElement>('.who')?.dataset.kind ?? ''));
  return { id: r.id || null, key: (r.dataset.k ?? '').split(' '), touched: person || !!r.querySelector(':scope > .opts .opt.picked') };
}

/** The AI turn in flight for this page, kept across reloads; null when none. */
interface Turn {
  job: string;
  targets: string[];
}

function loadTurn(p: string): Turn | null {
  try {
    const got = JSON.parse(localStorage.getItem(storeKey(p)) ?? 'null') as Turn | null;
    return got && typeof got.job === 'string' && Array.isArray(got.targets) ? got : null;
  } catch {
    return null;
  }
}

function saveTurn(p: string, turn: Turn | null): void {
  try {
    if (turn) localStorage.setItem(storeKey(p), JSON.stringify(turn));
    else localStorage.removeItem(storeKey(p));
  } catch {
    /* unavailable */
  }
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
  const [turn, setTurn] = useState<Turn | null>(() => loadTurn(p));
  const [events, setEvents] = useState<AbEvent[]>([]);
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

  // the turn's events as they come; the server's record after a reconnect
  const job = turn?.job ?? '';
  useEffect(() => {
    if (!job) return;
    let live = true;
    const catchUp = () =>
      void api.abJob(job).then(
        (got) => live && setEvents((ev) => [...ev, ...got.events.filter((g) => !ev.some((e) => e.to === g.to && e.kind === g.kind && e.at === g.at))]),
        (err: { status?: number }) => live && err.status === 404 && setEvents((ev) => [...ev, { job, to: '', kind: 'lost', at: Date.now() } as AbEvent]),
      );
    const on = (msg: LiveMessage) => {
      if (msg.t === 'ab' && msg.job === job) setEvents((ev) => [...ev, msg]);
      else if (msg.t === 'hello') catchUp();
    };
    liveListeners.add(on);
    catchUp();
    return () => {
      live = false;
      liveListeners.delete(on);
    };
  }, [job]);

  const lastOf = (to: string) => events.filter((e) => e.job === job && (e.to === to || e.kind === 'lost')).at(-1);
  const working = !!turn && turn.targets.some((to) => !FINAL.has(lastOf(to)?.kind ?? ''));
  const failed = !!turn && !working && turn.targets.some((to) => ['timeout', 'error', 'lost'].includes(lastOf(to)?.kind ?? ''));
  useEffect(() => {
    if (turn && !working) saveTurn(p, null);
  }, [turn, working]);

  const targets = info?.enabled ? resolveTargets({ picked: null, named, spaceDefault: info.spaceDefault, instanceDefault: info.default, agents: info.agents }) : null;
  const instance = settingsUrl('instance');
  const blocked = !canSend
    ? 'Ask AI is off — answer here and hand the file over by link'
    : info && !info.enabled
      ? 'The Agent Bus is not reachable — answer here and hand the file over by link'
      : targets && !targets.targets.length
        ? 'none'
        : targets?.unavailable.length
          ? `Not running: ${targets.unavailable.join(', ')}`
          : null;

  const steps = barSteps(state);

  const ask = async (step: DialogStep) => {
    if (sending || working || !targets?.targets.length || targets.unavailable.length) return;
    setSending(true);
    setError(null);
    try {
      const got = await api.abSend({ p, targets: targets.targets, action: 'dialog', note: step });
      const next = { job: got.job, targets: targets.targets };
      setEvents([]);
      setTurn(next);
      saveTurn(p, next);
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
          {steps.map((step) => (
            <button
              type="button"
              class="flow-go"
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
