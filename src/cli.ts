#!/usr/bin/env bun
/**
 * `mdhouse [dir ...] [options]`, `mdhouse exit`, `mdhouse admin`, `mdhouse service …` and the access commands.
 *
 * By default this process is only a launcher: it starts the real server detached, in its own
 * session, waits until it answers on the control socket, prints where it is, and returns the
 * terminal. The daemon outlives the shell that started it, so the way to stop it is
 * `mdhouse exit` rather than Ctrl+C. `--fg` keeps everything in one process instead.
 */

import { docsText } from './lib/docs-cmd';
import { accessSync, constants, existsSync, realpathSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Registry, type AccessMode } from './lib/roots';
import { Prefs, type InstanceMode } from './lib/prefs';
import { pageUrl, serve } from './server';
import { answered, askAdminList, askAdminMint, askAdminRevoke, askDaemon, askExit, askPing, askRemove, knownPorts, type AddReply, type PingReply } from './lib/control';
import { ownStopCommand, ownUnit, runService } from './lib/service';
import { logHints } from './lib/loghint';
import { exposedNote, exposureOk, hashPassword, hostIsLocal, parseCidr, validLogin } from './lib/access';
import { checkNameArgs } from './lib/project-name';
import { abLine, badPatterns } from './lib/agent-bus';
import { firstLaunch } from './lib/first-launch';
import * as firstLaunchFiles from './lib/first-launch-files';

const USAGE = `mdhouse — a Markdown workspace on your own machine

  mdhouse [dir ...] [options]     start it (in the background)
  mdhouse exit [--port <n>]       stop the one running  (also: stop)
  mdhouse exit --all              stop every mdhouse, whatever its port
  mdhouse admin [--port <n>]      print a single-use browser administrator link (terminal only)
  mdhouse admin --list|--revoke   list, or end every, browser administrator session
  mdhouse docs [--path]           print the guide line for AGENTS.md or CLAUDE.md and its local paths
  mdhouse service install         run it as a systemd --user service, started at login
  mdhouse service uninstall|status
  mdhouse user-add <login>        ask for a login from then on (any user turns it on);
                                  the password is asked for, or read from stdin
                                  (<login:pwd> also works, but stays in shell history)
  mdhouse user-rm <login>
  mdhouse users                   list users and allowed networks

Options
  -p, --perm           save the projects (and any --port/--host given): used on every start
      --rw             the named projects may be written (checkbox ticks, answers, notes
                       under headings); with -p, saved writable
      --rm             forget the projects and stop serving them
      --host <addr>    address to bind              (default 127.0.0.1)
      --port <n>       port to listen on            (default 7777)
      --allow <cidr,…> only these networks (and this machine) get in; saved
                       --allow reset: every address again
      --host-name <n,…> only these Host names get in (a reverse proxy's);
                       localhost and IP addresses are refused; saved
                       --host-name reset: localhost and IP addresses again
      --auto-rw <p,…>  projects under these paths are writable (switch in settings); saved
                       --auto-rw reset: no such paths
      --viewer         every project read-only, no writes from the web; saved
      --workspace      projects writable by their own modes again (the default); saved
      --agent-bus [on|off|auto|<x.sock>|<http://host:port>]  the Agent Bus integration:
                       a page asks an AI session to read it and reply; saved. auto: on
                       while the login's Agent Bus socket exists (a new config's default). A remote
                       daemon asks for its token (or reads it from stdin)
      --ab-control <re,…|off|reset>  who may send a tab to a document over the Agent Bus:
                       whole-name regexes narrow the owner's agents; off: nobody;
                       reset: every agent the daemon admits (the default); saved
      --name <text>    a human name for the one project named (display only); with -p, saved;
                       --name reset: the directory's own name again
  -o, --open           open a browser on start
  -a, --all            include gitignored .md files
                       with \`exit\`: stop every mdhouse, whatever its port
      --fg             stay in the foreground; Ctrl+C stops it
      --git-log <n>    commits scanned for recents and the front page (default 200)
      --no-git         skip git entirely; filesystem recents only
      --help           show this

No directory passed - serves saved projects from ~/.config/mdhouse/prefs.json

Full CLI reference: https://github.com/parf/mdhouse/blob/main/doc/cli.md
`;

interface Options {
  dirs: string[];
  port: number;
  host: string;
  /** Given on this command line, as opposed to coming from the environment or the config. */
  portGiven: boolean;
  hostGiven: boolean;
  open: boolean;
  all: boolean;
  gitLog: number;
  noGit: boolean;
  rw: boolean;
  fg: boolean;
  perm: boolean;
  rm: boolean;
  /** `--name`: the human name asked for the one directory named, or null when not given. */
  name: string | null;
  /** `--allow`: the networks to save, or null when not given. */
  allow: string[] | null;
  /** `--host-name`: the names to save, or null when not given. */
  hostNames: string[] | null;
  /** `--agent-bus`: on, off, or a daemon socket (turns it on); null when not given. */
  agentBus: string | null;
  /** `--ab-control`: the patterns, `off` or `reset` as given; null when not given. */
  abControl: string[] | null;
  /** `--auto-rw`: the paths to save, or null when not given. */
  autoRw: string[] | null;
  /** `--viewer` / `--workspace`: the instance mode to save, or null when not given. */
  mode: InstanceMode | null;
  /** Given flags that only a fresh start applies — a running mdhouse keeps its own. */
  startOnly: Set<string>;
}

function parse(argv: string[]): Options {
  const o: Options = {
    dirs: [],
    // Filled in below, once the config has been read: flag, then environment, then config.
    port: 0,
    host: '',
    portGiven: false,
    hostGiven: false,
    open: false,
    all: false,
    gitLog: 200,
    noGit: false,
    rw: false,
    fg: false,
    perm: false,
    rm: false,
    name: null,
    allow: null,
    hostNames: null,
    autoRw: null,
    mode: null,
    agentBus: null,
    abControl: null,
    startOnly: new Set(),
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const next = () => argv[++i] ?? '';

    switch (arg) {
      case '--port': o.port = Number(next()); o.portGiven = true; break;
      case '--host': o.host = next(); o.hostGiven = true; break;
      case '-o': case '--open': o.open = true; break;
      case '-a': case '--all': o.all = true; o.startOnly.add('-a'); break;
      case '--fg': case '--foreground': o.fg = true; break;
      case '--git-log': {
        const n = next();
        o.gitLog = Number(n);
        if (!/^\d+$/.test(n) || o.gitLog <= 0) {
          console.error(`mdhouse: --git-log: not a count: ${n}`);
          process.exit(2);
        }
        o.startOnly.add('--git-log');
        break;
      }
      case '--no-git': o.noGit = true; o.startOnly.add('--no-git'); break;
      case '--rw': o.rw = true; break;
      case '-p': case '--perm': o.perm = true; break;
      case '--rm': o.rm = true; break;
      case '--name':
        // A missing value is not an empty one: `--name ''` and `--name reset` clear, a bare `--name` is an error.
        if (i + 1 >= argv.length) {
          console.error('mdhouse: --name needs a value (--name reset restores the directory name)');
          process.exit(2);
        }
        o.name = next();
        break;
      case '--auto-rw': o.autoRw = [...(o.autoRw ?? []), ...next().split(',').map((c) => c.trim()).filter(Boolean)]; break;
      // the value is optional: only on / off / a .sock path is taken — anything else is a folder
      case '--agent-bus': o.agentBus = /^(on|off|auto)$|\.sock$|^https?:\/\//.test(argv[i + 1] ?? '') ? next() : 'on'; break;
      case '--ab-control': o.abControl = [...(o.abControl ?? []), ...next().split(',').map((c) => c.trim()).filter(Boolean)]; break;
      case '--viewer': o.mode = 'viewer'; break;
      case '--workspace': o.mode = 'workspace'; break;
      case '--host-name': o.hostNames = [...(o.hostNames ?? []), ...next().split(',').map((c) => c.trim().toLowerCase()).filter(Boolean)]; break;
      case '--allow': o.allow = [...(o.allow ?? []), ...next().split(',').map((c) => c.trim()).filter(Boolean)]; break;
      case '--help': console.log(USAGE); process.exit(0);
      // Retired short forms: say what replaced them rather than just "unknown".
      case '-P': case '-f': case '-h': {
        const now = { '-P': '-p (--perm)', '-f': '--fg', '-h': '--host' }[arg];
        console.error(`mdhouse: ${arg} is now ${now}`);
        process.exit(2);
      }
      default:
        if (arg.startsWith('-')) {
          console.error(`mdhouse: unknown option ${arg}\n`);
          console.error(USAGE);
          process.exit(2);
        }
        o.dirs.push(arg);
    }
  }

  // No directory is decided later: the saved list comes first, and reading it needs the prefs.
  return o;
}

const argv = process.argv.slice(2);
const USER_COMMANDS = ['user-add', 'user-rm', 'users'];
const ADMIN_ACTIONS = ['--list', '--revoke'];
const command =
  argv[0] === 'exit' || argv[0] === 'stop'
    ? 'exit'
    : argv[0] === 'docs'
      ? 'docs'
      : argv[0] === 'admin'
      ? 'admin'
      : argv[0] === 'service'
        ? 'service'
        : USER_COMMANDS.includes(argv[0] ?? '')
          ? 'access'
          : 'serve';
// `mdhouse service install --port 8080` and `mdhouse service --port 8080 install` are the same
// request: the action is whichever word names one, wherever it sits.
const SERVICE_ACTIONS = ['install', 'uninstall', 'status'];
const serviceAction = command === 'service' ? (argv.slice(1).find((a) => SERVICE_ACTIONS.includes(a)) ?? '') : '';
const opts = parse(
  command === 'serve'
    ? argv
    : command === 'service'
      ? argv.slice(1).filter((a) => a !== serviceAction)
      : command === 'docs'
        ? argv.slice(1).filter((a) => a !== '--path')
        : command === 'access'
        ? argv.slice(2).filter((a) => a.startsWith('-'))
        : command === 'admin'
          ? argv.slice(1).filter((a) => !ADMIN_ACTIONS.includes(a))
          : argv.slice(1),
);

const LOG = logHints({
  platform: process.platform,
  which: (c) => !!Bun.which(c),
  exists: existsSync,
  readable: (f) => {
    try {
      accessSync(f, constants.R_OK);
      return true;
    } catch {
      return false;
    }
  },
});
/** For when there is no log to point at: the same command, in the foreground, shows it all. */
const FG_HINT = 'run it in the foreground to see its output:  mdhouse … --fg';

/** The root list, ids and paths in columns: `+` for one just added, `·` for one already served. */
const printRoots = (
  roots: Array<{ id: string; path: string; writable: boolean; kind?: string; added?: boolean; asked?: boolean; saved?: boolean }>,
  showIds: boolean,
): void => {
  const width = Math.max(...roots.map((r) => r.id.length)) + 2;
  for (const root of roots) {
    const mark = root.added ? '+' : root.asked ? '·' : ' ';
    const id = showIds ? root.id.padEnd(width) : '';
    console.log(`${mark} ${id}${root.path}${root.writable ? '  [RW]' : ''}${root.saved ? '  [saved]' : ''}${root.kind === 'reference' ? '  [reference]' : ''}`);
  }
};

/** What mdhouse may write, said once under the root list, which marks each writable one `[RW]`; on an exposed bind, why nothing is. */
const writeNote = (roots: Array<{ writable: boolean }>): string =>
  !exposureOk(opts.host, prefs.access)
    ? exposedNote(opts.host)
    : roots.some((r) => r.writable)
    ? '\n  Projects marked [RW]: ticking a checkbox saves the file. The rest are read-only.'
    : '\n  Read-only — mdhouse does not write to the trees it serves.';

/** A directory as the config stores it: absolute and symlink-resolved, or as written if gone. */
const canonical = (dir: string): string => {
  const abs = resolve(dir);
  try {
    return realpathSync(abs);
  } catch {
    return abs;
  }
};

const openBrowser = (target: string): void => {
  const opener = process.platform === 'darwin' ? 'open' : 'xdg-open';
  Bun.spawn([opener, target], { stdout: 'ignore', stderr: 'ignore' }).unref();
};

/**
 * Where to listen: a flag on this command, else `MDHOUSE_PORT` / `MDHOUSE_HOST`, else the port
 * and host saved in the config (`-p --port …`), else 7777 on 127.0.0.1. Every command resolves it
 * the same way, so a plain `mdhouse exit` finds the daemon a plain `mdhouse` started, and the
 * service comes up where a start by hand would.
 */
const prefs = await Prefs.load();
{
  const saved = prefs.server;
  if (!opts.portGiven) opts.port = Number(process.env.MDHOUSE_PORT || saved.port || 7777);
  if (!opts.hostGiven) opts.host = process.env.MDHOUSE_HOST || saved.host || '127.0.0.1';
  if (!Number.isInteger(opts.port) || opts.port <= 0 || opts.port > 65535) {
    console.error(`mdhouse: not a port: ${opts.port}`);
    process.exit(2);
  }
}

/**
 * `--name`, checked before anything is saved or started: one directory, no `--rm`, a valid name.
 * `undefined` when not given, `null` to clear the name.
 */
const nameArg: string | null | undefined = (() => {
  if (opts.name === null) return undefined;
  const checked = command === 'serve' ? checkNameArgs(opts.name, opts.dirs, { rm: opts.rm }) : { ok: false as const, error: `--name is not an option of ${command}` };
  if (!checked.ok) {
    console.error(`mdhouse: ${checked.error}`);
    process.exit(2);
  }
  return checked.name;
})();

/** `--port` for a hint, only when this command needed one to find the daemon. */
const portHint = opts.portGiven ? ` --port ${opts.port}` : '';

/** Said after "not answering": the usual reason, and the way out. */
const FROZEN = '  (stopped with Ctrl+Z? resume it with fg, or kill it)';

/** The mdhouse on the port when one answers; one that is there but does not answer ends the command. */
const running = async (): Promise<PingReply | null> => {
  const reply = await askPing(opts.port);
  if (reply && 'error' in reply) {
    console.error(`mdhouse: ${reply.error}${FROZEN}`);
    process.exit(1);
  }
  return reply;
};

// ---------------------------------------------------------------- mdhouse admin

/**
 * Browser administration of the daemon on the port, over its private control socket. A link carries
 * a single-use proof in its fragment, so it is printed only to an interactive terminal: redirected
 * or piped output is refused before anything is minted. Nothing is opened, logged or written.
 */
if (command === 'admin') {
  const actions = argv.slice(1).filter((a) => ADMIN_ACTIONS.includes(a));
  if (opts.dirs.length || actions.length > 1 || (opts.mode && actions.length)) {
    console.error('mdhouse: usage: mdhouse admin [--workspace | --viewer | --list | --revoke] [--port <n>]');
    process.exit(2);
  }
  const action = actions[0];
  // The terminal is the OS owner — the administrator: the mode is set here, in this user's prefs, the daemon reads it at
  // once; no browser session and no host-name rule is involved. A sign-in link only where one is needed: users configured.
  if (opts.mode) {
    const mode = await prefs.setMode(opts.mode);
    const users = Object.keys((await prefs.currentAccess()).users).length;
    if (mode === 'viewer') {
      console.log('mdhouse  mode:  viewer — every project read-only; back: mdhouse admin --workspace');
      process.exit(0);
    }
    // No users: a browser on this computer is the administrator already — a link would add nothing.
    if (!users) {
      console.log('mdhouse  mode:  workspace — reload the page: this computer\'s browser is the administrator');
      process.exit(0);
    }
    console.log('mdhouse  mode:  workspace');
    if (!(process.stdin.isTTY && process.stdout.isTTY)) {
      console.log('users are configured: sign in with mdhouse admin, in a terminal');
      process.exit(0);
    }
    const minted = await askAdminMint(opts.port);
    if (!minted) console.log(`nothing running on port ${opts.port}: the mode applies when it starts`);
    else if ('error' in minted) console.log(`users are configured, and no sign-in link can be made: ${minted.error}`);
    else {
      const seconds = Math.max(1, Math.round((minted.expiresAt - Date.now()) / 1000));
      console.log(`Users are configured — sign in: open this link in a browser on this machine within ${seconds} s; it works once:\n\n  ${minted.url}/settings#admin=${minted.proof}\n`);
    }
    process.exit(0);
  }
  if (!action && !(process.stdin.isTTY && process.stdout.isTTY)) {
    console.error('mdhouse admin: prints a secret link, so only to an interactive terminal — run it without redirecting or piping');
    process.exit(2);
  }
  const reply =
    action === '--list' ? await askAdminList(opts.port) : action === '--revoke' ? await askAdminRevoke(opts.port) : await askAdminMint(opts.port);
  if (!reply) {
    console.error(`mdhouse: nothing running on port ${opts.port}.`);
    process.exit(1);
  }
  if ('error' in reply) {
    console.error(`mdhouse admin: ${reply.error}`);
    process.exit(1);
  }
  if ('revoked' in reply) {
    console.log(`mdhouse admin: ended ${reply.revoked} browser administrator session${reply.revoked === 1 ? '' : 's'}; unused links no longer work`);
  } else if ('sessions' in reply) {
    if (!reply.sessions.length) console.log('no browser administrator sessions');
    for (const s of reply.sessions) {
      console.log(`${s.id}  since ${new Date(s.createdAt).toISOString()}  until ${new Date(s.expiresAt).toISOString()}`);
    }
  } else {
    const seconds = Math.max(1, Math.round((reply.expiresAt - Date.now()) / 1000));
    console.log(`Open this link in a browser on this machine within ${seconds} s; it works once:\n\n  ${reply.url}/settings#admin=${reply.proof}\n`);
    console.log(`End every administrator session:  mdhouse admin --revoke${portHint}`);
  }
  process.exit(0);
}

// ---------------------------------------------------------------- mdhouse exit

if (command === 'exit') {
  const ports = opts.all ? knownPorts() : [opts.port];
  let stopped = 0;
  let units = 0;
  let frozen = 0;

  for (const port of ports) {
    const ping = await askPing(port);
    const who = ping && !('error' in ping) && !ping.service ? await askExit(port) : ping;
    if (who && 'error' in who) {
      frozen++;
      console.error(`mdhouse: ${who.error}${FROZEN}`);
      continue;
    }
    const unit = who?.service;
    if (unit) {
      units++;
      console.error(`mdhouse: port ${port} is the systemd unit ${unit} — stop it with:  ${who?.stop ?? `systemctl --user stop ${unit}`}`);
      continue;
    }
    if (!who) continue;
    stopped++;
    console.log(`mdhouse  stopped ${who.url}  (pid ${who.pid})`);
    for (const root of who.roots) console.log(`  ${root.path}${root.writable ? '  [RW]' : ''}`);
  }

  if (units || frozen) process.exit(1);
  if (!stopped) {
    console.error(
      opts.all ? 'mdhouse: nothing running.' : `mdhouse: nothing running on port ${opts.port}.`,
    );
    // A daemon on another port is the likely reason someone is here; naming it saves a hunt.
    const live = (await Promise.all(knownPorts().map(async (p) => ((await answered(p)) ? p : null))))
      .filter((p): p is number => p !== null);
    if (live.length) console.error(`         Running on: ${live.join(', ')}  (mdhouse exit --port <n>)`);
    process.exit(1);
  }
  process.exit(0);
}

// ---------------------------------------------------------------- mdhouse docs

if (command === 'docs') {
  let reference: string;
  try {
    reference = realpathSync(fileURLToPath(new URL('../agents', import.meta.url)));
  } catch {
    console.error('mdhouse: the reference (agents/) is missing — a broken install');
    process.exit(1);
  }
  process.stdout.write(docsText(reference, opts.host, opts.port, argv.includes('--path')));
  process.exit(0);
}

// ---------------------------------------------------------------- mdhouse service …

if (command === 'service') {
  const from = opts.portGiven ? 'flag' : process.env.MDHOUSE_PORT ? 'env' : 'config';
  process.exit(await runService(serviceAction, { port: opts.port, from }));
}

// ---------------------------------------------------------------- access: users, --allow

/** The access settings, as `mdhouse users` and every change print them. */
const printAccess = (): void => {
  const { allow, users, hostNames } = prefs.access;
  const logins = Object.keys(users).sort();
  console.log(`mdhouse  users:  ${logins.length ? logins.join(', ') : 'none — no login asked'}`);
  console.log(`mdhouse  allow:  ${allow.length ? `${allow.join(', ')} + this machine` : 'every address'}`);
  console.log(`mdhouse  names:  ${hostNames.length ? `${hostNames.join(', ')} only` : 'localhost and IP addresses'}`);
};

/**
 * The password for `user-add <login>`: asked for on a terminal with echo off, else the first line
 * of stdin — never in argv, where shell history and the process list keep it.
 */
async function readPassword(label = 'password'): Promise<string> {
  const tty = !!process.stdin.isTTY;
  const echo = (on: boolean) => {
    if (tty) Bun.spawnSync(['stty', on ? 'echo' : '-echo'], { stdin: 'inherit' });
  };
  if (tty) process.stderr.write(`${label}: `);
  echo(false);
  process.once('SIGINT', () => {
    echo(true);
    process.stderr.write('\n');
    process.exit(130);
  });
  try {
    for await (const line of console) return line.replace(/\r$/, '');
    return '';
  } finally {
    echo(true);
    if (tty) process.stderr.write('\n');
  }
}

if (command === 'access') {
  const [verb = '', arg = ''] = argv;
  if (verb === 'user-add') {
    const colon = arg.indexOf(':');
    const login = colon < 0 ? arg : arg.slice(0, colon);
    if (!validLogin(login)) {
      console.error('mdhouse: user-add <login> — a login without spaces or ":"');
      process.exit(2);
    }
    const password = colon < 0 ? await readPassword() : arg.slice(colon + 1);
    if (!password) {
      console.error('mdhouse: user-add — no password given');
      process.exit(2);
    }
    const isNew = await prefs.setUser(login, await hashPassword(password));
    console.log(`mdhouse  ${login}  ${isNew ? 'added' : 'password changed'}`);
  } else if (verb === 'user-rm') {
    if (!(await prefs.removeUser(arg))) {
      console.error(`mdhouse: no user ${arg || '(none given)'}`);
      process.exit(1);
    }
    console.log(`mdhouse  ${arg}  removed`);
  }
  printAccess();
  process.exit(0);
}

/** `--allow reset` and the like: clear the saved list (`none` is its old name). */
const isReset = (list: string[]): boolean => list.length === 1 && (list[0] === 'reset' || list[0] === 'none');

if (opts.allow) {
  const allow = isReset(opts.allow) ? [] : opts.allow;
  const bad = allow.filter((c) => !parseCidr(c));
  if (bad.length) {
    console.error(`mdhouse: not a network: ${bad.join(', ')}  (like 192.168.1.0/24, 10.0.0.5, fd00::/8)`);
    process.exit(2);
  }
  await prefs.setAllow(allow);
  printAccess();
  if (!opts.dirs.length) process.exit(0);
}

if (opts.hostNames) {
  const names = isReset(opts.hostNames) ? [] : opts.hostNames;
  const bad = names.filter((n) => !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/.test(n) || /^[\d.]+$/.test(n));
  if (bad.length) {
    console.error(`mdhouse: not a host name: ${bad.join(', ')}  (like notes.example, box; not an IP address)`);
    process.exit(2);
  }
  await prefs.setHostNames(names);
  printAccess();
  if (!opts.dirs.length) process.exit(0);
}

if (opts.autoRw) {
  const paths = isReset(opts.autoRw) ? [] : opts.autoRw.map(canonical);
  const saved = await prefs.setAutoRw(paths);
  const on = prefs.settings.autoRw ? '' : '  (switched off in settings)';
  console.log(`mdhouse  auto-rw:  ${saved.length ? saved.join(', ') : 'none'}${saved.length ? on : ''}`);
  if (!opts.dirs.length) process.exit(0);
}

if (opts.agentBus) {
  const off = opts.agentBus === 'off';
  const url = /^https?:\/\//.test(opts.agentBus) ? opts.agentBus.replace(/\/+$/, '') : undefined;
  const socket = opts.agentBus.endsWith('.sock') ? canonical(opts.agentBus) : url;
  // a remote daemon needs a credential: asked for, never in argv; a socket is the login's own
  const token = url ? (await readPassword('agent bus token')).trim() : socket ? '' : undefined;
  if (url && !token) {
    console.error('mdhouse: --agent-bus <url> — no token given (a token for your login on that daemon)');
    process.exit(2);
  }
  const auto = opts.agentBus === 'auto';
  const ab = await prefs.setAgentBus({ enabled: auto ? 'auto' : !off, ...(socket ? { socket } : {}), ...(token !== undefined ? { token } : {}) });
  console.log(`mdhouse  agent-bus:  ${abLine(ab.stored, ab.socket)}`);
  if (!opts.dirs.length) process.exit(0);
}

if (opts.abControl) {
  const off = opts.abControl.length === 1 && opts.abControl[0] === 'off';
  const patterns = off || isReset(opts.abControl) ? [] : opts.abControl;
  const bad = badPatterns(patterns);
  if (!opts.abControl.length || bad.length) {
    console.error(`mdhouse: --ab-control: ${bad.length ? `not a regex: ${bad.join(', ')}` : 'give patterns, off or reset'}`);
    process.exit(2);
  }
  const ab = await prefs.setAgentBus({ control: off ? 'off' : patterns });
  const who = ab.control === 'off' ? 'off' : ab.control.length ? ab.control.join(', ') : "every agent the daemon admits (the owner's)";
  console.log(`mdhouse  agent-bus control:  ${who}${ab.enabled ? '' : '  (the Agent Bus is off — mdhouse --agent-bus)'}`);
  if (!opts.dirs.length) process.exit(0);
}

if (opts.mode) {
  const mode = await prefs.setMode(opts.mode);
  console.log(`mdhouse  mode:  ${mode}${mode === 'viewer' ? '  (every project read-only)' : ''}`);
  if (!opts.dirs.length) process.exit(0);
}

// ---------------------------------------------------------------- mdhouse --rm [dir ...]

if (opts.rm) {
  const asked = (opts.dirs.length ? opts.dirs : [process.cwd()]).map(canonical);
  // A running daemon serves them: it forgets them and stops serving them in one step, and its
  // open tabs hear about it.
  if (await running()) {
    const reply = await askRemove(opts.port, { dirs: asked });
    if (!reply || 'error' in reply) {
      console.error(`mdhouse: the mdhouse on ${opts.port} refused: ${reply ? reply.error : 'no answer'}`);
      process.exit(1);
    }
    for (const r of reply.results) {
      const what = r.removed
        ? `removed${r.unsaved ? ' and forgotten' : ''}`
        : r.kept
          ? `forgotten, but still served until exit — it is the last project`
          : r.unsaved
            ? 'forgotten (it was not being served)'
            : 'not saved, and not served — nothing to do';
      console.log(`mdhouse  ${r.path}  ${what}`);
    }
  } else {
    for (const dir of asked) {
      console.log(`mdhouse  ${dir}  ${(await prefs.removeSaved(dir)) ? 'forgotten' : 'was not saved — nothing to do'}`);
    }
  }
  process.exit(0);
}

// ---------------------------------------------------------------- mdhouse [dir ...]

/**
 * `-p` saves where to listen as well as what to serve: `mdhouse ~/notes -p --port 8080` makes
 * 8080 the port every later start — and the service — comes up on. Called only once the port is
 * known to hold this server or a running mdhouse, never a port something else has.
 */
const saveServer = async (): Promise<void> => {
  if (!opts.perm || !(opts.portGiven || opts.hostGiven)) return;
  const server = await prefs.setServer({
    ...(opts.portGiven ? { port: opts.port } : {}),
    ...(opts.hostGiven ? { host: opts.host } : {}),
  });
  console.log(`mdhouse  saved: listen on ${server.host ?? '127.0.0.1'}:${server.port ?? 7777}`);
};

/** Is this a directory we can serve? Saved ones may have been deleted since. */
const isDir = (abs: string): boolean => existsSync(abs) && statSync(abs).isDirectory();

/**
 * mdhouse's own reference material, the installed package's `agents/`: every daemon serves it
 * read-only as `_mdhouse`. Null when it is missing — a broken install.
 */
const REFERENCE = (() => {
  try {
    return realpathSync(fileURLToPath(new URL('../agents', import.meta.url)));
  } catch {
    return null;
  }
})();

const dirs: string[] = [];
for (const dir of opts.dirs) {
  const abs = resolve(dir);
  if (!isDir(abs)) {
    console.error(`mdhouse: not a directory: ${dir}`);
    process.exit(1);
  }
  if (canonical(abs) === REFERENCE) {
    console.error(`mdhouse: ${dir} is mdhouse's reference material — always served, read-only, as _mdhouse; it cannot be added`);
    process.exit(1);
  }
  dirs.push(abs);
}

const saved = prefs.savedDirs().filter((dir) => {
  if (!isDir(dir)) {
    console.error(`mdhouse: saved directory is gone, skipping: ${dir}  (mdhouse --rm ${dir} forgets it)`);
    return false;
  }
  if (canonical(dir) === REFERENCE) {
    console.error(`mdhouse: saved directory ${dir} is mdhouse's reference material — served read-only as _mdhouse instead`);
    return false;
  }
  return true;
});

if (!dirs.length && !saved.length) {
  if (process.env.MDHOUSE_SERVICE === '1') {
    // Nothing to serve. Exit cleanly rather than fail, so the unit is not restarted in a loop.
    console.error('mdhouse: no saved projects — nothing to serve. Save one with:  mdhouse <dir> -p');
    process.exit(0);
  } else if (!opts.fg && (await running())) {
    // One is running already (with folders added for the session): say what it serves.
    await handOver(await askDaemon(opts.port, { dirs: [], rw: false, save: false }));
  } else {
    // Nothing named, nothing saved: ask for a folder rather than guess one.
    console.error('mdhouse: which project directory? Name one, and -p saves it for every later start:');
    console.error('           mdhouse <dir> -p');
    process.exit(1);
  }
}

/**
 * What a running mdhouse is asked for: the folders named, with `--rw` and `-p`; with none named,
 * the saved ones as they are — `--rw` and `-p` never apply to the saved list.
 */
const request = dirs.length
  ? { dirs, rw: opts.rw, save: opts.perm, ...(nameArg !== undefined ? { name: nameArg } : {}) }
  : { dirs: saved, rw: false, save: false };

/**
 * Hand these directories to the mdhouse already on the port and print what it now serves.
 *
 * Adding rather than replacing is the daemon's decision, not this one's; here we only report
 * it. Never returns.
 */
async function handOver(reply: AddReply | { error: string } | null): Promise<never> {
  if (!reply) {
    console.error(`mdhouse: port ${opts.port} is in use by something that is not mdhouse.`);
    console.error('         Stop it, or pass --port <n>.');
    process.exit(1);
  }
  if ('error' in reply) {
    console.error(`mdhouse: the mdhouse on ${opts.port} refused: ${reply.error}`);
    process.exit(1);
  }
  await saveServer();

  const grew = reply.roots.some((r) => r.added);
  console.log(`mdhouse  ${reply.url}  (already running — ${grew ? 'added to it' : 'already serving that'})`);
  printRoots(reply.roots, reply.roots.length > 1);

  const ignored = [...(opts.hostGiven && reply.url !== pageUrl(opts.host, opts.port) ? ['--host'] : []), ...opts.startOnly];
  if (ignored.length) {
    console.error(`\nmdhouse: already running, so not applied: ${ignored.join(' ')}`);
    console.error(`         They take effect after  mdhouse exit${portHint}  and a fresh start.`);
  }

  // `--rw` for a folder that was already served read-only switched it over in place.
  for (const root of reply.roots) {
    if (root.upgraded) console.log(`\n  ${root.path} is writable now.`);
  }

  console.log(`\n  Stop it with:  mdhouse exit${portHint}`);

  const fresh = reply.roots.find((r) => r.asked);
  const target =
    fresh && reply.roots.length > 1 ? `${reply.url}/?root=${encodeURIComponent(fresh.id)}` : reply.url;
  if (opts.open) openBrowser(target);
  process.exit(0);
}

const stopHint = `mdhouse exit${portHint}`;

/**
 * A listen that failed because the address is not this machine's — stops with that, not "port in
 * use". Linux says EADDRNOTAVAIL; Bun on macOS reports it as EADDRINUSE, so the address is checked.
 */
function failOnAddress(err: unknown): void {
  const code = (err as { code?: string }).code;
  if (code !== 'EADDRNOTAVAIL' && !(code === 'EADDRINUSE' && !hostIsLocal(opts.host))) return;
  console.error(`mdhouse: cannot listen on ${opts.host} — not an address of this machine.`);
  console.error('         Pass --host 127.0.0.1, or an address it has.');
  process.exit(1);
}

if (!opts.fg) {
  // Already running? Hand it the directories without starting anything.
  if (await running()) await handOver(await askDaemon(opts.port, request));

  // Nobody answered on the control socket, so if the port is taken it is taken by something
  // else. Finding that out here, rather than in a detached child whose output has gone to the
  // system log, is the difference between an answer and a hunt.
  try {
    Bun.serve({ port: opts.port, hostname: opts.host, reusePort: false, fetch: () => new Response('') }).stop(true);
  } catch (err) {
    failOnAddress(err);
    if ((err as { code?: string }).code !== 'EADDRINUSE') throw err;
    // An mdhouse that is still starting — the service, a moment after `systemctl start` — holds
    // the port before its control socket is up. Give it a few seconds to answer before calling
    // it something else.
    for (let i = 0; i < 50; i++) {
      await Bun.sleep(100);
      if (await running()) await handOver(await askDaemon(opts.port, request));
    }
    console.error(`mdhouse: port ${opts.port} is in use by something that is not mdhouse.`);
    console.error('         Stop it, or pass --port <n>.');
    process.exit(1);
  }

  // The port is free and nothing is running: save here, and the daemon about to start reads them.
  await saveServer();
  if (opts.perm) for (const dir of dirs) await prefs.addSaved(canonical(dir), opts.rw ? 'rw' : null);

  /**
   * Start the server detached and wait for it to answer.
   *
   * `setsid` puts it in a session of its own, so it survives the terminal closing and a later
   * Ctrl+C in that terminal never reaches it. Without setsid (macOS has no such binary) a
   * detached child still outlives its parent, which is the part that matters.
   *
   * Its output goes through `logger` to the system log rather than to a file of our own: a
   * background process that writes somewhere only it knows about is a process whose failures
   * nobody reads, and syslog is already rotated, timestamped and greppable.
   */
  const quote = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
  // The launcher opens the browser itself, once it knows the daemon answered. Passing `-o` on
  // would have the daemon open a second tab the moment it binds.
  // `-p` is done already: the directories are in the prefs the daemon will read.
  const forwarded = argv.filter((a) => !['-o', '--open', '-p', '--perm'].includes(a));
  const self = [process.execPath, process.argv[1]!, ...forwarded, '--fg'].map(quote).join(' ');
  // Without `logger` there is nowhere to put the output; discard it rather than leave the
  // daemon writing into a pipe whose other end does not exist.
  const line = Bun.which('logger')
    ? `exec ${self} 2>&1 | exec logger -t mdhouse -p user.notice`
    : `exec ${self} >/dev/null 2>&1`;
  const setsid = Bun.which('setsid');
  const child = Bun.spawn(setsid ? [setsid, 'sh', '-c', line] : ['sh', '-c', line], {
    stdin: 'ignore',
    stdout: 'ignore',
    stderr: 'ignore',
    detached: !setsid,
    env: { ...process.env, MDHOUSE_DAEMON: '1' },
  });
  child.unref();

  let live = null;
  for (let i = 0; i < 300 && !live; i++) {
    live = await answered(opts.port);
    if (live) break;
    if (child.exitCode !== null) break;
    await Bun.sleep(100);
  }

  if (!live) {
    // It never came up. Whatever it said on the way down is in the system log, which is the
    // only place it exists — so say how to read it rather than leaving a silent failure.
    console.error(`mdhouse: the server did not start${child.exitCode !== null ? '' : ' in time'}.`);
    console.error(LOG ? `         What it said:  ${LOG.recent}` : `         Nothing kept its output here — ${FG_HINT}`);
    process.exit(1);
  }

  console.log(`mdhouse  ${live.url}`);
  printRoots(
    live.roots.map((r) => ({ ...r, id: '' })),
    false,
  );
  if (!opts.perm && !prefs.savedDirs().length) {
    console.log('\n  Serve these on every start:  mdhouse <dir> -p');
  }
  console.log(writeNote(live.roots));
  console.log(`  agent-bus:  ${abLine(prefs.agentBus.stored, prefs.agentBus.socket)}`);
  console.log(`\n  Running in the background (pid ${live.pid}).  Stop it with:  ${stopHint}`);
  console.log(`  Add more projects any time:  mdhouse <dir>`);
  console.log(LOG ? `  Watch what it does:  ${LOG.follow}` : `  Its output is not kept on this system — ${FG_HINT}`);

  if (opts.open) openBrowser(live.url);
  process.exit(0);
}

// The daemon itself: what it was asked for, plus everything saved.
// Mode per folder: `--rw` makes the folders named on this command `rw`; any other folder takes its
// saved mode — `rw` saved with `-p --rw`, `ro` set read-only — else `inherit`. One `--rw` never
// spreads to the others. A folder named with `-p` and no `--rw` loses a saved `rw` and keeps a saved `ro`.
const named = new Set(dirs.map(canonical));
const startMode = (path: string): AccessMode => {
  if (named.has(path) && opts.rw) return 'rw';
  const stored = prefs.savedMode(path) ?? 'inherit';
  return named.has(path) && opts.perm && stored === 'rw' ? 'inherit' : stored;
};
const registry = await Registry.create([...new Set([...named, ...saved.map(canonical)])].map((path) => ({ path, mode: startMode(path) })));
if (!REFERENCE) {
  console.error(`mdhouse: the reference material is missing: ${fileURLToPath(new URL('../agents', import.meta.url))} — reinstall mdhouse`);
  process.exit(1);
}
// Last, so the project roots keep their ids and the first of them stays the default.
await registry.addReference(REFERENCE, '_mdhouse', 'mdhouse reference');

// Nothing answers until `-p` and `--name` below have landed: the launcher reports the first answer.
const { promise: ready, resolve: answer } = Promise.withResolvers<void>();
let started: Awaited<ReturnType<typeof serve>>;
try {
  started = await serve({
    ready,
    registry,
    prefs,
    port: opts.port,
    hostname: opts.host,
    noGit: opts.noGit,
    gitLogLimit: opts.gitLog,
    includeIgnoredDefault: opts.all,
    localAdmin: true,
  });
} catch (err) {
  failOnAddress(err);
  const code = (err as { code?: string }).code;
  if (code !== 'EADDRINUSE') throw err;
  if (process.env.MDHOUSE_SERVICE === '1') {
    // Under systemd, handing over would end the unit "successfully" while another copy serves:
    // fail instead, so Restart=on-failure keeps trying until the port is free.
    console.error(`mdhouse: port ${opts.port} is taken — not starting; systemd will retry`);
    process.exit(1);
  }

  /**
   * The port is taken. If an mdhouse is behind it, hand it these directories rather than
   * failing: `mdhouse <dir>` should end on a page, not on an error telling you to pick a
   * port. The daemon adds them to what it already serves — it never swaps its trees out from
   * under a tab someone is reading.
   */
  await handOver(await askDaemon(opts.port, request));
  throw err; // unreachable: handOver never returns
}
const { server, shutdown, control } = started;
// `-p` is a promise that a directory comes back on every start, however the start was asked for.
await saveServer();
if (opts.perm) for (const dir of named) await prefs.addSaved(dir, opts.rw ? 'rw' : null);
// `--name` on a fresh start, once `-p` has saved: the name goes to prefs for a saved root, else memory.
if (nameArg !== undefined) await started.setRootName(canonical(dirs[0]!), nameArg);
answer();

const url = pageUrl(opts.host, server.port);
console.log(`mdhouse  ${url}`);
printRoots(
  registry.list().map((r) => ({ ...r, saved: prefs.isSaved(r.path) })),
  !registry.single,
);
console.log(writeNote(registry.list()));
console.log(`  agent-bus:  ${abLine(prefs.agentBus.stored, prefs.agentBus.socket)}`);
const unit = ownUnit();
console.log(
  unit
    ? `\n  Running as ${unit} — stop it with:  ${ownStopCommand()}`
    : !control
      ? `\n  ${stopHint} cannot reach it: another mdhouse on port ${opts.port} holds the control socket.` +
        `\n  ${process.env.MDHOUSE_DAEMON === '1' ? `kill ${process.pid}` : 'Ctrl+C'} stops it.`
      : process.env.MDHOUSE_DAEMON === '1'
        ? `\n  Started in the background — stop it with ${stopHint}.`
        : `\n  In the foreground — Ctrl+C stops it, and so does ${stopHint}.`,
);

if (opts.open) openBrowser(url);

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, shutdown);

// First launch (MW.2.3): only here, in the serving daemon, after listen; in the background — it never blocks or fails serving.
void firstLaunch({ prefs, files: firstLaunchFiles });
