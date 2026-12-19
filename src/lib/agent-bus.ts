/**
 * The Agent Bus integration (`~/src/ai-agent-bus`): a page asks an AI session to read it and reply.
 *
 * Talks to the `agent-busd` daemon through the `ai-agent-bus-sdk` client. The account socket
 * (`user-<login>.sock`) makes every call the login's own; mdhouse registers an agent of its own
 * (`#mdhouse`, owned by the login, `@owner` allowed) and talks as it, since a reply needs a
 * registered inbox. `AGENT_BUS_*` from the environment is never read: a mdhouse started from an AI
 * session's shell would act as that session — `connectBus` passes every client option explicitly.
 */
import { existsSync } from 'node:fs';
import { userInfo } from 'node:os';
import { Bus, BusError as ClientError, BusTimeout, BusUnreachable, KVNotFound, type Schedule, type ScheduleSpec } from 'ai-agent-bus-sdk';

/** One message as the daemon hands it out. A receipt (`ack` / `done`) is not an answer. */
export interface Envelope {
  message_id: string;
  from: string;
  to: string;
  body: string;
  topic?: string;
  tag?: string;
  receipt?: 'ack' | 'done';
  re?: string;
}

/** A `/ls` row — only the fields read here. */
interface Rec {
  name: string;
  kind: string;
  descr?: string;
  readers?: number;
  last_used?: string;
}

export interface BusAgent {
  name: string;
  descr: string;
  alive: boolean;
  aliases?: string[];
}

export type AbKind = 'sent' | 'ack' | 'answer' | 'done' | 'timeout' | 'error';

export interface AbEvent {
  job: string;
  to: string;
  kind: AbKind;
  body?: string;
  at: number;
}

export class BusError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** The topic every mdhouse request and its reply carry. */
export const TOPIC = 'mdhouse';
/** How long a request waits for its reply. */
export const ANSWER_MS = 10 * 60_000;
/** One daemon call other than a request's wait for its reply, ms. */
const CALL_MS = 30_000;
/** A pushed session re-polls every 55 s: a credential used this recently is alive between polls. */
const ALIVE_MS = 90_000;
/** Jobs kept for a page that reconnects. */
const JOBS_KEPT = 50;
/** Connections kept, one per endpoint and credential; one with exchanges under way is never dropped. */
const CONNECTIONS_KEPT = 16;
/** The lock on mdhouse's own record that one process per agent name holds while it serves control; its holder's per-process nonce is in KV `<lock>.owner`. */
const CONTROL_LOCK = 'ctl';

/** Control serving (`AgentBus.control`). */
export interface ControlServing {
  topic: string;
  /** The lock one process per agent name holds while serving `topic`, and the name its log lines start with; default `ctl` / `control`. */
  lock?: string;
  name?: string;
  /** Answers one request; never throws. `envelope` is the message as the daemon sent it (a schedule's stamp is its `schedule`). */
  handle: (from: string, body: string, envelope: Readonly<Record<string, unknown>>) => Promise<string>;
  /** Asked each tick: serve now? */
  wanted: () => boolean;
  /** A serving change, in safe words. */
  log: (line: string) => void;
  /** An `ask help` reply. */
  help: string;
  tickMs?: number;
  ttlMs?: number;
}

/**
 * `<!-- AB: #claude/x@host -->` in a document: the agents it asks, in order, no repeats. One shown
 * as code — in a fenced block or a `code span` — is an example, not a comment.
 */
export function abTargets(src: string): string[] {
  const text = src.replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[^\n]*$|(?![\s\S]))/gm, '').replace(/(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g, '');
  const names = [...text.matchAll(/<!--\s*AB:\s*([\s\S]*?)\s*-->/g)].flatMap((m) => m[1]!.split(/[\s,]+/));
  return [...new Set(names.map((n) => n.trim().toLowerCase()).filter(Boolean))];
}

let systemDir = '/run/agent-bus';
/** Tests only: where the system-wide account sockets are looked for, so a developer's real daemon is never found. */
export const useSystemSocketDir = (dir?: string): void => {
  systemDir = dir ?? '/run/agent-bus';
};

/** Where the macOS daemon keeps its sockets (`agent-bus-setup` under launchd). */
export const MACOS_SOCKET_DIR = '/usr/local/var/run/agent-bus';

/** Where the login's account socket is looked for, in order: `$XDG_RUNTIME_DIR/agent-bus`, `/run/agent-bus`, on macOS `/usr/local/var/run/agent-bus`. */
function socketCandidates(env: NodeJS.ProcessEnv, login: string, platform: string): string[] {
  const file = `user-${login}.sock`;
  // MDHOUSE_AB_SOCKET_DIRS (colon-separated) replaces the search: a sandbox or a test names the only directories to look in.
  // Set but empty: no directory — a sandbox fails closed.
  const dirs = env.MDHOUSE_AB_SOCKET_DIRS !== undefined
    ? env.MDHOUSE_AB_SOCKET_DIRS.split(':').filter(Boolean)
    : [env.XDG_RUNTIME_DIR ? `${env.XDG_RUNTIME_DIR}/agent-bus` : '', systemDir, platform === 'darwin' ? MACOS_SOCKET_DIR : ''].filter(Boolean);
  return dirs.map((d) => `${d}/${file}`);
}

/** The login's account socket — the first candidate that exists, else the system one — and whether it exists now. */
export function accountSocket(env = process.env, login = userInfo().username, platform = process.platform): { path: string; found: boolean; tried: string[] } {
  const tried = socketCandidates(env, login, platform);
  const hit = tried.find((p) => existsSync(p));
  return hit ? { path: hit, found: true, tried } : { path: tried.length && env.MDHOUSE_AB_SOCKET_DIRS ? tried[0]! : `${systemDir}/user-${login}.sock`, found: false, tried };
}

/** Every candidate account socket that exists now, in search order: a stale first one leaves the next to try. */
export function accountSockets(env = process.env, login = userInfo().username, platform = process.platform): string[] {
  return socketCandidates(env, login, platform).filter((p) => existsSync(p));
}

/** The account socket: `$XDG_RUNTIME_DIR/agent-bus`, else `/run/agent-bus`. */
export const defaultSocket = (env = process.env, login = userInfo().username): string => accountSocket(env, login).path;

/**
 * What the start and status lines say about the Agent Bus: `stored` is the setting as saved (`true`, `false` or
 * `'auto'`), `socket` the saved daemon address (empty: the account socket).
 */
export function abLine(stored: boolean | 'auto', socket: string, env = process.env): string {
  const account = accountSocket(env);
  const addr = socket || account.path;
  const url = isUrl(addr);
  const found = url ? true : socket ? existsSync(socket) : account.found;
  if (stored === 'auto') return found ? `on — ${addr} (found; auto)` : `auto — not installed (no ${account.tried.join(' or ')})`;
  if (stored) return `on — ${addr}${url ? '' : found ? ' (found)' : ' (not found)'}`;
  return account.found ? `off — found ${account.path}: mdhouse --agent-bus on` : 'off';
}

/** mdhouse's own agent name: `#mdhouse`, in the bus's name alphabet. */
export function ownName(): string {
  return '#mdhouse';
}

/** A daemon over TCP — `http://host:6767`, `https://…` — rather than a unix socket. */
export const isUrl = (addr: string) => /^https?:\/\//.test(addr);

/** Where a daemon is, and the credential to reach it with (empty: the account socket's login). */
export interface Endpoint {
  addr: string;
  token: string;
}

/** Longest endpoint a project may name. */
export const ENDPOINT_MAX = 1024;

/**
 * Is `addr` an endpoint a project may name: an absolute unix socket path, or an `http(s)://` address
 * with no user info, query or fragment — nothing secret, so it can be shown. No control characters.
 */
export function validEndpoint(addr: unknown): addr is string {
  if (typeof addr !== 'string' || !addr || addr.length > ENDPOINT_MAX || /[\u0000-\u001f\u007f-\u009f]/.test(addr)) return false;
  if (addr.startsWith('/')) return true;
  if (!isUrl(addr) || /[?#@]/.test(addr)) return false;
  try {
    const u = new URL(addr);
    return (u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password && !u.search && !u.hash && !!u.hostname;
  } catch {
    return false;
  }
}

/** The words a page, a WebSocket event or a log may carry for a failure: never the daemon's own text. */
export function safeError(err: unknown): string {
  if (err instanceof BusUnreachable) return 'the agent bus is unreachable';
  if (err instanceof BusTimeout) return 'the agent bus timed out';
  if (!(err instanceof BusError || err instanceof ClientError)) return 'the agent bus failed';
  const { status } = err;
  if (status === 0) return 'the agent bus is unreachable';
  if (status === 401 || status === 403) return `the agent bus refused mdhouse's credential (HTTP ${status})`;
  if (status === 404) return 'the agent bus does not know that name (HTTP 404)';
  if (status === 408 || status === 504) return `the agent bus timed out (HTTP ${status})`;
  if (status === 429) return 'the agent bus is busy (HTTP 429)';
  return status >= 500 ? `the agent bus failed (HTTP ${status})` : `the agent bus refused the request (HTTP ${status})`;
}

/**
 * A client of the daemon at `addr`, as `token` sees it: an empty token on the account socket is the
 * login; over TCP every call needs one. Every option is explicit, so no `AGENT_BUS_*` is read.
 */
export function connectBus(addr: string, token: string, expectName = '', timeout = CALL_MS): Bus {
  return Bus.connect({ addr, token, expectName, fingerprint: '', timeout });
}

/**
 * Does the names filter let `name` through? A regex per line, matched against the name without
 * its `#`, any case; a line that is not a regex is skipped; no lines — every name.
 */
export function passes(name: string, filter: string[]): boolean {
  const res = filter.flatMap((line) => {
    try {
      return [new RegExp(line, 'i')];
    } catch {
      return [];
    }
  });
  return !res.length || res.some((re) => re.test(name.replace(/^#/, '')));
}

/** The lines of a filter that are not regexes. */
export const badPatterns = (filter: string[]): string[] =>
  filter.filter((line) => {
    try {
      new RegExp(line);
      return false;
    } catch {
      return true;
    }
  });

/** Alive: a long-poll open now, or the credential used within the last re-poll. */
export function isAlive(r: Pick<Rec, 'readers' | 'last_used'>, now = Date.now()): boolean {
  if ((r.readers ?? 0) > 0) return true;
  const used = r.last_used ? Date.parse(r.last_used) : NaN;
  return Number.isFinite(used) && now - used < ALIVE_MS;
}

/**
 * The service: connects lazily as mdhouse's own agent, lists the live agents, and runs requests —
 * a send per target, then a filtered wait for its ack and its answer. Every event goes to `emit`
 * and is kept with its job for a page that reconnects.
 */
/**
 * mdhouse's agent on every daemon it talks to: one connection per endpoint and credential, one job
 * store. Roots that share an endpoint share its connection. It never reads its inbox unfiltered: each call
 * waits for its own topic and tag, so a reply left by an earlier run (it expires by the daemon's TTL) or meant
 * for another process talking as the same agent is never taken. A changed endpoint or credential never loses
 * the jobs started before.
 */
export class AgentBus {
  readonly me: string;
  /** `addr \n token` → the connection. */
  private readonly connections = new Map<string, Promise<Bus>>();
  /** Exchanges under way, per connection key. */
  private readonly active = new Map<string, number>();
  private readonly jobs = new Map<string, AbEvent[]>();

  constructor(
    /** The default endpoint: the instance's. */
    private readonly where: () => Endpoint,
    private readonly emit: (ev: AbEvent) => void,
    opts: { me?: string; answerMs?: number } = {},
  ) {
    this.me = opts.me ?? ownName();
    this.answerMs = opts.answerMs ?? ANSWER_MS;
  }
  private readonly answerMs: number;

  /**
   * The daemon as mdhouse's agent at `ep`: registered if missing, its token minted. Retried after a
   * failure. A new endpoint or credential is a connection of its own; the old one keeps serving the
   * exchanges it started. A `lane` is a connection of its own too: a connection serves one topic at most.
   */
  private connect(ep: Endpoint = this.where(), lane = ''): Promise<Bus> {
    const key = `${ep.addr}\n${ep.token}${lane ? `\n${lane}` : ''}`;
    const known = this.connections.get(key);
    if (known) return known;
    const { addr: socket, token } = ep;
    const agent = (async () => {
      const owner = connectBus(socket, token);
      let minted: string;
      try {
        const rec = { name: this.me, kind: 'agent', descr: 'mdhouse — pages ask agents', tags: ['personal'], allow: ['@owner'] };
        // Look up the alias first so an existing paired record keeps its identity and policy.
        const existing = await owner.record(this.me).lookup().catch((err: unknown) => {
          if (!(err instanceof ClientError && err.status === 404)) throw err;
          return null;
        });
        if (!existing) {
          await owner.register(rec, { createOnly: true }).catch((err: unknown) => {
            if (!(err instanceof ClientError && err.status === 412)) throw err;
          });
        }
        const got = (await owner.request('POST', '/token', { name: existing?.name ?? this.me })) as { token?: unknown } | null;
        if (typeof got?.token !== 'string' || !got.token) throw new BusError(500, `agent bus gave no token for ${this.me}`);
        minted = got.token;
      } finally {
        await owner.close();
      }
      return connectBus(socket, minted, this.me);
    })();
    this.connections.set(key, agent);
    agent.catch(() => {
      if (this.connections.get(key) === agent) this.connections.delete(key);
    });
    for (const old of this.connections.keys()) {
      if (this.connections.size <= CONNECTIONS_KEPT) break;
      if (old !== key && !this.active.get(old)) this.connections.delete(old);
    }
    return agent;
  }

  /** Connected to `ep` (default: the instance's), or why not — in safe words. */
  async status(ep?: Endpoint): Promise<{ connected: boolean; error?: string }> {
    try {
      await this.connect(ep);
      return { connected: true };
    } catch (err) {
      return { connected: false, error: safeError(err) };
    }
  }

  /** Every agent this login may see at `ep`, mdhouse left out; the live ones first, A–Z. */
  async agents(ep?: Endpoint, defaults: string[] = []): Promise<BusAgent[]> {
    const d = await this.connect(ep);
    const { you } = await d.whoami();
    const now = Date.now();
    const agents: BusAgent[] = (((await d.records({ kind: 'agent' })) as Rec[] | null) ?? [])
      .filter((r) => r.kind === 'agent' && r.name !== you)
      .map((r) => ({ name: r.name, descr: r.descr ?? '', alive: isAlive(r, now) }))
      .sort((a, b) => Number(b.alive) - Number(a.alive) || a.name.localeCompare(b.name));
    const listed = new Map(agents.map((agent) => [agent.name, agent]));
    const aliases = [...new Set(defaults)].filter((name) => validTarget(name) && !listed.has(name));
    const resolved = await Promise.all(aliases.map((name) => d.record(name).lookup().catch(() => null)));
    for (const [index, name] of aliases.entries()) {
      const target = listed.get(resolved[index]?.name);
      if (target) (target.aliases ??= []).push(name);
    }
    return agents;
  }

  /** One JSON value of mdhouse's own key-value store at `ep` (default: the instance's); null when there is none. */
  async kvJson(name: string, ep?: Endpoint): Promise<Record<string, unknown> | null> {
    const d = await this.connect(ep);
    try {
      const got = await d.record(this.me).kv.get('json', name);
      return got.kind === 'json' ? got.value : null;
    } catch (err) {
      if (err instanceof KVNotFound) return null;
      throw err;
    }
  }

  /** Sets one JSON value of mdhouse's own key-value store at the instance endpoint. */
  async kvSet(name: string, value: Record<string, unknown>): Promise<void> {
    await (await this.connect()).record(this.me).kv.set('json', name, value as never, { mode: 'set' });
  }

  /** Deletes one JSON value of mdhouse's own key-value store; false when there was none. */
  async kvDelete(name: string): Promise<boolean> {
    return (await (await this.connect()).record(this.me).kv.delete('json', name)) === true;
  }

  /** The names of mdhouse's own JSON values that start with `prefix`. */
  async kvNames(prefix: string, ep?: Endpoint): Promise<string[]> {
    const d = await this.connect(ep);
    const listed: unknown = await d.record(this.me).kv.list();
    const json = typeof listed === 'object' && listed !== null && Array.isArray((listed as { json?: unknown }).json) ? (listed as { json: unknown[] }).json : [];
    return json.flatMap((e) => (typeof e === 'object' && e !== null && typeof (e as { name?: unknown }).name === 'string' && (e as { name: string }).name.startsWith(prefix) ? [(e as { name: string }).name] : []));
  }

  /** The schedules on mdhouse's own record at the instance endpoint. */
  async schedules(): Promise<Schedule[]> {
    return (await this.connect()).record(this.me).schedules.list();
  }

  /** A schedule on mdhouse's own record that sends to mdhouse itself; returns it. */
  async scheduleAdd(spec: Omit<ScheduleSpec, 'target'>): Promise<Schedule> {
    return (await (await this.connect()).record(this.me).schedules.add({ ...spec, target: this.me })).schedule;
  }

  /** Deletes one schedule of mdhouse's own record; false when there was none. */
  async scheduleDelete(id: string): Promise<boolean> {
    return (await this.connect()).record(this.me).schedules.delete(id);
  }

  /** One message to `to`, no answer awaited. */
  async tell(to: string, body: string): Promise<void> {
    await (await this.connect()).send(to, body, { topic: TOPIC });
  }

  /** One request to `to` and its answer's text; null when no answer came within `timeoutMs`. */
  async askOnce(to: string, body: string, timeoutMs: number, ep?: Endpoint): Promise<string | null> {
    const d = await this.connect(ep);
    const out = await d.call(to, body, { topic: TOPIC, timeout: timeoutMs });
    return out.kind === 'answer' ? out.message.body : null;
  }

  /** One line to mdhouse's own agent log at the instance endpoint; failures are dropped. */
  async agentLog(level: 'notice' | 'warning', text: string): Promise<void> {
    try {
      const d = await this.connect();
      await d.send('#bus', `write ${this.me} ${level} ${text}`);
    } catch {
      /* the journal line stays */
    }
  }

  /** Counts a long-lived user of the connection at `key`, so it is not dropped. */
  private hold(key: string, by: 1 | -1): void {
    const n = (this.active.get(key) ?? 0) + by;
    if (n > 0) this.active.set(key, n);
    else this.active.delete(key);
  }

  /**
   * Serves `o.topic` on the instance endpoint while `o.wanted()` and this process holds the control
   * lock; checked every tick. The lock alone cannot tell two processes with one agent name apart
   * (the daemon may grant it again to the same name), so the winner writes its nonce to `ctl.owner`
   * and stops when the nonce there is not its own, or when the lock cannot be extended; while the
   * lock is held under another nonce, no process takes it. Returns the stop, which releases the
   * lock it holds.
   */
  control(o: ControlServing): () => Promise<void> {
    const tickMs = o.tickMs ?? 20_000;
    const ttl = o.ttlMs ?? 60_000;
    const nonce = crypto.randomUUID();
    const lock = o.lock ?? CONTROL_LOCK;
    const ownerKey = `${lock}.owner`;
    const name = o.name ?? 'control';
    let cur: { key: string; d: Bus; abort: AbortController; done: Promise<void> } | null = null;
    let refused = '';
    let running: Promise<void> | null = null;
    let stopped = false;

    const halt = async (release: boolean, why: string) => {
      const c = cur;
      if (!c) return;
      cur = null;
      c.abort.abort();
      await c.done.catch(() => {});
      if (release) await c.d.record(this.me).locks.release(lock).catch(() => {});
      this.hold(c.key, -1);
      o.log(`${name}: stopped — ${why}`);
    };

    const step = async () => {
      const want = !stopped && o.wanted();
      const ep = this.where();
      const key = `${ep.addr}\n${ep.token}\n${name}`;
      if (cur && (!want || cur.key !== key)) await halt(true, want ? 'endpoint changed' : 'turned off');
      if (cur) {
        const rec = cur.d.record(this.me);
        const owner = await rec.kv.get('string', ownerKey).then((v) => (v.kind === 'string' ? String(v.value) : null), () => null);
        if (owner !== nonce) return halt(false, 'another mdhouse serves control');
        await rec.locks.extend(lock, ttl).catch((err: unknown) => halt(false, `lock lost: ${safeError(err)}`));
        return;
      }
      if (!want) return;
      // Its own connection: the SDK lets one connection serve one topic.
      const d = await this.connect(ep, name);
      const rec = d.record(this.me);
      const say = (why: string) => {
        if (refused !== why) o.log(why);
        refused = why;
      };
      const held = () => rec.locks.holders().then((hs) => hs.some((h) => h.name === lock));
      // A held lock under another process's nonce: it serves, whether or not the daemon would grant the lock to this name again.
      if (await held().catch(() => true)) {
        const owner = await rec.kv.get('string', ownerKey).then((v) => (v.kind === 'string' ? String(v.value) : null), () => null);
        if (owner !== null && owner !== nonce) return say(`${name}: served by another mdhouse`);
      }
      try {
        await rec.locks.tryAcquire(lock, { ttl });
      } catch (err) {
        return say((await held().catch(() => false)) ? `${name}: served by another mdhouse` : `${name}: not served — ${safeError(err)}`);
      }
      refused = '';
      try {
        await rec.kv.set('string', ownerKey, nonce, { mode: 'set' });
      } catch (err) {
        await rec.locks.release(lock).catch(() => {});
        throw err;
      }
      const abort = new AbortController();
      this.hold(key, 1);
      const done = d.serve(async (m) => (m.ask ? o.help : o.handle(m.from, m.body, m.envelope)), { topic: o.topic, workers: 1, signal: abort.signal, drainTimeout: 2_000 });
      cur = { key, d, abort, done };
      o.log(`${name}: serving topic ${o.topic}`);
      done
        .catch((err: unknown) => o.log(`${name}: serving ended — ${safeError(err)}`))
        .finally(() => {
          if (cur?.done !== done) return;
          cur = null;
          this.hold(key, -1);
          void rec.locks.release(lock).catch(() => {});
        });
    };

    const tick = () => {
      running ??= step()
        .catch((err: unknown) => o.log(`${name}: ${safeError(err)}`))
        .finally(() => {
          running = null;
        });
      return running;
    };
    void tick();
    const timer = setInterval(() => void tick(), tickMs);
    timer.unref?.();
    return async () => {
      stopped = true;
      clearInterval(timer);
      await running;
      await halt(true, 'shutdown');
    };
  }

  /** A job's events so far; null when it is not (or no longer) kept. */
  job(id: string): AbEvent[] | null {
    return this.jobs.get(id) ?? null;
  }

  /** Ask each target at `ep` (default: the instance's); returns the job id at once — the events follow through `emit`. */
  async ask(targets: string[], body: string, ep: Endpoint = this.where()): Promise<string> {
    const key = `${ep.addr}\n${ep.token}`;
    const d = await this.connect(ep);
    const job = crypto.randomUUID();
    this.jobs.set(job, []);
    while (this.jobs.size > JOBS_KEPT) this.jobs.delete(this.jobs.keys().next().value!);
    this.active.set(key, (this.active.get(key) ?? 0) + targets.length);
    for (const to of targets) void this.exchange(d, key, job, to, body);
    return job;
  }

  private note(job: string, to: string, kind: AbKind, body?: string): void {
    const ev: AbEvent = { job, to, kind, ...(body !== undefined ? { body } : {}), at: Date.now() };
    this.jobs.get(job)?.push(ev);
    this.emit(ev);
  }

  /**
   * One target, already counted in `active`: `sent` when handed to the client, then the client's call —
   * its ack, then the answer, done or timeout. A refused send follows `sent` with `error`.
   */
  private async exchange(d: Bus, key: string, job: string, to: string, body: string): Promise<void> {
    try {
      this.note(job, to, 'sent');
      const out = await d.call(to, body, { topic: TOPIC, timeout: this.answerMs, onAck: () => this.note(job, to, 'ack') });
      if (out.kind === 'answer') this.note(job, to, 'answer', out.message.body);
      else this.note(job, to, out.kind);
    } catch (err) {
      this.note(job, to, 'error', safeError(err));
    } finally {
      const n = (this.active.get(key) ?? 1) - 1;
      if (n > 0) this.active.set(key, n);
      else this.active.delete(key);
    }
  }
}

/** What a page can ask; the note is added to any of them, and is the whole request for `note`; for `dialog` and `flow` it is the step. */
export const AB_ACTIONS = ['updated', 'target', 'resolve', 'review', 'note', 'dialog', 'flow'] as const;
export type AbAction = (typeof AB_ACTIONS)[number];

const MARKUP = 'https://github.com/parf/mdhouse/blob/main/agents/agent-markup.md';
const PLAN_PROTOCOL = 'https://github.com/parf/mdhouse/blob/main/agents/plan-dialog.md';
const FLOW_PROTOCOL = 'https://github.com/parf/mdhouse/blob/main/agents/flow-steps.md';

/**
 * The message a page's request sends: the file by its absolute path, the page by its URL. A `dialog`
 * request names its step (the note) and the plan dialog protocol — `protocol`, the installed copy when known.
 */
export function requestText(action: AbAction, abs: string, url: string, note = '', protocol = PLAN_PROTOCOL): string {
  if (action === 'dialog') return `mdhouse: Plan dialog — step "${note.trim()}" in ${abs}. Follow ${protocol}, then reply.\nPage: ${url}`;
  const ask = {
    updated: `${abs} was updated — read it and reply.`,
    target: `Do the 🎯 items in ${abs}, then reply.`,
    resolve: `The questions in ${abs} are answered — carry the answers over, then reply.`,
    review: `Review ${abs} — write the findings into it in the markup of ${MARKUP}, then reply.`,
    note: `About ${abs}:`,
  }[action as Exclude<AbAction, 'dialog' | 'flow'>];
  return `mdhouse: ${ask}\nPage: ${url}${note.trim() ? `\n\n${note.trim()}` : ''}`;
}

/**
 * The message a Run Flow step sends: the project (or, for `resolve`, the issues file) by its absolute path, the
 * files the step writes when it has any, and the flow steps protocol — `protocol`, the installed copy when known.
 */
export function flowText(step: string, abs: string, url: string, outputs: string[], protocol = FLOW_PROTOCOL): string {
  const on = step === 'resolve' ? `on ${abs}` : `in the project ${abs}`;
  const out = outputs.length ? ` Write ${outputs.join(' and ')}.` : '';
  return `mdhouse: Run Flow — step "${step}" ${on}.${out} Follow ${protocol}, then reply.\nPage: ${url}`;
}

/** A bus name as a page may send it: an agent, a user or a group, at most 64 characters. */
export const validTarget = (n: unknown): n is string => typeof n === 'string' && n.length <= 64 && /^[#@]?[a-z0-9][a-z0-9._+@/-]*$/.test(n);
