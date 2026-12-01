import { afterEach, describe, expect, test } from 'bun:test';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import { accountSocket, MACOS_SOCKET_DIR } from '../src/lib/agent-bus';
import { agentName, attachCommand, firstLaunch, tmuxServer, gate, launcherArgs, newSessionArgs, SESSION, takeLock, tmuxEnv, type FirstLaunchOptions } from '../src/lib/first-launch';
import * as files from '../src/lib/first-launch-files';
import { Prefs } from '../src/lib/prefs';
import { testPort } from './ports';

const login = userInfo().username;
const ME = '#mdhouse@h';

/**
 * A fake `agent-busd` on the sandbox's account socket: identity/status (realm `box`), register, token, `/ls` (an agent
 * is alive while its name is in the alive file or in `extra`), and `/may-send`. Every request is recorded.
 */
function fakeDaemon(socket: string, aliveFile: string) {
  const seen: string[] = [];
  const extra = new Set<string>();
  /** Registered with no reader: a dormant reservation. */
  const dormant = new Set<string>();
  const st = { maySend: true };
  let me = ME;
  const server = Bun.serve({
    unix: socket,
    fetch: async (req) => {
      const url = new URL(req.url);
      const token = req.headers.get('x-agent-bus-token') ?? '';
      seen.push(`${req.method} ${url.pathname}`);
      if (url.pathname === '/identity') return Response.json({ protocol: 1, protocol_min: 1 });
      if (url.pathname === '/status') return Response.json({ you: token === 'tok' ? me : login, realm: 'box' });
      if (url.pathname === '/register') return Response.json(await req.json());
      if (url.pathname === '/token') {
        me = ((await req.json()) as { name: string }).name;
        return Response.json({ token: 'tok' });
      }
      if (url.pathname === '/ls') {
        const names = new Set([...(existsSync(aliveFile) ? readFileSync(aliveFile, 'utf8').split('\n').filter(Boolean) : []), ...extra]);
        return Response.json([...[...names].map((name) => ({ name, kind: 'agent', readers: 1 })), ...[...dormant].map((name) => ({ name, kind: 'agent', readers: 0 }))]);
      }
      if (url.pathname === '/may-send') return Response.json({ may_send: st.maySend, who: url.searchParams.get('who') });
      return new Response('not found', { status: 404 });
    },
  });
  return { seen, extra, dormant, st, stop: () => server.stop(true) };
}

/** The fake launcher: records its argv, cwd and bus environment, says it registered (unless FL_NOREG), then stays. */
const LAUNCHER = `#!/bin/sh
{ for a; do printf 'arg=%s\\n' "$a"; done
  printf 'cwd=%s\\naddr=%s\\nname=%s\\ntoken=%s\\nsession=%s\\n' "$(pwd)" "$AGENT_BUS_ADDR" "$AGENT_BUS_NAME" "\${AGENT_BUS_TOKEN-unset}" "\${AGENT_BUS_SESSION_FILE-unset}"
  echo ---; } >> "$FL_LOG"
case " $FL_EXIT " in *" $(basename "$0") "*) exit 1 ;; esac
[ -n "$FL_NOREG" ] || printf '%s\\n' "$AGENT_BUS_NAME" >> "$FL_ALIVE"
exec sleep 300
`;

let cleanup: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  for (const c of cleanup.reverse()) await c();
  cleanup = [];
});

/** Another start winning the race: makes the session (bound to FL_RACE_NAME, or not bound) right before a new-session. */
const TMUX_RACE = `#!/bin/sh
if [ -n "$FL_RACE" ] && [ "$3" = new-session ]; then
  if [ -n "$FL_RACE_NAME" ]; then /usr/bin/tmux "$1" "$2" new-session -d -s mdhouse -e "AGENT_BUS_ADDR=$FL_RACE_ADDR" -e "AGENT_BUS_NAME=$FL_RACE_NAME" sleep 300
  else /usr/bin/tmux "$1" "$2" new-session -d -s mdhouse sleep 300; fi
fi
exec /usr/bin/tmux "$@"
`;

const exe = (path: string, text: string) => {
  writeFileSync(path, text);
  chmodSync(path, 0o755);
};

async function world(opts: { launchers?: string[]; runtimes?: string[]; bus?: 'up' | 'none' | 'stale'; race?: boolean } = {}) {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'mdh-first-')));
  const home = join(base, 'home');
  const bin = join(base, 'bin');
  const socks = join(base, 'agent-bus');
  const tmuxTmp = join(base, 'tmux');
  for (const d of [home, bin, socks, tmuxTmp]) await mkdir(d, { recursive: true });
  const socket = join(socks, `user-${login}.sock`);
  const log = join(base, 'launcher.log');
  const alive = join(base, 'alive');
  for (const l of opts.launchers ?? ['ab-claude']) exe(join(bin, l), LAUNCHER);
  // a runtime only has to be on PATH
  for (const r of opts.runtimes ?? ['claude']) exe(join(bin, r), '#!/bin/sh\nexit 0\n');
  if (opts.race) exe(join(bin, 'tmux'), TMUX_RACE);
  const bus = opts.bus ?? 'up';
  const daemon = bus === 'up' ? fakeDaemon(socket, alive) : null;
  if (bus === 'stale') writeFileSync(socket, '');
  const tmuxSocket = `mdh-test-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
  const env: NodeJS.ProcessEnv = {
    PATH: `${bin}:/usr/bin:/bin`,
    HOME: home,
    MDHOUSE_AB_SOCKET_DIRS: socks,
    TMUX_TMPDIR: tmuxTmp,
    FL_LOG: log,
    FL_ALIVE: alive,
    // the session mdhouse was started from: none of it reaches the agent
    AGENT_BUS_TOKEN: 'leaked',
    AGENT_BUS_SESSION_FILE: '/leaked',
    AGENT_BUS_NAME: '#claude/caller@box',
    TMUX: '/tmp/other-server,1,0',
  };
  // A server someone else starts carries their environment: a bus credential among it.
  const tmux = (...args: string[]) => Bun.spawnSync(['/usr/bin/tmux', '-L', tmuxSocket, ...args], { env: { PATH: '/usr/bin:/bin', TMUX_TMPDIR: tmuxTmp, FL_LOG: log, FL_ALIVE: alive, AGENT_BUS_TOKEN: 'server-leak' } });
  /** A managed session as an earlier start left it: bound to `name` on this bus. */
  const bound = (name: string, addr = socket) => tmux('new-session', '-d', '-s', SESSION, '-e', `AGENT_BUS_ADDR=${addr}`, '-e', `AGENT_BUS_NAME=${name}`, 'sleep 300');
  const prefs = await Prefs.load(join(base, 'prefs.json'));
  const lines: string[] = [];
  const opt = (more: Partial<FirstLaunchOptions> = {}): FirstLaunchOptions => ({ prefs, files, home, env, me: ME, tmuxSocket, log: (l) => lines.push(l), waitMs: 5_000, pollMs: 50, verifyMs: 2_000, ...more });
  cleanup.push(async () => {
    tmux('kill-server');
    daemon?.stop();
    await rm(base, { recursive: true, force: true });
  });
  const launches = () => (existsSync(log) ? readFileSync(log, 'utf8').split('---\n').filter(Boolean) : []);
  return { base, home, bin, socket, socks, tmuxTmp, log, env, prefs, daemon, tmux, bound, tmuxSocket, lines, opt, launches, alive };
}

const untouched = (w: { home: string; tmux: (...a: string[]) => { exitCode: number } }) => {
  expect(existsSync(join(w.home, 'mdhouse'))).toBe(false);
  expect(existsSync(join(w.home, '.mdhouse-first-launch.lock'))).toBe(false);
  expect(w.tmux('has-session', '-t', `=${SESSION}`).exitCode).not.toBe(0);
};

describe('first launch — pieces', () => {
  test('the gate: on or auto, no instance endpoint, no default — or what first launch itself wired', () => {
    const prev = { socket: '/s', agent: '#claude/mdhouse@box', at: 't' };
    expect(gate({ stored: 'auto', socket: '', default: [] }, null)).toEqual({ kind: 'fresh' });
    expect(gate({ stored: true, socket: '', default: [] }, prev)).toEqual({ kind: 'fresh' });
    expect(gate({ stored: false, socket: '', default: [] }, null)).toEqual({ skip: 'agent bus is off' });
    expect(gate({ stored: false, socket: '/s', default: [prev.agent] }, prev)).toEqual({ skip: 'agent bus is off' });
    expect(gate({ stored: true, socket: '/other', default: [] }, null)).toEqual({ skip: 'instance endpoint is set' });
    expect(gate({ stored: true, socket: '', default: ['#codex/x@box'] }, null)).toEqual({ skip: 'default agents are set' });
    expect(gate({ stored: true, socket: '/s', default: [prev.agent] }, prev)).toEqual({ kind: 'ours' });
    expect(gate({ stored: true, socket: '/s', default: [prev.agent, '#codex/x@box'] }, prev)).toEqual({ skip: 'default agents are set' });
    expect(gate({ stored: true, socket: '/s', default: ['#codex/x@box'] }, prev)).toEqual({ skip: 'default agents are set' });
    expect(gate({ stored: true, socket: '/moved', default: [prev.agent] }, prev)).toEqual({ skip: 'instance endpoint is set' });
  });

  test('the name, the launcher argv, the scrubbed environment and the session argv', () => {
    expect(agentName('claude', 'Box.Example')).toBe('#claude/mdhouse@box.example');
    expect(launcherArgs('ab-claude', 'claude', 'Read and follow /r.')).toEqual(['ab-claude', 'Read and follow /r.']);
    expect(launcherArgs('ab-codex', 'codex', 'go')).toEqual(['ab-codex', 'go']);
    expect(launcherArgs('ab-opencode', 'opencode', 'go')).toEqual(['ab-opencode', '--prompt', 'go']);
    expect(launcherArgs('ab-claude', 'claude', null)).toEqual(['ab-claude']);
    expect(tmuxEnv({ PATH: '/b', AGENT_BUS_TOKEN: 't', AGENT_BUS_ADDR: 'a', TMUX: 'x', TMUX_PANE: '%1', HOME: '/h' })).toEqual({ PATH: '/b', HOME: '/h' });
    const argv = newSessionArgs('/usr/bin/tmux', 'mdhouse', '/h/mdhouse', '/s.sock', '#claude/mdhouse@box', ['ab-claude']);
    expect(argv.slice(0, 13)).toEqual(['/usr/bin/tmux', '-L', 'mdhouse', 'new-session', '-d', '-s', 'mdhouse', '-c', '/h/mdhouse', '-e', 'AGENT_BUS_ADDR=/s.sock', '-e', 'AGENT_BUS_NAME=#claude/mdhouse@box']);
    expect(argv.at(-1)).toBe('ab-claude');
    expect(argv).not.toContain('send-keys');
    expect([tmuxServer({}), tmuxServer({ MDHOUSE_TMUX_SOCKET: 'x' })]).toEqual(['mdhouse', 'x']);
    expect(attachCommand({})).toBe('tmux -L mdhouse attach -t mdhouse');
  });

  test('one account-socket search: macOS adds its socket directory; an empty override names no directory', () => {
    const env = { XDG_RUNTIME_DIR: '/rt' };
    expect(accountSocket(env, 'u', 'linux').tried).toEqual(['/rt/agent-bus/user-u.sock', '/run/agent-bus/user-u.sock']);
    expect(accountSocket(env, 'u', 'darwin').tried).toEqual(['/rt/agent-bus/user-u.sock', '/run/agent-bus/user-u.sock', `${MACOS_SOCKET_DIR}/user-u.sock`]);
    expect(accountSocket({ ...env, MDHOUSE_AB_SOCKET_DIRS: '/only' }, 'u', 'darwin').tried).toEqual(['/only/user-u.sock']);
    expect(accountSocket({ ...env, MDHOUSE_AB_SOCKET_DIRS: '' }, 'u', 'linux')).toMatchObject({ found: false, tried: [] });
  });

  test('the lock: one holder; a dead pid is taken over; a lock being written is held', async () => {
    const dir = await realpath(await mkdtemp(join(tmpdir(), 'mdh-lock-')));
    cleanup.push(() => rm(dir, { recursive: true, force: true }));
    const path = join(dir, 'l');
    const release = takeLock(path)!;
    expect(release).toBeFunction();
    expect(takeLock(path)).toBeNull();
    release();
    expect(existsSync(path)).toBe(false);
    const dead = Bun.spawnSync(['true']).pid;
    writeFileSync(path, String(dead));
    const again = takeLock(path);
    expect(again).toBeFunction();
    expect(readFileSync(path, 'utf8')).toBe(String(process.pid));
    again!();
    writeFileSync(path, '');
    expect(takeLock(path)).toBeNull();
  });
});

describe('first launch — against a fake bus, a fake launcher and a private tmux server', () => {
  test('a fresh configuration: workspace, one launch with the instruction, wired', async () => {
    const w = await world();
    const out = await firstLaunch(w.opt());
    expect(out).toEqual({ outcome: 'wired', agent: '#claude/mdhouse@box' });
    const ws = join(w.home, 'mdhouse');
    const ref = files.installedReference();
    expect(readFileSync(join(ws, 'AGENTS.md'), 'utf8')).toContain(`${files.startupInstruction(ref)}\n`);
    expect(files.startupInstruction(ref)).toContain(files.REPLY_ROUTE_RULE);
    expect(readFileSync(join(ws, 'CLAUDE.md'), 'utf8')).toBe('Read AGENTS.md.\n');
    const [one, ...more] = w.launches();
    expect(more).toEqual([]);
    expect(one).toContain(`arg=Read and follow ${ref}. ${files.REPLY_ROUTE_RULE}\n`);
    expect(one).toContain(`cwd=${ws}\n`);
    expect(one).toContain(`addr=${w.socket}\n`);
    expect(one).toContain('name=#claude/mdhouse@box\n');
    expect(one).toContain('token=unset\n');
    expect(one).toContain('session=unset\n');
    const ab = w.prefs.agentBus;
    expect([ab.socket, ab.default, ab.stored]).toEqual([w.socket, ['#claude/mdhouse@box'], 'auto']);
    expect(w.prefs.firstLaunch).toMatchObject({ socket: w.socket, agent: '#claude/mdhouse@box' });
    expect(existsSync(join(w.home, '.mdhouse-first-launch.lock'))).toBe(false);
    expect(w.daemon!.seen).toContain('GET /may-send');
    // the sandbox's directory only: never /run/agent-bus or $XDG_RUNTIME_DIR/agent-bus
    expect(accountSocket(w.env).tried).toEqual([w.socket]);
    expect(w.lines.at(-1)).toBe('wired Ask AI to #claude/mdhouse@box');
  });

  test('the next start finds its agent alive: no session, launch or instruction more', async () => {
    const w = await world();
    await firstLaunch(w.opt());
    const out = await firstLaunch(w.opt());
    expect(out).toEqual({ outcome: 'ready', agent: '#claude/mdhouse@box' });
    expect(w.launches()).toHaveLength(1);
    expect(w.tmux('list-sessions', '-F', '#{session_name}').stdout.toString()).toBe(`${SESSION}\n`);
  });

  test('its agent gone (the tmux server died): relaunched under the same name, without the instruction', async () => {
    const w = await world();
    await firstLaunch(w.opt());
    w.tmux('kill-server');
    writeFileSync(w.alive, '');
    const out = await firstLaunch(w.opt());
    expect(out).toEqual({ outcome: 'ready', agent: '#claude/mdhouse@box' });
    const launches = w.launches();
    expect(launches).toHaveLength(2);
    expect(launches[1]).not.toContain('arg=');
    expect(launches[1]).toContain('name=#claude/mdhouse@box\n');
  });

  test('concurrent starts: one session, one launch, one instruction', async () => {
    const w = await world();
    const outs = await Promise.all([firstLaunch(w.opt()), firstLaunch(w.opt()), firstLaunch(w.opt())]);
    expect(outs.filter((o) => o.outcome === 'wired')).toHaveLength(1);
    expect(outs.filter((o) => o.outcome === 'skipped' && /another start holds/.test(o.reason))).toHaveLength(2);
    expect(w.launches()).toHaveLength(1);
  });

  test('a session not bound to this bus is never waited on: no launch, its pane untouched', async () => {
    for (const make of [(w: Awaited<ReturnType<typeof world>>) => w.tmux('new-session', '-d', '-s', SESSION, 'sleep 300'), (w: Awaited<ReturnType<typeof world>>) => w.bound('#claude/mdhouse@box', '/other/bus.sock')]) {
      const w = await world();
      expect(make(w).exitCode).toBe(0);
      w.daemon!.extra.add('#claude/mdhouse@box');
      expect(await firstLaunch(w.opt())).toEqual({ outcome: 'gave-up', reason: `tmux -L ${w.tmuxSocket} session ${SESSION} is not bound to an agent on ${w.socket}` });
      expect(w.launches()).toEqual([]);
      expect(w.prefs.agentBus.default).toEqual([]);
      expect(w.tmux('list-panes', '-t', `=${SESSION}`, '-F', '#{pane_start_command} #{pane_dead}').stdout.toString().trim()).toBe('"sleep 300" 0');
    }
  });

  test('the agent of the managed session is reused whatever its runtime, before any launcher is chosen', async () => {
    const w = await world();
    expect(w.bound('#codex/mdhouse@box').exitCode).toBe(0);
    setTimeout(() => w.daemon!.extra.add('#codex/mdhouse@box'), 200);
    expect(await firstLaunch(w.opt())).toEqual({ outcome: 'wired', agent: '#codex/mdhouse@box' });
    expect(w.launches()).toEqual([]);
  });

  test('a managed session whose agent has no reader is waited for, never taken as alive', async () => {
    const w = await world();
    expect(w.bound('#codex/mdhouse@box').exitCode).toBe(0);
    w.daemon!.dormant.add('#codex/mdhouse@box');
    const out = await firstLaunch(w.opt({ waitMs: 300 }));
    expect(out.outcome).toBe('gave-up');
    expect('reason' in out && out.reason).toContain('#codex/mdhouse@box did not register within');
    expect(w.launches()).toEqual([]);
  });

  test('a same-named alive record without a managed session is not used: that name is passed over', async () => {
    const w = await world({ launchers: ['ab-claude', 'ab-codex'], runtimes: ['claude', 'codex'] });
    w.daemon!.extra.add('#claude/mdhouse@box');
    expect(await firstLaunch(w.opt())).toEqual({ outcome: 'wired', agent: '#codex/mdhouse@box' });
    const [one, ...more] = w.launches();
    expect(more).toEqual([]);
    expect(one).toContain('name=#codex/mdhouse@box\n');
    expect(w.lines).toContain(`#claude/mdhouse@box is live outside tmux -L ${w.tmuxSocket} session ${SESSION} — not used`);
    const only = await world();
    only.daemon!.extra.add('#claude/mdhouse@box');
    expect(await firstLaunch(only.opt())).toEqual({ outcome: 'gave-up', reason: 'no launcher started an agent' });
    expect(only.launches()).toEqual([]);
  });

  test('another start makes the session first: its bound agent is waited for; an unbound one is not', async () => {
    const w = await world({ race: true });
    setTimeout(() => w.daemon!.extra.add('#codex/mdhouse@box'), 200);
    const raced = await firstLaunch(w.opt({ env: { ...w.env, FL_RACE: '1', FL_RACE_ADDR: w.socket, FL_RACE_NAME: '#codex/mdhouse@box' } }));
    expect(raced).toEqual({ outcome: 'wired', agent: '#codex/mdhouse@box' });
    expect(w.launches()).toEqual([]);
    const v = await world({ race: true });
    expect(await firstLaunch(v.opt({ env: { ...v.env, FL_RACE: '1' } }))).toEqual({ outcome: 'gave-up', reason: `tmux -L ${v.tmuxSocket} session ${SESSION} is not bound to an agent on ${v.socket}` });
    expect(v.launches()).toEqual([]);
  });

  test('a tmux server someone else started: its other sessions untouched, its bus environment kept out of the agent', async () => {
    const w = await world();
    expect(w.tmux('new-session', '-d', '-s', 'theirs', 'sleep 300').exitCode).toBe(0);
    expect((await firstLaunch(w.opt())).outcome).toBe('wired');
    const [one] = w.launches();
    expect(one).toContain('token=unset\n');
    expect(one).toContain(`addr=${w.socket}\n`);
    expect(w.tmux('list-sessions', '-F', '#{session_name}').stdout.toString().split('\n').filter(Boolean).sort()).toEqual([SESSION, 'theirs']);
    expect(w.tmux('list-panes', '-t', '=theirs', '-F', '#{pane_start_command} #{pane_dead}').stdout.toString().trim()).toBe('"sleep 300" 0');
  });

  test('an agent that never registers: gave up, the session left alone, nothing saved', async () => {
    const w = await world();
    const out = await firstLaunch(w.opt({ env: { ...w.env, FL_NOREG: '1' }, waitMs: 500 }));
    expect(out.outcome).toBe('gave-up');
    expect('reason' in out && out.reason).toContain('#claude/mdhouse@box did not register within');
    expect(w.tmux('has-session', '-t', `=${SESSION}`).exitCode).toBe(0);
    expect([w.prefs.agentBus.socket, w.prefs.agentBus.default, w.prefs.firstLaunch]).toEqual(['', [], null]);
    // the next start waits for that session rather than launching into it
    const again = await firstLaunch(w.opt({ env: { ...w.env, FL_NOREG: '1' }, waitMs: 200 }));
    expect(again.outcome).toBe('gave-up');
    expect(w.launches()).toHaveLength(1);
  });

  test('a Settings edit during the wait wins', async () => {
    const w = await world();
    const run = firstLaunch(w.opt({ env: { ...w.env, FL_NOREG: '1' }, waitMs: 3_000 }));
    await Bun.sleep(300);
    await w.prefs.setAgentBus({ default: ['#codex/mine@box'] });
    w.daemon!.extra.add('#claude/mdhouse@box');
    expect(await run).toEqual({ outcome: 'skipped', reason: 'the settings changed meanwhile' });
    expect([w.prefs.agentBus.socket, w.prefs.agentBus.default, w.prefs.firstLaunch]).toEqual(['', ['#codex/mine@box'], null]);
  });

  test('the names filter and the send rule are checked before wiring', async () => {
    const w = await world();
    await w.prefs.setAgentBus({ filter: ['^codex'] });
    expect((await firstLaunch(w.opt())).outcome).toBe('gave-up');
    expect(w.prefs.firstLaunch).toBeNull();
    const v = await world();
    v.daemon!.st.maySend = false;
    const out = await firstLaunch(v.opt());
    expect(out).toEqual({ outcome: 'gave-up', reason: `${ME} may not send to #claude/mdhouse@box` });
    expect(v.prefs.agentBus.default).toEqual([]);
  });

  test('explicit settings: nothing happens', async () => {
    for (const patch of [{ enabled: false }, { socket: "/elsewhere.sock" }, { default: ["#codex/x@box"] }]) {
      const w = await world();
      await w.prefs.setAgentBus(patch);
      expect((await firstLaunch(w.opt())).outcome).toBe('skipped');
      untouched(w);
      expect(w.daemon!.seen).toEqual([]);
    }
  });

  test('no bus, a stale socket, no launcher with its runtime: no side effects at all', async () => {
    const none = await world({ bus: 'none' });
    expect(await firstLaunch(none.opt())).toEqual({ outcome: 'skipped', reason: 'no account socket' });
    untouched(none);
    const stale = await world({ bus: 'stale' });
    expect(await firstLaunch(stale.opt())).toEqual({ outcome: 'skipped', reason: 'the agent bus is unreachable' });
    untouched(stale);
    for (const [launchers, runtimes] of [[[], ['claude']], [['ab-claude', 'ab-codex'], ['opencode']]]) {
      const bare = await world({ launchers, runtimes });
      expect(await firstLaunch(bare.opt())).toEqual({ outcome: 'skipped', reason: 'no launcher with its runtime on PATH (ab-claude + claude, ab-codex + codex, ab-opencode + opencode)' });
      untouched(bare);
      expect(bare.prefs.agentBus.default).toEqual([]);
    }
  });

  test('a stale first socket: the next candidate is verified and used', async () => {
    const w = await world();
    const first = join(w.base, 'first');
    await mkdir(first);
    writeFileSync(join(first, `user-${login}.sock`), '');
    const env = { ...w.env, MDHOUSE_AB_SOCKET_DIRS: `${first}:${w.socks}` };
    expect(accountSocket(env).path).toBe(join(first, `user-${login}.sock`));
    expect(await firstLaunch(w.opt({ env }))).toEqual({ outcome: 'wired', agent: '#claude/mdhouse@box' });
    expect(w.prefs.agentBus.socket).toBe(w.socket);
    expect(w.launches()[0]).toContain(`addr=${w.socket}\n`);
  });

  test('Codex only on PATH: ab-codex with codex, named for Codex', async () => {
    const w = await world({ launchers: ['ab-codex'], runtimes: ['codex'] });
    expect(await firstLaunch(w.opt())).toEqual({ outcome: 'wired', agent: '#codex/mdhouse@box' });
    expect(w.launches()[0]).toContain('name=#codex/mdhouse@box\n');
  });

  test('a launcher without its runtime is passed over; one that ends early falls back to the next pair', async () => {
    const w = await world({ launchers: ['ab-claude', 'ab-codex', 'ab-opencode'], runtimes: ['codex', 'opencode'] });
    expect(await firstLaunch(w.opt({ env: { ...w.env, FL_EXIT: 'ab-codex' } }))).toEqual({ outcome: 'wired', agent: '#opencode/mdhouse@box' });
    const [codex, opencode, ...more] = w.launches();
    expect(more).toEqual([]);
    expect(codex).toContain('name=#codex/mdhouse@box\n');
    expect(opencode).toContain('name=#opencode/mdhouse@box\n');
    // each new agent gets the instruction; OpenCode as --prompt
    expect(codex).toContain('arg=Read and follow ');
    expect(opencode).toContain('arg=--prompt\narg=Read and follow ');
    expect(w.lines).toContain('ab-codex ended before #codex/mdhouse@box registered');
    const all = await world({ launchers: ['ab-claude'], runtimes: ['claude'] });
    expect(await firstLaunch(all.opt({ env: { ...all.env, FL_EXIT: 'ab-claude' } }))).toEqual({ outcome: 'gave-up', reason: 'no launcher started an agent' });
    expect(all.prefs.agentBus.default).toEqual([]);
  });

  test('a wired Codex agent is relaunched with Codex even though Claude comes first', async () => {
    const w = await world({ launchers: ['ab-claude', 'ab-codex'], runtimes: ['claude', 'codex'] });
    expect(await firstLaunch(w.opt({ env: { ...w.env, FL_EXIT: 'ab-claude' } }))).toEqual({ outcome: 'wired', agent: '#codex/mdhouse@box' });
    w.tmux('kill-server');
    writeFileSync(w.alive, '');
    expect(await firstLaunch(w.opt())).toEqual({ outcome: 'ready', agent: '#codex/mdhouse@box' });
    const relaunch = w.launches()[2]!;
    expect(relaunch).toContain('name=#codex/mdhouse@box\n');
    expect(relaunch).not.toContain('arg=');
  });

  test('a wired agent whose runtime is gone: the next pair is launched with the instruction and wired in its place', async () => {
    const w = await world({ launchers: ['ab-claude', 'ab-codex'], runtimes: ['claude', 'codex'] });
    expect((await firstLaunch(w.opt())).outcome).toBe('wired');
    w.tmux('kill-server');
    writeFileSync(w.alive, '');
    await rm(join(w.bin, 'claude'));
    expect(await firstLaunch(w.opt())).toEqual({ outcome: 'wired', agent: '#codex/mdhouse@box' });
    expect(w.launches()[1]).toContain('arg=Read and follow ');
    expect([w.prefs.agentBus.default, w.prefs.firstLaunch?.agent]).toEqual([['#codex/mdhouse@box'], '#codex/mdhouse@box']);
  });
});

describe('first launch — the serving daemon', () => {
  test('a service start (MDHOUSE_SERVICE=1) serves, then wires Ask AI in the background', async () => {
    const w = await world();
    const notes = join(w.base, 'notes');
    await mkdir(notes);
    const cfg = join(w.base, 'cfg');
    const run = join(w.base, 'run');
    await mkdir(run);
    const port = testPort(61996);
    const env: Record<string, string> = {
      ...(w.env as Record<string, string>),
      XDG_CONFIG_HOME: cfg,
      XDG_RUNTIME_DIR: run,
      XDG_STATE_HOME: join(w.base, 'state'),
      MDHOUSE_SERVICE: '1',
      USER: login,
      MDHOUSE_TMUX_SOCKET: w.tmuxSocket,
    };
    const proc = Bun.spawn([process.execPath, join(import.meta.dir, '../src/cli.ts'), notes, '--fg', '--port', String(port)], { env, stdout: 'pipe', stderr: 'pipe' });
    cleanup.push(async () => {
      proc.kill('SIGKILL');
      await proc.exited;
    });
    // Collected as it comes; a read is never dropped for a deadline.
    let out = '';
    void (async () => {
      for await (const chunk of proc.stdout) out += new TextDecoder().decode(chunk);
    })();
    const deadline = Date.now() + 20_000;
    while (!/first-launch: (wired|gave up|skipped)/.test(out) && Date.now() < deadline) await Bun.sleep(100);
    expect(out).toContain(`mdhouse  http://127.0.0.1:${port}`);
    expect(out).toContain('mdhouse  first-launch: wired Ask AI to #claude/mdhouse@box');
    expect(out.indexOf('first-launch:')).toBeGreaterThan(out.indexOf(`127.0.0.1:${port}`));
    expect((await fetch(`http://127.0.0.1:${port}/`)).ok).toBe(true);
    const saved = JSON.parse(readFileSync(join(cfg, 'mdhouse', 'prefs.json'), 'utf8')) as { agentBus: { socket: string; default: string[]; enabled: unknown }; abFirstLaunch: { agent: string } };
    expect([saved.agentBus.socket, saved.agentBus.default, saved.agentBus.enabled, saved.abFirstLaunch.agent]).toEqual([w.socket, ['#claude/mdhouse@box'], 'auto', '#claude/mdhouse@box']);
    expect(w.launches()).toHaveLength(1);
  }, 30_000);
});
