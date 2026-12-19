import { useEffect, useRef, useState } from 'preact/hooks';
import { api, liveListeners, type AbAction, type AbEvent, type AbRootInfo, type BusAgent, type LiveMessage } from './api';
import { resolveTargets, type TargetLevel } from './ab-targets';
import { IconBus, IconX } from './icons';
import { VoiceInputControls, useVoiceInput } from './VoiceInput';

/** A phone shows the panel as a bottom sheet and keeps the connection's address behind a toggle. */
const SHEET = '(pointer: coarse) and (max-width: 720px)';

/** The buttons, numbered for Alt+1…5, in two rows; the first is the default — Ctrl+Enter. */
const ACTIONS: Array<[AbAction, string, string]> = [
  ['updated', 'Send', 'The page changed: read it and reply'],
  ['note', 'Send note', 'The note alone'],
  ['target', 'Do 🎯', 'Do the 🎯 items, then reply'],
  ['resolve', 'Resolve', 'Carry the answered questions over, then reply'],
  ['review', 'Review', 'Review the page in the agent markup, then reply'],
];
/**
 * Why an action cannot be sent now, or null: the bus not checked yet, off or unreachable, nobody chosen, a chosen agent
 * not running, a note action without a note. The buttons are off for it and say it; `send` refuses it.
 */
export function sendBlock(action: AbAction, s: { targets: number; enabled: boolean | null; connected: boolean; unavailable: string[]; note: string }): string | null {
  if (s.enabled === null) return 'Checking the Agent Bus…';
  if (!s.enabled) return 'The Agent Bus is off — nothing can be sent';
  if (!s.connected) return 'The Agent Bus is not reachable — nothing can be sent';
  if (!s.targets) return 'Nobody to ask — pick an agent';
  if (s.unavailable.length) return `Not running: ${s.unavailable.join(', ')} — untick it or start it`;
  if (action === 'note' && !s.note.trim()) return 'Write a note first';
  return null;
}

const LABEL = Object.fromEntries(ACTIONS.map(([a, l]) => [a, l])) as Record<AbAction, string>;

/** Where the page's requests stand, for its button: nothing sent, waiting, or an answer in. */
export type AbState = 'idle' | 'waiting' | 'answered';

/** One thing the reader sent: what, to whom, its note; the job its events belong to. */
interface Sent {
  job: string;
  action: AbAction;
  note: string;
  targets: string[];
  at: number;
}

interface Chat {
  sent: Sent[];
  events: AbEvent[];
  /** Whom the reader chose in the panel for this document; absent: the document's, then the defaults. */
  picked?: string[];
}

/** Each document's conversation: in memory for the tab, its last `KEEP` requests in localStorage. */
const chats = new Map<string, Chat>();
const KEEP = 20;
const storeKey = (p: string) => `mdhouse.ab.${p}`;

function loadChat(p: string): Chat {
  try {
    const got = JSON.parse(localStorage.getItem(storeKey(p)) ?? 'null') as Chat | null;
    if (Array.isArray(got?.sent) && Array.isArray(got?.events)) {
      const picked = Array.isArray(got.picked) && got.picked.every((n) => typeof n === 'string') ? got.picked : undefined;
      return { sent: got.sent, events: got.events, ...(picked ? { picked } : {}) };
    }
  } catch {
    /* unavailable or not ours */
  }
  return { sent: [], events: [] };
}

function saveChat(p: string, chat: Chat): void {
  const sent = chat.sent.slice(-KEEP);
  const jobs = new Set(sent.map((s) => s.job));
  const events = chat.events.filter((e) => jobs.has(e.job));
  try {
    if (sent.length || chat.picked) localStorage.setItem(storeKey(p), JSON.stringify({ sent, events, ...(chat.picked ? { picked: chat.picked } : {}) }));
    else localStorage.removeItem(storeKey(p));
  } catch {
    /* full or unavailable: the tab still has it */
  }
}

/** Events in the order they happened, each once — the live channel and a catch-up can both bring one. */
const merge = (a: AbEvent[], b: AbEvent[]): AbEvent[] => {
  const key = (e: AbEvent) => `${e.job}\n${e.to}\n${e.kind}\n${e.at}`;
  const seen = new Set(a.map(key));
  return [...a, ...b.filter((e) => !seen.has(key(e)))].sort((x, y) => x.at - y.at);
};

const STATUS: Record<AbEvent['kind'], string> = {
  sent: 'sent',
  ack: 'read — working…',
  answer: 'answered',
  done: 'done, no answer',
  timeout: 'no reply in 10 min',
  error: 'refused',
  lost: 'reply lost — mdhouse restarted',
};

/** Where the listed targets come from, when no choice is made. */
const FROM: Record<TargetLevel, string> = { picked: 'Your choice', named: 'Named on the page', space: "This project's default", instance: 'Default', none: '' };

/** `#claude/home-parf-src-mdhouse` → `home-parf-src-mdhouse` — the part a reader tells apart. */
const short = (name: string) => name.replace(/^#/, '').replace(/@.*$/, '').replace(/^[^/]*\//, '');

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

interface Props {
  open: boolean;
  onClose: () => void;
  /** The document, as a wire path `root/rel`. */
  p: string;
  /** The document's project: its bus and its default agents. */
  root: string;
  /** The agents the document names (`<!-- AB: … -->`). */
  named: string[];
  onState: (s: AbState) => void;
}

/**
 * The Agent Bus panel, on the right: the conversation about this document — what the reader
 * sent, each agent's progress and its answers — then whom to ask, a note and the buttons.
 */
export function AgentBusPanel({ open, onClose, p, root, named, onState }: Props) {
  const [info, setInfo] = useState<AbRootInfo | null>(null);
  const [infoError, setInfoError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chat, setChat] = useState<Chat>(() => chats.get(p) ?? loadChat(p));
  const bar = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const voice = useVoiceInput(note, setNote, area);
  const log = useRef<HTMLDivElement>(null);
  const targetAliases = JSON.stringify([...new Set([...named, ...(chat.picked ?? [])])].slice(0, 20));

  useEffect(() => {
    chats.set(p, chat);
    saveChat(p, chat);
  }, [p, chat]);

  // the agents, fresh each time the panel opens: who is alive changes
  useEffect(() => {
    if (!open) return;
    let live = true;
    api
      .abRootInfo(root, JSON.parse(targetAliases) as string[])
      .then((got) => live && setInfo(got))
      .catch((err: Error) => live && setInfoError(err.message));
    return () => {
      live = false;
    };
  }, [open, root, targetAliases]);
  useEffect(() => {
    if (open) area.current?.focus();
  }, [open]);

  // this document's jobs: their events as they come, and the ones sent before the page knew
  // a job — or while the socket reconnected — from the server's record of it
  // only the jobs still waiting on someone: a finished one hears nothing more
  const final = new Set(['answer', 'done', 'timeout', 'error', 'lost']);
  const jobs = chat.sent
    .filter((s) => s.targets.some((to) => !final.has(chat.events.filter((e) => e.job === s.job && e.to === to).at(-1)?.kind ?? '')))
    .map((s) => s.job)
    .join(' ');
  useEffect(() => {
    if (!jobs) return;
    const mine = new Set(jobs.split(' '));
    const catchUp = () => {
      for (const job of mine) {
        void api.abJob(job).then(
          (got) => setChat((c) => ({ ...c, events: merge(c.events, got.events) })),
          (err: { status?: number }) => {
            if (err.status !== 404) return;
            // the server forgot it — it restarted: a target still waiting will not hear back
            setChat((c) => {
              const s = c.sent.find((x) => x.job === job);
              const open = (s?.targets ?? []).filter((to) => {
                const ev = c.events.filter((e) => e.job === job && e.to === to).at(-1);
                return !ev || ev.kind === 'sent' || ev.kind === 'ack';
              });
              if (!open.length) return c;
              const at = Date.now();
              return { ...c, events: merge(c.events, open.map((to) => ({ job, to, kind: 'lost' as const, at }))) };
            });
          },
        );
      }
    };
    const on = (msg: LiveMessage) => {
      if (msg.t === 'ab' && mine.has(msg.job)) setChat((c) => ({ ...c, events: merge(c.events, [msg]) }));
      else if (msg.t === 'hello') catchUp();
    };
    liveListeners.add(on);
    catchUp();
    return () => void liveListeners.delete(on);
  }, [jobs]);

  // the newest at the bottom, in sight
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat]);

  const agents: BusAgent[] = info?.enabled ? info.agents : [];
  const agentFor = (name: string) => agents.find((a) => a.name === name || a.aliases?.includes(name));
  const known = (name: string) => !!agentFor(name);
  const aliveOf = (name: string) => agentFor(name)?.alive ?? false;
  // Whom the page asks: the reader's choice, the document's names, the project's defaults, the instance's —
  // the first that names anyone, whole. One not running stays and is shown so; nobody stands in for it.
  const levels = { named, spaceDefault: info?.enabled ? info.spaceDefault : undefined, instanceDefault: info?.enabled ? info.default : [], agents };
  const resolved = resolveTargets({ ...levels, picked: chat.picked ?? null });
  const chosen = new Set(resolved.targets);
  // what the page would ask without a choice: listed first when picking
  const asked = resolveTargets({ ...levels, picked: null });
  const others = agents.filter((a) => a.alive && !asked.targets.some((name) => agentFor(name) === a));
  const unavailable = info?.enabled ? resolved.unavailable : [];

  // per job and target, the last event
  const last = new Map<string, AbEvent>();
  for (const ev of chat.events) last.set(`${ev.job}\n${ev.to}`, ev);
  const lasts = [...last.values()];
  const waiting = lasts.some((ev) => ev.kind === 'sent' || ev.kind === 'ack');
  const answered = lasts.some((ev) => ev.kind === 'answer');
  useEffect(() => onState(waiting ? 'waiting' : answered ? 'answered' : 'idle'), [waiting, answered]);

  // A tick makes the reader's own choice for this document, kept with its conversation.
  const toggle = (name: string) =>
    setChat((c) => {
      const next = new Set(resolveTargets({ ...levels, picked: c.picked ?? null }).targets);
      if (!next.delete(name)) next.add(name);
      return { ...c, picked: [...next] };
    });

  const blockOf = (action: AbAction) =>
    sendBlock(action, { targets: chosen.size, enabled: info ? info.enabled : null, connected: !!info?.enabled && info.connected, unavailable: unavailable.map(short), note });
  const send = async (action: AbAction) => {
    if (sending) return;
    const targets = [...chosen];
    const why = blockOf(action);
    if (why) {
      if (!targets.length || unavailable.length) setPicking(true);
      return setError(why);
    }
    setSending(true);
    setError(null);
    try {
      const got = await api.abSend({ p, targets, action, note });
      setChat((c) => ({ ...c, sent: [...c.sent, { job: got.job, action, note, targets, at: Date.now() }] }));
      setNote('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  // The voice shortcut belongs to the open panel even when the reader clicked back into the page.
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (!event.ctrlKey || !event.shiftKey || event.altKey || event.code !== 'Space') return;
      event.preventDefault();
      event.stopPropagation();
      voice.toggle();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, voice.toggle]);

  useEffect(() => {
    if (!open && voice.listening) voice.cancel(false);
  }, [open]);

  const agentRow = (name: string, descr = '') => (
    <label class={`ab-agent${aliveOf(name) ? '' : ' dead'}`} key={name}>
      <input type="checkbox" checked={chosen.has(name)} onChange={() => toggle(name)} />
      <span>
        <span class="ab-name">{name}</span>
        {!aliveOf(name) && info?.enabled && <span class="ab-dead">{known(name) ? 'dead — not running' : 'not on the bus'}</span>}
        {descr && <span class="ab-descr">{descr}</span>}
      </span>
    </label>
  );

  // closed, it stays mounted: its jobs keep listening, and the page's button shows where they stand
  if (!open) return null;

  return (
    <aside
      class="ab-panel"
      aria-label="Agent Bus"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (voice.listening) voice.cancel();
          else onClose();
        } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          void send('updated');
        } else {
          // Alt+1…5: the button with that number (the key's code, so any layout works)
          const n = e.altKey && !e.ctrlKey && !e.metaKey && /^Digit([1-9])$/.exec(e.code);
          if (n) {
            e.preventDefault();
            bar.current?.querySelector<HTMLButtonElement>(`[data-n="${n[1]}"]`)?.click();
          }
        }
      }}
    >
      <header class="ab-head">
        <span class="ab-logo">
          <IconBus size={16} />
        </span>
        <span class="ab-title">Agent Bus</span>
        <button class="icon-btn" onClick={onClose} title="Close — Esc" aria-label="Close">
          <IconX size={15} />
        </button>
      </header>

      <div class="ab-to">
        <span class="ab-to-label">to</span>
        {[...chosen].map((n) => (
          <span class={`ab-chip${aliveOf(n) ? ' alive' : info?.enabled ? ' unavailable' : ''}`} key={n} title={info?.enabled && !aliveOf(n) ? `${n} — not running` : n}>
            {short(n)}
          </span>
        ))}
        {!chosen.size && <span class="ab-chip none">nobody yet</span>}
        <button class="ab-pick" aria-expanded={picking} onClick={() => setPicking((v) => !v)} title="Whom to ask">
          {picking ? 'done' : 'change'}
        </button>
      </div>
      {picking && (
        <div class="ab-agents">
          {asked.targets.length > 0 && <div class="ab-from">{FROM[asked.level]}</div>}
          {asked.targets.map((n) => agentRow(n))}
          {resolved.level === 'picked' && resolved.targets.filter((n) => !asked.targets.includes(n) && !others.some((a) => a.name === n)).map((n) => agentRow(n))}
          {others.length > 0 && <div class="ab-from">Live agents</div>}
          {others.map((a) => agentRow(a.name, a.descr))}
          {info?.enabled && info.connected && !asked.targets.length && !others.length && <p class="ab-from">No agent is running</p>}
        </div>
      )}
      {info?.enabled && info.endpoint !== undefined && (
        <details class="ab-where" open={!matchMedia(SHEET).matches}>
          <summary>Connection</summary>
          via <code>{info.endpoint}</code> · {info.source === 'space' ? "this project's bus" : "the instance's bus"}
        </details>
      )}
      {infoError && <p class="ab-error">{infoError}</p>}
      {info?.enabled && !info.connected && <p class="ab-error">Not connected: {info.error}</p>}

      <div class="ab-log" ref={log}>
        {!chat.sent.length && (
          <div class="ab-empty">
            <IconBus size={28} />
            <p>Tell an agent this page changed, or ask it to work on it.</p>
            <p class="ab-keys">
              <kbd>Ctrl+Enter</kbd> [1] Send · <kbd>Alt+1…5</kbd> a button · <kbd>Esc</kbd> close
            </p>
          </div>
        )}
        {chat.sent.map((s) => (
          <div class="ab-turn" key={s.job}>
            <div class="ab-msg me">
              <div class="ab-meta">
                you → {s.targets.map(short).join(', ')} · {clock(s.at)}
              </div>
              <div class="ab-text">
                {/* The default send says nothing more than the message itself; another action names itself. */}
                {s.action !== 'updated' && <b>{LABEL[s.action]}</b>}
                {s.note.trim() && <div class="ab-note-text">{s.note.trim()}</div>}
              </div>
            </div>
            {s.targets.map((to) => {
              const ev = last.get(`${s.job}\n${to}`);
              if (ev?.kind === 'answer' || (ev?.kind === 'error' && ev.body)) {
                return (
                  <div class={`ab-msg agent${ev.kind === 'error' ? ' error' : ''}`} key={to}>
                    <div class="ab-meta">
                      {short(to)} · {clock(ev.at)}
                    </div>
                    <div class="ab-text">{ev.body}</div>
                  </div>
                );
              }
              return (
                <div class={`ab-status ${ev?.kind ?? 'pending'}`} key={to}>
                  {(ev?.kind === 'sent' || ev?.kind === 'ack' || !ev) && <span class="ab-dots" aria-hidden="true" />}
                  {short(to)} — {ev ? STATUS[ev.kind] : 'sending'}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <footer class="ab-compose">
        <div class={`voice-entry${voice.listening ? ' listening' : ''}`}>
          <textarea
            ref={area}
            class="ab-input"
            rows={3}
            aria-label="Note for the agent"
            placeholder="A note — added to the request"
            value={note}
            onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)}
          />
          <VoiceInputControls voice={voice} />
        </div>
        {error && <p class="ab-error">{error}</p>}
        {voice.error && <p class="ab-error">{voice.error}</p>}
        <div class="ab-bar" ref={bar} hidden={voice.listening}>
          {ACTIONS.map(([a, label, tip], i) => (
            <button
              type="button"
              key={a}
              class={i === 0 ? 'default' : ''}
              disabled={sending || !!blockOf(a)}
              data-n={i + 1}
              title={blockOf(a) ?? `${tip} — ${i === 0 ? 'Ctrl+Enter · ' : ''}Alt+${i + 1}`}
              onClick={() => void send(a)}
            >
              <span class="n">[{i + 1}]</span> {label}
            </button>
          ))}
        </div>
      </footer>
    </aside>
  );
}
