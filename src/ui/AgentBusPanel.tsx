import { useEffect, useRef, useState } from 'preact/hooks';
import { api, liveListeners, type AbAction, type AbEvent, type AbRootInfo, type BusAgent, type LiveMessage } from './api';
import { resolveTargets, type TargetLevel } from './ab-targets';
import { CopyLink } from './CopyLink';
import { IconAlert, IconPerson, IconRobot, IconX } from './icons';
import { follow } from './PageHead';
import { settingsUrl } from './SettingsNav';
import { VoiceInputControls, useVoiceInput } from './VoiceInput';

/** What a sent request was, for the conversation: one Send — the 🎯 go with it — and the older kinds still listed. */
const LABEL: Record<AbAction, string> = {
  updated: '',
  target: '🎯',
  note: 'Send note',
  resolve: 'Resolve',
  review: 'Review',
  dialog: 'Plan dialog',
  flow: 'Run Flow',
};
/** Why Send cannot go now: its kind picks the recovery links; `unreachable` and `offline` are errors. */
export interface SendBlock {
  kind: 'checking' | 'off' | 'unreachable' | 'none' | 'offline';
  text: string;
}

/**
 * Why Send cannot go now, or null: the bus not checked yet, off or unreachable, nobody chosen, a chosen agent not
 * running. The button is off for it and the panel says it above the note; `send` refuses it.
 */
export function sendBlock(s: { targets: number; enabled: boolean | null; connected: boolean; unavailable: string[] }): SendBlock | null {
  if (s.enabled === null) return { kind: 'checking', text: 'Checking the Agent Bus…' };
  if (!s.enabled) return { kind: 'off', text: 'Agent Bus is off.' };
  if (!s.connected) return { kind: 'unreachable', text: 'Agent Bus is unreachable.' };
  if (!s.targets) return { kind: 'none', text: 'Select an agent to send this note.' };
  if (s.unavailable.length) {
    const n = s.unavailable.length;
    return { kind: 'offline', text: s.targets === 1 ? 'This agent is offline.' : `${s.unavailable.join(', ')} ${n > 1 ? 'are' : 'is'} offline.` };
  }
  return null;
}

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

/** A target's last event, in words: waiting ones grey, `FAILED` ones red with the alert triangle. */
const STATUS: Record<AbEvent['kind'], string> = {
  sent: 'Waiting for a reply…',
  ack: 'Read — working…',
  answer: 'Answered',
  done: 'Done, no answer',
  timeout: 'No reply in 10 minutes.',
  error: 'Refused.',
  lost: 'Reply lost — mdhouse restarted.',
};
const FAILED = new Set<AbEvent['kind']>(['timeout', 'error', 'lost']);

/** Where the listed targets come from, when no choice is made. */
const FROM: Record<TargetLevel, string> = { picked: 'Your choice', named: 'Named on the page', space: "This project's default", instance: 'Default', none: '' };

/** `#md/cto@host` → `#md/cto`: an agent as the panel names it. */
const who = (name: string) => name.replace(/@.*$/, '');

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
  /** The page's 🎯 items: they go with Send by themselves. */
  targets: number;
  onState: (s: AbState) => void;
  onNavigate: (url: string) => void;
}

/**
 * The Agent Bus panel, on the right: the conversation about this document — what the reader
 * sent, each agent's progress and its answers — then whom to ask, a note and the buttons.
 */
export function AgentBusPanel({ open, onClose, p, root, named, targets: selected, onState, onNavigate }: Props) {
  const [info, setInfo] = useState<AbRootInfo | null>(null);
  const [infoError, setInfoError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chat, setChat] = useState<Chat>(() => chats.get(p) ?? loadChat(p));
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
  // the rest of the bus, running ones first; one not running is listed greyed and cannot be ticked
  const others = agents.filter((a) => !asked.targets.some((name) => agentFor(name) === a)).sort((a, b) => Number(b.alive) - Number(a.alive));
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

  const block = sendBlock({ targets: chosen.size, enabled: info ? info.enabled : null, connected: !!info?.enabled && info.connected, unavailable: unavailable.map(who) });
  /** One Send: the page URL and the note; the server adds the 🎯 items when the file has any. */
  const send = async () => {
    const action: AbAction = 'updated';
    if (sending) return;
    const targets = [...chosen];
    if (block) {
      if (!targets.length || unavailable.length) setPicking(true);
      return;
    }
    setSending(true);
    setError(null);
    try {
      const got = await api.abSend({ p, targets, action, note });
      setChat((c) => ({ ...c, sent: [...c.sent, { job: got.job, action: selected ? 'target' : action, note, targets, at: Date.now() }] }));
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
      {/* an agent not running cannot be chosen; one already chosen can still be unticked */}
      <input type="checkbox" checked={chosen.has(name)} disabled={!aliveOf(name) && !chosen.has(name)} onChange={() => toggle(name)} />
      <span>
        <span class="ab-name">{who(name)}</span>
        {!aliveOf(name) && info?.enabled && <span class="ab-dead">{known(name) ? 'Offline' : 'Not on the bus'}</span>}
        {descr && <span class="ab-descr">{descr}</span>}
      </span>
    </label>
  );

  // closed, it stays mounted: its jobs keep listening, and the page's button shows where they stand
  if (!open) return null;

  const settings = settingsUrl('instance');
  const copy = <CopyLink />;
  /** Errors: red text with the alert triangle, the draft kept, and a way on under it. */
  const failure = (text: string, ...links: preact.ComponentChildren[]) => (
    <div class="ab-notice error" role="alert">
      <p>
        <IconAlert size={16} />
        {text}
      </p>
      {links.length > 0 && <div class="ab-links">{links}</div>}
    </div>
  );
  const notice = infoError
    ? failure(infoError, copy)
    : block?.kind === 'unreachable'
      ? failure(
          block.text,
          <a href={settings} onClick={(e) => follow(e, () => onNavigate(settings))}>
            Connection settings
          </a>,
          copy,
        )
      : block?.kind === 'offline'
        ? failure(
            block.text,
            <button type="button" class="link-btn" onClick={() => setPicking(true)}>
              Choose another agent
            </button>,
            copy,
          )
        : block?.kind === 'off'
          ? (
              <div class="ab-notice">
                <p>{block.text}</p>
                <div class="ab-links">
                  <a href={settings} onClick={(e) => follow(e, () => onNavigate(settings))}>
                    Settings
                  </a>
                  {copy}
                </div>
              </div>
            )
          : block && (
              <div class={`ab-notice ${block.kind === 'checking' ? 'waiting' : ''}`}>
                <p>{block.text}</p>
              </div>
            );
  const many = (s: Sent) => s.targets.length > 1;

  return (
    <aside
      class="ab-panel"
      aria-label="Ask AI"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (voice.listening) voice.cancel();
          else onClose();
        } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          void send();
        }
      }}
    >
      {/* The recipient once, at the top: it opens the picker */}
      <header class="ab-head">
        <h2 class="ab-title">Ask AI</h2>
        <button
          type="button"
          class="ab-to"
          aria-expanded={picking}
          title={chosen.size ? [...chosen].map((n) => (info?.enabled && !aliveOf(n) ? `${who(n)} — offline` : who(n))).join(', ') : 'Whom to ask'}
          onClick={() => setPicking((v) => !v)}
        >
          <span class="ab-to-name">{chosen.size ? `To ${[...chosen].map(who).join(', ')}` : 'Choose agent'}</span>
          <span aria-hidden="true">▾</span>
        </button>
        <button class="icon-btn" onClick={onClose} title="Close — Esc" aria-label="Close">
          <IconX size={15} />
        </button>
      </header>
      {picking && (
        <div class="ab-agents">
          {asked.targets.length > 0 && <div class="ab-from">{FROM[asked.level]}</div>}
          {asked.targets.map((n) => agentRow(n))}
          {resolved.level === 'picked' && resolved.targets.filter((n) => !asked.targets.includes(n) && !others.some((a) => a.name === n)).map((n) => agentRow(n))}
          {others.length > 0 && <div class="ab-from">Other agents</div>}
          {others.map((a) => agentRow(a.name, a.descr))}
          {info?.enabled && info.connected && !asked.targets.length && !agents.some((a) => a.alive) && <p class="ab-from">No agent is running</p>}
          {info?.enabled && info.endpoint !== undefined && (
            <p class="ab-where">
              via <code>{info.endpoint}</code> · {info.source === 'space' ? "this project's bus" : "the instance's bus"}
            </p>
          )}
        </div>
      )}

      {/* The conversation: the reader's messages on the right in blue, the agents' on the left in purple */}
      <div class="ab-log" ref={log}>
        {chat.sent.map((s) => (
          <div class="ab-turn" key={s.job}>
            <div class="ab-msg me">
              <span class="sr-only">You, to {s.targets.map(who).join(', ')}:</span>
              <div class="ab-meta">
                <time>{clock(s.at)}</time>
                <IconPerson size={14} />
              </div>
              <div class="ab-text">
                {LABEL[s.action] && <b>{LABEL[s.action]} </b>}
                {s.note.trim() || <span class="ab-quiet">Page sent</span>}
              </div>
            </div>
            {s.targets.map((to) => {
              const ev = last.get(`${s.job}\n${to}`);
              const from = many(s) ? `${who(to)} — ` : '';
              if (ev?.kind === 'answer') {
                return (
                  <div class="ab-msg agent" key={to}>
                    <span class="sr-only">{who(to)}:</span>
                    <span class="ab-bot">
                      <IconRobot size={16} />
                    </span>
                    <div class="ab-text">
                      {many(s) && <b class="ab-who">{who(to)} </b>}
                      {ev.body}
                    </div>
                    <time class="ab-time">{clock(ev.at)}</time>
                  </div>
                );
              }
              if (ev && FAILED.has(ev.kind)) {
                return (
                  <p class="ab-line error" key={to}>
                    <IconAlert size={14} />
                    {from}
                    {ev.kind === 'error' && ev.body ? ev.body : STATUS[ev.kind]}
                  </p>
                );
              }
              return (
                <p class={`ab-line ${ev?.kind ?? 'pending'}`} key={to}>
                  {from}
                  {ev ? STATUS[ev.kind] : 'Sending…'}
                </p>
              );
            })}
          </div>
        ))}
      </div>

      <footer class="ab-compose">
        {notice}
        {error && failure(error)}
        <div class={`voice-entry${voice.listening ? ' listening' : ''}`}>
          <textarea
            ref={area}
            class="ab-input"
            rows={3}
            aria-label="Note for the agent"
            placeholder="Add a note…"
            value={note}
            onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)}
          />
          <VoiceInputControls voice={voice} />
        </div>
        {voice.error && failure(voice.error)}
        {/* One Send (BT-D13): the key hint only; the 🎯 count right of it, only when positive */}
        <div class="ab-tabs field-tabs" hidden={voice.listening}>
          <button
            type="button"
            class="primary"
            aria-label={`Send${selected ? ` with ${selected} 🎯` : ''}`}
            disabled={sending || !!block}
            title={block?.text ?? `${selected ? `Ask the agent to act on the ${selected} 🎯 items` : 'Ask the agent to read the page'}, with your note — Ctrl+Enter`}
            onClick={() => void send()}
          >
            <kbd class="kb">Ctrl ↵</kbd>
          </button>
          {selected > 0 && (
            <span class="ab-tgt" title={`${selected} 🎯 selected — they go with Send`}>
              🎯 {selected}
            </span>
          )}
        </div>
      </footer>
    </aside>
  );
}
