/**
 * First launch (MW.2.3): on a daemon start with Agent Bus active and no instance endpoint or default agent, start a
 * dedicated assistant and make it the instance default, so Ask AI works without setup.
 *
 * Strict order: gate → discover → verify → lock → workspace → tmux → wait → wire. Nothing touches HOME, tmux or prefs
 * before the bus answered and tmux is on PATH; nothing is made without a managed session or a launcher with its
 * runtime. Every failure is a logged no-op; the retry is the next ordinary start.
 *
 * - The agent runs in session `mdhouse` on mdhouse's own tmux server (`tmux -L mdhouse`), never the user's.
 * - The session is bound to its agent by its `AGENT_BUS_ADDR` / `AGENT_BUS_NAME`; an agent is used only through that
 *   binding, and only as the bus shows it: an alive reader, through the names filter, that mdhouse may send to.
 * - The instruction goes once, to an agent this start launched under a name first launch has not wired before.
 * - Panes are never driven: no send-keys, no kill, no takeover.
 */
import { closeSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { BusError as ClientError, BusTimeout, BusUnreachable, type Bus } from 'ai-agent-bus-sdk';
import { accountSockets, AgentBus, BusError, connectBus, ownName, passes, safeError, validTarget } from './agent-bus';
import type { FirstLaunchRecord, FirstLaunchView, Prefs } from './prefs';

/** The workspace files module (`lib/first-launch-files.ts`). */
export interface FirstLaunchFiles {
  installedReference(): string;
  ensureWorkspace(home: string, ref?: string): Promise<{ dir: string; created: string[] }>;
  startupInstruction(ref: string): string;
}

export interface FirstLaunchOptions {
  prefs: Prefs;
  files: FirstLaunchFiles;
  home?: string;
  env?: NodeJS.ProcessEnv;
  log?: (line: string) => void;
  /** mdhouse's own bus name. */
  me?: string;
  /** The `tmux -L` server name; default `MDHOUSE_TMUX_SOCKET`, else `mdhouse`. */
  tmuxSocket?: string;
  verifyMs?: number;
  waitMs?: number;
  pollMs?: number;
}

export type FirstLaunchOutcome = { outcome: 'skipped' | 'gave-up'; reason: string } | { outcome: 'wired' | 'ready'; agent: string };

/** The dedicated tmux session. */
export const SESSION = 'mdhouse';

/** mdhouse's own tmux server (`tmux -L`): `MDHOUSE_TMUX_SOCKET`, else `mdhouse`. */
export const tmuxServer = (env: NodeJS.ProcessEnv = process.env): string => env.MDHOUSE_TMUX_SOCKET || 'mdhouse';

/** The command that attaches to the dedicated session. */
export const attachCommand = (env: NodeJS.ProcessEnv = process.env): string => `tmux -L ${tmuxServer(env)} attach -t ${SESSION}`;
/** Launcher and runtime pairs, in the order tried; the runtime is also the name's first part. */
export const LAUNCHERS = [
  { bin: 'ab-claude', runtime: 'claude' },
  { bin: 'ab-codex', runtime: 'codex' },
  { bin: 'ab-opencode', runtime: 'opencode' },
] as const;
export type Launcher = (typeof LAUNCHERS)[number];

/** The pairs whose launcher and runtime are both on `path`; `first` (a wired agent's runtime) leads. */
export function availableLaunchers(path: string, first = ''): Launcher[] {
  const ok = LAUNCHERS.filter((l) => Bun.which(l.bin, { PATH: path }) && Bun.which(l.runtime, { PATH: path }));
  return [...ok.filter((l) => l.runtime === first), ...ok.filter((l) => l.runtime !== first)];
}
const VERIFY_MS = 5_000;
const WAIT_MS = 120_000;
const POLL_MS = 1_000;
const TMUX_MS = 10_000;

/**
 * Which start this is: `fresh` (Bus not off, no instance endpoint, no default agents), `ours` (the endpoint and the
 * one default are what first launch wired), or why first launch stays out. Project overrides are not consulted.
 */
export function gate(ab: FirstLaunchView, prev: FirstLaunchRecord | null): { kind: 'fresh' | 'ours' } | { skip: string } {
  if (ab.stored === false) return { skip: 'agent bus is off' };
  if (!ab.socket && !ab.default.length) return { kind: 'fresh' };
  if (prev && ab.socket === prev.socket && ab.default.length === 1 && ab.default[0] === prev.agent) return { kind: 'ours' };
  return { skip: ab.socket && ab.socket !== prev?.socket ? 'instance endpoint is set' : 'default agents are set' };
}

/** The name first launch gives an agent of `runtime`: `#<runtime>/mdhouse`. */
export function agentName(runtime: string): string {
  return `#${runtime}/mdhouse`;
}

/** The launcher argv; `instruction` is the runtime's initial prompt: positional for Claude and Codex, `--prompt` for OpenCode. */
export function launcherArgs(bin: string, runtime: string, instruction: string | null): string[] {
  if (instruction === null) return [bin];
  return runtime === 'opencode' ? [bin, '--prompt', instruction] : [bin, instruction];
}

/**
 * The environment the tmux client runs with: no `TMUX` / `TMUX_PANE` (another server's), no `AGENT_BUS_*` (the
 * session mdhouse was started from). A tmux server it starts inherits exactly this.
 */
export function tmuxEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(env)) if (v !== undefined && !k.startsWith('AGENT_BUS_') && k !== 'TMUX' && k !== 'TMUX_PANE') out[k] = v;
  return out;
}

/**
 * Inside the pane: drops every `AGENT_BUS_*` but the two `new-session -e` set (a server started by someone else may
 * carry more), then runs the launcher.
 */
const SCRUB = 'for v in $(env | sed -n "s/^\\(AGENT_BUS_[A-Za-z0-9_]*\\)=.*/\\1/p"); do case $v in AGENT_BUS_ADDR|AGENT_BUS_NAME) ;; *) unset "$v" ;; esac; done; exec "$@"';

/** The `new-session` argv: detached, in `dir`, with the verified address and the name, the launcher behind the scrub. */
export function newSessionArgs(tmux: string, socket: string, dir: string, addr: string, name: string, launch: string[]): string[] {
  return [tmux, '-L', socket, 'new-session', '-d', '-s', SESSION, '-c', dir, '-e', `AGENT_BUS_ADDR=${addr}`, '-e', `AGENT_BUS_NAME=${name}`, '--', 'sh', '-c', SCRUB, 'sh', ...launch];
}

/** Runs `argv` with a deadline; its exit code, stdout and stderr. */
async function run(argv: string[], env: Record<string, string>, ms: number): Promise<{ code: number; out: string; err: string }> {
  const p = Bun.spawn(argv, { env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' });
  const timer = setTimeout(() => p.kill('SIGKILL'), ms);
  try {
    const [code, out, err] = await Promise.all([p.exited, new Response(p.stdout).text(), new Response(p.stderr).text()]);
    return { code, out, err: err.trim() };
  } finally {
    clearTimeout(timer);
  }
}

class BoundedOut extends Error {}

/** `p`, or a rejection after `ms`. */
function bounded<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new BoundedOut(`${what} timed out`)), ms)))]).finally(() => clearTimeout(timer));
}

/** A failure in log words: the bus's in safe words, a local one (the workspace, the lock) by its message. */
const why = (err: unknown): string =>
  err instanceof BoundedOut ? err.message : err instanceof BusError || err instanceof ClientError || err instanceof BusTimeout || err instanceof BusUnreachable ? safeError(err) : err instanceof Error ? err.message : String(err);

const pidAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as { code?: string }).code === 'EPERM';
  }
};

/**
 * The per-HOME lock: `<home>/.mdhouse-first-launch.lock`, created with O_EXCL and holding the pid. A lock naming a pid
 * that is gone is taken over once; one without a readable pid (its holder is still writing it) is held. Returns its
 * release, or null while another start holds it.
 */
export function takeLock(path: string): (() => void) | null {
  for (let i = 0; i < 2; i++) {
    try {
      const fd = openSync(path, 'wx', 0o600);
      writeSync(fd, String(process.pid));
      closeSync(fd);
      return () => {
        try {
          if (readFileSync(path, 'utf8') === String(process.pid)) unlinkSync(path);
        } catch {
          /* gone already */
        }
      };
    } catch (err) {
      if ((err as { code?: string }).code !== 'EEXIST') throw err;
      if (i) return null;
      let pid = NaN;
      try {
        pid = Number(readFileSync(path, 'utf8').trim());
      } catch {
        continue; // released meanwhile: try once more
      }
      if (!Number.isInteger(pid) || pid <= 0 || pidAlive(pid)) return null;
      try {
        unlinkSync(path);
      } catch {
        /* another start took it over first: the O_EXCL retry decides */
      }
    }
  }
  return null;
}

/** Runs first launch once; never throws. */
export async function firstLaunch(o: FirstLaunchOptions): Promise<FirstLaunchOutcome> {
  const say = o.log ?? ((line: string) => console.log(`mdhouse  first-launch: ${line}`));
  try {
    const out = await attempt(o, say);
    if ('reason' in out) say(`${out.outcome === 'skipped' ? 'skipped' : 'gave up'} — ${out.reason}`);
    else say(`${out.outcome === 'wired' ? 'wired Ask AI to' : 'Ask AI uses'} ${out.agent}`);
    return out;
  } catch (err) {
    const reason = why(err);
    say(`gave up — ${reason}`);
    return { outcome: 'gave-up', reason };
  }
}

/** The session's binding as `show-environment` prints it: its name when the address is `addr`, else null. */
export function boundName(shown: string, addr: string): string | null {
  const val = (k: string) => shown.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1] ?? null;
  const name = val('AGENT_BUS_NAME');
  return val('AGENT_BUS_ADDR') === addr && name && validTarget(name) ? name : null;
}

/** The first candidate socket whose daemon answers as the login, with its client; else why none did. */
async function verify(candidates: string[], ms: number): Promise<{ addr: string; owner: Bus } | { skip: string }> {
  let skip = 'no account socket';
  for (const addr of candidates) {
    const owner = connectBus(addr, '', '', ms);
    try {
      await bounded(owner.status(), ms, 'the agent bus');
      return { addr, owner };
    } catch (err) {
      skip = why(err);
      await owner.close().catch(() => {});
    }
  }
  return { skip };
}

async function attempt(o: FirstLaunchOptions, say: (line: string) => void): Promise<FirstLaunchOutcome> {
  const env = o.env ?? process.env;
  const prefs = o.prefs;
  const me = o.me ?? ownName();

  // 1 Gate.
  const prev = prefs.firstLaunch;
  const g = gate(prefs.agentBus, prev);
  if ('skip' in g) return { outcome: 'skipped', reason: g.skip };

  // 2 Discover and 3 verify: the wired endpoint, or each account socket in search order until one answers.
  const verifyMs = o.verifyMs ?? VERIFY_MS;
  const bus = await verify(g.kind === 'ours' ? [prev!.socket] : accountSockets(env), verifyMs);
  if ('skip' in bus) return { outcome: 'skipped', reason: bus.skip };
  const { addr, owner } = bus;
  try {
    say(`bus ready at ${addr}`);
    const path = env.PATH ?? '';
    const tmux = Bun.which('tmux', { PATH: path });
    if (!tmux) return { outcome: 'skipped', reason: 'tmux is not on PATH' };
    const socket = o.tmuxSocket ?? tmuxServer(env);
    const tenv = tmuxEnv(env);
    const where = `tmux -L ${socket} session ${SESSION}`;
    const tmuxRun = (...args: string[]) => run([tmux, '-L', socket, ...args], tenv, TMUX_MS);
    /** The managed session now: absent, or its bound name (null: not bound to this bus). */
    const session = async (): Promise<{ name: string | null } | null> => {
      if ((await tmuxRun('has-session', '-t', `=${SESSION}`)).code !== 0) return null;
      const shown = await tmuxRun('show-environment', '-t', `=${SESSION}`);
      return { name: shown.code === 0 ? boundName(shown.out, addr) : null };
    };
    const canonical = async (name: string): Promise<string | null> => {
      try {
        return (await owner.record(name).lookup()).name;
      } catch (err) {
        if (err instanceof ClientError && err.status === 404) return null;
        throw err;
      }
    };
    const alive = async (name: string) => {
      const records = ((await owner.records({ kind: 'agent' })) as Array<{ name: string; readers?: number }> | null) ?? [];
      const active = records.filter((r) => (r.readers ?? 0) > 0);
      if (active.some((r) => r.name === name)) return true;
      const resolved = await canonical(name);
      return resolved !== null && active.some((r) => r.name === resolved);
    };
    const waitMs = o.waitMs ?? WAIT_MS;
    /** Waits for `name` to have a reader while the session lasts: `alive`, `gone` (the session ended first) or `timeout`. */
    const wait = async (name: string): Promise<'alive' | 'gone' | 'timeout'> => {
      const until = Date.now() + waitMs;
      for (;;) {
        if (await alive(name)) return 'alive';
        if (!(await session())) return 'gone';
        if (Date.now() >= until) return 'timeout';
        await Bun.sleep(o.pollMs ?? POLL_MS);
      }
    };
    const stuck = (name: string): FirstLaunchOutcome => ({
      outcome: 'gave-up',
      reason: `${name} did not register within ${Math.round(waitMs / 1000)} s (tmux -L ${socket} attach -t ${SESSION} to look; kill-session -t ${SESSION} to retry)`,
    });
    const foreign: FirstLaunchOutcome = { outcome: 'gave-up', reason: `${where} is not bound to an agent on ${addr}` };

    // 4 Lock; then what is there decides what is needed, before anything is made.
    const home = o.home ?? homedir();
    const lockPath = join(home, '.mdhouse-first-launch.lock');
    const release = takeLock(lockPath);
    if (!release) return { outcome: 'skipped', reason: `another start holds ${lockPath}` };
    try {
      let found = await session();
      if (found && !found.name) return foreign;
      const pairs = availableLaunchers(path, g.kind === 'ours' ? prev!.agent.slice(1).split('/')[0] : '');
      if (!found && !pairs.length) return { outcome: 'skipped', reason: `no launcher with its runtime on PATH (${LAUNCHERS.map((l) => `${l.bin} + ${l.runtime}`).join(', ')})` };

      const ref = o.files.installedReference();
      const ws = await o.files.ensureWorkspace(home, ref);
      say(`workspace ${ws.dir} (created ${ws.created.length})`);

      // 5 The agent: the managed session's, else one launched pair after another until one registers.
      let name: string | null = null;
      if (found?.name) {
        say(`${where} is running — waiting for ${found.name}`);
        const got = await wait(found.name);
        if (got === 'timeout') return stuck(found.name);
        if (got === 'alive') name = found.name;
      }
      for (const l of name ? [] : pairs) {
        const want = g.kind === 'ours' && prev!.agent.startsWith(`#${l.runtime}/`) ? prev!.agent : agentName(l.runtime);
        // A reader under that name outside the session is someone else's: the launcher would be refused, and it is not ours.
        if (await alive(want)) {
          say(`${want} is live outside ${where} — not used`);
          continue;
        }
        const instruction = want === prev?.agent ? null : o.files.startupInstruction(ref);
        say(`starting ${l.bin} as ${want} in ${where}${instruction === null ? '' : ' with the startup instruction'}`);
        const made = await run(newSessionArgs(tmux, socket, ws.dir, addr, want, launcherArgs(l.bin, l.runtime, instruction)), tenv, TMUX_MS);
        if (made.code !== 0 && !/duplicate session/.test(made.err)) return { outcome: 'gave-up', reason: `tmux new-session failed (exit ${made.code})` };
        // Another start's session: waited for only when it is bound here.
        const target = made.code === 0 ? want : (found = await session())?.name;
        if (made.code !== 0) {
          if (!target) return found ? foreign : { outcome: 'gave-up', reason: `${where} ended as it started` };
          say(`${where} was started by another start — waiting for ${target}`);
        }
        const got = await wait(target!);
        if (got === 'timeout') return stuck(target!);
        if (got === 'alive') {
          name = target!;
          break;
        }
        say(`${l.bin} ended before ${target} registered`);
      }
      if (!name) return { outcome: 'gave-up', reason: 'no launcher started an agent' };

      if (!passes(name, prefs.agentBus.filter)) return { outcome: 'gave-up', reason: `${name} does not pass the agent names filter` };
      // mdhouse's own record must exist for the daemon to answer for it.
      const own = await new AgentBus(() => ({ addr, token: '' }), () => {}, { me }).status();
      if (!own.connected) return { outcome: 'gave-up', reason: own.error ?? 'the agent bus failed' };
      if (!(await owner.maySend(await canonical(me) ?? me, await canonical(name) ?? name))) return { outcome: 'gave-up', reason: `${me} may not send to ${name}` };

      // 7 Wire, unless a settings edit came first.
      if (g.kind === 'ours' && name === prev!.agent) return { outcome: 'ready', agent: name };
      const still = (now: FirstLaunchView, p: FirstLaunchRecord | null) => {
        const again = gate(now, p);
        return 'kind' in again && again.kind === g.kind && p?.agent === prev?.agent;
      };
      const wired = await prefs.wireFirstLaunch(still, { socket: addr, agent: name, at: new Date().toISOString() });
      return wired ? { outcome: 'wired', agent: name } : { outcome: 'skipped', reason: 'the settings changed meanwhile' };
    } finally {
      release();
    }
  } finally {
    await owner.close().catch(() => {});
  }
}
