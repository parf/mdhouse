import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Prefs } from '../src/lib/prefs';
import { lineHash } from '../src/lib/qa';
import { Registry, RootScopeError, withRootScope, type Root } from '../src/lib/roots';
import { TeamAccess, type TeamState } from '../src/lib/team-access';
import { activationBlockers, GUEST_ROUTES, hasTeamRoute, isGuestRoot, TEAM_ROUTES, teamRoute } from '../src/lib/team-runtime';
import { serve } from '../src/server';
import { adminLogin } from './admin-login';
import { testPort } from './ports';

const profiles: Record<string, { id: number; login: string }> = {
  'gh-admin': { id: 11, login: 'gh-admin' },
  alice: { id: 12, login: 'alice' },
  bob: { id: 13, login: 'bob' },
  carol: { id: 14, login: 'carol' },
  mallory: { id: 15, login: 'mallory' },
};
const user = (p: { id: number; login: string }) => ({ ...p, name: p.login.toUpperCase(), type: 'User', avatar_url: 'https://avatars.githubusercontent.com/u/1' });

/** A GitHub that never leaves the process: user lookups, the PKCE-checked token exchange and the profile read. */
function fakeGitHub() {
  /** Holds the token exchange until released: a ban can land while the provider is awaited. */
  const hold: { on: boolean; entered?: () => void; release?: () => void } = { on: false };
  const challenges = new Map<string, string>();
  const tokens = new Map<string, string>();
  const calls: string[] = [];
  const request = Object.assign(async (input: URL | RequestInfo, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push(`${init?.method ?? 'GET'} ${url.origin}${url.pathname}`);
    if (url.origin === 'https://api.github.com' && url.pathname.startsWith('/users/')) {
      const p = profiles[decodeURIComponent(url.pathname.slice(7))];
      return p ? Response.json(user(p)) : Response.json({}, { status: 404 });
    }
    if (url.href === 'https://github.com/login/oauth/access_token') {
      if (hold.on) {
        hold.on = false;
        await new Promise<void>((resolve) => { hold.release = resolve; hold.entered?.(); });
      }
      const body = new URLSearchParams(init!.body as URLSearchParams);
      const code = body.get('code')!;
      const challenge = challenges.get(code.split(':')[1] ?? '');
      if (!challenge || createHash('sha256').update(body.get('code_verifier')!).digest('base64url') !== challenge) return Response.json({ error: 'bad_verifier' });
      const token = `tok-${code.split(':')[0]}`;
      tokens.set(token, code.split(':')[0]!);
      return Response.json({ access_token: token });
    }
    if (url.href === 'https://api.github.com/user') {
      const who = tokens.get(String((init!.headers as Record<string, string>).authorization).slice(7));
      return who ? Response.json(user(profiles[who]!)) : Response.json({}, { status: 401 });
    }
    return Response.json({}, { status: 500 });
  }, { preconnect: fetch.preconnect }) as typeof fetch;
  return { request, challenges, calls, hold };
}

describe('Team routes: every registered route has a reviewed Team classification', () => {
  test('unlisted is refused; the table names no route the server does not have', async () => {
    expect(teamRoute('GET', '/api/never-reviewed')).toEqual({ policy: 'denied', why: 'This route has not been reviewed for Team.' });
    expect(teamRoute('POST', '/api/task').policy).toBe('write');
    expect(teamRoute('*', '/api/git/push').policy).toBe('denied');
    const base = await realpath(await mkdtemp(join(tmpdir(), 'mdhouse-team-routes-')));
    await mkdir(join(base, 'a'));
    const prefs = await Prefs.load(join(base, 'config', 'prefs.json'));
    const s = await serve({ registry: await Registry.create([join(base, 'a')]), prefs, port: 0, hostname: '127.0.0.1', noGit: true });
    try {
      const unclassified = s.routes.filter((r) => r.path !== '/__app/' ? !hasTeamRoute(r.method, r.path) : false).map((r) => `${r.method} ${r.path}`);
      expect(unclassified).toEqual([]);
      // a bare handler answers every method: its entry must be the wildcard, never one method that would leave the others unlisted
      for (const r of s.routes.filter((r) => r.method === '*' && r.path !== '/__app/')) expect([r.path, `* ${r.path}` in TEAM_ROUTES]).toEqual([r.path, true]);
      for (const m of ['GET', 'POST', 'HEAD']) expect(teamRoute(m, '/api/tree').policy).toBe('read');
    } finally {
      s.server.stop(true);
      s.watcher.close();
      s.control?.stop();
      await rm(base, { recursive: true, force: true });
    }
  });
});

describe('registry scope', () => {
  test('a scoped lookup sees only what the scope allows; writes need canWrite; safety checks still see everything', async () => {
    const base = await realpath(await mkdtemp(join(tmpdir(), 'mdhouse-scope-')));
    await mkdir(join(base, 'a'));
    await mkdir(join(base, 'b'));
    await writeFile(join(base, 'a', 'x.md'), '# x\n');
    await writeFile(join(base, 'b', 'y.md'), '# y\n');
    try {
      const registry = await Registry.create([join(base, 'a'), join(base, 'b')], 'rw');
      const [a, b] = registry.all() as [Root, Root];
      const scope = { allows: (r: Root) => r === a, canWrite: () => false };
      expect(registry.list().length).toBe(2);
      await withRootScope(scope, async () => {
        expect(registry.list().map((r) => r.id)).toEqual([a.id]);
        expect(registry.get(b.id)).toBeUndefined();
        expect(registry.projects().length).toBe(1);
        expect(await registry.resolve(`${b.id}/y.md`)).toBeNull();
        expect(await registry.fromDocUrl(`/${b.id}/y.md`)).toBeNull();
        const loc = await registry.resolve(`${a.id}/x.md`);
        expect(loc).not.toBeNull();
        expect(registry.writableAt(loc!)).toBe(false);
        await expect(registry.writeFile(`${a.id}/x.md`, 'no')).rejects.toThrow();
        expect(registry.all().length).toBe(2);
      });
      const none = { allows: () => false, canWrite: () => false };
      expect(() => withRootScope(none, () => registry.defaultRoot())).toThrow(RootScopeError);
      expect(registry.defaultRoot().id).toBe(a.id);
      await registry.writeFile(`${a.id}/x.md`, '# changed\n');
    } finally {
      await rm(base, { recursive: true, force: true });
    }
  });
});

describe('revocation while a request is in flight', () => {
  const left = (dir: string) => Bun.$`ls -A ${dir}`.text().then((t) => t.trim().split('\n').filter(Boolean).sort());

  test('writeFile asks the scope again after its last await: a write revoked meanwhile is refused, its temp file removed, the target untouched', async () => {
    const base = await realpath(await mkdtemp(join(tmpdir(), 'mdhouse-wr-')));
    await mkdir(join(base, 'a'));
    await writeFile(join(base, 'a', 'x.md'), '# original\n');
    try {
      const registry = await Registry.create([join(base, 'a')], 'rw');
      const root = registry.all()[0]!;
      let asked = 0;
      // writable when the write starts, revoked by the time it would commit
      const scope = { allows: () => true, canWrite: () => ++asked <= 1 };
      await expect(withRootScope(scope, () => registry.writeFile(`${root.id}/x.md`, '# changed\n'))).rejects.toThrow();
      expect(asked).toBe(2);
      expect(readFileSync(join(base, 'a', 'x.md'), 'utf8')).toBe('# original\n');
      expect(await left(join(base, 'a'))).toEqual(['x.md']);
      // the same scope that stays writable commits
      await withRootScope({ allows: () => true, canWrite: () => true }, () => registry.writeFile(`${root.id}/x.md`, '# changed\n'));
      expect(readFileSync(join(base, 'a', 'x.md'), 'utf8')).toBe('# changed\n');
      expect(await left(join(base, 'a'))).toEqual(['x.md']);
    } finally {
      await rm(base, { recursive: true, force: true });
    }
  });

  test('writeFile refuses when the link it wrote through was repointed meanwhile, and removes its temp file', async () => {
    const base = await realpath(await mkdtemp(join(tmpdir(), 'mdhouse-wl-')));
    await mkdir(join(base, 'a'));
    await writeFile(join(base, 'a', 'x.md'), '# x\n');
    await writeFile(join(base, 'a', 'z.md'), '# z\n');
    await Bun.$`ln -s x.md ${join(base, 'a', 'link.md')}`;
    try {
      const registry = await Registry.create([join(base, 'a')], 'rw');
      const root = registry.all()[0]!;
      let asked = 0;
      const scope = {
        allows: () => {
          // the second lookup is the one after the last await: the link is swapped just before it
          if (++asked === 2) Bun.spawnSync(['ln', '-sfn', 'z.md', join(base, 'a', 'link.md')]);
          return true;
        },
        canWrite: () => true,
      };
      await expect(withRootScope(scope, () => registry.writeFile(`${root.id}/link.md`, '# written\n'))).rejects.toThrow('the path changed');
      expect([readFileSync(join(base, 'a', 'x.md'), 'utf8'), readFileSync(join(base, 'a', 'z.md'), 'utf8')]).toEqual(['# x\n', '# z\n']);
      expect(await left(join(base, 'a'))).toEqual(['link.md', 'x.md', 'z.md']);
    } finally {
      await rm(base, { recursive: true, force: true });
    }
  });

  test('runScoped discards an answer computed before a ban, a sign-out or a changed grant, and passes an unchanged one', async () => {
    const { runScoped } = await import('../src/lib/team-runtime');
    let valid = true;
    let grants = 'a:ro';
    const check = { valid: () => valid, fingerprint: () => grants };
    const slow = (change: () => void) => async () => {
      await Promise.resolve();
      change();
      await new Promise((r) => setTimeout(r, 5));
      return new Response('secret');
    };
    expect((await runScoped(check, slow(() => {}))).ok).toBe(true);
    expect(await runScoped(check, slow(() => { grants = 'a:rw'; }))).toEqual({ ok: false, why: 'changed' });
    expect(await runScoped(check, slow(() => { valid = false; }))).toEqual({ ok: false, why: 'login' });
  });
});

describe('Team sign-in revalidates after the provider answers', () => {
  test('a ban or a deactivation while GitHub is awaited issues no session', async () => {
    const w = await world();
    try {
      await add(w, 'gh-admin');
      await add(w, 'alice');
      const team = await (await w.api(w.owner, '/api/team')).json();
      const aliceId = team.users.find((u: { login: string }) => u.login === 'alice').id;
      expect((await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' })).status).toBe(200);
      const begin = async () => {
        const start = await fetch(`${w.origin}/auth/github/login`, { redirect: 'manual' });
        const target = new URL(start.headers.get('location')!);
        const state = target.searchParams.get('state')!;
        w.gh.challenges.set(state, target.searchParams.get('code_challenge')!);
        const cookie = start.headers.get('set-cookie')!.split(';')[0]!;
        return () => fetch(`${w.origin}/auth/github/callback?state=${state}&code=alice:${state}`, { redirect: 'manual', headers: { cookie } });
      };
      const raced = async (change: () => Promise<unknown>) => {
        const callback = await begin();
        const reached = new Promise<void>((resolve) => (w.gh.hold.entered = resolve));
        w.gh.hold.on = true;
        const pending = callback();
        await reached;
        await change();
        w.gh.hold.release!();
        return pending;
      };
      const banned = await raced(() => w.update({ action: 'ban', userId: aliceId, banned: true }));
      expect(banned.status).toBe(403);
      expect(banned.headers.getSetCookie().some((c) => c.startsWith(`mdhouse-team-${w.port}=`) && !c.includes('Max-Age=0'))).toBe(false);
      await w.update({ action: 'ban', userId: aliceId, banned: false });
      const off = await raced(async () => w.ownerPost('/api/team/activation', { revision: await w.revision(), active: false, confirm: 'deactivate team' }));
      expect(off.status).toBe(403);
      expect(off.headers.getSetCookie().some((c) => c.startsWith(`mdhouse-team-${w.port}=`) && !c.includes('Max-Age=0'))).toBe(false);
    } finally {
      await w.stop();
    }
  });
});

describe('Team: an answer computed before a ban or a grant change is not sent', () => {
  test('doc, raw, the fallback page and a grant change in flight', async () => {
    let release: (() => void) | null = null;
    let entered: (() => void) | null = null;
    let holding = false;
    const w = await world({
      hold: async () => {
        if (!holding) return;
        holding = false;
        await new Promise<void>((resolve) => { release = resolve; entered?.(); });
      },
    });
    try {
      await add(w, 'gh-admin');
      await add(w, 'alice');
      const team = await (await w.api(w.owner, '/api/team')).json();
      const aliceId = team.users.find((u: { login: string }) => u.login === 'alice').id;
      expect((await grant(w, w.a, 'user', aliceId, 'rw')).status).toBe(200);
      expect((await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' })).status).toBe(200);
      let alice = await w.login('alice');
      const inFlight = async (path: string, headers: Record<string, string>, change: () => Promise<unknown>) => {
        const reached = new Promise<void>((resolve) => (entered = resolve));
        holding = true;
        const pending = w.api(alice, path, { headers });
        await reached;
        await change();
        release!();
        return pending;
      };
      for (const [path, headers] of [[`/api/doc?p=${w.a.id}/note.md`, {}], [`/api/raw?p=${w.a.id}/note.md`, {}], [`/${w.a.id}/note.md`, { accept: 'text/html' }]] as const) {
        // no change: the answer goes out
        expect([path, (await inFlight(path, headers, async () => {})).status]).toEqual([path, 200]);
        // a grant change meanwhile: 409, nothing of the document
        const changed = await inFlight(path, headers, () => grant(w, w.a, 'user', aliceId, 'ro'));
        const body = await changed.text();
        expect([path, changed.status, body.includes('a note'), body.includes('reason')]).toEqual([path, 409, false, true]);
        await grant(w, w.a, 'user', aliceId, 'rw');
        // a ban meanwhile: the session is gone, so sign-in, never the document
        const banned = await inFlight(path, headers, () => w.update({ action: 'ban', userId: aliceId, banned: true }));
        const text = await banned.text();
        expect([path, banned.status === 401 || banned.status === 302, text.includes('a note')]).toEqual([path, true, false]);
        await w.update({ action: 'ban', userId: aliceId, banned: false });
        alice = await w.login('alice');
        expect(alice).toMatch(/^mdhouse-team-/);
      }
    } finally {
      await w.stop();
    }
  });
});

describe('activation rules', () => {
  const state = (over: Partial<TeamState> = {}): TeamState => ({ revision: 'r', active: false, adminId: '11', users: [{ id: '11', login: 'gh-admin', name: null, groups: ['all-users'], banned: false }], groups: [], projects: [], ...over });
  test('needs sign-in configured and a registered unbanned administrator, and permits nested projects', () => {
    const ok = { state: state(), oauthReady: true, projects: [{ name: 'a', path: '/srv/a' }, { name: 'b', path: '/srv/b' }] };
    expect(activationBlockers(ok)).toEqual([]);
    expect(activationBlockers({ ...ok, oauthReady: false }).join()).toContain('GitHub sign-in is not configured');
    expect(activationBlockers({ ...ok, state: state({ adminId: null, users: [] }) }).join()).toContain('Add the Team administrator');
    expect(activationBlockers({ ...ok, state: state({ users: [{ id: '11', login: 'gh-admin', name: null, groups: ['all-users'], banned: true }] }) }).join()).toContain('banned');
    expect(activationBlockers({ ...ok, projects: [{ name: 'a', path: '/srv/a' }, { name: 'sub', path: '/srv/a/sub' }] })).toEqual([]);
    expect(activationBlockers({ ...ok, basicUsers: true }).join()).toContain('Basic-auth users are configured');
    expect(activationBlockers({ ...ok, basicUsers: false })).toEqual([]);
    expect(activationBlockers({ ...ok, projects: [{ name: 'root', path: '/' }] }).join()).toContain('whole filesystem');
    expect(activationBlockers({ ...ok, projects: [{ name: 'cfg', path: '/home/u/.config/mdhouse', instance: true }] }).join()).toContain("holds mdhouse's own configuration");
  });

  test('a failed activation is written back and Team stays off; a failed ban refresh fails closed', async () => {
    const dir = await realpath(await mkdtemp(join(tmpdir(), 'mdhouse-rollback-')));
    chmodSync(dir, 0o700);
    try {
      let fail = false;
      const seen: boolean[] = [];
      const access = TeamAccess.open({ dir, syncAuth: (next) => { seen.push(next.active); if (fail && next.active) throw new Error('refresh'); } });
      access.update(access.snapshot().revision, { action: 'add', user: { id: '11', login: 'gh-admin', name: null } });
      fail = true;
      const before = readFileSync(join(dir, 'team-access.json'), 'utf8');
      expect(() => access.update(access.snapshot().revision, { action: 'activation', active: true })).toThrow('previous state was restored');
      expect(access.snapshot().active).toBe(false);
      expect(JSON.parse(readFileSync(join(dir, 'team-access.json'), 'utf8')).active).toBe(false);
      expect(readFileSync(join(dir, 'team-access.json'), 'utf8')).not.toBe(before);
      expect(seen.slice(-2)).toEqual([true, false]);
      fail = false;
      expect(access.update(access.snapshot().revision, { action: 'activation', active: true }).active).toBe(true);
      access.update(access.snapshot().revision, { action: 'add', user: { id: '12', login: 'alice', name: null } });
      fail = true;
      expect(() => access.update(access.snapshot().revision, { action: 'ban', userId: '12', banned: true })).toThrow('authorization refresh failed');
      expect(() => access.snapshot()).toThrow('unavailable');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('the administrator must exist, unbanned, to activate', async () => {
    const dir = await realpath(await mkdtemp(join(tmpdir(), 'mdhouse-activate-')));
    chmodSync(dir, 0o700);
    try {
      const access = TeamAccess.open({ dir });
      expect(() => access.update(access.snapshot().revision, { action: 'activation', active: true })).toThrow('registered, unbanned administrator');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

interface World {
  base: string;
  origin: string;
  port: number;
  a: Root;
  b: Root;
  owner: string;
  gh: ReturnType<typeof fakeGitHub>;
  prefs: Prefs;
  stop: (keep?: boolean) => Promise<void>;
  revision: () => Promise<string>;
  ownerPost: (path: string, body: unknown) => Promise<Response>;
  update: (body: Record<string, unknown>) => Promise<Response>;
  login: (who: string) => Promise<string>;
  api: (cookie: string | null, path: string, init?: RequestInit) => Promise<Response>;
  ws: (cookie: string | null) => Promise<{ messages: any[]; closed: Promise<number>; socket: WebSocket }>;
  routes: readonly { path: string; method: string }[];
}

const ENV = ['MDHOUSE_GITHUB_CLIENT_ID', 'MDHOUSE_GITHUB_CLIENT_SECRET', 'MDHOUSE_GITHUB_CALLBACK_URL', 'MDHOUSE_TEAM'] as const;

let nextPort = 61910;
async function world(opts: { oauth?: boolean; roots?: (base: string) => string[]; env?: Record<string, string>; base?: string; git?: boolean; hold?: (req: Request) => Promise<void>; reference?: string } = {}): Promise<World> {
  const saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
  for (const k of ENV) delete process.env[k];
  if (opts.oauth !== false) {
    process.env.MDHOUSE_GITHUB_CLIENT_ID = 'client';
    process.env.MDHOUSE_GITHUB_CLIENT_SECRET = 'secret';
    process.env.MDHOUSE_GITHUB_CALLBACK_URL = 'http://127.0.0.1:9/auth/github/callback';
  }
  Object.assign(process.env, opts.env ?? {});
  const base = opts.base ?? (await realpath(await mkdtemp(join(tmpdir(), 'mdhouse-teamrt-'))));
  for (const dir of opts.base ? [] : ['a', 'b']) {
    await mkdir(join(base, dir));
    if (dir === 'a') await mkdir(join(base, 'a', 'sub'));
    await writeFile(join(base, dir, 'note.md'), `# ${dir} note\n\n- [ ] task ${dir}\n`);
    await writeFile(join(base, dir, 'other.md'), `# ${dir} other\n`);
  }
  const prefs = await Prefs.load(join(base, 'config', 'prefs.json'));
  const registry = await Registry.create(opts.roots ? opts.roots(base) : [join(base, 'a'), join(base, 'b')], 'rw');
  if (opts.reference) await registry.addReference(opts.reference, '_mdhouse');
  const gh = fakeGitHub();
  const s = await serve({ registry, prefs, port: testPort(nextPort++), hostname: '127.0.0.1', localAdmin: true, noGit: !opts.git, teamFetch: gh.request, teamAfterHandler: opts.hold });
  for (const k of ENV) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  const port = s.server.port!;
  const origin = `http://127.0.0.1:${port}`;
  const owner = await adminLogin(port);
  const [a, b] = registry.all() as [Root, Root];
  const json = (body: unknown) => ({ headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const ownerPost = (path: string, body: unknown) => fetch(origin + path, { method: 'POST', ...json(body), headers: { ...json(body).headers, cookie: owner } });
  const revision = async (): Promise<string> => (await (await fetch(`${origin}/api/team`, { headers: { cookie: owner } })).json()).revision;
  const update = async (body: Record<string, unknown>) => ownerPost('/api/team', { revision: await revision(), ...body });
  const jar = new Map<string, string>();
  const api = (cookie: string | null, path: string, init: RequestInit = {}) =>
    fetch(origin + path, { redirect: 'manual', ...init, headers: { origin, ...(cookie ? { cookie } : {}), ...(init.headers as Record<string, string>) } });
  const login = async (who: string): Promise<string> => {
    const start = await fetch(`${origin}/auth/github/login`, { redirect: 'manual' });
    expect(start.status).toBe(302);
    const target = new URL(start.headers.get('location')!);
    const state = target.searchParams.get('state')!;
    const stateCookie = start.headers.get('set-cookie')!;
    expect(stateCookie).toMatch(/HttpOnly/);
    expect(target.searchParams.get('code_challenge_method')).toBe('S256');
    gh.challenges.set(state, target.searchParams.get('code_challenge')!);
    const back = await fetch(`${origin}/auth/github/callback?state=${state}&code=${who}:${state}`, { redirect: 'manual', headers: { cookie: stateCookie.slice(0, stateCookie.indexOf(';')) } });
    if (back.status !== 303) return `FAILED:${back.status}`;
    const set = back.headers.getSetCookie().find((c) => c.startsWith(`mdhouse-team-${port}=`))!;
    const cookie = set.slice(0, set.indexOf(';'));
    jar.set(who, cookie);
    return cookie;
  };
  const ws = (cookie: string | null) =>
    new Promise<{ messages: any[]; closed: Promise<number>; socket: WebSocket }>((resolve, reject) => {
      const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { origin, ...(cookie ? { cookie } : {}) } } as never);
      const messages: any[] = [];
      const closed = new Promise<number>((done) => (socket.onclose = (e) => done(e.code)));
      socket.onmessage = (e) => {
        messages.push(JSON.parse(String(e.data)));
        if (messages.length === 1) resolve({ messages, closed, socket });
      };
      socket.onerror = () => reject(new Error('socket refused'));
      setTimeout(() => reject(new Error('socket timeout')), 5000);
    });
  return {
    base, origin, port, a, b, owner, gh, ownerPost, revision, update, login, api, ws, prefs, routes: s.routes,
    stop: async (keep = false) => {
      s.server.stop(true);
      s.watcher.close();
      s.control?.stop();
      if (!keep) await rm(base, { recursive: true, force: true });
    },
  };
}

const grant = (w: World, root: Root, subject: 'user' | 'group', subjectId: string, access: string | null) =>
  w.update({ action: 'grant', projectId: root.id, subject, subjectId, access });
const add = async (w: World, login: string) => {
  const preview = await (await w.ownerPost('/api/team/preview', { login })).json();
  return w.update({ action: 'add', token: preview.token });
};
const settle = (ms = 150) => new Promise((r) => setTimeout(r, ms));

describe('Team in a running server', () => {
  let w: World;
  beforeAll(async () => {
    w = await world();
  }, 30_000);
  afterAll(async () => {
    await w?.stop();
  });

  test('Personal is unchanged until activation: no sign-in, no sessions, every project, loopback is the administrator', async () => {
    expect((await w.api(null, '/auth/github/login')).status).toBe(404);
    expect((await w.api(null, '/api/team/me')).status).toBe(404);
    const roots = await (await w.api(null, '/api/roots')).json();
    expect(roots.roots.map((r: { id: string }) => r.id).sort()).toEqual([w.a.id, w.b.id].sort());
    expect(roots.roots[0].path).toContain(w.base);
    expect(await (await w.api(null, '/api/admin')).json()).toEqual({ admin: true, local: true });
    expect((await w.api(null, `/api/doc?p=${w.b.id}/note.md`)).status).toBe(200);
  });

  test('activation is refused until the administrator exists, and only the owner may switch it', async () => {
    const early = await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' });
    expect(early.status).toBe(409);
    expect((await early.json()).error).toContain('Add the Team administrator');
    const before = await (await w.api(w.owner, '/api/team')).json();
    expect([before.owner, before.canActivate, before.canDeactivate, before.blockers.length > 0]).toEqual([true, false, false, true]);
    expect((await add(w, 'gh-admin')).status).toBe(200);
    const ready = await (await w.api(w.owner, '/api/team')).json();
    expect([ready.owner, ready.canActivate]).toEqual([true, true]);
    for (const who of ['alice', 'bob', 'carol']) expect((await add(w, who)).status).toBe(200);
    expect(await (await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'yes' })).json()).toMatchObject({ reason: 'confirm' });
    expect((await w.ownerPost('/api/team/activation', { revision: 'stale', active: true, confirm: 'activate team' })).status).toBe(409);
    const stranger = await fetch(`${w.origin}/api/team/activation`, { method: 'POST', headers: { origin: 'http://evil.example', 'content-type': 'application/json' }, body: JSON.stringify({ revision: await w.revision(), active: true, confirm: 'activate team' }) });
    expect(stranger.status).toBe(403);
    expect((await w.api(null, '/auth/github/login')).status).toBe(404);
  });

  test('grants staged before activation: alice RO on a, bob RW on a, carol in group docs RW on b, direct none overrides', async () => {
    const team = await (await w.api(w.owner, '/api/team')).json();
    const id = (login: string) => team.users.find((u: { login: string }) => u.login === login).id;
    expect((await grant(w, w.a, 'user', id('alice'), 'ro')).status).toBe(200);
    expect((await grant(w, w.a, 'user', id('bob'), 'rw')).status).toBe(200);
    expect((await w.update({ action: 'groups', userId: id('carol'), groups: 'docs' })).status).toBe(200);
    expect((await grant(w, w.b, 'group', 'docs', 'rw')).status).toBe(200);
    expect((await grant(w, w.a, 'group', 'docs', 'rw')).status).toBe(200);
    expect((await grant(w, w.a, 'user', id('carol'), 'none')).status).toBe(200);
  });

  test('activating: owner confirmation, then Personal ends — loopback is no longer the administrator, nothing is open without an account', async () => {
    const res = await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' });
    expect(res.status).toBe(200);
    expect((await res.json()).active).toBe(true);
    expect(await (await w.api(null, '/api/admin')).json()).toEqual({ admin: false });
    for (const path of ['/api/roots', '/api/tree?root=' + w.a.id, `/api/doc?p=${w.a.id}/note.md`, `/api/raw?p=${w.a.id}/note.md`, `/api/search?root=${w.a.id}&q=a`, '/api/team/me', '/api/files?p=' + w.a.id]) {
      const r = await w.api(null, path);
      expect([path, r.status]).toEqual([path, 401]);
      expect(await r.json()).toMatchObject({ reason: 'login' });
    }
    const page = await w.api(null, '/', { headers: { accept: 'text/html' } });
    expect([page.status, page.headers.get('location')]).toEqual([302, '/auth/github/login']);
    const root = await w.api(null, `/${w.a.id}/note.md`, { headers: { accept: 'text/html' } });
    expect([root.status, root.headers.get('location')]).toEqual([302, '/auth/github/login']);
    expect((await w.api(null, '/ws')).status).not.toBe(101);
    expect((await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: false, confirm: 'deactivate team' })).status).toBe(200);
    expect(await (await w.api(null, '/api/admin')).json()).toEqual({ admin: true, local: true });
    expect((await w.api(null, '/api/roots')).status).toBe(200);
    expect((await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' })).status).toBe(200);
  });

  test('sign-in: known accounts only, PKCE and state checked, an unregistered or tampered exchange gets nothing', async () => {
    expect(await w.login('mallory')).toBe('FAILED:403');
    const start = await fetch(`${w.origin}/auth/github/login`, { redirect: 'manual' });
    const target = new URL(start.headers.get('location')!);
    const state = target.searchParams.get('state')!;
    const cookie = start.headers.get('set-cookie')!.split(';')[0]!;
    w.gh.challenges.set(state, target.searchParams.get('code_challenge')!);
    // no state cookie, a state of another browser, a replayed state, a wrong verifier
    expect((await fetch(`${w.origin}/auth/github/callback?state=${state}&code=alice:${state}`, { redirect: 'manual' })).status).toBe(401);
    const ok = await fetch(`${w.origin}/auth/github/callback?state=${state}&code=alice:${state}`, { redirect: 'manual', headers: { cookie } });
    expect(ok.status).toBe(303);
    const set = ok.headers.getSetCookie().join('\n');
    expect(set).toMatch(new RegExp(`mdhouse-team-${w.port}=[A-Za-z0-9_-]{43}; Path=/; HttpOnly; SameSite=Lax`));
    expect((await fetch(`${w.origin}/auth/github/callback?state=${state}&code=alice:${state}`, { redirect: 'manual', headers: { cookie } })).status).toBe(401);
    w.gh.challenges.set('other', 'not-the-challenge');
    const forged = await fetch(`${w.origin}/auth/github/callback?state=other&code=alice:other`, { redirect: 'manual', headers: { cookie: `${cookie.split('=')[0]}=other` } });
    expect(forged.status).toBe(401);
    expect(await w.login('gh-admin')).toMatch(/^mdhouse-team-/);
  });

  test('an account sees only its granted projects: reads of another project are the same refusal as a nonexistent one', async () => {
    const alice = await w.login('alice');
    const me = await (await w.api(alice, '/api/team/me')).json();
    expect(me).toMatchObject({ user: { login: 'alice' }, admin: false, grants: { [w.a.id]: 'ro' } });
    expect(Object.keys(me.grants)).toEqual([w.a.id]);
    const roots = await (await w.api(alice, '/api/roots')).json();
    expect(roots.roots.map((r: { id: string }) => r.id)).toEqual([w.a.id]);
    expect(roots.roots[0]).toMatchObject({ path: '', writable: false });
    expect(roots.home).toBe('');
    expect(JSON.stringify(roots)).not.toContain(w.base);
    for (const path of [`/api/tree?root=${w.a.id}`, `/api/doc?p=${w.a.id}/note.md`, `/api/raw?p=${w.a.id}/note.md`, `/api/files?p=${w.a.id}`, `/api/search?root=${w.a.id}&q=note`, `/api/recents?root=${w.a.id}`]) {
      const r = await w.api(alice, path);
      expect([path, r.status]).toEqual([path, 200]);
      expect(await r.text()).not.toContain(w.base);
    }
    const missing = await w.api(alice, '/api/doc?p=nonexistent/note.md');
    for (const path of [`/api/tree?root=${w.b.id}`, `/api/doc?p=${w.b.id}/note.md`, `/api/raw?p=${w.b.id}/note.md`, `/api/files?p=${w.b.id}`, `/api/search?root=${w.b.id}&q=note`, `/api/recents?root=${w.b.id}`, `/api/choose?root=${w.b.id}&target=note&from=`]) {
      const r = await w.api(alice, path);
      expect([path, r.status >= 400]).toEqual([path, true]);
      expect(await r.text()).not.toContain('b note');
    }
    expect((await w.api(alice, `/api/doc?p=${w.b.id}/note.md`)).status).toBe(missing.status);
    // the editor's Preview: her granted project renders; another project is the same refusal as a missing document
    const preview = (rootId: string) =>
      w.api(alice, '/api/preview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ p: `${rootId}/note.md`, text: '# draft' }) });
    expect((await preview(w.a.id)).status).toBe(200);
    const refused = await preview(w.b.id);
    expect(refused.status).toBe(404);
    expect(await refused.text()).not.toContain('draft');
    // a bare request falls to a project she may see, never the first one served
    const dflt = await (await w.api(alice, '/api/tree')).json();
    expect(dflt.files.every((f: { rel: string }) => !f.rel.includes('b note'))).toBe(true);
    expect((await w.api(alice, `/${w.b.id}/note.md`, { headers: { accept: 'text/html' } })).status).toBe(404);
    expect((await w.api(alice, `/${w.a.id}/note.md`, { headers: { accept: 'text/html' } })).status).toBe(200);
    expect((await w.api(alice, `/d/${w.b.id}/note.md`, { headers: { accept: 'text/html' } })).status).not.toBe(200);
  });

  test('RO refuses every write; RW writes with its own GitHub name; a write needs the same origin; a non-granted project cannot be written', async () => {
    const alice = await w.login('alice');
    const bob = await w.login('bob');
    const doc = await (await w.api(bob, `/api/doc?p=${w.a.id}/note.md`)).json();
    expect(doc.writable).toBe(true);
    expect((await (await w.api(alice, `/api/doc?p=${w.a.id}/note.md`)).json()).writable).toBe(false);
    const task = (cookie: string, rootId: string, line: number, hash: string, origin = w.origin) =>
      w.api(cookie, '/api/task', { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ p: `${rootId}/note.md`, line, hash }) });
    const [, line, tick] = doc.html.match(/task-checkbox[^>]*data-line="(\d+)" data-hash="([0-9a-f]+)"/) ?? [];
    expect([typeof line, typeof tick]).toEqual(['string', 'string']);
    expect((await task(alice, w.a.id, Number(line), tick)).status).toBe(403);
    expect((await task(bob, w.b.id, Number(line), tick)).status).toBe(404);
    expect((await task(bob, w.a.id, Number(line), tick, 'http://evil.example')).status).toBe(403);
    expect((await task(bob, w.a.id, Number(line), tick)).status).toBe(200);
    expect(readFileSync(join(w.base, 'a', 'note.md'), 'utf8')).toContain('- [x] task a');
    // A reply under the task: RO refused; RW signs with its GitHub name, whatever the author cookie says.
    const comment = (cookie: string, rootId: string, origin = w.origin) =>
      w.api(cookie, '/api/task', { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ p: `${rootId}/note.md`, line: Number(line), hash: lineHash('- [x] task a'), op: 'comment', text: 'why so?', sign: true }) });
    expect((await comment(alice, w.a.id)).status).toBe(403);
    expect((await comment(bob, w.b.id)).status).toBe(404);
    expect((await comment(bob, w.a.id, 'http://evil.example')).status).toBe(403);
    expect((await comment(bob + '; mdhouse-author-' + w.port + '=Mallory', w.a.id)).status).toBe(200);
    const said = readFileSync(join(w.base, 'a', 'note.md'), 'utf8');
    expect(said).toContain('- [x] task a\n  > 💬 👤bob why so?');
    expect(said).not.toContain('Mallory');
    const source = await (await w.api(bob, `/api/source?p=${w.a.id}/other.md`)).json();
    const save = (cookie: string, rootId: string) =>
      w.api(cookie, '/api/source', { method: 'POST', headers: { 'content-type': 'application/json', origin: w.origin }, body: JSON.stringify({ p: `${rootId}/other.md`, hash: source.hash, text: '# edited\n' }) });
    expect((await save(alice, w.a.id)).status).toBe(403);
    expect((await save(bob, w.b.id)).status).toBe(404);
    expect((await save(bob, w.a.id)).status).toBe(200);
    expect(readFileSync(join(w.base, 'a', 'other.md'), 'utf8')).toBe('# edited\n');
    expect(readFileSync(join(w.base, 'b', 'other.md'), 'utf8')).toBe('# b other\n');
  });

  test('an insert is signed with the account\'s GitHub name, whatever the author cookie says; RO and ungranted are refused', async () => {
    const bob = await w.login('bob');
    const alice = await w.login('alice');
    const doc = await (await w.api(bob, `/api/doc?p=${w.a.id}/note.md`)).json();
    const [, line, hash] = doc.html.match(/<h1 data-line="(\d+)" data-hash="([0-9a-f]+)"/) ?? [];
    const insert = (cookie: string, rootId: string, extra = '') =>
      w.api(cookie + extra, '/api/insert', { method: 'POST', headers: { 'content-type': 'application/json', origin: w.origin }, body: JSON.stringify({ p: `${rootId}/note.md`, line: Number(line), hash, where: 'below', kind: 'my-quote', text: 'said so' }) });
    expect((await insert(alice, w.a.id)).status).toBe(403);
    expect((await insert(bob, w.b.id)).status).toBe(404);
    // an author cookie naming someone else changes nothing
    expect((await insert(bob, w.a.id, '; mdhouse-author-' + w.port + '=Mallory')).status).toBe(200);
    const text = readFileSync(join(w.base, 'a', 'note.md'), 'utf8');
    expect(text).toContain('said so');
    expect(text).toContain('bob');
    expect(text).not.toContain('Mallory');
  });

  test('group grants, a direct none, and the deny-by-default surfaces', async () => {
    const carol = await w.login('carol');
    const me = await (await w.api(carol, '/api/team/me')).json();
    expect(me.grants).toEqual({ [w.b.id]: 'rw' });
    expect((await w.api(carol, `/api/doc?p=${w.a.id}/note.md`)).status).toBeGreaterThanOrEqual(400);
    const bob = await w.login('bob');
    for (const [method, path] of [
      ['GET', '/api/git'], ['POST', '/api/git/commit-files'], ['POST', '/api/git/push'], ['GET', '/api/git/log'], ['GET', '/api/digest'],
      ['GET', '/api/ab'], ['POST', '/api/ab/send'], ['GET', '/api/ab/config'], ['GET', '/api/rag'], ['GET', '/api/rag/search'], ['GET', '/rag'],
      ['POST', '/api/settings'], ['GET', '/api/author'], ['POST', '/api/author'], ['GET', '/api/marks'],
      ['POST', '/api/roots/add'], ['POST', '/api/roots/remove'], ['POST', '/api/roots/mode'], ['GET', '/api/flow/catalog'], ['POST', '/api/flow/start'],
      ['GET', '/api/automation'], ['POST', '/api/automation/approve'], ['POST', '/api/automation/new'], ['GET', '/api/team'], ['POST', '/api/team'], ['POST', '/api/team/preview'], ['POST', '/api/team/activation'],
    ] as const) {
      const r = await w.api(bob, path, { method, headers: { 'content-type': 'application/json' }, ...(method === 'POST' ? { body: '{}' } : {}) });
      expect([method, path, r.status]).toEqual([method, path, path.startsWith('/api/team') ? 401 : 403]);
    }
    // the shell's settings, sanitized: nothing of the instance's configuration
    const settings = await w.api(bob, '/api/settings');
    expect(settings.status).toBe(200);
    expect(await settings.json()).toEqual({ editLink: false, editScheme: 'edit', autoRw: false, me: '', mode: 'workspace', team: true });
    expect((await w.api(null, '/api/settings')).status).toBe(401);
    const denied = await (await w.api(bob, '/api/git')).json();
    expect(denied).toMatchObject({ reason: 'team' });
    expect(denied.error).toContain('larger repository');
  });

  test('the Team administrator manages users from the web, but cannot switch Team off or reach the owner\'s doors', async () => {
    const admin = await w.login('gh-admin');
    expect((await (await w.api(admin, '/api/team/me')).json()).admin).toBe(true);
    const team = await w.api(admin, '/api/team');
    expect(team.status).toBe(200);
    const data = await team.json();
    const post = (path: string, body: unknown) => w.api(admin, path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    expect([data.owner, data.canActivate, data.canDeactivate]).toEqual([false, false, false]);
    expect((await post('/api/team/activation', { revision: data.revision, active: false, confirm: 'deactivate team' })).status).toBe(403);
    expect((await w.api(admin, '/api/roots')).status).toBe(200);
    expect((await (await w.api(admin, '/api/roots')).json()).roots).toEqual([]);
    // the Team administrator adds a user through the same preview/confirm exchange, bound to this very session
    const preview = await (await post('/api/team/preview', { login: 'mallory' })).json();
    expect((await w.api(await w.login('bob'), '/api/team/preview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: 'mallory' }) })).status).toBe(401);
    expect((await post('/api/team', { revision: data.revision, action: 'add', token: preview.token })).status).toBe(200);
    expect(await w.login('mallory')).toMatch(/^mdhouse-team-/);
    const bobId = data.users.find((u: { login: string }) => u.login === 'bob').id;
    const fresh = await (await w.api(admin, '/api/team')).json();
    data.revision = fresh.revision;
    expect((await post('/api/team', { revision: data.revision, action: 'groups', userId: bobId, groups: 'readers' })).status).toBe(200);
    expect((await w.api(await w.login('bob'), '/api/team')).status).toBe(401);
    expect((await post('/api/team', { revision: (await (await w.api(admin, '/api/team')).json()).revision, action: 'ban', userId: data.adminId, banned: true })).status).toBe(409);
  });

  test('the owner can reach Users for recovery without a GitHub session and gets no project data', async () => {
    expect((await w.api(w.owner, '/settings/users', { headers: { accept: 'text/html' } })).status).toBe(200);
    expect((await (await w.api(w.owner, '/api/settings')).json()).team).toBe(true);
    expect((await (await w.api(w.owner, '/api/team')).json()).canDeactivate).toBe(true);
    expect((await w.api(w.owner, '/api/roots')).status).toBe(401);
    expect((await w.api(w.owner, `/api/doc?p=${w.a.id}/note.md`)).status).toBe(401);
    expect((await w.api(null, '/settings/users', { headers: { accept: 'text/html' } })).status).toBe(302);
  });

  test('sockets: an account hears its granted roots only, with no Agent Bus topic; a grant change re-scopes it at once; a ban closes it', async () => {
    const bob = await w.login('bob');
    const team = await (await w.api(w.owner, '/api/team')).json();
    const bobId = team.users.find((u: { login: string }) => u.login === 'bob').id;
    const live = await w.ws(bob);
    expect(live.messages[0]).toMatchObject({ t: 'hello', roots: [w.a.id] });
    expect(live.messages[0].roots).not.toContain(w.b.id);
    expect((await w.ws(null).then(() => 'open', () => 'refused'))).toBe('refused');
    await writeFile(join(w.base, 'a', 'new.md'), '# new\n');
    await writeFile(join(w.base, 'b', 'new.md'), '# new\n');
    await settle(900);
    expect(live.messages.slice(1).filter((m) => m.root).every((m) => m.paths.length === 0)).toBe(true);
    const heard = live.messages.slice(1).map((m) => m.root).filter(Boolean);
    expect(heard).toContain(w.a.id);
    expect(heard).not.toContain(w.b.id);
    expect(live.messages.some((m) => m.t === 'ab')).toBe(false);
    // the grant on a is taken away: the same turn re-scopes the open socket
    const before = live.messages.length;
    expect((await grant(w, w.a, 'user', bobId, 'none')).status).toBe(200);
    await settle(100);
    const told = live.messages.slice(before);
    expect(told).toContainEqual({ t: 'roots', roots: [] });
    expect(told.findIndex((m) => m.t === 'auth')).toBeGreaterThanOrEqual(0);
    expect(told.findIndex((m) => m.t === 'auth')).toBeLessThan(told.findIndex((m) => m.t === 'roots'));
    const n = live.messages.length;
    await writeFile(join(w.base, 'a', 'later.md'), '# later\n');
    await settle(900);
    expect(live.messages.slice(n).filter((m) => m.root === w.a.id)).toEqual([]);
    expect((await w.api(bob, `/api/doc?p=${w.a.id}/note.md`)).status).toBeGreaterThanOrEqual(400);
    expect((await grant(w, w.a, 'user', bobId, 'rw')).status).toBe(200);
    // The HTTP response can beat the socket notification for the restored root.
    const deadline = Date.now() + 1000;
    while (live.messages.length === n && Date.now() < deadline) await settle(10);
    expect(live.messages.slice(n)).toEqual([{ t: 'roots', roots: [w.a.id] }]);
    // the same root at another level is an authorization change too: the page is told, with no roots message
    const level = live.messages.length;
    expect((await grant(w, w.a, 'user', bobId, 'ro')).status).toBe(200);
    await settle(100);
    expect(live.messages.slice(level).map((m) => m.t)).toEqual(['auth']);
    expect((await grant(w, w.a, 'user', bobId, 'rw')).status).toBe(200);
    await settle(100);
    expect(live.messages.slice(level).map((m) => m.t)).toEqual(['auth', 'auth']);
    // ban: the session dies on the next request and the socket is closed with it
    const alice = await w.login('alice');
    const socket = await w.ws(alice);
    const aliceId = team.users.find((u: { login: string }) => u.login === 'alice').id;
    expect((await w.update({ action: 'ban', userId: aliceId, banned: true })).status).toBe(200);
    expect(await socket.closed).toBe(1008);
    expect(socket.messages.map((m) => m.t)).toContain('auth');
    const r = await w.api(alice, '/api/roots');
    expect([r.status, (await r.json()).reason]).toEqual([401, 'login']);
    expect(await w.login('alice')).toBe('FAILED:403');
    expect((await w.update({ action: 'ban', userId: aliceId, banned: false })).status).toBe(200);
    expect(await w.login('alice')).toMatch(/^mdhouse-team-/);
    expect((await w.api(alice, '/api/roots')).status).toBe(401);
  });

  test('Viewer mode caps an RW grant to RO at once, and back', async () => {
    const bob = await w.login('bob');
    const writable = async () => (await (await w.api(bob, `/api/doc?p=${w.a.id}/note.md`)).json()).writable;
    expect(await writable()).toBe(true);
    await w.prefs.setMode('viewer');
    try {
      expect(await writable()).toBe(false);
      expect((await (await w.api(bob, '/api/roots')).json()).roots[0].writable).toBe(false);
      const save = await w.api(bob, '/api/source', { method: 'POST', headers: { 'content-type': 'application/json', origin: w.origin }, body: JSON.stringify({ p: `${w.a.id}/other.md`, hash: '0'.repeat(64), text: 'x' }) });
      expect(save.status).toBe(403);
    } finally {
      await w.prefs.setMode('workspace');
    }
    expect(await writable()).toBe(true);
  });

  test('sign-out revokes the session; deactivation ends every session and socket and returns to Personal', async () => {
    const bob = await w.login('bob');
    const signedIn = await w.ws(bob);
    expect((await w.api(bob, '/auth/logout', { method: 'POST' })).status).toBe(204);
    expect((await w.api(bob, '/api/roots')).status).toBe(401);
    expect(await signedIn.closed).toBe(1008);
    const signedOut = await w.api(null, '/auth/signed-out');
    expect(signedOut.status).toBe(200);
    expect(await signedOut.text()).toContain('href="/auth/github/login"');
    const bob2 = await w.login('bob');
    const socket = await w.ws(bob2);
    expect((await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: false, confirm: 'deactivate team' })).status).toBe(200);
    expect(await socket.closed).toBe(1008);
    expect((await w.api(bob2, '/api/roots')).status).toBe(200);
    expect((await (await w.api(null, '/api/admin')).json())).toEqual({ admin: true, local: true });
    expect((await w.api(null, '/auth/github/login')).status).toBe(404);
  });
});

describe('Team project boundaries', () => {
  test('parent and nested projects have independent grants across direct URLs, listings and search', async () => {
    const w = await world({ roots: (base) => [join(base, 'a'), join(base, 'a', 'sub')] });
    try {
      await writeFile(join(w.b.path, 'child-only.md'), '# child-only\n');
      await symlink(join(w.b.path, 'child-only.md'), join(w.a.path, 'alias.md'));
      await symlink(join(w.a.path, 'note.md'), join(w.b.path, 'outer-link.md'));
      await w.prefs.set(w.a.path, 'sub/child-only.md', 'favorite', true);
      const { id: a } = w.a;
      const { id: b } = w.b;
      const listings = [
        `/api/tree?root=${a}&reveal=sub`,
        `/api/files?p=${a}`,
        `/api/search?root=${a}&q=child-only`,
        `/api/choose?root=${a}&target=child-only&from=note.md`,
        `/api/recents?root=${a}`,
      ] as const;
      expect(await (await w.api(null, listings[0])).text()).toContain('sub/child-only.md');
      await Promise.all(listings.slice(1).map(async (path) => { await (await w.api(null, path)).text(); }));
      for (const who of ['gh-admin', 'alice', 'bob', 'carol']) expect((await add(w, who)).status).toBe(200);
      for (const [root, userId] of [[w.a, '12'], [w.b, '13'], [w.a, '14'], [w.b, '14']] as const) {
        expect((await grant(w, root, 'user', userId, 'rw')).status).toBe(200);
      }
      const res = await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' });
      expect(res.status).toBe(200);
      for (const [who, ids] of [['alice', [a]], ['bob', [b]], ['carol', [a, b]]] as const) {
        const account = await w.login(who);
        const roots = await (await w.api(account, '/api/roots')).json();
        expect(roots.roots.map((r: Root) => r.id).sort()).toEqual([...ids].sort());
        expect((await w.api(account, `/api/doc?p=${a}/note.md`)).ok).toBe(who !== 'bob');
        expect((await w.api(account, `/api/raw?p=${b}/child-only.md`)).ok).toBe(who !== 'alice');
        for (const path of [
          `/api/doc?p=${a}/sub/child-only.md`,
          `/api/raw?p=${a}/alias.md`,
          `/api/source?p=${a}/sub/child-only.md`,
          `/api/raw?p=${a}/sub/outer-link.md`,
          `/api/raw?p=${b}/outer-link.md`,
        ]) expect((await w.api(account, path)).ok).toBe(false);
        if (who === 'bob') continue;
        for (const path of listings) {
          const response = await w.api(account, path);
          expect([path, response.status]).toEqual([path, 200]);
          const data = await response.json();
          const records = data.files ?? data.hits ?? data.candidates ?? data.entries ?? data;
          expect(JSON.stringify(records)).not.toContain('sub/child-only.md');
          if (path === listings[0]) expect(JSON.stringify(data)).not.toContain('alias.md');
        }
      }
      const off = await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: false, confirm: 'deactivate team' });
      expect(off.status).toBe(200);
      expect((await w.api(null, `/api/doc?p=${a}/sub/child-only.md`)).status).toBe(200);
    } finally {
      await w.stop();
    }
  });

  test('a project that is the instance configuration directory blocks activation', async () => {
    const base = await realpath(await mkdtemp(join(tmpdir(), 'mdhouse-teamcfg-')));
    await mkdir(join(base, 'config'));
    const w = await world({ base, roots: (b) => [join(b, 'config')] });
    try {
      await add(w, 'gh-admin');
      const res = await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' });
      expect(res.status).toBe(409);
      expect((await res.json()).error).toContain("holds mdhouse's own configuration");
    } finally {
      await w.stop();
    }
  });

  test('without GitHub sign-in configured Team cannot be activated', async () => {
    const w = await world({ oauth: false });
    try {
      await add(w, 'gh-admin');
      const res = await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' });
      expect(res.status).toBe(409);
      expect((await res.json()).error).toContain('GitHub sign-in is not configured');
    } finally {
      await w.stop();
    }
  });
});

describe('Team across a restart', () => {
  test('active Team survives a restart with no session; a corrupt policy refuses everything; MDHOUSE_TEAM=off is the way back', async () => {
    const first = await world();
    const { base } = first;
    let old = '';
    try {
      await add(first, 'gh-admin');
      expect((await grant(first, first.a, 'user', '11', 'rw')).status).toBe(200);
      expect((await first.ownerPost('/api/team/activation', { revision: await first.revision(), active: true, confirm: 'activate team' })).status).toBe(200);
      old = await first.login('gh-admin');
    } finally {
      await first.stop(true);
    }
    const second = await world({ base });
    try {
      expect([(await second.api(null, '/api/roots')).status, (await second.api(old, '/api/roots')).status]).toEqual([401, 401]);
      const fresh = await second.login('gh-admin');
      expect(fresh).toMatch(/^mdhouse-team-/);
      expect((await second.api(fresh, '/api/roots')).status).toBe(200);
    } finally {
      await second.stop(true);
    }
    const file = join(base, 'config', 'team', 'team-access.json');
    const good = readFileSync(file, 'utf8');
    writeFileSync(file, '{ not json');
    const broken = await world({ base });
    try {
      for (const path of ['/api/roots', '/api/doc?p=a/note.md', '/', '/api/team']) expect([path, (await broken.api(null, path, { headers: { accept: 'text/html' } })).status]).toEqual([path, 503]);
      expect((await broken.ws(null).then(() => 'open', () => 'refused'))).toBe('refused');
      expect((await broken.api(broken.owner, '/api/team')).status).toBe(503);
    } finally {
      await broken.stop(true);
    }
    const off = await world({ base, env: { MDHOUSE_TEAM: 'off' } });
    try {
      expect((await off.api(null, '/api/roots')).status).toBe(200);
      expect((await off.api(null, '/auth/github/login')).status).toBe(404);
      expect(await (await off.api(null, '/api/admin')).json()).toEqual({ admin: true, local: true });
    } finally {
      await off.stop(true);
    }
    writeFileSync(file, good);
    const forced = await world({ base, env: { MDHOUSE_TEAM: 'off' } });
    try {
      expect((await forced.api(null, '/api/roots')).status).toBe(200);
      const data = await (await forced.api(forced.owner, '/api/team')).json();
      expect([data.active, data.forcedOff, data.owner, data.canActivate, data.canDeactivate]).toEqual([true, true, true, false, false]);
      expect((await forced.ownerPost('/api/team/activation', { revision: data.revision, active: true, confirm: 'activate team' })).status).toBe(409);
    } finally {
      await forced.stop();
    }
  });
});

describe('Team boundaries: a project inside a larger repository, links out of it, nested roots', () => {
  const sh = (cwd: string, ...cmd: string[]) => {
    const r = Bun.spawnSync(cmd, { cwd, env: { ...process.env, GIT_AUTHOR_NAME: 'Owner Name', GIT_AUTHOR_EMAIL: 'owner-secret@example.com', GIT_COMMITTER_NAME: 'Owner Name', GIT_COMMITTER_EMAIL: 'owner-secret@example.com' } });
    if (r.exitCode !== 0) throw new Error(`${cmd.join(' ')}: ${r.stderr}`);
  };

  test('a project that is a subfolder of a git repository shows nothing of the repository around it', async () => {
    const base = await realpath(await mkdtemp(join(tmpdir(), 'mdhouse-teamgit-')));
    await mkdir(join(base, 'repo', 'proj'), { recursive: true });
    await mkdir(join(base, 'repo', 'secret'));
    await writeFile(join(base, 'repo', 'proj', 'note.md'), '# note\n');
    await writeFile(join(base, 'repo', 'secret', 'private-plan.md'), '# private plan\n');
    await writeFile(join(base, 'repo', 'top.md'), '# top of repo\n');
    sh(join(base, 'repo'), 'git', 'init', '-q');
    sh(join(base, 'repo'), 'git', 'add', '-A');
    sh(join(base, 'repo'), 'git', 'commit', '-qm', 'secret launch plan');
    await writeFile(join(base, 'repo', 'proj', 'fresh.md'), '# fresh\n');
    await writeFile(join(base, 'repo', 'secret', 'untracked-secret.md'), '# u\n');
    await Bun.$`ln -s ../secret/private-plan.md ${join(base, 'repo', 'proj', 'link.md')}`;
    await Bun.$`ln -s ../secret ${join(base, 'repo', 'proj', 'dirlink')}`;
    const w = await world({ base, git: true, roots: (b) => [join(b, 'repo', 'proj')] });
    try {
      await add(w, 'gh-admin');
      await add(w, 'alice');
      const team = await (await w.api(w.owner, '/api/team')).json();
      expect((await grant(w, w.a, 'user', team.users.find((u: { login: string }) => u.login === 'alice').id, 'ro')).status).toBe(200);
      expect((await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' })).status).toBe(200);
      const alice = await w.login('alice');
      const id = w.a.id;
      const bodies: string[] = [];
      for (const path of [`/api/tree?root=${id}&ignored=1`, `/api/files?p=${id}`, `/api/search?root=${id}&q=plan&ignored=1`, `/api/search?root=${id}&q=private`, `/api/recents?root=${id}`, `/api/doc?p=${id}/note.md`, `/api/doc?p=${id}/fresh.md`, '/api/roots']) {
        const r = await w.api(alice, path);
        expect([path, r.status]).toEqual([path, 200]);
        bodies.push(await r.text());
      }
      const all = bodies.join('\n');
      for (const leak of ['secret', 'private', 'top of repo', 'owner-secret@example.com', 'Owner Name', 'launch plan', w.base]) expect([leak, all.includes(leak)]).toEqual([leak, false]);
      expect((await (await w.api(alice, `/api/doc?p=${id}/note.md`)).json()).gitRevision).toBeNull();
      // links out of the project are the jail's: refused, not followed
      for (const path of [`/api/doc?p=${id}/link.md`, `/api/raw?p=${id}/link.md`, `/api/files?p=${id}/dirlink`, `/api/doc?p=${id}/dirlink/private-plan.md`, `/api/raw?p=${id}/dirlink/private-plan.md`, `/api/doc?p=${id}/../secret/private-plan.md`, `/api/raw?p=${id}/..%2Fsecret/private-plan.md`]) {
        const r = await w.api(alice, path);
        expect([path, r.status >= 400, (await r.text()).includes('private plan')]).toEqual([path, true, false]);
      }
    } finally {
      await w.stop();
    }
  });

  test('the owner can add a nested project, which stays separated after removal and restart', async () => {
    const w = await world();
    try {
      await add(w, 'gh-admin');
      await add(w, 'alice');
      await grant(w, w.a, 'user', '12', 'ro');
      const child = join(w.base, 'a', 'sub');
      await writeFile(join(child, 'child-only.md'), '# child only\n');
      expect((await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' })).status).toBe(200);
      const alice = await w.login('alice');
      const tree = `/api/tree?root=${w.a.id}`;
      const raw = `/api/raw?p=${w.a.id}/sub/child-only.md`;
      expect(await (await w.api(alice, tree)).text()).toContain('sub/child-only.md');
      expect((await w.api(alice, raw)).status).toBe(200);
      const { askDaemon, askRemove } = await import('../src/lib/control');
      for (const bad of ['/', join(w.base, 'config')]) expect(JSON.stringify(await askDaemon(w.port, { dirs: [bad] }))).toContain('Team does not serve');
      expect(await askDaemon(w.port, { dirs: [child] })).toMatchObject({
        roots: expect.arrayContaining([expect.objectContaining({ path: child, added: true })]),
      });
      expect((await (await w.api(alice, '/api/roots')).json()).roots.map((root: Root) => root.id)).toEqual([w.a.id]);
      expect(await (await w.api(alice, tree)).text()).not.toContain('sub/child-only.md');
      expect((await w.api(alice, raw)).ok).toBe(false);
      expect(await askRemove(w.port, { dirs: [child] })).toMatchObject({ results: [{ removed: true }] });
      expect((await w.api(alice, raw)).ok).toBe(false);
      const coldChild = join(w.base, 'a', 'cold');
      await mkdir(coldChild);
      await writeFile(join(coldChild, 'cold-only.md'), '# cold only\n');
      await w.stop(true);
      const withColdChild = await world({ base: w.base, roots: (base) => [join(base, 'a'), coldChild] });
      try {
        const account = await withColdChild.login('alice');
        expect(await (await withColdChild.api(account, tree)).text()).not.toContain('cold/cold-only.md');
      } finally {
        await withColdChild.stop(true);
      }
      const restarted = await world({ base: w.base });
      try {
        const relogin = await restarted.login('alice');
        expect(await (await restarted.api(relogin, tree)).text()).not.toContain('sub/child-only.md');
        expect((await restarted.api(relogin, raw)).ok).toBe(false);
        expect((await restarted.api(relogin, `/api/raw?p=${w.a.id}/cold/cold-only.md`)).ok).toBe(false);
      } finally {
        await restarted.stop();
      }
    } finally {
      await w.stop();
    }
  });
});

describe('Team: plan dialogs', () => {
  test('templates for a member; a plan needs an RW grant: RO 403, none 404; guests get neither', async () => {
    const w = await world({ reference: join(import.meta.dir, '..', 'agents') });
    const plan = (cookie: string | null, root: string, name: string) =>
      w.api(cookie, '/api/plan/new', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ root, template: 'new-feature', name }) });
    try {
      for (const who of ['gh-admin', 'bob']) expect((await add(w, who)).status).toBe(200);
      expect((await grant(w, w.a, 'user', '13', 'rw')).status).toBe(200);
      expect((await grant(w, w.b, 'user', '13', 'ro')).status).toBe(200);
      expect((await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' })).status).toBe(200);
      const bob = await w.login('bob');
      const list = (await (await w.api(bob, '/api/plan/templates')).json()) as { templates: { id: string }[] };
      expect(list.templates.map((t) => t.id)).toEqual(['new-feature', 'business-idea', 'project']);
      expect((await w.api(null, '/api/plan/templates')).status).not.toBe(200);
      expect((await plan(bob, w.a.id, 'Search')).status).toBe(201);
      expect(existsSync(join(w.a.path, 'Plans', 'search', 'BRAINSTORM.md'))).toBe(true);
      expect((await plan(bob, w.b.id, 'Search')).status).toBe(403);
      expect((await grant(w, w.b, 'user', '13', 'none')).status).toBe(200);
      expect((await plan(bob, w.b.id, 'Search')).status).toBe(404);
      expect((await plan(null, w.a.id, 'Other')).status).not.toBe(201);
      expect(existsSync(join(w.b.path, 'Plans'))).toBe(false);
      expect(existsSync(join(w.a.path, 'Plans', 'other'))).toBe(false);
    } finally {
      await w.stop();
    }
  });
});

describe('Team: creating a Markdown file', () => {
  const create = (w: World, cookie: string, dir: string, name: string) =>
    w.api(cookie, '/api/new-file', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dir, name }) });

  test('a nested project is written with its own grant: parent-only, child-only and both', async () => {
    const w = await world({ roots: (base) => [join(base, 'a'), join(base, 'a', 'sub')] });
    try {
      for (const who of ['gh-admin', 'alice', 'bob', 'carol']) expect((await add(w, who)).status).toBe(200);
      for (const [root, userId] of [[w.a, '12'], [w.b, '13'], [w.a, '14'], [w.b, '14']] as const) {
        expect((await grant(w, root, 'user', userId, 'rw')).status).toBe(200);
      }
      expect((await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' })).status).toBe(200);
      const { id: a } = w.a;
      const { id: b } = w.b;
      for (const [who, parent, child] of [['alice', 201, 404], ['bob', 404, 201], ['carol', 201, 201]] as const) {
        const account = await w.login(who);
        expect([who, 'parent', (await create(w, account, a, `${who}-a.md`)).status]).toEqual([who, 'parent', parent]);
        expect([who, 'child', (await create(w, account, b, `${who}-b.md`)).status]).toEqual([who, 'child', child]);
        // the child's folder addressed through the parent is never the parent's to write
        expect([who, 'through', (await create(w, account, `${a}/sub`, `${who}-via.md`)).status]).toEqual([who, 'through', 404]);
        expect(existsSync(join(w.a.path, 'sub', `${who}-via.md`))).toBe(false);
        expect([existsSync(join(w.a.path, `${who}-a.md`)), existsSync(join(w.b.path, `${who}-b.md`))]).toEqual([parent === 201, child === 201]);
      }
    } finally {
      await w.stop();
    }
  });

  test('a grant changed between requests: RW creates, RO is refused, none hides the project; cross-origin is refused', async () => {
    const w = await world();
    try {
      for (const who of ['gh-admin', 'bob']) expect((await add(w, who)).status).toBe(200);
      expect((await grant(w, w.a, 'user', '13', 'rw')).status).toBe(200);
      expect((await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' })).status).toBe(200);
      const bob = await w.login('bob');
      expect((await w.api(bob, '/api/new-file', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://evil.example' }, body: JSON.stringify({ dir: w.a.id, name: 'x.md' }) })).status).toBe(403);
      expect((await create(w, bob, w.a.id, 'one.md')).status).toBe(201);
      expect((await create(w, bob, w.b.id, 'one.md')).status).toBe(404);
      expect((await grant(w, w.a, 'user', '13', 'ro')).status).toBe(200);
      expect((await create(w, bob, w.a.id, 'two.md')).status).toBe(403);
      expect((await grant(w, w.a, 'user', '13', 'none')).status).toBe(200);
      expect((await create(w, bob, w.a.id, 'three.md')).status).toBe(404);
      expect(['one.md', 'two.md', 'three.md'].map((n) => existsSync(join(w.a.path, n)))).toEqual([true, false, false]);
      expect(existsSync(join(w.b.path, 'one.md'))).toBe(false);
    } finally {
      await w.stop();
    }
  });
});

describe('Team: Public projects for visitors without a Team session', () => {
  test('Public reaches only an active Team\'s project roots: never reference material, never while Team is off', () => {
    const state = { revision: 'r', active: true, adminId: null, users: [], groups: [], projects: [{ path: '/srv/p', users: {}, groups: {}, public: 'ro' as const }, { path: '/srv/ref', users: {}, groups: {}, public: 'ro' as const }] };
    const root = (path: string, kind: 'project' | 'reference') => ({ id: 'x', name: 'x', path, kind, writable: false }) as Root;
    expect([isGuestRoot(state, root('/srv/p', 'project')), isGuestRoot(state, root('/srv/ref', 'reference')), isGuestRoot(state, root('/srv/q', 'project'))]).toEqual([true, false, false]);
    expect(isGuestRoot({ ...state, active: false }, root('/srv/p', 'project'))).toBe(false);
  });

  test('the guest list names only registered reads: shell, read, or the session route that answers a guest', async () => {
    const w = await world();
    try {
      const registered = new Set(w.routes.map((r) => `${r.method} ${r.path}`));
      for (const key of GUEST_ROUTES) {
        const [method, pattern] = key.split(' ') as [string, string];
        expect([key, registered.has(key) || registered.has(`* ${pattern}`)]).toEqual([key, true]);
        const { policy } = teamRoute(method === '*' ? 'GET' : method, pattern);
        expect([key, ['shell', 'read'].includes(policy) || key === '* /api/team/me']).toEqual([key, true]);
      }
    } finally {
      await w.stop();
    }
  });

  const html = { accept: 'text/html' };
  /** Team on with gh-admin (11), alice (12) RW on a, bob (13) RW on b; nothing public yet. */
  async function teamOn(w: World) {
    for (const who of ['gh-admin', 'alice', 'bob']) expect((await add(w, who)).status).toBe(200);
    expect((await grant(w, w.a, 'user', '12', 'rw')).status).toBe(200);
    expect((await grant(w, w.b, 'user', '13', 'rw')).status).toBe(200);
    expect((await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' })).status).toBe(200);
  }
  const setPublic = (w: World, root: Root, access: unknown) => w.update({ action: 'public', projectId: root.id, access });
  const guest = (w: World, path: string, init: RequestInit = {}) => w.api(null, path, init);
  const reads = (w: World, root: string) => [
    `/api/doc?p=${root}/note.md`,
    `/api/raw?p=${root}/note.md`,
    `/api/asset?p=${root}/note.md`,
    `/api/tree?root=${root}`,
    `/api/files?p=${root}`,
    `/api/search?root=${root}&q=note`,
    `/api/recents?root=${root}`,
    `/api/choose?root=${root}&target=note`,
    `/api/qa?p=${root}/note.md`,
  ];

  test('no grant by default: a guest gets exactly the sign-in answers of before', async () => {
    const w = await world();
    try {
      await teamOn(w);
      expect((await guest(w, '/', { headers: html })).status).toBe(302);
      expect((await guest(w, `/${w.a.id}/note.md`, { headers: html })).headers.get('location')).toBe('/auth/github/login');
      for (const path of ['/api/team/me', '/api/roots', '/api/settings', ...reads(w, w.a.id)]) {
        const res = await guest(w, path);
        expect([path, res.status, (await res.json()).reason]).toEqual([path, 401, 'login']);
      }
    } finally {
      await w.stop();
    }
  });

  test('set and clear under the admin revision: ro only, a stale revision is 409; GET /api/team shows it', async () => {
    const w = await world();
    try {
      await teamOn(w);
      const stale = await w.revision();
      expect((await setPublic(w, w.a, 'rw')).status).toBe(400);
      expect((await setPublic(w, w.a, 'none')).status).toBe(400);
      expect((await w.update({ action: 'public', projectId: 'nope', access: 'ro' })).status).toBe(404);
      expect((await setPublic(w, w.a, 'ro')).status).toBe(200);
      expect((await w.ownerPost('/api/team', { revision: stale, action: 'public', projectId: w.b.id, access: 'ro' })).status).toBe(409);
      const team = await (await w.api(w.owner, '/api/team')).json();
      expect(team.projects.map((p: { id: string; public: unknown }) => [p.id, p.public])).toEqual([[w.a.id, 'ro'], [w.b.id, null]]);
      expect(team.groups.map((g: { id: string }) => g.id)).toEqual(['all-users']);
      // a signed-in member cannot set it
      const alice = await w.login('alice');
      expect((await w.api(alice, '/api/team', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ revision: await w.revision(), action: 'public', projectId: w.b.id, access: 'ro' }) })).status).not.toBe(200);
      expect((await setPublic(w, w.a, null)).status).toBe(200);
      expect((await guest(w, '/api/roots')).status).toBe(401);
    } finally {
      await w.stop();
    }
  });

  test('a guest reads the public project only — no-store, one 404 for private and missing, no oracle in HTML', async () => {
    const w = await world();
    try {
      await teamOn(w);
      expect((await setPublic(w, w.a, 'ro')).status).toBe(200);
      const a = w.a.id;
      const b = w.b.id;
      for (const path of reads(w, a)) {
        const res = await guest(w, path);
        expect([path, res.status, res.headers.get('cache-control')]).toEqual([path, 200, 'no-store']);
      }
      const doc = await (await guest(w, `/api/doc?p=${a}/note.md`)).json();
      expect([doc.writable, doc.html.includes('task a')]).toEqual([false, true]);
      expect((await (await guest(w, '/api/roots')).json()).roots.map((r: Root) => r.id)).toEqual([a]);
      expect(await (await guest(w, '/api/team/me')).json()).toEqual({ user: null, guest: true, admin: false, grants: { [a]: 'ro' }, login: '/auth/github/login' });
      expect(Object.keys(await (await guest(w, '/api/settings')).json()).sort()).toEqual(['autoRw', 'editLink', 'editScheme', 'me', 'mode', 'team']);
      expect((await (await guest(w, `/api/qa?p=${a}/note.md`)).json()).me).toBe('unknown');
      expect(JSON.stringify(await (await guest(w, `/api/search?root=${a}&q=note`)).json())).not.toContain(`${b}`);
      await writeFile(join(w.a.path, '.env.local.md'), 'fictional-private');
      // private, missing project, missing doc: one answer, in the API and in HTML
      const answers = async (paths: string[], headers: Record<string, string> = {}) =>
        Promise.all(paths.map(async (path) => { const r = await guest(w, path, { headers }); return [r.status, r.headers.get('cache-control'), await r.text()]; }));
      const api = await answers([
        `/api/doc?p=${a}/.env.local.md`, `/api/raw?p=${a}/.env.local.md`,
        `/api/doc?p=${b}/note.md`, `/api/doc?p=nosuch/note.md`, `/api/doc?p=${a}/missing.md`,
        `/api/raw?p=${b}/note.md`, `/api/raw?p=${a}/missing.md`, `/api/tree?root=${b}`, `/api/tree?root=nosuch`, `/api/search?root=${b}&q=note`, `/api/files?p=${b}`,
      ]);
      for (const answer of api) expect(answer).toEqual(api[0]!);
      expect(api[0]![0]).toBe(404);
      const pages = await answers([`/${b}/note.md`, `/nosuch/note.md`, `/${b}/missing.md`], html);
      for (const answer of pages) expect(answer).toEqual(pages[0]!);
      expect(pages[0]).toEqual(api[0]);
      // Both representations obey the same Public grant.
      expect((await guest(w, `/${a}/note.md`, { headers: html })).status).toBe(200);
      const markdown = { accept: 'text/markdown' };
      const source = await guest(w, `/${a}/note.md`, { headers: markdown });
      expect([source.status, source.headers.get('content-type'), source.headers.get('cache-control')]).toEqual([200, 'text/markdown; charset=utf-8', 'no-store']);
      expect(await source.text()).toContain('- [ ] task a');
      for (const answer of await answers([`/${b}/note.md`, `/nosuch/note.md`, `/${a}/missing.md`], markdown)) expect(answer).toEqual(api[0]!);
    } finally {
      await w.stop();
    }
  });

  test('every route outside the guest list answers sign-in to a guest, whatever is public', async () => {
    const w = await world();
    try {
      await teamOn(w);
      expect((await setPublic(w, w.a, 'ro')).status).toBe(200);
      const before = readFileSync(join(w.a.path, 'note.md'), 'utf8');
      const checked: string[] = [];
      // every registered route and method, from the server's own inventory
      for (const { path: pattern, method } of w.routes) {
        const policy = teamRoute(method === '*' ? 'GET' : method, pattern).policy;
        if (policy === 'public' || policy === 'owner') continue;
        const path = pattern.replace('*', 'x') + `?p=${w.a.id}/note.md&root=${w.a.id}`;
        for (const m of method === '*' ? ['GET', 'POST'] : [method]) {
          if ((m === 'GET' || m === 'HEAD') && (GUEST_ROUTES.has(`* ${pattern}`) || GUEST_ROUTES.has(`${m} ${pattern}`))) continue;
          const res = await guest(w, path, { method: m, headers: { 'content-type': 'application/json' }, ...(m === 'GET' ? {} : { body: JSON.stringify({ p: `${w.a.id}/note.md`, line: 3, hash: 'x', text: 'x', dir: w.a.id, name: 'n.md' }) }) });
          expect([m, pattern, res.status]).toEqual([m, pattern, 401]);
          checked.push(`${m} ${pattern}`);
        }
      }
      expect(checked.length).toBeGreaterThan(50);
      expect(checked).toContain('POST /api/source');
      expect(checked).toContain('GET /api/source');
      expect(checked).toContain('POST /api/team');
      expect(readFileSync(join(w.a.path, 'note.md'), 'utf8')).toBe(before);
      expect(existsSync(join(w.a.path, 'n.md'))).toBe(false);
    } finally {
      await w.stop();
    }
  });

  test('nested: a private child under a public parent stays out; a custom group named Public opens nothing', async () => {
    const w = await world({ roots: (base) => [join(base, 'a'), join(base, 'a', 'sub')] });
    try {
      await writeFile(join(w.b.path, 'child-only.md'), '# child-only\n');
      for (const who of ['gh-admin', 'alice', 'bob']) expect((await add(w, who)).status).toBe(200);
      expect((await w.update({ action: 'groups', userId: '13', groups: 'Public' })).status).toBe(200);
      expect((await grant(w, w.b, 'group', 'public', 'rw')).status).toBe(200);
      expect((await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' })).status).toBe(200);
      // the custom group gives guests nothing
      expect((await guest(w, `/api/doc?p=${w.b.id}/child-only.md`)).status).toBe(401);
      expect((await setPublic(w, w.a, 'ro')).status).toBe(200);
      expect((await (await guest(w, '/api/roots')).json()).roots.map((r: Root) => r.id)).toEqual([w.a.id]);
      for (const path of [`/api/doc?p=${w.b.id}/child-only.md`, `/api/doc?p=${w.a.id}/sub/child-only.md`, `/api/raw?p=${w.a.id}/sub/child-only.md`]) {
        expect([path, (await guest(w, path)).status]).toEqual([path, 404]);
      }
      for (const path of [`/api/tree?root=${w.a.id}`, `/api/files?p=${w.a.id}`, `/api/search?root=${w.a.id}&q=child-only`]) {
        expect([path, await (await guest(w, path)).text()]).not.toEqual([path, expect.stringContaining('child-only')]);
      }
      // bob, in the group named Public, keeps his grant on the child
      const bob = await w.login('bob');
      expect((await w.api(bob, `/api/doc?p=${w.b.id}/child-only.md`)).status).toBe(200);
    } finally {
      await w.stop();
    }
  });

  test('explicit exclusions hold for a guest — asked, through a link, by the real path; a member reads as before', async () => {
    const w = await world();
    try {
      await mkdir(join(w.a.path, 'drafts'));
      await writeFile(join(w.a.path, 'drafts', 'plan.md'), '# secret plan\n');
      await writeFile(join(w.a.path, '.mdhouseignore'), 'drafts\n');
      await symlink(join(w.a.path, 'drafts', 'plan.md'), join(w.a.path, 'alias.md'));
      await teamOn(w);
      expect((await setPublic(w, w.a, 'ro')).status).toBe(200);
      const a = w.a.id;
      for (const path of [`/api/doc?p=${a}/drafts/plan.md`, `/api/doc?p=${a}/alias.md`, `/api/raw?p=${a}/alias.md`, `/api/asset?p=${a}/drafts/plan.md`, `/api/qa?p=${a}/alias.md`, `/api/files?p=${a}/drafts`]) {
        expect([path, (await guest(w, path)).status]).toEqual([path, 404]);
      }
      for (const path of [`/${a}/drafts/plan.md`, `/${a}/alias.md`]) {
        expect([path, (await guest(w, path, { headers: { accept: 'text/markdown' } })).status]).toEqual([path, 404]);
      }
      for (const path of [`/api/tree?root=${a}`, `/api/files?p=${a}`, `/api/search?root=${a}&q=secret`, `/api/recents?root=${a}`, `/api/choose?root=${a}&target=plan`]) {
        const text = await (await guest(w, path)).text();
        expect([path, text.includes('plan.md')]).toEqual([path, false]);
      }
      const alice = await w.login('alice');
      expect((await w.api(alice, `/api/doc?p=${a}/drafts/plan.md`)).status).toBe(200);
      expect((await w.api(alice, `/api/doc?p=${a}/alias.md`)).status).toBe(200);
    } finally {
      await w.stop();
    }
  });

  test('a flow run document: a guest gets the Markdown, no flow state', async () => {
    const w = await world();
    try {
      const rel = 'Plans/flows/runs/recent-commits-review/20261127T235240Z-587e600a.md';
      await mkdir(join(w.a.path, 'Plans/flows/runs/recent-commits-review'), { recursive: true });
      copyFileSync(join(import.meta.dir, 'fixtures/flow-run.md'), join(w.a.path, rel));
      await teamOn(w);
      expect((await setPublic(w, w.a, 'ro')).status).toBe(200);
      const alice = await w.login('alice');
      const member = await (await w.api(alice, `/api/doc?p=${w.a.id}/${rel}`)).json();
      expect(member).toHaveProperty('flow');
      const doc = await (await guest(w, `/api/doc?p=${w.a.id}/${rel}`)).json();
      expect(doc.html).toContain('Review recent commits');
      expect(Object.keys(doc).filter((k) => ['flow', 'ab', 'run', 'automation'].includes(k))).toEqual([]);
    } finally {
      await w.stop();
    }
  });

  test('revoked while a guest read is in flight: not sent; banned or signed-out cookies never fall back to Public', async () => {
    let release: (() => void) | null = null;
    let entered: (() => void) | null = null;
    let holding = false;
    const w = await world({
      hold: async () => {
        if (!holding) return;
        holding = false;
        await new Promise<void>((resolve) => { release = resolve; entered?.(); });
      },
    });
    try {
      await teamOn(w);
      expect((await setPublic(w, w.a, 'ro')).status).toBe(200);
      for (const [path, headers] of [[`/api/doc?p=${w.a.id}/note.md`, {}], [`/api/raw?p=${w.a.id}/note.md`, {}], [`/${w.a.id}/note.md`, html], [`/${w.a.id}/note.md`, { accept: 'text/markdown' }]] as const) {
        const reached = new Promise<void>((resolve) => (entered = resolve));
        holding = true;
        const pending = guest(w, path, { headers });
        await reached;
        expect((await setPublic(w, w.a, null)).status).toBe(200);
        release!();
        const res = await pending;
        const body = await res.text();
        expect([path, res.status, res.headers.get('cache-control'), body.includes('task a')]).toEqual([path, 409, 'no-store', false]);
        expect((await setPublic(w, w.a, 'ro')).status).toBe(200);
      }
      // a banned account's cookie: sign-in, not Public
      const bob = await w.login('bob');
      expect((await w.update({ action: 'ban', userId: '13', banned: true })).status).toBe(200);
      for (const path of [`/api/doc?p=${w.a.id}/note.md`, '/api/team/me', '/api/roots']) {
        const res = await w.api(bob, path);
        expect([path, res.status]).toEqual([path, 401]);
      }
      expect((await w.api(bob, `/${w.a.id}/note.md`, { headers: html })).status).toBe(302);
      // a signed-in member without a grant on the public project does not read it through Public
      const alice = await w.login('alice');
      expect((await grant(w, w.a, 'user', '12', null)).status).toBe(200);
      expect((await w.api(alice, `/api/doc?p=${w.a.id}/note.md`)).status).toBe(403); // the member's refusal, as before
      expect((await w.api(alice, `/${w.a.id}/note.md`, { headers: { accept: 'text/markdown' } })).status).toBe(404);
      expect((await guest(w, `/api/doc?p=${w.a.id}/note.md`)).status).toBe(200);
    } finally {
      await w.stop();
    }
  });

  test('signed-in effective access agrees everywhere: direct RW over an RO group, direct RO over RW, Public adds nothing', async () => {
    const w = await world();
    try {
      for (const who of ['gh-admin', 'alice', 'bob']) expect((await add(w, who)).status).toBe(200);
      expect((await w.update({ action: 'groups', userId: '13', groups: 'editors' })).status).toBe(200);
      expect((await grant(w, w.a, 'group', 'all-users', 'ro')).status).toBe(200);
      expect((await grant(w, w.a, 'group', 'editors', 'rw')).status).toBe(200);
      expect((await grant(w, w.a, 'user', '12', 'rw')).status).toBe(200); // alice: direct RW over the RO group
      expect((await grant(w, w.a, 'user', '13', 'ro')).status).toBe(200); // bob: direct RO over the RW group
      expect((await setPublic(w, w.b, 'ro')).status).toBe(200);
      expect((await w.ownerPost('/api/team/activation', { revision: await w.revision(), active: true, confirm: 'activate team' })).status).toBe(200);
      const team = await (await w.api(w.owner, '/api/team')).json();
      const effective = (root: Root) => team.projects.find((p: { id: string }) => p.id === root.id).effective;
      expect([effective(w.a)['12'], effective(w.a)['13'], effective(w.b)['12'], effective(w.b)['13']]).toEqual(['rw', 'ro', null, null]);
      for (const [who, expected] of [['alice', { [w.a.id]: 'rw' }], ['bob', { [w.a.id]: 'ro' }]] as const) {
        const cookie = await w.login(who);
        expect([who, (await (await w.api(cookie, '/api/team/me')).json()).grants]).toEqual([who, expected]);
        expect([who, (await (await w.api(cookie, `/api/doc?p=${w.a.id}/note.md`)).json()).writable]).toEqual([who, expected[w.a.id] === 'rw']);
        expect([who, (await w.api(cookie, `/api/doc?p=${w.b.id}/note.md`)).status]).toEqual([who, 403]);
      }
      expect((await guest(w, `/api/doc?p=${w.b.id}/note.md`)).status).toBe(200);
    } finally {
      await w.stop();
    }
  });

  test('a nested child registered as its own private project under a Public parent: guest sockets re-enter, the child path is 404', async () => {
    const w = await world();
    try {
      const child = join(w.a.path, 'sub');
      await writeFile(join(child, 'child-only.md'), '# child only\n');
      await teamOn(w);
      expect((await setPublic(w, w.a, 'ro')).status).toBe(200);
      const path = `/api/doc?p=${w.a.id}/sub/child-only.md`;
      expect((await guest(w, path)).status).toBe(200);
      const socket = await w.ws(null);
      const notFound = await (await guest(w, `/api/doc?p=${w.a.id}/missing.md`)).text();
      const { askDaemon } = await import('../src/lib/control');
      expect(await askDaemon(w.port, { dirs: [child] })).toMatchObject({ roots: expect.arrayContaining([expect.objectContaining({ path: child, added: true })]) });
      await settle();
      expect(socket.messages).toContainEqual({ t: 'auth' });
      const res = await guest(w, path);
      expect([res.status, await res.text()]).toEqual([404, notFound]);
      socket.socket.close();
    } finally {
      await w.stop();
    }
  });

  test('a guest socket hears the public roots only, is re-scoped on a change and closed when nothing is public', async () => {
    const w = await world();
    try {
      await teamOn(w);
      expect((await setPublic(w, w.a, 'ro')).status).toBe(200);
      const socket = await w.ws(null);
      expect(socket.messages[0]).toMatchObject({ t: 'hello', roots: [w.a.id] });
      expect((await setPublic(w, w.b, 'ro')).status).toBe(200);
      await settle();
      expect(socket.messages).toContainEqual({ t: 'roots', roots: [w.a.id, w.b.id] });
      expect((await setPublic(w, w.a, null)).status).toBe(200);
      await settle();
      expect(socket.messages).toContainEqual({ t: 'auth' });
      expect(socket.messages).toContainEqual({ t: 'roots', roots: [w.b.id] });
      expect((await setPublic(w, w.b, null)).status).toBe(200);
      expect(await socket.closed).toBe(1008);
      // and with nothing public a guest socket is refused
      await expect(w.ws(null)).rejects.toThrow();
    } finally {
      await w.stop();
    }
  });
});
