// bun scripts/first-launch-smoke.ts [--src <checkout>] [--out <dir>] [--only <case,…>] [--no-browser]
//
// End-to-end acceptance of first-launch Ask AI setup (MW.2.3). Every case runs in a sandbox of its
// own: a temp HOME, XDG_CONFIG_HOME and XDG_RUNTIME_DIR, MDHOUSE_AB_SOCKET_DIRS naming only the
// sandbox's socket dir, a private tmux server (TMUX_TMPDIR + MDHOUSE_TMUX_SOCKET), an environment
// built from scratch (no inherited AGENT_BUS_* or TMUX), and fake ab-claude/ab-codex/ab-opencode on
// PATH that serve through `agent-bus run` with no provider. The bus is a real agent-busd started by
// this script on its own socket and database.
//
// The browser case needs Chrome: run it under safe-smoke and it uses CDP_PORT —
//   bun scripts/safe-smoke.ts --fixtures <dir> --cdp --timeout 900 -- bun scripts/first-launch-smoke.ts --out <dir>
// safe-smoke's own mdhouse is not used; each case starts its own on a free port in 62000–62999.
//
// Safety:
// - Every child runs under `timeout --kill-after`, detached in a process group whose pgid is the captured
//   pid. Teardown signals only those groups, kills only the tmux servers it created (by their socket
//   path in its own TMUX_TMPDIR) and removes only the dirs it created. Nothing is chosen by port.
// - Port 7777 is refused; a busy port is skipped, never freed.
// - Unix socket paths are limited to 108 bytes (sun_path), so socket dirs (bus, XDG_RUNTIME_DIR, tmux)
//   are short `mkdtemp('/tmp/mdhfl-')` dirs; the rest lives under the system temp dir.
// - The real HOME's `mdhouse/` and lock file, and the real `tmux -L mdhouse` socket, are compared
//   before and after; the bus-absent and fresh cases run mdhouse under strace and fail on any access
//   to the real agent-bus socket dirs.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { appendFileSync, chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir, userInfo } from 'node:os';
import { dirname, join, resolve } from 'node:path';

// ---------------------------------------------------------------- options

const args = process.argv.slice(2);
const opt = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const SRC = realpathSync(resolve(opt('--src') ?? join(import.meta.dir, '..')));
const OUT = resolve(opt('--out') ?? mkdtempSync(join(tmpdir(), 'first-launch-smoke-out-')));
const ONLY = opt('--only')?.split(',').filter(Boolean) ?? null;
const BROWSER = !args.includes('--no-browser');
const CDP_PORT = process.env.CDP_PORT;
mkdirSync(OUT, { recursive: true });

const LOGIN = userInfo().username;
const LIVE_PORT = 7777;
const RUN_LIMIT_S = 1500;
/** W1: agent wait cap 120 s, whole first launch ~150 s. */
const GAVE_UP_MS = 170_000;
const WIRED_MS = 60_000;
const SKIP_MS = 20_000;
const REFERENCE = realpathSync(join(SRC, 'agents', 'README.md'));
/** The instruction as the code under test builds it; the checks below also look for each required sentence on their own. */
const { startupInstruction } = (await import(join(SRC, 'src', 'lib', 'first-launch-files.ts'))) as { startupInstruction: (ref: string) => string };
const INSTRUCTION = startupInstruction(REFERENCE);
const READ_REF = `Read and follow ${REFERENCE}.`;
const REPLY_ROUTE = 'Always answer user requests received through Agent Bus through Agent Bus on the request’s return route, including topic and tag.';
const LINE = 'mdhouse  first-launch: ';

const which = (cmd: string): string => {
  const r = spawnSync('which', [cmd], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} not on PATH`);
  return realpathSync(r.stdout.trim());
};
const TOOL = { bun: realpathSync(process.execPath), tmux: which('tmux'), agentBus: which('agent-bus'), agentBusd: which('agent-busd'), strace: which('strace'), timeout: which('timeout') };

// ---------------------------------------------------------------- results

type Result = { case: string; check: string; ok: boolean; detail: string };
const results: Result[] = [];
const say = (s: string): void => {
  console.log(s);
  appendFileSync(join(OUT, 'run.log'), `${s}\n`);
};
function check(c: string, name: string, ok: boolean, detail: unknown = ''): boolean {
  const d = typeof detail === 'string' ? detail : JSON.stringify(detail);
  results.push({ case: c, check: name, ok, detail: d });
  say(`${ok ? '✅' : '❌'} ${c}: ${name}${d ? ` — ${d.slice(0, 400)}` : ''}`);
  return ok;
}

// ---------------------------------------------------------------- ownership and teardown

const groups = new Set<number>();
const tmuxServers = new Set<string>(); // socket paths in our own TMUX_TMPDIRs
const ownDirs = new Set<string>();
let tearingDown = false;

const alive = (pid: number): boolean => {
  try {
    process.kill(-pid, 0);
    return true;
  } catch {
    return false;
  }
};

async function stopGroup(pid: number, ms = 5000): Promise<void> {
  if (!groups.has(pid)) return;
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {}
  const end = Date.now() + ms;
  while (alive(pid) && Date.now() < end) await Bun.sleep(100);
  if (alive(pid)) {
    try {
      process.kill(-pid, 'SIGKILL');
    } catch {}
    await Bun.sleep(200);
  }
  if (!alive(pid)) groups.delete(pid);
}

function killTmux(sock: string): void {
  if (!tmuxServers.has(sock)) return;
  if (existsSync(sock)) spawnSync(TOOL.timeout, ['--kill-after=2s', '5s', TOOL.tmux, '-S', sock, 'kill-server'], { env: { PATH: '/usr/bin:/bin' } });
  tmuxServers.delete(sock);
}

async function teardown(): Promise<void> {
  if (tearingDown) return;
  tearingDown = true;
  for (const pid of [...groups]) await stopGroup(pid);
  for (const sock of [...tmuxServers]) killTmux(sock);
  for (const pid of [...groups]) say(`❌ teardown: group ${pid} survived SIGKILL`);
  for (const d of ownDirs) rmSync(d, { recursive: true, force: true });
}

const deadline = setTimeout(async () => {
  say(`❌ run: whole-run limit ${RUN_LIMIT_S}s reached`);
  check('run', 'finished within the limit', false);
  await teardown();
  process.exit(124);
}, RUN_LIMIT_S * 1000);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.on(sig, async () => {
    await teardown();
    process.exit(130);
  });
}

/** Starts argv under `timeout --kill-after` in a process group of its own; the group is ours. */
function startOwned(argv: string[], env: Record<string, string>, log: string, limitS: number, cwd?: string): ChildProcess {
  const child = spawn(TOOL.timeout, ['--kill-after=5s', `${limitS}s`, ...argv], {
    env,
    cwd,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (!child.pid) throw new Error(`could not start ${argv[0]}`);
  groups.add(child.pid);
  const write = (b: Buffer) => appendFileSync(log, b);
  child.stdout!.on('data', write);
  child.stderr!.on('data', write);
  child.on('exit', () => {
    if (!alive(child.pid!)) groups.delete(child.pid!);
  });
  return child;
}

/** A bounded synchronous command. */
function run(argv: string[], env: Record<string, string>, limitS = 20, cwd?: string): { code: number | null; out: string } {
  const r = spawnSync(TOOL.timeout, ['--kill-after=2s', `${limitS}s`, ...argv], { env, cwd, encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

// ---------------------------------------------------------------- shared tools: PATH dirs, the fake launcher

const TOOLS = mkdtempSync(join(tmpdir(), 'first-launch-tools-'));
ownDirs.add(TOOLS);
const TOOLBIN = join(TOOLS, 'bin');
mkdirSync(TOOLBIN);
symlinkSync(TOOL.bun, join(TOOLBIN, 'bun'));
symlinkSync(TOOL.tmux, join(TOOLBIN, 'tmux'));
symlinkSync(TOOL.agentBus, join(TOOLBIN, 'agent-bus'));
const RECORD = join(TOOLS, 'record.ts');
writeFileSync(
  RECORD,
  `import { appendFileSync } from 'node:fs';
const [log, launcher, ...rest] = process.argv.slice(2);
appendFileSync(log!, JSON.stringify({
  launcher, args: rest, cwd: process.cwd(), pid: process.ppid, at: Date.now(),
  name: process.env.AGENT_BUS_NAME ?? null, addr: process.env.AGENT_BUS_ADDR ?? null,
  abEnv: Object.keys(process.env).filter((k) => k.startsWith('AGENT_BUS_')).sort(),
  tmux: process.env.TMUX ?? null,
}) + '\\n');
`,
);
const ANSWER = join(TOOLS, 'answer.sh');
writeFileSync(ANSWER, '#!/bin/sh\necho "fake-answer: request received"\n');
chmodSync(ANSWER, 0o755);

// ---------------------------------------------------------------- sandboxes

interface Sandbox {
  name: string;
  /** Long-path files: HOME, config, notes, logs. */
  base: string;
  /** Short dir for unix sockets (108-byte sun_path). */
  short: string;
  home: string;
  cfg: string;
  run: string;
  abDir: string;
  tmuxDir: string;
  tmuxName: string;
  notes: string;
  shims: string;
  launchLog: string;
  modeFile: string;
  sock: string;
  env: Record<string, string>;
  bus: number | null;
  busPid: number | null;
}

const PAIRS = [
  ['ab-claude', 'claude'],
  ['ab-codex', 'codex'],
  ['ab-opencode', 'opencode'],
] as const;

/**
 * `launchers: false` puts no ab-* on PATH; `runtimes` lists the runtime stubs placed beside them (all by default).
 * Per-launcher behavior comes from the mode file, one `ab-<x>=<serve|hang|exit>` per line (default serve).
 */
function sandbox(name: string, o: { launchers?: boolean; runtimes?: string[] } = {}): Sandbox {
  const base = mkdtempSync(join(tmpdir(), `first-launch-${name}-`));
  const short = mkdtempSync('/tmp/mdhfl-');
  ownDirs.add(base);
  ownDirs.add(short);
  const sb = {
    name,
    base,
    short,
    home: join(base, 'home'),
    cfg: join(base, 'cfg'),
    run: join(short, 'r'),
    abDir: join(short, 'ab'),
    tmuxDir: join(short, 't'),
    tmuxName: 'mdh-smoke',
    notes: join(base, 'notes'),
    shims: join(base, 'shims'),
    launchLog: join(base, 'launches.jsonl'),
    modeFile: join(base, 'fake-mode'),
    sock: join(short, 'ab', `user-${LOGIN}.sock`),
    bus: null,
    busPid: null,
  } as Omit<Sandbox, 'env'> as Sandbox;
  for (const d of [sb.home, sb.cfg, sb.run, sb.abDir, sb.tmuxDir, sb.notes, sb.shims]) mkdirSync(d, { recursive: true, mode: 0o700 });
  writeFileSync(join(sb.notes, 'a.md'), '# Notes\n\nA first-launch smoke document.\n');
  writeFileSync(sb.launchLog, '');
  for (const [l, rt] of PAIRS) {
    const p = join(sb.shims, l);
    writeFileSync(
      p,
      `#!/bin/sh
# Fake ${l}: records the start, then serves on the sandbox bus through agent-bus run — no provider.
"${TOOL.bun}" "${RECORD}" "${sb.launchLog}" "${l}" "$@" || exit 1
mode=$(sed -n 's/^${l}=//p' "${sb.modeFile}" 2>/dev/null)
[ "$mode" = hang ] && exec sleep 3600
[ "$mode" = exit ] && exit 1
exec "${TOOL.agentBus}" --addr="$AGENT_BUS_ADDR" run --allow=@owner "$AGENT_BUS_NAME" "${ANSWER}"
`,
    );
    chmodSync(p, 0o755);
    if (o.runtimes === undefined || o.runtimes.includes(rt)) setRuntime(sb, rt, true);
  }
  const path = [...(o.launchers === false ? [] : [sb.shims]), TOOLBIN, '/usr/bin', '/bin'].join(':');
  sb.env = {
    HOME: sb.home,
    USER: LOGIN,
    LOGNAME: LOGIN,
    PATH: path,
    LANG: process.env.LANG ?? 'C.UTF-8',
    TERM: 'xterm-256color',
    XDG_CONFIG_HOME: sb.cfg,
    XDG_RUNTIME_DIR: sb.run,
    MDHOUSE_AB_SOCKET_DIRS: sb.abDir,
    TMUX_TMPDIR: sb.tmuxDir,
    MDHOUSE_TMUX_SOCKET: sb.tmuxName,
  };
  // tmux -L <name> puts its socket at $TMUX_TMPDIR/tmux-<uid>/<name>
  tmuxServers.add(tmuxSock(sb));
  return sb;
}

/** Places or removes a runtime stub (`claude`, `codex`, `opencode`) beside the launchers; it is never run. */
function setRuntime(sb: Sandbox, rt: string, on: boolean): void {
  const p = join(sb.shims, rt);
  if (!on) return void rmSync(p, { force: true });
  writeFileSync(p, `#!/bin/sh\necho "fake ${rt}: not a provider" >&2\nexit 1\n`);
  chmodSync(p, 0o755);
}
const setModes = (sb: Sandbox, modes: Record<string, 'serve' | 'hang' | 'exit'>): void =>
  writeFileSync(
    sb.modeFile,
    Object.entries(modes)
      .map(([l, m]) => `${l}=${m}\n`)
      .join(''),
  );

/** Runs `agent-bus run <name>` (the fake answer) as an owned group: an agent alive outside any tmux session. */
function outsideAgent(sb: Sandbox, name: string): ChildProcess {
  return startOwned([TOOL.agentBus, `--addr=${sb.sock}`, 'run', '--allow=@owner', name, ANSWER], { HOME: sb.home, PATH: '/usr/bin:/bin', USER: LOGIN, LOGNAME: LOGIN }, join(sb.base, 'outside-agent.log'), RUN_LIMIT_S);
}

/** Binds `path` in a process of our own, then SIGKILLs it: the socket file stays with no listener. */
async function staleSocket(sb: Sandbox, path: string): Promise<void> {
  const holder = startOwned([TOOL.bun, '-e', `Bun.listen({ unix: ${JSON.stringify(path)}, socket: { data() {} } }); setInterval(() => {}, 1000);`], sb.env, join(sb.base, 'holder.log'), 60);
  const end = Date.now() + 5000;
  while (!existsSync(path) && Date.now() < end) await Bun.sleep(100);
  await Bun.sleep(200);
  try {
    process.kill(-holder.pid!, 'SIGKILL');
  } catch {}
  const gone = Date.now() + 3000;
  while (alive(holder.pid!) && Date.now() < gone) await Bun.sleep(50);
  if (!alive(holder.pid!)) groups.delete(holder.pid!);
}

async function realm(sb: Sandbox): Promise<string> {
  return String((await busGet(sb, '/status')).realm);
}

async function waitAgent(sb: Sandbox, name: string, ms = 10_000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if ((await busAgents(sb, name)).some((a) => (a.readers ?? 0) > 0)) return true;
    await Bun.sleep(300);
  }
  return false;
}

const tmuxSock = (sb: Sandbox, name = sb.tmuxName): string => join(sb.tmuxDir, `tmux-${process.getuid!()}`, name);

async function startBus(sb: Sandbox): Promise<void> {
  const db = join(sb.base, 'bus.db');
  const child = startOwned(
    [TOOL.agentBusd, '--create', '--db', db, '--owner', LOGIN, '--socket', join(sb.abDir, 'bus.sock'), '--addr', '127.0.0.1:0', '--dashboard', ''],
    { HOME: sb.home, PATH: '/usr/bin:/bin', USER: LOGIN, LOGNAME: LOGIN },
    join(sb.base, 'busd.log'),
    RUN_LIMIT_S,
    sb.base,
  );
  sb.busPid = child.pid!;
  const end = Date.now() + 15_000;
  while (Date.now() < end) {
    if (existsSync(sb.sock)) {
      const st = await busGet(sb, '/status').catch(() => null);
      if (st) return;
    }
    await Bun.sleep(150);
  }
  throw new Error(`${sb.name}: agent-busd did not come up — ${readFileSync(join(sb.base, 'busd.log'), 'utf8').slice(-400)}`);
}

async function stopBus(sb: Sandbox): Promise<void> {
  if (sb.busPid) await stopGroup(sb.busPid);
  sb.busPid = null;
}

async function busGet(sb: Sandbox, path: string): Promise<any> {
  const res = await fetch(`http://bus${path}`, { unix: sb.sock, signal: AbortSignal.timeout(5000) } as RequestInit);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

async function busAgents(sb: Sandbox, name: string): Promise<{ name: string; readers?: number }[]> {
  const r = run([TOOL.agentBus, `--addr=${sb.sock}`, 'ls'], { HOME: sb.home, PATH: '/usr/bin:/bin', USER: LOGIN }, 15);
  try {
    return (JSON.parse(r.out) as { name: string; readers?: number }[]).filter((a) => a.name === name);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------- mdhouse instances

let nextPort = 62000 + Math.floor(Math.random() * 800);
async function freePort(): Promise<number> {
  for (let i = 0; i < 200; i++) {
    const p = nextPort++;
    if (p === LIVE_PORT || p > 62999) continue;
    try {
      const s = Bun.listen({ hostname: '127.0.0.1', port: p, socket: { data() {} } });
      s.stop(true);
      return p;
    } catch {}
  }
  throw new Error('no free port in 62000–62999');
}

interface Md {
  sb: Sandbox;
  port: number;
  pid: number;
  log: string;
  base: string;
}

async function startMd(sb: Sandbox, o: { tag: string; env?: Record<string, string>; strace?: string; port?: number }): Promise<Md> {
  const port = o.port ?? (await freePort());
  if (port === LIVE_PORT) throw new Error('refusing :7777');
  const log = join(sb.base, `md-${o.tag}.log`);
  const argv = [TOOL.bun, join(SRC, 'src', 'cli.ts'), sb.notes, '--port', String(port), '--fg'];
  const full = o.strace ? [TOOL.strace, '-f', '-qq', '-e', 'trace=%file,connect', '-o', o.strace, ...argv] : argv;
  const child = startOwned(full, { ...sb.env, ...(o.env ?? {}) }, log, RUN_LIMIT_S, sb.home);
  const md = { sb, port, pid: child.pid!, log, base: `http://127.0.0.1:${port}` };
  const end = Date.now() + 25_000;
  while (Date.now() < end) {
    if (!alive(md.pid)) throw new Error(`${sb.name}/${o.tag}: mdhouse exited — ${tail(log)}`);
    const roots = await getJson(md, '/api/roots').catch(() => null);
    if (roots) {
      // the server on this port must be ours: its first root is this sandbox's notes
      if (realpathSync(roots.roots[0].path) !== realpathSync(sb.notes)) throw new Error(`${sb.name}: port ${port} serves ${roots.roots[0].path}, not ours`);
      return md;
    }
    await Bun.sleep(200);
  }
  throw new Error(`${sb.name}/${o.tag}: mdhouse did not come up on ${port} — ${tail(log)}`);
}

const stopMd = (md: Md): Promise<void> => stopGroup(md.pid);
const tail = (f: string, n = 600): string => (existsSync(f) ? readFileSync(f, 'utf8').slice(-n) : '');
const flLines = (md: Md): string[] =>
  (existsSync(md.log) ? readFileSync(md.log, 'utf8') : '')
    .split('\n')
    .filter((l) => l.includes(LINE))
    .map((l) => l.slice(l.indexOf(LINE) + LINE.length));

async function getJson(md: Md, path: string): Promise<any> {
  const res = await fetch(md.base + path, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

/** Waits for a first-launch line matching `re`; returns it or null. */
async function waitLine(md: Md, re: RegExp, ms: number): Promise<string | null> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const hit = flLines(md).find((l) => re.test(l));
    if (hit) return hit;
    await Bun.sleep(250);
  }
  return null;
}
/** The last line of every first launch: wired now, already wired (`Ask AI uses`), skipped or gave up. */
const OUTCOME = /^(wired Ask AI to |Ask AI uses |skipped — |gave up — )/;

async function serves(md: Md): Promise<boolean> {
  const res = await fetch(`${md.base}/`, { signal: AbortSignal.timeout(5000) }).catch(() => null);
  return !!res?.ok;
}

// ---------------------------------------------------------------- observations

const prefsPath = (sb: Sandbox): string => join(sb.cfg, 'mdhouse', 'prefs.json');
const prefsText = (sb: Sandbox): string | null => (existsSync(prefsPath(sb)) ? readFileSync(prefsPath(sb), 'utf8') : null);
const prefs = (sb: Sandbox): any => JSON.parse(prefsText(sb) ?? '{}');
const launches = (sb: Sandbox): any[] =>
  readFileSync(sb.launchLog, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
function sessions(sb: Sandbox, name = sb.tmuxName): { name: string; id: string; pid: string }[] {
  const sock = tmuxSock(sb, name);
  if (!existsSync(sock)) return [];
  const r = run([TOOL.tmux, '-S', sock, 'list-sessions', '-F', '#{session_name} #{session_id} #{pid}'], { PATH: '/usr/bin:/bin', HOME: sb.home }, 5);
  if (r.code !== 0) return [];
  return r.out
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [n, id, pid] = l.split(' ');
      return { name: n!, id: id!, pid: pid! };
    });
}
const ws = (sb: Sandbox): string => join(sb.home, 'mdhouse');
const nothingSaved = (c: string, sb: Sandbox, before: string | null): void => {
  check(c, 'prefs unchanged — no default saved', prefsText(sb) === before, { before, after: prefsText(sb) });
};

// The real account's state, compared at the end.
const REAL_TMUX = join(process.env.TMUX_TMPDIR || '/tmp', `tmux-${process.getuid!()}`, 'mdhouse');
const realState = (): string =>
  JSON.stringify(
    [join(homedir(), 'mdhouse'), join(homedir(), '.mdhouse-first-launch.lock'), REAL_TMUX].map((p) => {
      try {
        const s = lstatSync(p);
        return [p, s.mtimeMs, s.ino];
      } catch {
        return [p, null];
      }
    }),
  );
const REAL_BUS_DIRS = ['/run/agent-bus', ...(process.env.XDG_RUNTIME_DIR ? [`${process.env.XDG_RUNTIME_DIR}/agent-bus`] : [`/run/user/${process.getuid!()}/agent-bus`])];
function realBusTouches(trace: string): string[] {
  if (!existsSync(trace)) return [`no trace at ${trace}`];
  return readFileSync(trace, 'utf8')
    .split('\n')
    .filter((l) => REAL_BUS_DIRS.some((d) => l.includes(d)));
}

// ---------------------------------------------------------------- checks shared by the wired cases

function workspaceChecks(c: string, sb: Sandbox): void {
  const dir = ws(sb);
  check(c, '~/mdhouse is a directory', existsSync(dir) && statSync(dir).isDirectory());
  const read = (f: string) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : null);
  check(c, 'README.md content', read('README.md') === '# mdhouse\n\nThe mdhouse workspace: Markdown projects, one per folder, and the home of the local Ask AI assistant.\n', read('README.md'));
  check(c, 'AGENTS.md is the startup instruction', read('AGENTS.md') === `# Agent instructions\n\n${INSTRUCTION}\n`, read('AGENTS.md'));
  check(c, 'AGENTS.md names the installed reference by absolute path', !!read('AGENTS.md')?.includes(READ_REF), read('AGENTS.md'));
  check(c, 'AGENTS.md requires replies on the return route', !!read('AGENTS.md')?.includes(REPLY_ROUTE), read('AGENTS.md'));
  check(c, 'reference path is absolute and exists', REFERENCE.startsWith('/') && existsSync(REFERENCE), REFERENCE);
  check(c, 'CLAUDE.md content', read('CLAUDE.md') === 'Read AGENTS.md.\n', read('CLAUDE.md'));
}

function launchChecks(c: string, sb: Sandbox, l: any, o: { instruction: boolean }): void {
  check(c, 'launcher cwd is ~/mdhouse', l.cwd === realpathSync(ws(sb)), l.cwd);
  check(c, 'launcher talks to the sandbox socket', l.addr === sb.sock, l.addr);
  check(c, 'launcher env carries only AGENT_BUS_ADDR and AGENT_BUS_NAME', JSON.stringify(l.abEnv) === '["AGENT_BUS_ADDR","AGENT_BUS_NAME"]', l.abEnv);
  // the pane's own TMUX is set by tmux for the pane; it must name the private server, never an inherited one
  check(c, 'launcher TMUX is the private server', l.tmux === null || String(l.tmux).startsWith(`${tmuxSock(sb)},`), l.tmux);
  const hasInstr = l.launcher === 'ab-opencode' ? l.args.join('\u0000') === `--prompt\u0000${INSTRUCTION}` : l.args.length === 1 && l.args[0] === INSTRUCTION;
  if (o.instruction) {
    check(c, 'new agent got the instruction once', hasInstr, l.args);
    const text = String(l.args[l.args.length - 1] ?? '');
    check(c, 'instruction names the installed reference and the reply route', text.includes(READ_REF) && text.includes(REPLY_ROUTE), text);
  }
  else check(c, 'relaunched agent got no instruction', l.args.length === 0, l.args);
}

async function wiredChecks(c: string, md: Md, line: string | null): Promise<string | null> {
  const sb = md.sb;
  if (!check(c, 'first launch wired Ask AI', !!line && line.startsWith('wired Ask AI to '), { line, lines: flLines(md) })) return null;
  const name = line!.slice('wired Ask AI to '.length).trim();
  check(c, 'agent name is #<runtime>/mdhouse@<realm>', /^#(claude|codex|opencode)\/mdhouse@\S+$/.test(name), name);
  const p = prefs(sb);
  check(c, 'prefs agentBus.socket = sandbox socket', p.agentBus?.socket === sb.sock, p.agentBus);
  check(c, 'prefs agentBus.default = [agent]', JSON.stringify(p.agentBus?.default) === JSON.stringify([name]), p.agentBus?.default);
  check(c, 'prefs abFirstLaunch provenance', p.abFirstLaunch?.socket === sb.sock && p.abFirstLaunch?.agent === name && !!p.abFirstLaunch?.at, p.abFirstLaunch);
  check(c, 'agentBus.enabled not touched', p.agentBus?.enabled === undefined || p.agentBus?.enabled === 'auto', p.agentBus?.enabled);
  const s = sessions(sb);
  check(c, 'one tmux session "mdhouse" on the private server', s.length === 1 && s[0]!.name === 'mdhouse', s);
  const agents = await busAgents(sb, name);
  check(c, 'one live agent of that name on the sandbox bus', agents.length === 1 && (agents[0]!.readers ?? 0) > 0, agents);
  return name;
}

/** Ask AI over the API: the default agent answers through the sandbox bus. */
async function apiRoundTrip(c: string, md: Md, name: string): Promise<void> {
  const ab = await getJson(md, '/api/ab').catch((e) => ({ error: String(e) }));
  check(c, '/api/ab connected, default = [agent]', ab.connected === true && JSON.stringify(ab.default) === JSON.stringify([name]), { connected: ab.connected, default: ab.default, error: ab.error });
  const roots = await getJson(md, '/api/roots');
  const p = `${roots.roots[0].id}/a.md`;
  const res = await fetch(`${md.base}/api/ab/send`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: md.base },
    body: JSON.stringify({ p, targets: [name], action: 'review', note: '' }),
    signal: AbortSignal.timeout(10_000),
  });
  const sent = res.ok ? ((await res.json()) as { job: string }) : null;
  if (!check(c, 'POST /api/ab/send accepted', !!sent?.job, `${res.status} ${sent ? '' : await res.text().catch(() => '')}`)) return;
  const end = Date.now() + 30_000;
  let events: any[] = [];
  while (Date.now() < end) {
    const got = await getJson(md, `/api/ab/job?id=${encodeURIComponent(sent!.job)}`).catch(() => null);
    events = got?.events ?? [];
    if (events.some((e) => e.kind === 'answer' && String(e.body).includes('fake-answer'))) break;
    await Bun.sleep(300);
  }
  check(c, 'agent answered over the bus (API)', events.some((e) => e.kind === 'answer' && String(e.body).includes('fake-answer')), events.map((e) => ({ kind: e.kind, from: e.from, body: String(e.body ?? '').slice(0, 80) })));
}

// ---------------------------------------------------------------- browser (CDP)

interface Tab {
  send: (method: string, params?: object) => Promise<any>;
  evalJs: (expr: string) => Promise<any>;
  until: (expr: string, ms: number) => Promise<boolean>;
  shot: (file: string) => Promise<void>;
  view: (w: number, h: number, scheme: 'light' | 'dark') => Promise<void>;
}

/** Opens a tab in safe-smoke's Chrome, runs `fn` and closes the tab; false when there is no Chrome. */
async function withTab(c: string, fn: (t: Tab) => Promise<void>): Promise<boolean> {
  if (!BROWSER) return void say(`⚠️ ${c}: browser check skipped (--no-browser)`), false;
  if (!check(c, 'Chrome available (CDP_PORT from safe-smoke)', !!CDP_PORT)) return false;
  const cdp = `http://127.0.0.1:${CDP_PORT}`;
  const tab = (await (await fetch(`${cdp}/json/new?about:blank`, { method: 'PUT', signal: AbortSignal.timeout(5000) })).json()) as { id: string; webSocketDebuggerUrl: string };
  const sock = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r, j) => {
    sock.onopen = r;
    sock.onerror = j;
  });
  let id = 0;
  const pending = new Map<number, (v: any) => void>();
  sock.onmessage = (e) => {
    const m = JSON.parse(e.data as string);
    if (m.id && pending.has(m.id)) pending.get(m.id)!(m.result ?? m.error);
  };
  const send = (method: string, params: object = {}) =>
    new Promise<any>((r, j) => {
      const t = setTimeout(() => j(new Error(`${method} timed out`)), 10_000);
      pending.set(++id, (v) => {
        clearTimeout(t);
        r(v);
      });
      sock.send(JSON.stringify({ id, method, params }));
    });
  const evalJs = async (expr: string): Promise<any> => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }))?.result?.value;
  const until = async (expr: string, ms: number): Promise<boolean> => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await evalJs(expr)) return true;
      await Bun.sleep(250);
    }
    return false;
  };
  const shot = async (file: string): Promise<void> => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, file), Buffer.from(r.data, 'base64'));
    say(`   screenshot ${join(OUT, file)}`);
  };
  const view = async (w: number, h: number, scheme: 'light' | 'dark'): Promise<void> => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w <= 720 });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  };
  try {
    await fn({ send, evalJs, until, shot, view });
  } finally {
    sock.close();
    await fetch(`${cdp}/json/close/${tab.id}`, { signal: AbortSignal.timeout(5000) }).catch(() => {});
  }
  return true;
}

async function browserRoundTrip(c: string, md: Md, name: string): Promise<void> {
  await withTab(c, async ({ send, evalJs, until, shot, view }) => {
    const roots = await getJson(md, '/api/roots');
    await view(1280, 900, 'light');
    await send('Page.navigate', { url: `${md.base}/${roots.roots[0].id}/a.md` });
    if (!check(c, 'browser: Ask button on the document', await until(`!!document.querySelector('.ab-btn')`, 15_000))) return;
    await evalJs(`document.querySelector('.ab-btn').click()`);
    if (!check(c, 'browser: Agent Bus panel opens', await until(`!!document.querySelector('.ab-panel')`, 5000))) return;
    const target = await until(`[...document.querySelectorAll('.ab-panel .ab-to .ab-chip.alive')].some((e) => e.title === ${JSON.stringify(name)})`, 10_000);
    check(c, 'browser: default agent preselected and alive', target, await evalJs(`[...document.querySelectorAll('.ab-panel .ab-to .ab-chip')].map((e) => e.className + ' ' + e.title)`));
    await evalJs(`document.querySelector('.ab-panel .ab-bar button.default').click()`);
    const answered = await until(`[...document.querySelectorAll('.ab-panel .ab-msg.agent')].some((e) => e.textContent.includes('fake-answer'))`, 30_000);
    check(c, 'browser: answer shown in Ask AI', answered, await evalJs(`document.querySelector('.ab-panel .ab-log')?.textContent?.slice(0, 300)`));
    await shot('ask-ai.png');
  });
}

/**
 * Settings → Instance → Agent Bus shows the attach command of first launch's session: the private server
 * (MDHOUSE_TMUX_SOCKET) and session `mdhouse`, labelled by whether first launch wired an agent there.
 * Screenshots in light and dark, desktop and 390 px.
 */
async function settingsHint(c: string, md: Md, managed: boolean): Promise<void> {
  const want = `tmux -L ${md.sb.tmuxName} attach -t mdhouse`;
  const cfg = await getJson(md, '/api/ab/config');
  check(c, '/api/ab/config instance.attach', cfg.instance?.attach?.command === want && cfg.instance?.attach?.managed === managed, cfg.instance?.attach);
  await withTab(c, async ({ send, evalJs, until, shot, view }) => {
    for (const [w, h, scheme] of [
      [1280, 900, 'light'],
      [1280, 900, 'dark'],
      [390, 844, 'light'],
      [390, 844, 'dark'],
    ] as const) {
      const tag = `${w}-${scheme}`;
      await view(w, h, scheme);
      await send('Page.navigate', { url: `${md.base}/settings?tab=instance` });
      // the Agent Bus section is a <details>, collapsed while the bus is off
      await until(`!!document.querySelector('.settings-ab')`, 15_000);
      await evalJs(`(() => { const d = document.querySelector('.settings-ab')?.closest('details'); if (d && !d.open) d.querySelector('summary').click(); })()`);
      const shown = await until(`document.querySelector('.settings-ab .ab-attach code')?.textContent === ${JSON.stringify(want)}`, 15_000);
      const text = await evalJs(`document.querySelector('.settings-ab .ab-attach')?.textContent ?? null`);
      check(c, `browser ${tag}: attach command shown`, shown, text);
      check(c, `browser ${tag}: labelled ${managed ? 'as the local assistant' : 'as the automatic local session, not set up yet'}`, managed ? String(text).startsWith('Attach to the local assistant: ') : String(text).startsWith("mdhouse's automatic local session — not set up yet."), text);
      const fits = await evalJs(`(() => { const e = document.querySelector('.settings-ab .ab-attach'); if (!e) return null; const r = e.getBoundingClientRect(); return { right: r.right, vw: innerWidth, scroll: document.documentElement.scrollWidth }; })()`);
      check(c, `browser ${tag}: hint fits the width, no horizontal scroll`, !!fits && fits.right <= fits.vw && fits.scroll <= fits.vw, fits);
      await evalJs(`document.querySelector('.settings-ab .ab-attach')?.scrollIntoView({ block: 'center' })`);
      await Bun.sleep(300);
      await shot(`settings-attach-${c.replace(/\//g, '-')}-${tag}.png`);
    }
  });
}

// ---------------------------------------------------------------- cases

const cases: Record<string, () => Promise<void>> = {};

/** Fresh → wired, files, instruction, round trip; then repeated start, then restart after the private tmux server dies. */
cases.fresh = async () => {
  const c = 'fresh';
  const sb = sandbox(c);
  await startBus(sb);
  // another tmux server of "the user" in the same TMUX_TMPDIR — it must stay untouched
  const otherSock = tmuxSock(sb, 'user-other');
  tmuxServers.add(otherSock);
  run([TOOL.tmux, '-L', 'user-other', 'new-session', '-d', '-s', 'mdhouse', 'sleep 3600'], sb.env, 5);
  const other = sessions(sb, 'user-other');
  check(c, 'precondition: user tmux server has its own "mdhouse" session', other.length === 1, other);

  const trace = join(sb.base, 'strace-fresh.txt');
  const md = await startMd(sb, { tag: 'fresh', strace: trace });
  const line = await waitLine(md, OUTCOME, WIRED_MS);
  const name = await wiredChecks(c, md, line);
  workspaceChecks(c, sb);
  const l = launches(sb);
  check(c, 'one launcher start: ab-claude, the first pair', l.length === 1 && l[0]?.launcher === 'ab-claude', l);
  if (l[0]) launchChecks(c, sb, l[0], { instruction: true });
  if (name) {
    await apiRoundTrip(c, md, name);
    await browserRoundTrip(c, md, name);
    await settingsHint(c, md, true);
  }
  check(c, 'mdhouse serves', await serves(md));
  await stopMd(md);
  check(c, 'real agent-bus socket dirs never opened (strace)', realBusTouches(trace).length === 0, realBusTouches(trace).slice(0, 5));
  if (!name) return;
  const firstAt = prefs(sb).abFirstLaunch?.at;

  // repeated start: reuse, no second launch or instruction
  const r = 'repeat';
  const md2 = await startMd(sb, { tag: 'repeat' });
  const line2 = await waitLine(md2, OUTCOME, WIRED_MS);
  check(r, 'second start reuses the agent: Ask AI uses it', line2 === `Ask AI uses ${name}`, { line2, lines: flLines(md2) });
  check(r, 'waited on the running session, launched nothing', flLines(md2).some((l) => l.includes('session mdhouse is running — waiting for')) && !flLines(md2).some((l) => l.startsWith('starting ')), flLines(md2));
  await Bun.sleep(1500);
  check(r, 'still one launcher start', launches(sb).length === 1, launches(sb).length);
  check(r, 'still one tmux session', sessions(sb).length === 1, sessions(sb));
  check(r, 'still one agent on the bus', (await busAgents(sb, name)).length === 1);
  check(r, 'prefs default unchanged', JSON.stringify(prefs(sb).agentBus?.default) === JSON.stringify([name]) && prefs(sb).abFirstLaunch?.at === firstAt, prefs(sb).abFirstLaunch);
  await apiRoundTrip(r, md2, name);
  await stopMd(md2);

  // the private tmux server dies → next start relaunches once, without the instruction
  const k = 'tmux-killed';
  run([TOOL.tmux, '-S', tmuxSock(sb), 'kill-server'], sb.env, 5);
  check(k, 'precondition: private tmux server gone', sessions(sb).length === 0);
  const md3 = await startMd(sb, { tag: 'tmux-killed' });
  const line3 = await waitLine(md3, OUTCOME, WIRED_MS);
  check(k, 'relaunched the wired name: Ask AI uses it', line3 === `Ask AI uses ${name}`, { line3, lines: flLines(md3) });
  check(k, 'relaunch line carries no startup instruction', flLines(md3).some((l) => l.startsWith(`starting ab-claude as ${name}`) && !l.includes('startup instruction')), flLines(md3));
  const all = launches(sb);
  check(k, 'exactly one relaunch', all.length === 2, all.length);
  if (all[1]) launchChecks(k, sb, all[1], { instruction: false });
  check(k, 'one tmux session "mdhouse"', sessions(sb).length === 1 && sessions(sb)[0]!.name === 'mdhouse', sessions(sb));
  check(k, 'one agent on the bus', (await busAgents(sb, name)).length === 1);
  check(k, 'prefs default still the agent', JSON.stringify(prefs(sb).agentBus?.default) === JSON.stringify([name]));
  await apiRoundTrip(k, md3, name);
  await stopMd(md3);
  const otherAfter = sessions(sb, 'user-other');
  check(k, "user's other tmux server untouched", JSON.stringify(otherAfter) === JSON.stringify(other), { before: other, after: otherAfter });

  // the wired name's runtime is gone → the next pair replaces it, instructed and rewired
  const g = 'runtime-gone';
  setRuntime(sb, 'claude', false);
  run([TOOL.tmux, '-S', tmuxSock(sb), 'kill-server'], sb.env, 5);
  const md4 = await startMd(sb, { tag: 'runtime-gone' });
  const line4 = await waitLine(md4, OUTCOME, WIRED_MS);
  const name4 = await wiredChecks(g, md4, line4);
  check(g, 'rewired to the codex pair', !!name4?.startsWith('#codex/mdhouse@'), name4);
  const l4 = launches(sb);
  check(g, 'one more launch: ab-codex', l4.length === 3 && l4[2]?.launcher === 'ab-codex', l4.map((x) => x.launcher));
  if (l4[2]) launchChecks(g, sb, l4[2], { instruction: true });
  if (name4) await apiRoundTrip(g, md4, name4);
  await stopMd(md4);
  killTmux(otherSock);
  await stopBus(sb);
};

/** Two daemons start at once on the same HOME and config. */
cases.concurrent = async () => {
  const c = 'concurrent';
  const sb = sandbox(c);
  await startBus(sb);
  const [a, b] = await Promise.all([startMd(sb, { tag: 'a' }), startMd(sb, { tag: 'b' })]);
  const [la, lb] = await Promise.all([waitLine(a, OUTCOME, WIRED_MS), waitLine(b, OUTCOME, WIRED_MS)]);
  say(`   a: ${JSON.stringify(flLines(a))}\n   b: ${JSON.stringify(flLines(b))}`);
  const wired = [la, lb].filter((l) => l?.startsWith('wired Ask AI to '));
  check(c, 'a start wired Ask AI; every outcome names the same agent or the lock', wired.length >= 1 && new Set([la, lb].map((l) => l?.replace(/^(wired Ask AI to |Ask AI uses )/, '') ?? 'none').filter((x) => !x.startsWith('skipped — another start holds '))).size === 1, { la, lb });
  check(c, 'no start gave up', ![...flLines(a), ...flLines(b)].some((l) => l.startsWith('gave up')), { a: flLines(a), b: flLines(b) });
  check(c, 'one launcher start', launches(sb).length === 1, launches(sb));
  check(c, 'one tmux session', sessions(sb).length === 1, sessions(sb));
  const name = prefs(sb).agentBus?.default?.[0];
  check(c, 'one agent on the bus', !!name && (await busAgents(sb, name)).length === 1, name);
  check(c, 'lock removed at the end', !existsSync(join(sb.home, '.mdhouse-first-launch.lock')));
  check(c, 'both serve', (await serves(a)) && (await serves(b)));
  await Promise.all([stopMd(a), stopMd(b)]);
  await stopBus(sb);
};

/** The systemd unit's start (MDHOUSE_SERVICE=1) bootstraps too. */
cases.service = async () => {
  const c = 'service';
  const sb = sandbox(c);
  await startBus(sb);
  const md = await startMd(sb, { tag: 'service', env: { MDHOUSE_SERVICE: '1' } });
  const line = await waitLine(md, OUTCOME, WIRED_MS);
  await wiredChecks(c, md, line);
  check(c, 'one launcher start', launches(sb).length === 1);
  await stopMd(md);
  await stopBus(sb);
};

/** Client-only commands never bootstrap: --help, service status, and handover to a running daemon. */
cases.client = async () => {
  const c = 'client';
  const sb = sandbox(c);
  // the daemon starts while the bus is down: it skips, so a later bootstrap could only come from a client
  const md = await startMd(sb, { tag: 'daemon' });
  const skip = await waitLine(md, OUTCOME, SKIP_MS);
  check(c, 'daemon with no bus skips', skip === 'skipped — no account socket', skip);
  await startBus(sb);
  const before = prefsText(sb);
  const cli = (argv: string[]) => run([TOOL.bun, join(SRC, 'src', 'cli.ts'), ...argv], sb.env, 30, sb.home);
  const help = cli(['--help']);
  check(c, '--help exits 0', help.code === 0, help.out.slice(0, 200));
  const spare = await freePort();
  const st = cli(['service', 'status', '--port', String(spare)]);
  say(`   service status → ${st.code}: ${st.out.trim().split('\n')[0]}`);
  const notes2 = join(sb.base, 'notes2');
  mkdirSync(notes2);
  writeFileSync(join(notes2, 'b.md'), '# B\n');
  const ho = cli([notes2, '--port', String(md.port)]);
  check(c, 'handover to the running daemon', ho.code === 0, ho.out.slice(0, 300));
  const ho2 = cli(['--port', String(md.port)]);
  check(c, 'status of the running daemon (no dirs)', ho2.code === 0, ho2.out.slice(0, 300));
  await Bun.sleep(3000);
  check(c, 'no client printed a first-launch line', ![help.out, st.out, ho.out, ho2.out].some((o) => o.includes(LINE)));
  check(c, 'no ~/mdhouse', !existsSync(ws(sb)));
  check(c, 'no launcher start', launches(sb).length === 0, launches(sb));
  check(c, 'no private tmux server', sessions(sb).length === 0 && !existsSync(tmuxSock(sb)));
  check(c, 'no lock file', !existsSync(join(sb.home, '.mdhouse-first-launch.lock')));
  check(c, 'agentBus prefs unchanged', JSON.stringify(JSON.parse(prefsText(sb) ?? '{}').agentBus ?? null) === JSON.stringify(JSON.parse(before ?? '{}').agentBus ?? null), { before, after: prefsText(sb) });
  check(c, 'daemon logged no second attempt', flLines(md).filter((l) => OUTCOME.test(l)).length === 1, flLines(md));
  await stopMd(md);
  await stopBus(sb);
};

/** No daemon, an empty socket dir. */
cases['bus-absent'] = async () => {
  const c = 'bus-absent';
  const sb = sandbox(c);
  const before = prefsText(sb);
  const trace = join(sb.base, 'strace-absent.txt');
  const md = await startMd(sb, { tag: 'absent', strace: trace });
  const line = await waitLine(md, OUTCOME, SKIP_MS);
  check(c, 'skipped — no account socket', line === 'skipped — no account socket', { line, lines: flLines(md) });
  check(c, 'mdhouse serves', await serves(md));
  nothingSaved(c, sb, before);
  await settingsHint(c, md, false);
  check(c, 'no side effects: no ~/mdhouse, no tmux, no launch, no lock', !existsSync(ws(sb)) && !existsSync(tmuxSock(sb)) && launches(sb).length === 0 && !existsSync(join(sb.home, '.mdhouse-first-launch.lock')));
  await stopMd(md);
  check(c, 'real agent-bus socket dirs never opened (strace)', realBusTouches(trace).length === 0, realBusTouches(trace).slice(0, 5));
};

/** A socket file whose daemon died. */
cases.stale = async () => {
  const c = 'stale';
  const sb = sandbox(c);
  await staleSocket(sb, sb.sock);
  check(c,'precondition: stale socket file exists', existsSync(sb.sock) && lstatSync(sb.sock).isSocket());
  const before = prefsText(sb);
  const md = await startMd(sb, { tag: 'stale' });
  const line = await waitLine(md, OUTCOME, SKIP_MS);
  check(c, 'skipped — unreachable or timed out', !!line && /^skipped — the agent bus (is unreachable|timed out)/.test(line), { line, lines: flLines(md) });
  check(c, 'mdhouse serves', await serves(md));
  nothingSaved(c, sb, before);
  check(c, 'no side effects: no ~/mdhouse, no tmux, no launch', !existsSync(ws(sb)) && !existsSync(tmuxSock(sb)) && launches(sb).length === 0);
  await stopMd(md);
};

/** The bus is up, but no launcher+runtime pair is on PATH: no ab-* at all, or ab-* without their runtimes. */
cases['no-launcher'] = async () => {
  for (const [tag, o] of [
    ['no-ab', { launchers: false }],
    ['no-runtime', { runtimes: [] as string[] }],
  ] as const) {
    const c = `no-launcher/${tag}`;
    const sb = sandbox(tag, o);
    const onPath = (b: string) => run(['sh', '-c', `command -v ${b}`], sb.env, 5).code === 0;
    check(c, 'precondition: no complete pair on PATH', PAIRS.every(([l, rt]) => !(onPath(l) && onPath(rt))));
    await startBus(sb);
    const before = prefsText(sb);
    const md = await startMd(sb, { tag });
    const line = await waitLine(md, OUTCOME, SKIP_MS);
    check(c, 'skipped — no launcher with its runtime on PATH', !!line && line.startsWith('skipped — no launcher with its runtime on PATH'), { line, lines: flLines(md) });
    check(c, 'mdhouse serves', await serves(md));
    nothingSaved(c, sb, before);
    check(c, 'no launch, no tmux session, no lock', launches(sb).length === 0 && sessions(sb).length === 0 && !existsSync(join(sb.home, '.mdhouse-first-launch.lock')));
    await stopMd(md);
    await stopBus(sb);
  }
};

/** Pairs in order: a launcher that exits before registering hands over to the next pair; all failing saves nothing. */
cases.pairs = async () => {
  {
    const c = 'pairs/fallback';
    const sb = sandbox('fallback');
    setModes(sb, { 'ab-claude': 'exit' });
    await startBus(sb);
    const md = await startMd(sb, { tag: 'fallback' });
    const line = await waitLine(md, OUTCOME, WIRED_MS);
    const name = await wiredChecks(c, md, line);
    check(c, 'wired the codex pair', !!name?.startsWith('#codex/mdhouse@'), name);
    check(c, 'logged ab-claude ended before registering', flLines(md).some((l) => /^ab-claude ended before #claude\/mdhouse@\S+ registered/.test(l)), flLines(md));
    const l = launches(sb);
    check(c, 'launched ab-claude then ab-codex', JSON.stringify(l.map((x) => x.launcher)) === '["ab-claude","ab-codex"]', l.map((x) => x.launcher));
    for (const x of l) launchChecks(`${c}/${x.launcher}`, sb, x, { instruction: true });
    if (name) await apiRoundTrip(c, md, name);
    await stopMd(md);
    killTmux(tmuxSock(sb));
    await stopBus(sb);
  }
  for (const [tag, drop, runtimes] of [
    // only ab-codex + codex on PATH
    ['codex-only', ['ab-claude', 'ab-opencode'], ['codex']],
    // ab-claude is first but its runtime is missing
    ['claude-runtime-missing', [] as string[], ['codex', 'opencode']],
  ] as const) {
    const c = `pairs/${tag}`;
    const sb = sandbox(tag, { runtimes: [...runtimes] });
    for (const l of drop) rmSync(join(sb.shims, l));
    await startBus(sb);
    const md = await startMd(sb, { tag });
    const line = await waitLine(md, OUTCOME, WIRED_MS);
    const name = await wiredChecks(c, md, line);
    check(c, 'wired the codex pair', !!name?.startsWith('#codex/mdhouse@'), name);
    const l = launches(sb);
    check(c, 'launched only ab-codex', JSON.stringify(l.map((x) => x.launcher)) === '["ab-codex"]', l.map((x) => x.launcher));
    if (l[0]) launchChecks(c, sb, l[0], { instruction: true });
    await stopMd(md);
    killTmux(tmuxSock(sb));
    await stopBus(sb);
  }
  {
    const c = 'pairs/all-fail';
    const sb = sandbox('allfail');
    setModes(sb, { 'ab-claude': 'exit', 'ab-codex': 'exit', 'ab-opencode': 'exit' });
    await startBus(sb);
    const before = prefsText(sb);
    const md = await startMd(sb, { tag: 'allfail' });
    const line = await waitLine(md, OUTCOME, WIRED_MS);
    check(c, 'gave up — no launcher started an agent', line === 'gave up — no launcher started an agent', { line, lines: flLines(md) });
    check(c, 'tried each pair once', JSON.stringify(launches(sb).map((x) => x.launcher)) === '["ab-claude","ab-codex","ab-opencode"]', launches(sb).map((x) => x.launcher));
    const oc = launches(sb)[2];
    if (oc) launchChecks(c, sb, oc, { instruction: true });
    check(c, 'mdhouse serves', await serves(md));
    nothingSaved(c, sb, before);
    check(c, 'lock removed', !existsSync(join(sb.home, '.mdhouse-first-launch.lock')));
    await stopMd(md);
    killTmux(tmuxSock(sb));
    await stopBus(sb);
  }
};

/** Discovery tries every listed dir in order: a stale socket first, then a live one — the live one wins. */
cases.discovery = async () => {
  const c = 'discovery';
  const sb = sandbox(c);
  const staleDir = join(sb.short, 'st');
  mkdirSync(staleDir, { mode: 0o700 });
  const staleSock = join(staleDir, `user-${LOGIN}.sock`);
  await staleSocket(sb, staleSock);
  check(c, 'precondition: stale socket first in the list', existsSync(staleSock) && lstatSync(staleSock).isSocket());
  await startBus(sb);
  const md = await startMd(sb, { tag: 'discovery', env: { MDHOUSE_AB_SOCKET_DIRS: `${staleDir}:${sb.abDir}` } });
  const line = await waitLine(md, OUTCOME, WIRED_MS);
  await wiredChecks(c, md, line);
  check(c, 'logged the live socket', flLines(md).includes(`bus ready at ${sb.sock}`), flLines(md));
  await stopMd(md);
  killTmux(tmuxSock(sb));
  await stopBus(sb);
};

/** The `mdhouse` session must be bound (session env) to an agent on the verified socket. */
cases.session = async () => {
  {
    // bound here: reused whatever its runtime; nothing launched
    const c = 'session/bound';
    const sb = sandbox('bound');
    await startBus(sb);
    const name = `#codex/mdhouse@${await realm(sb)}`;
    run([TOOL.tmux, '-L', sb.tmuxName, 'new-session', '-d', '-s', 'mdhouse', '-e', `AGENT_BUS_ADDR=${sb.sock}`, '-e', `AGENT_BUS_NAME=${name}`, '--', TOOL.agentBus, `--addr=${sb.sock}`, 'run', '--allow=@owner', name, ANSWER], sb.env, 5);
    check(c, 'precondition: bound codex agent alive', await waitAgent(sb, name));
    const before = sessions(sb);
    const md = await startMd(sb, { tag: 'bound' });
    const line = await waitLine(md, OUTCOME, WIRED_MS);
    const got = await wiredChecks(c, md, line);
    check(c, 'reused the live codex agent although ab-claude comes first', got === name, got);
    check(c, 'nothing launched', launches(sb).length === 0, launches(sb));
    check(c, 'session untouched', JSON.stringify(sessions(sb)) === JSON.stringify(before), sessions(sb));
    if (got) await apiRoundTrip(c, md, got);
    await stopMd(md);
    killTmux(tmuxSock(sb));
    await stopBus(sb);
  }
  for (const [tag, bind] of [
    ['unbound', [] as string[]],
    ['other-socket', ['-e', 'AGENT_BUS_ADDR=/tmp/elsewhere.sock', '-e', 'AGENT_BUS_NAME=#claude/mdhouse@elsewhere']],
  ] as const) {
    const c = `session/${tag}`;
    const sb = sandbox(tag);
    await startBus(sb);
    run([TOOL.tmux, '-L', sb.tmuxName, 'new-session', '-d', '-s', 'mdhouse', ...bind, '--', 'sleep', '3600'], sb.env, 5);
    const before = sessions(sb);
    check(c, 'precondition: a session "mdhouse" exists', before.length === 1, before);
    const prefsBefore = prefsText(sb);
    const md = await startMd(sb, { tag });
    const line = await waitLine(md, OUTCOME, SKIP_MS);
    check(c, 'gave up — session not bound to an agent on the socket', !!line && line.startsWith('gave up — tmux -L ') && line.endsWith(`session mdhouse is not bound to an agent on ${sb.sock}`), { line, lines: flLines(md) });
    check(c, 'no wait, no launch', launches(sb).length === 0, launches(sb));
    check(c, 'session untouched', JSON.stringify(sessions(sb)) === JSON.stringify(before), sessions(sb));
    nothingSaved(c, sb, prefsBefore);
    check(c, 'lock removed', !existsSync(join(sb.home, '.mdhouse-first-launch.lock')));
    await stopMd(md);
    killTmux(tmuxSock(sb));
    await stopBus(sb);
  }
  {
    // a same-named agent alive outside any session is passed over; the next pair is launched
    const c = 'session/outside-live';
    const sb = sandbox('outside');
    await startBus(sb);
    const claude = `#claude/mdhouse@${await realm(sb)}`;
    outsideAgent(sb, claude);
    check(c, 'precondition: #claude/mdhouse alive outside tmux', await waitAgent(sb, claude));
    const md = await startMd(sb, { tag: 'outside' });
    const line = await waitLine(md, OUTCOME, WIRED_MS);
    const got = await wiredChecks(c, md, line);
    check(c, 'wired the codex pair', !!got?.startsWith('#codex/mdhouse@'), got);
    check(c, 'logged the claude name as live outside — not used', flLines(md).some((l) => l.startsWith(`${claude} is live outside`) && l.endsWith('not used')), flLines(md));
    const l = launches(sb);
    check(c, 'launched only ab-codex', JSON.stringify(l.map((x) => x.launcher)) === '["ab-codex"]', l.map((x) => x.launcher));
    if (l[0]) launchChecks(c, sb, l[0], { instruction: true });
    await stopMd(md);
    killTmux(tmuxSock(sb));
    await stopBus(sb);
  }
};

/** The launcher starts but the agent never registers: give up after the 120 s cap, save nothing. */
cases['never-registers'] = async () => {
  const c = 'never-registers';
  const sb = sandbox(c);
  setModes(sb, { 'ab-claude': 'hang' });
  await startBus(sb);
  const before = prefsText(sb);
  const md = await startMd(sb, { tag: 'hang' });
  await Bun.sleep(10_000);
  check(c, 'mdhouse serves while first launch waits', await serves(md));
  check(c, 'launcher started once', launches(sb).length === 1, launches(sb));
  const line = await waitLine(md, OUTCOME, GAVE_UP_MS);
  check(c, 'gave up — did not register', !!line && /^gave up — .* did not register/.test(line), { line, lines: flLines(md) });
  check(c, 'mdhouse serves after giving up', await serves(md));
  nothingSaved(c, sb, before);
  check(c, 'tmux session left for the user to inspect', sessions(sb).length === 1, sessions(sb));
  check(c, 'lock removed', !existsSync(join(sb.home, '.mdhouse-first-launch.lock')));
  await stopMd(md);
  await stopBus(sb);
};

/** Existing workspace files and explicit settings are preserved. */
cases.preserve = async () => {
  const c = 'preserve';
  const sb = sandbox(c);
  await startBus(sb);
  mkdirSync(ws(sb), { mode: 0o700 });
  const mine = '# My own instructions\n';
  writeFileSync(join(ws(sb), 'AGENTS.md'), mine);
  symlinkSync(join(sb.base, 'nowhere.md'), join(ws(sb), 'CLAUDE.md'));
  // a project override on the served folder (project settings apply to a saved project)
  mkdirSync(dirname(prefsPath(sb)), { recursive: true });
  const notes = realpathSync(sb.notes);
  // an existing prefs.json keeps what it says: agentBus.enabled 'auto' as a fresh one starts
  writeFileSync(prefsPath(sb), JSON.stringify({ saved: [notes], agentBus: { enabled: 'auto' }, agentBusSpaces: { [notes]: { default: ['#project-agent'] } } }, null, 2));
  const md = await startMd(sb, { tag: 'override' });
  const line = await waitLine(md, OUTCOME, WIRED_MS);
  const name = await wiredChecks(c, md, line);
  check(c, 'existing AGENTS.md kept byte for byte', readFileSync(join(ws(sb), 'AGENTS.md'), 'utf8') === mine);
  check(c, 'dangling CLAUDE.md symlink kept, not followed', lstatSync(join(ws(sb), 'CLAUDE.md')).isSymbolicLink() && readlinkSync(join(ws(sb), 'CLAUDE.md')) === join(sb.base, 'nowhere.md') && !existsSync(join(sb.base, 'nowhere.md')));
  check(c, 'missing README.md created', existsSync(join(ws(sb), 'README.md')));
  check(c, 'project override untouched in prefs', JSON.stringify(prefs(sb).agentBusSpaces) === JSON.stringify({ [notes]: { default: ['#project-agent'] } }), prefs(sb).agentBusSpaces);
  const roots = await getJson(md, '/api/roots');
  const ab = await getJson(md, `/api/ab?root=${encodeURIComponent(roots.roots[0].id)}`).catch((e) => ({ error: String(e) }));
  check(c, 'the project still asks its own default', JSON.stringify(ab.spaceDefault) === '["#project-agent"]', { spaceDefault: ab.spaceDefault, default: ab.default });
  if (name) check(c, 'instance default is the new agent', JSON.stringify(ab.default) === JSON.stringify([name]), ab.default);
  await stopMd(md);
  killTmux(tmuxSock(sb));

  // explicit instance settings: each one skips and leaves prefs byte for byte
  const variants: [string, object, string][] = [
    ['enabled-false', { agentBus: { enabled: false } }, 'skipped — agent bus is off'],
    ['custom-socket', { agentBus: { enabled: 'auto', socket: join(sb.short, 'other.sock') } }, 'skipped — instance endpoint is set'],
    ['custom-default', { agentBus: { enabled: 'auto', default: ['#someone-else'] } }, 'skipped — default agents are set'],
  ];
  for (const [tag, p, want] of variants) {
    const v = `preserve/${tag}`;
    rmSync(ws(sb), { recursive: true, force: true });
    writeFileSync(sb.launchLog, '');
    writeFileSync(prefsPath(sb), JSON.stringify(p, null, 2));
    const before = prefsText(sb);
    const m = await startMd(sb, { tag });
    const l = await waitLine(m, OUTCOME, SKIP_MS);
    check(v, want, l === want, { line: l, lines: flLines(m) });
    await Bun.sleep(1000);
    check(v, 'mdhouse serves', await serves(m));
    // the bus is on, nothing managed: the hint names the automatic local session as not set up
    if (tag === 'custom-default') await settingsHint(v, m, false);
    await stopMd(m);
    check(v, 'prefs.json byte for byte', prefsText(sb) === before, { before, after: prefsText(sb) });
    check(v, 'no workspace, launch or tmux', !existsSync(ws(sb)) && launches(sb).length === 0 && sessions(sb).length === 0);
  }
  await stopBus(sb);
};

// ---------------------------------------------------------------- main

const order = ['never-registers', 'fresh', 'concurrent', 'service', 'client', 'bus-absent', 'stale', 'discovery', 'no-launcher', 'pairs', 'session', 'preserve'];
const chosen = ONLY ?? order;
for (const n of chosen) if (!cases[n]) throw new Error(`unknown case ${n}; cases: ${order.join(', ')}`);
const realBefore = realState();
say(`first-launch smoke · src ${SRC} · out ${OUT} · cases ${chosen.join(', ')}`);
const git = spawnSync('git', ['-C', SRC, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' });
say(`   at ${git.stdout.trim()} · reference ${REFERENCE}`);

const runCase = async (n: string): Promise<void> => {
  const t = Date.now();
  try {
    await cases[n]!();
  } catch (err) {
    check(n, 'case ran to the end', false, err instanceof Error ? err.message : String(err));
  }
  say(`   ${n} took ${Math.round((Date.now() - t) / 1000)}s`);
};
// the 120 s never-registers wait runs beside the others
const slow = chosen.includes('never-registers') ? runCase('never-registers') : Promise.resolve();
for (const n of chosen.filter((x) => x !== 'never-registers')) await runCase(n);
await slow;

check('run', "real HOME's mdhouse/, lock file and tmux -L mdhouse socket unchanged", realState() === realBefore, { before: realBefore, after: realState() });
clearTimeout(deadline);
await teardown();
check('run', 'teardown: no own process group left', groups.size === 0, [...groups]);
check('run', 'teardown: own temp dirs removed', [...ownDirs].every((d) => !existsSync(d)));

const failed = results.filter((r) => !r.ok);
writeFileSync(join(OUT, 'results.json'), JSON.stringify({ src: SRC, at: git.stdout.trim(), results }, null, 2));
say(`\n${failed.length ? '❌' : '✅'} ${results.length - failed.length}/${results.length} checks passed`);
for (const f of failed) say(`   ❌ ${f.case}: ${f.check}`);
process.exit(failed.length ? 1 : 0);
