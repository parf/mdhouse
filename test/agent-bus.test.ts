import { describe, expect, test } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { adminLogin } from './admin-login';
import { abTargets, AgentBus, badPatterns, isAlive, passes, ownName, requestText, validTarget, type AbEvent, type Envelope } from '../src/lib/agent-bus';
import { testPort } from './ports';

/**
 * A fake `agent-busd` on a temp unix socket: the client's identity/status handshake (not recorded),
 * register (412 when it exists), token, ls, send, and a filtered consume served from what `reply`
 * queued for a tag. A receipt names the message it is about.
 */
async function fakeDaemon(opts: { exists?: boolean; agents?: object[]; tcp?: number; reply?: (to: string) => Partial<Envelope>[] } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'mdhouse-ab-'));
  const socket = join(dir, 'user-test.sock');
  const calls: string[] = [];
  const registrations: Record<string, unknown>[] = [];
  const bodies: string[] = [];
  const queued = new Map<string, Partial<Envelope>[]>();
  let sent = 0;
  let agent = '#mdhouse@h';
  const handler = async (req: Request): Promise<Response> => {
      const url = new URL(req.url);
      const token = req.headers.get('x-agent-bus-token') ?? '';
      if (url.pathname === '/identity') return Response.json({ protocol: 1, protocol_min: 1 });
      if (url.pathname === '/status') return Response.json({ you: token === 'tok' ? agent : 'test' });
      calls.push(`${req.method} ${url.pathname}${token === 'tok' ? ' +token' : token ? ` +${token}` : ''}`);
      if (url.pathname === '/register') {
        const record = await req.json() as Record<string, unknown>;
        registrations.push(record);
        if (Object.hasOwn(record, 'personal') || Object.hasOwn(record, 'reading'))
          return new Response('bad json: retired record member', { status: 400 });
        if (opts.exists && req.headers.get('if-none-match') === '*') return new Response('exists', { status: 412 });
        return Response.json(record);
      }
      if (url.pathname === '/token') {
        agent = ((await req.json()) as { name: string }).name;
        return Response.json({ token: 'tok' });
      }
      if (url.pathname === '/ls') return Response.json(opts.agents ?? []);
      if (url.pathname === '/send') {
        const m = (await req.json()) as { to: string; tag: string; topic: string; body?: string };
        bodies.push(m.body ?? '');
        if (m.to === '#nobody@x') return Response.json({ error: 'no such receiver: #nobody@x (no such name)' }, { status: 404 });
        const id = `m${++sent}`;
        queued.set(m.tag, (opts.reply?.(m.to) ?? []).map((r, i) => ({ message_id: `${id}-r${i}`, from: m.to, to: '#mdhouse@h', body: '', topic: m.topic, tag: m.tag, ...(r.receipt ? { re: id } : {}), ...r })));
        return Response.json({ message_id: id, from: '#mdhouse@h', ...m });
      }
      if (url.pathname === '/consume') {
        // every read is filtered by its own tag: an untagged read would take another's reply
        if (!url.searchParams.get('tag')) return new Response('untagged read', { status: 400 });
        const next = queued.get(url.searchParams.get('tag') ?? '')?.shift();
        return next ? Response.json(next) : new Response(null, { status: 204 });
      }
      return new Response('not found', { status: 404 });
  };
  const server = Bun.serve({ unix: socket, fetch: handler });
  const tcp = opts.tcp ? Bun.serve({ port: opts.tcp, hostname: '127.0.0.1', fetch: handler }) : null;
  return {
    socket,
    calls,
    registrations,
    bodies,
    stop: async () => {
      server.stop(true);
      tcp?.stop(true);
      await rm(dir, { recursive: true, force: true });
    },
  };
}

/** Collects events; `until` resolves once `n` of them came. */
function collector() {
  const events: AbEvent[] = [];
  let wake = () => {};
  return {
    events,
    emit: (ev: AbEvent) => {
      events.push(ev);
      wake();
    },
    until: async (n: number) => {
      while (events.length < n) await new Promise<void>((r) => (wake = r));
    },
  };
}

describe('agent bus — helpers', () => {
  test('<!-- AB: … --> names the agents a page asks: several, in order, no repeats', () => {
    expect(abTargets('# x\n<!-- AB: #claude/a@h -->\ntext <!--AB: #claude/b@h, #Claude/A@h -->')).toEqual(['#claude/a@h', '#claude/b@h']);
    expect(abTargets('<!-- a comment -->')).toEqual([]);
    // shown as code: an example, not a comment
    expect(abTargets('- AI includes `<!-- AB: agent-bus name -->`; …\n')).toEqual([]);
    expect(abTargets('```md\n<!-- AB: #claude/x@h -->\n```\n<!-- AB: #claude/y@h -->\n')).toEqual(['#claude/y@h']);
    expect(abTargets('~~~\n<!-- AB: #claude/x@h -->\n')).toEqual([]);
  });

  test('own name is bare', () => {
    expect(ownName()).toBe('#mdhouse');
  });

  test('alive: a reader now, or the credential used within 90 s', () => {
    const now = Date.parse('2026-10-13T00:00:00Z');
    expect(isAlive({ readers: 1 }, now)).toBe(true);
    expect(isAlive({ readers: 0, last_used: '2026-10-12T23:59:30Z' }, now)).toBe(true);
    expect(isAlive({ readers: 0, last_used: '2026-10-12T23:50:00Z' }, now)).toBe(false);
    expect(isAlive({}, now)).toBe(false);
  });

  test('the request: the file by its path, the page by its URL, the note after', () => {
    expect(requestText('updated', '/n/a.md', 'http://h/r/a.md', ' see Q3 ')).toBe('mdhouse: /n/a.md was updated — read it and reply.\nPage: http://h/r/a.md\n\nsee Q3');
    expect(requestText('target', '/n/a.md', 'u')).toContain('🎯 items in /n/a.md');
  });

  test('the names filter: a regex per line, against the name without #, any case; none — all', () => {
    expect(passes('#claude/a@h', ['^claude', '^codex'])).toBe(true);
    expect(passes('#Codex/x@h', ['^codex'])).toBe(true);
    expect(passes('#ab-runner/x@h', ['^claude', '^codex'])).toBe(false);
    expect(passes('#ab-runner/x@h', [])).toBe(true);
    expect(passes('#claude/a@h', ['(', '^claude'])).toBe(true);
    expect(badPatterns(['^claude', '(', '[a-'])).toEqual(['(', '[a-']);
  });

  test('a target is a bus name', () => {
    for (const n of ['#claude/home-x', 'parf', '@team']) expect(validTarget(n)).toBe(true);
    for (const n of ['', '#Claude', 'a b', '../x', 'x'.repeat(65), 3]) expect(validTarget(n)).toBe(false);
  });
});

describe('agent bus — the service, against a fake daemon', () => {
  test('canonical Personal registration connects on a strict daemon without changing existing records', async () => {
    for (const exists of [false, true]) {
      const d = await fakeDaemon({ exists });
      try {
        const bus = new AgentBus(() => ({ addr: d.socket, token: '' }), () => {}, { me: '#mdhouse@h' });
        expect(await bus.agents()).toEqual([]);
        expect(d.registrations).toEqual([{
          name: '#mdhouse@h', kind: 'agent', descr: 'mdhouse — pages ask agents',
          tags: ['personal'], allow: ['@owner'],
        }]);
        expect(d.calls.some((call) => call.includes('/manage'))).toBe(false);
        expect(d.calls.filter((call) => call.includes('/register'))).toHaveLength(1);
      } finally {
        await d.stop();
      }
    }
  });

  test('a reconnect reads nothing: replies waiting for another reader, or left by an earlier run, stay', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mdhouse-ab-'));
    const socket = join(dir, 'user-test.sock');
    // the inbox: two replies left by an earlier run around a reply the rag-sync bin is waiting for
    const inbox: Envelope[] = [
      { message_id: 'a1', from: '#x@h', to: '#mdhouse@h', body: 'old', topic: 'mdhouse', tag: 'mdhouse-1' },
      { message_id: 'b1', from: '#filescan/x@h', to: '#mdhouse@h', body: '{"result":"confirmed"}', topic: 'mdhouse-rag-t', tag: 'g' },
      { message_id: 'a2', from: '#x@h', to: '#mdhouse@h', body: 'old', topic: 'mdhouse', tag: 'mdhouse-2' },
    ];
    const server = Bun.serve({
      unix: socket,
      fetch: (req) => {
        const url = new URL(req.url);
        if (url.pathname === '/identity') return Response.json({ protocol: 1, protocol_min: 1 });
        if (url.pathname === '/status') return Response.json({ you: req.headers.get('x-agent-bus-token') === 'tok' ? '#mdhouse@h' : 'test' });
        if (url.pathname === '/register') return new Response('exists', { status: 412 });
        if (url.pathname === '/token') return Response.json({ token: 'tok' });
        if (url.pathname === '/ls') return Response.json([]);
        if (url.pathname === '/consume') {
          const want = (k: 'topic' | 'tag') => url.searchParams.get(k);
          const i = inbox.findIndex((m) => (!want('topic') || m.topic === want('topic')) && (!want('tag') || m.tag === want('tag')));
          return i < 0 ? new Response(null, { status: 204 }) : Response.json(inbox.splice(i, 1)[0]);
        }
        return new Response('not found', { status: 404 });
      },
    });
    try {
      const bus = new AgentBus(() => ({ addr: socket, token: '' }), () => {}, { me: '#mdhouse@h' });
      await bus.agents();
      expect(inbox.map((m) => m.message_id)).toEqual(['a1', 'b1', 'a2']);
    } finally {
      server.stop(true);
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('connects as its own agent: registers (create only), mints a token, then talks with it', async () => {
    const d = await fakeDaemon({
      exists: true,

      agents: [
        { name: '#claude/b@h', kind: 'agent', readers: 0 },
        { name: '#claude/a@h', kind: 'agent', readers: 1, descr: 'a' },
        { name: '#mdhouse@h', kind: 'agent', readers: 0 },
      ],
    });
    try {
      const bus = new AgentBus(() => ({ addr: d.socket, token: '' }), () => {}, { me: '#mdhouse@h' });
      expect(await bus.agents()).toEqual([
        { name: '#claude/a@h', descr: 'a', alive: true },
        { name: '#claude/b@h', descr: '', alive: false },
      ]);
      // an existing record (412) is kept as is; every later call carries the agent's token
      // and reads no inbox on connect
      expect(d.calls).toEqual(['GET /lookup', 'POST /register', 'POST /token', 'GET /ls +token']);
    } finally {
      await d.stop();
    }
  });

  test('ask: sent → ack → answer; done; a refused send is an error; no reply → timeout', async () => {
    const d = await fakeDaemon({
      reply: (to) =>
        to === '#claude/a@h' ? [{ receipt: 'ack' }, { body: 'read it — all good' }] : to === '#claude/b@h' ? [{ receipt: 'done' }] : [],
    });
    const c = collector();
    try {
      const bus = new AgentBus(() => ({ addr: d.socket, token: '' }), c.emit, { me: '#mdhouse@h', answerMs: 50 });
      const job = await bus.ask(['#claude/a@h', '#claude/b@h', '#nobody@x', '#claude/c@h'], 'hi');
      await c.until(9);
      const by = (to: string) => c.events.filter((e) => e.to === to).map((e) => (e.body ? `${e.kind}: ${e.body}` : e.kind));
      expect(by('#claude/a@h')).toEqual(['sent', 'ack', 'answer: read it — all good']);
      expect(by('#claude/b@h')).toEqual(['sent', 'done']);
      // the daemon's JSON refusal, as its words
      expect(by('#nobody@x')).toEqual(['sent', 'error: the agent bus does not know that name (HTTP 404)']);
      expect(by('#claude/c@h')).toEqual(['sent', 'timeout']);
      expect(bus.job(job)).toHaveLength(9);
      expect(bus.job('nope')).toBeNull();
    } finally {
      await d.stop();
    }
  });

  test('over TCP: http://host:port, the configured token for the owner calls, then its own', async () => {
    const d = await fakeDaemon({ tcp: testPort(61789), agents: [{ name: '#claude/a@h', kind: 'agent', readers: 1 }] });
    try {
      const bus = new AgentBus(() => ({ addr: `http://127.0.0.1:${testPort(61789)}/`, token: 'user-tok' }), () => {}, { me: '#mdhouse@h' });
      expect((await bus.agents()).map((a) => a.name)).toEqual(['#claude/a@h']);
      expect(d.calls).toEqual(['GET /lookup +user-tok', 'POST /register +user-tok', 'POST /token +user-tok', 'GET /ls +token']);
    } finally {
      await d.stop();
    }
  });

  test('no daemon: status says why, and connecting is tried again next time', async () => {
    const bus = new AgentBus(() => ({ addr: '/nonexistent/agent-bus.sock', token: '' }), () => {});
    const st = await bus.status();
    expect(st.connected).toBe(false);
    expect(st.error).toContain('unreachable');
  });
});

describe('agent bus — routes', () => {
  test('off → 404; on: cross-origin 403, bad body 400, not a doc 404; the doc payload names its agents', async () => {
    const { Registry } = await import('../src/lib/roots');
    const { Prefs } = await import('../src/lib/prefs');
    const { serve } = await import('../src/server');
    const d = await fakeDaemon();
    const dir = await mkdtemp(join(tmpdir(), 'mdhouse-ab-serve-'));
    await writeFile(join(dir, 'a.md'), '# a\n<!-- AB: #claude/a@h -->\n');
    const prefs = await Prefs.load(join(dir, 'prefs.json'));
    const registry = await Registry.create([dir]);
    const id = registry.list()[0]!.id;
    const port = testPort(61796);
    const { server, watcher, control } = await serve({ registry, prefs, port, hostname: '127.0.0.1', noGit: true });
    const at = (path: string) => `http://127.0.0.1:${port}${path}`;
    let cookie = '';
    const post = (path: string, body: unknown, origin = at('')) =>
      fetch(at(path), { method: 'POST', headers: { 'content-type': 'application/json', origin, cookie }, body: JSON.stringify(body) });
    const send = { p: `${id}/a.md`, targets: ['#claude/a@h'], action: 'updated' };
    try {
      expect(await (await fetch(at('/api/ab'))).json()).toEqual({ enabled: false });
      expect((await post('/api/ab/send', send)).status).toBe(404);
      expect((await (await fetch(at(`/api/doc?p=${id}/a.md`))).json()).ab).toBeUndefined();

      await prefs.setAgentBus({ enabled: true, socket: d.socket });
      expect((await post('/api/ab/send', send, 'http://evil.example')).status).toBe(403);
      expect((await post('/api/ab/send', { ...send, targets: ['bad name'] })).status).toBe(400);
      expect((await post('/api/ab/send', { ...send, action: 'rm -rf' })).status).toBe(400);
      expect((await post('/api/ab/send', { ...send, p: `${id}/none.md` })).status).toBe(404);
      const ok = await post('/api/ab/send', send);
      expect(ok.status).toBe(200);
      expect(typeof ((await ok.json()) as { job: string }).job).toBe('string');
      expect((await (await fetch(at(`/api/doc?p=${id}/a.md`))).json()).ab).toEqual(['#claude/a@h']);

      // the settings writes need an administrator session; Agent Bus sends do not
      const filterBefore = [...prefs.agentBus.filter];
      expect(await (await post('/api/ab/filter', { lines: ['^x'] })).json()).toEqual({ error: 'administrator session required', reason: 'admin' });
      expect(prefs.agentBus.filter).toEqual(filterBefore);
      cookie = await adminLogin(port);
      expect((await post('/api/ab/filter', { lines: ['^claude', '('] })).status).toBe(400);
      expect((await post('/api/ab/filter', { lines: [' ^claude ', ''] })).status).toBe(200);
      expect(prefs.agentBus.filter).toEqual(['^claude']);
      expect((await post('/api/ab/default', { names: ['#claude/a@h'] })).status).toBe(200);
      expect(prefs.agentBus.default).toEqual(['#claude/a@h']);
      const info = (await (await fetch(at('/api/ab'))).json()) as { connected: boolean; default: string[] };
      expect(info.connected).toBe(true);
      expect(info.default).toEqual(['#claude/a@h']);
    } finally {
      server.stop(true);
      watcher.close();
      control?.stop();
      await d.stop();
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('agent bus — plan dialog sends', () => {
  test('`dialog` needs a plan dialog page and a known step', async () => {
    const { Registry } = await import('../src/lib/roots');
    const { Prefs } = await import('../src/lib/prefs');
    const { serve } = await import('../src/server');
    const d = await fakeDaemon();
    const dir = await mkdtemp(join(tmpdir(), 'mdhouse-ab-dialog-'));
    await writeFile(join(dir, 'b.md'), '# b\n<!-- mdhouse: plan-dialog -->\n');
    await writeFile(join(dir, 'plain.md'), '# plain\n');
    const prefs = await Prefs.load(join(dir, 'prefs.json'));
    const registry = await Registry.create([dir]);
    const id = registry.list()[0]!.id;
    const port = testPort(61965);
    const { server, watcher, control } = await serve({ registry, prefs, port, hostname: '127.0.0.1', noGit: true });
    const at = (path: string) => `http://127.0.0.1:${port}${path}`;
    const post = (body: unknown) => fetch(at('/api/ab/send'), { method: 'POST', headers: { 'content-type': 'application/json', origin: at('') }, body: JSON.stringify(body) });
    const send = { p: `${id}/b.md`, targets: ['#claude/a@h'], action: 'dialog', note: 'generate' };
    try {
      await prefs.setAgentBus({ enabled: true, socket: d.socket });
      expect((await (await fetch(at(`/api/doc?p=${id}/b.md`))).json()).dialog).toMatchObject({ rounds: 0 });
      expect((await (await fetch(at(`/api/doc?p=${id}/plain.md`))).json()).dialog).toBeUndefined();
      expect((await post({ ...send, note: 'rm' })).status).toBe(400);
      expect((await post({ ...send, note: undefined })).status).toBe(400);
      expect((await post({ ...send, p: `${id}/plain.md` })).status).toBe(400);
      const ok = await post(send);
      expect(ok.status).toBe(200);
      expect(typeof ((await ok.json()) as { job: string }).job).toBe('string');
    } finally {
      server.stop(true);
      watcher.close();
      control?.stop();
      await d.stop();
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('agent bus — one Send (BT-D10)', () => {
  test('Send on a page with a 🎯 item asks to do the 🎯 items; without one, to read the page; the URL and note go along', async () => {
    const { Registry } = await import('../src/lib/roots');
    const { Prefs } = await import('../src/lib/prefs');
    const { serve } = await import('../src/server');
    const d = await fakeDaemon();
    const dir = await mkdtemp(join(tmpdir(), 'mdhouse-ab-send-'));
    await writeFile(join(dir, 't.md'), '# t\n\n- ❓ Q1 one\n  - 🎯 ❓ Q2 nested and selected\n');
    await writeFile(join(dir, 'n.md'), '# n\n\n- ❓ Q1 one\n');
    const prefs = await Prefs.load(join(dir, 'prefs.json'));
    const registry = await Registry.create([dir]);
    const id = registry.list()[0]!.id;
    const port = testPort(61967);
    const { server, watcher, control } = await serve({ registry, prefs, port, hostname: '127.0.0.1', noGit: true });
    const at = (path: string) => `http://127.0.0.1:${port}${path}`;
    const post = (body: unknown) => fetch(at('/api/ab/send'), { method: 'POST', headers: { 'content-type': 'application/json', origin: at('') }, body: JSON.stringify(body) });
    try {
      await prefs.setAgentBus({ enabled: true, socket: d.socket });
      expect((await post({ p: `${id}/t.md`, targets: ['#claude/a@h'], action: 'updated', note: 'see Q2' })).status).toBe(200);
      expect((await post({ p: `${id}/n.md`, targets: ['#claude/a@h'], action: 'updated', note: '' })).status).toBe(200);
      const until = Date.now() + 3000;
      while (d.bodies.length < 2 && Date.now() < until) await Bun.sleep(20);
      const [t, n] = [d.bodies.find((b) => b.includes('t.md'))!, d.bodies.find((b) => b.includes('n.md'))!];
      expect(t).toContain('Do the 🎯 items in');
      expect(t).toMatch(new RegExp(`\\nPage: http://127\\.0\\.0\\.1:${port}/[^/]+/t\\.md\\n`));
      expect(t).toContain('see Q2');
      expect(n).toContain('was updated — read it and reply.');
      expect(n).toContain('Page: ');
    } finally {
      server.stop(true);
      watcher.close();
      control?.stop();
      await d.stop();
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('agent bus — Run Flow steps (PF.21)', () => {
  test('`flow` sends a known step on a writable project; `resolve` only on the newest issues file with triage', async () => {
    const { Registry } = await import('../src/lib/roots');
    const { Prefs } = await import('../src/lib/prefs');
    const { serve } = await import('../src/server');
    const { mkdir } = await import('node:fs/promises');
    const { dayFile, DELIVERY_DIR, ISSUES_DIR, REPORTS_DIR } = await import('../src/lib/flow-steps');
    const d = await fakeDaemon();
    const dir = await mkdtemp(join(tmpdir(), 'mdhouse-ab-flow-'));
    const rw = join(dir, 'rw');
    const ro = join(dir, 'ro');
    await mkdir(join(rw, 'Plans/issues/2026-11'), { recursive: true });
    await mkdir(join(rw, 'Plans/issues/2026-12'), { recursive: true });
    await mkdir(ro);
    await writeFile(join(ro, 'a.md'), '# a\n');
    const untriaged = '# Issues\n\n- 🟠 A1 `x.ts:1` a claim\n  > 💡👾 Fix it.\n';
    await writeFile(join(rw, 'Plans/issues/2026-11/2026-11-30.md'), untriaged.replace('💡👾', '✅ 💡👾'));
    await writeFile(join(rw, 'Plans/issues/2026-12/2026-12-01.md'), untriaged);
    const prefs = await Prefs.load(join(dir, 'prefs.json'));
    const registry = await Registry.create([{ path: rw, writable: true }, { path: ro, writable: false }]);
    const [a, b] = registry.list();
    const port = testPort(61966);
    const { server, watcher, control } = await serve({ registry, prefs, port, hostname: '127.0.0.1', noGit: true });
    const at = (path: string) => `http://127.0.0.1:${port}${path}`;
    const post = (body: unknown) => fetch(at('/api/ab/send'), { method: 'POST', headers: { 'content-type': 'application/json', origin: at('') }, body: JSON.stringify(body) });
    const flow = (p: string, note: string) => post({ p, targets: ['#claude/a@h'], action: 'flow', note });
    const newest = `${a!.id}/Plans/issues/2026-12/2026-12-01.md`;
    /** The body of the next message the daemon gets: a send is queued after the job id is returned. */
    const next = async () => {
      const n = d.bodies.length;
      for (const until = Date.now() + 3000; d.bodies.length === n && Date.now() < until; ) await Bun.sleep(5);
      return d.bodies.at(-1) ?? '';
    };
    try {
      await prefs.setAgentBus({ enabled: true, socket: d.socket });
      const doc = async (p: string) => (await (await fetch(at(`/api/doc?p=${p}`))).json()) as { issues?: unknown };
      expect((await doc(newest)).issues).toEqual({ todo: 0, open: 1, waitMe: 0 });
      expect((await doc(`${b!.id}/a.md`)).issues).toBeUndefined();

      expect((await flow(`${a!.id}/`, 'rm')).status).toBe(400);
      expect((await flow(`${a!.id}/x/`, 'detect')).status).toBe(404);
      expect((await flow('nope/', 'detect')).status).toBe(404);
      expect((await flow(`${b!.id}/`, 'detect')).status).toBe(403);
      const ok = flow(`${a!.id}/`, 'detect');
      const sent = next();
      expect((await ok).status).toBe(200);
      expect(await sent).toContain(`step "detect" in the project ${rw}. Write ${join(rw, dayFile(ISSUES_DIR, new Date()))}.`);
      let sent2 = next();
      expect((await flow(`${a!.id}/`, 'report')).status).toBe(200);
      expect(await sent2).toContain(`step "report" in the project ${rw}. Write ${join(rw, dayFile(REPORTS_DIR, new Date()))} and ${join(rw, dayFile(ISSUES_DIR, new Date()))}.`);
      sent2 = next();
      expect((await flow(`${a!.id}/`, 'delivery')).status).toBe(200);
      expect(await sent2).toContain(`step "delivery" in the project ${rw}. Write ${join(rw, dayFile(DELIVERY_DIR, new Date()))}.`);
      sent2 = next();
      expect((await flow(`${a!.id}/`, 'docs-update')).status).toBe(200);
      expect(await sent2).not.toContain(' Write ');

      // resolve: a project is not a file; nothing triaged → 400; an older file → 400
      expect((await flow(`${a!.id}/`, 'resolve')).status).toBe(404);
      expect((await flow(newest, 'resolve')).status).toBe(400);
      await writeFile(join(rw, 'Plans/issues/2026-12/2026-12-01.md'), untriaged.replace('💡👾', '✅ 💡👾'));
      expect((await doc(newest)).issues).toEqual({ todo: 1, open: 0, waitMe: 0 });
      expect((await flow(`${a!.id}/Plans/issues/2026-11/2026-11-30.md`, 'resolve')).status).toBe(400);
      sent2 = next();
      expect((await flow(newest, 'resolve')).status).toBe(200);
      expect(await sent2).toContain(`step "resolve" on ${join(rw, 'Plans/issues/2026-12/2026-12-01.md')}.`);
    } finally {
      server.stop(true);
      watcher.close();
      control?.stop();
      await d.stop();
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('agent bus — reference material (MW.0f.1)', () => {
  test('a document inside a reference root is never sent to an agent — by its own id or through an overlapping project', async () => {
    const { Registry } = await import('../src/lib/roots');
    const { Prefs } = await import('../src/lib/prefs');
    const { serve } = await import('../src/server');
    const { mkdir } = await import('node:fs/promises');
    const d = await fakeDaemon();
    const dir = await mkdtemp(join(tmpdir(), 'mdhouse-ab-ref-'));
    await mkdir(join(dir, 'ref'));
    await writeFile(join(dir, 'ref', 'r.md'), '# r\n');
    await writeFile(join(dir, 'a.md'), '# a\n');
    const prefs = await Prefs.load(join(dir, 'prefs.json'));
    await prefs.setAgentBus({ enabled: true, socket: d.socket });
    const registry = await Registry.create([{ path: dir, writable: true }]);
    const id = registry.defaultRoot().id;
    const ref = await registry.addReference(join(dir, 'ref'));
    const port = testPort(61785);
    const { server, watcher, control } = await serve({ registry, prefs, port, hostname: '127.0.0.1', noGit: true });
    const post = (p: string, action: string) =>
      fetch(`http://127.0.0.1:${port}/api/ab/send`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ p, targets: ['#claude/a@h'], action, note: 'edit it' }),
      });
    const sends = () => d.calls.filter((c) => c.startsWith('POST /send')).length;
    try {
      for (const p of [`${ref.id}/r.md`, `${id}/ref/r.md`]) {
        for (const action of ['review', 'target', 'resolve', 'updated', 'note']) {
          expect((await post(p, action)).status).toBe(403);
        }
      }
      expect(sends()).toBe(0);
      expect((await post(`${id}/a.md`, 'review')).status).toBe(200);
      // the job runs after the reply: wait for its one send
      for (let i = 0; i < 200 && sends() < 1; i++) await Bun.sleep(5);
      expect(sends()).toBe(1);
    } finally {
      server.stop(true);
      watcher.close();
      control?.stop();
      await d.stop();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
