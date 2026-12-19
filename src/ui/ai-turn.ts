import { useEffect, useState } from 'preact/hooks';
import { api, liveListeners, type AbEvent, type LiveMessage } from './api';

const FINAL = new Set(['answer', 'done', 'timeout', 'error', 'lost']);

/** An AI turn in flight: its job and whom it went to. */
export interface Turn {
  job: string;
  targets: string[];
  /** What was asked, for the waiting line: a plan dialog step. */
  step?: string;
}

function loadTurn(key: string): Turn | null {
  try {
    const got = JSON.parse(localStorage.getItem(key) ?? 'null') as Turn | null;
    return got && typeof got.job === 'string' && Array.isArray(got.targets) ? got : null;
  } catch {
    return null;
  }
}

function saveTurn(key: string, turn: Turn | null): void {
  try {
    if (turn) localStorage.setItem(key, JSON.stringify(turn));
    else localStorage.removeItem(key);
  } catch {
    /* unavailable */
  }
}

/**
 * One AI turn per `key` (a `mdhouse.*` localStorage key), kept across reloads: `working` until every target
 * answered, timed out or failed; `failed` when one ended without an answer. Events come over the live socket,
 * and from `/api/ab/job` after a reconnect.
 */
export function useAiTurn(key: string): { turn: Turn | null; working: boolean; failed: boolean; start: (turn: Turn) => void } {
  const [turn, setTurn] = useState<Turn | null>(() => loadTurn(key));
  const [events, setEvents] = useState<AbEvent[]>([]);
  useEffect(() => {
    setTurn(loadTurn(key));
    setEvents([]);
  }, [key]);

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
    if (turn && !working) saveTurn(key, null);
  }, [turn, working]);

  const start = (next: Turn) => {
    setEvents([]);
    setTurn(next);
    saveTurn(key, next);
  };
  return { turn, working, failed, start };
}
