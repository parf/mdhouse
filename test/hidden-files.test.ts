import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, realpath, rename, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Prefs } from '../src/lib/prefs';
import { Registry } from '../src/lib/roots';
import { serve } from '../src/server';
import { run } from '../src/lib/gitpage';
import { testPort } from './ports';
import { adminLogin } from './admin-login';

test('hidden files stay private across roots, links, listings, Git and live settings changes', async () => {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'env-')));
  const repo = join(base, 'repo');
  const cfg = join(base, 'instance/prefs.json');
  const git = async (...args: string[]) => {
    const r = await run(repo, ['-c', 'user.name=test', '-c', 'user.email=test@test', ...args]);
    expect(r.code).toBe(0);
    return r.out.trim();
  };
  const put = (path: string, text = 'invented-needle') => writeFile(join(repo, path), text);
  await mkdir(join(repo, 'copy/task/config'), { recursive: true });
  await mkdir(join(repo, 'config'));
  await put('ok.md', '# visible');
  await put('config/inside.md');
  await put('copy/task/config/nested.md');
  await put('draft.md');
  await put('.env');
  await put('.env.example');
  await put('x.PEM');
  await put('copy/.ENV.local.md');
  await put('.env.old', 'historical only');
  await symlink('.env', join(repo, 'alias.md'));
  await symlink('config', join(repo, 'link'));
  await symlink('ok.md', join(repo, '.env.link'));
  await git('init', '-q');
  await git('add', '-f', '.');
  await git('commit', '-qm', 'fixture');
  const rev = await git('rev-parse', 'HEAD');
  await git('mv', '.env.old', 'renamed.txt');
  await git('commit', '-qm', 'move');
  await put('.env', 'changed-needle');
  const registry = await Registry.create([repo, join(repo, 'config')], 'rw');
  const port = testPort(61883);
  const instance = await serve({ registry, prefs: await Prefs.load(cfg), port, hostname: '127.0.0.1' });
  const origin = 'http://127.0.0.1:' + port;
  const get = (path: string) => fetch(origin + path, { redirect: 'manual' });
  const post = (route: string, body: unknown, cookie = '') => fetch(origin + '/api/' + route, {
    method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body),
  });
  const hidden = async (p: string) => {
    for (const path of ['/' + p, ...['raw','asset','doc','files','git/log','git/diff'].map(r => '/api/' + r + '?p=' + p)]) {
      const r = await get(path);
      expect([path, r.status]).toEqual([path, 404]);
      expect(await r.text()).not.toContain('needle');
    }
  };
  try {
    expect(await (await get('/api/raw?p=repo/.env')).text()).not.toContain('changed-needle');
    await hidden('repo/.env');
    await hidden('repo/%2eenv%2Eexample');
    await hidden('repo/x.PEM');
    await hidden('repo/.env.link');
    await hidden('repo/alias.md');
    expect((await get('/api/doc?d=/repo/.env')).status).toBe(404);
    expect((await get('/api/source?p=repo/copy/.ENV.local.md')).status).toBe(404);
    expect((await get('/api/git/diff?p=repo/renamed.txt&rev=' + rev)).status).toBe(404);
    expect(await (await get('/api/git/log?p=repo/renamed.txt')).text()).not.toContain('.env.old');
    expect((await get('/api/git/diff?p=repo/copy&rev=' + rev)).status).toBe(404);
    expect((await post('git/commit-files', { p: 'repo/', message: 'test', files: [{ path: '.env', code: ' M' }] })).status).toBe(404);
    expect(await git('status', '--porcelain')).toContain('.env');
    await mkdir(join(repo, 'new'));
    await put('new/other.txt');
    await put('new/.env');
    expect((await post('git/commit-files', { p: 'repo/', message: 'test', files: [{ path: 'new/', code: '??' }] })).status).toBe(404);
    expect(await git('diff', '--cached', '--name-only')).toBe('');
    const tree = '/api/tree?root=repo&ignored=1';
    expect(await (await get(tree)).text()).toContain('draft.md');
    expect(await (await get('/api/files?p=repo')).text()).toContain('inside.md');
    expect((await post('marks', { root: 'repo', path: 'draft.md', mark: 'ignored' })).status).toBe(200);
    const rules = [repo + '/**/config', repo + '/missing', 'dr?ft.md'];
    const save = (hiddenFiles: string[], cookie = '') => post('settings', { hiddenFiles }, cookie);
    expect((await save(rules)).status).toBe(401);
    const cookie = await adminLogin(port);
    expect((await save(['!bad'], cookie)).status).toBe(400);
    const saved = await save(rules, cookie);
    expect(saved.status).toBe(200);
    expect((await saved.json()).hiddenProjects).toContainEqual({ id: 'config', rule: rules[0] });
    const add = await post('roots/add', { path: join(repo, 'copy/task/config'), mode: 'ro' }, cookie);
    expect(add.status).toBe(400);
    expect((await add.json()).error).toContain(rules[0]);
    expect((await Prefs.load(cfg)).hiddenFiles).toContain(rules[0]!);
    expect(await (await get('/api/settings')).text()).not.toContain(repo);
    await hidden('repo/.env.example');
    await hidden('repo/config/inside.md');
    await hidden('config/inside.md');
    await hidden('repo/link/inside.md');
    await hidden('repo/copy/task/config/nested.md');
    await hidden('repo/draft.md');
    expect((await get('/api/raw?p=repo/ok.md')).status).toBe(200);
    for (const route of [tree, '/api/marks?root=repo', '/api/files?p=repo', '/api/search?root=repo&q=needle', '/api/recents?root=repo',
      '/api/digest?root=repo', '/api/git?p=repo', '/api/git/files?p=repo', '/api/git/commits?p=repo']) {
      const r = await get(route);
      expect([route, r.status]).toEqual([route, 200]);
      expect(await r.text()).not.toMatch(/\.env|alias\.md|inside\.md|nested\.md|draft\.md|invented-needle/i);
    }
    expect((await save([], cookie)).status).toBe(200);
    expect((await get('/api/raw?p=repo/config/inside.md')).status).toBe(200);
    expect(await (await get('/api/raw?p=repo/.env')).text()).not.toContain('changed-needle');
    await hidden('repo/.env');
  } finally {
    instance.server.stop(true);
    instance.watcher.close();
    instance.control?.stop();
    await rm(base, { recursive: true, force: true });
  }
}, 20000);

test('local settings keep the immutable rules and withhold editable ones from a forwarding proxy', async () => {
  const base = await mkdtemp(join(tmpdir(), 'env-proxy-'));
  const repo = join(base, 'notes');
  await mkdir(repo);
  await writeFile(join(repo, 'staging.env'), 'fixture');
  await writeFile(join(repo, '.Env.local'), 'fixture');
  const cfg = join(base, 'prefs.json');
  await writeFile(cfg, '{}');
  const port = testPort(61884);
  const instance = await serve({ registry: await Registry.create([repo]), prefs: await Prefs.load(cfg),
    port, hostname: '127.0.0.1', localAdmin: true, noGit: true });
  const get = (path: string, init?: RequestInit) => fetch('http://127.0.0.1:' + port + path, init);
  try {
    const headers = { 'x-forwarded-for': '192.0.2.5' };
    expect((await (await get('/api/settings')).json()).alwaysHidden).toEqual(['.env', '.env.*']);
    expect((await (await get('/api/settings', { headers })).json()).hiddenFiles).toBeUndefined();
    expect((await get('/api/settings', { method: 'POST', headers, body: JSON.stringify({ hiddenFiles: [] }) })).status).toBe(401);
    expect((await get('/api/raw?p=notes/staging.env')).status).toBe(404);
    expect((await get('/api/raw?p=notes/.Env.local')).status).toBe(404);
  } finally {
    instance.server.stop(true);
    instance.watcher.close();
    instance.control?.stop();
    await rm(base, { recursive: true, force: true });
  }
});

test('an invalid hand edit keeps valid protections and blocks overwriting prefs', async () => {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'env-config-')));
  const repo = join(base, 'repo');
  const cfg = join(base, 'prefs.json');
  const json = JSON.stringify({ hiddenFiles: [repo + '/private', 'not/absolute'] });
  await writeFile(cfg, json);
  await mkdir(join(repo, 'private'), { recursive: true });
  await writeFile(join(repo, 'private/file.md'), 'invented-only');
  const prefs = await Prefs.load(cfg);
  const port = testPort(61885);
  const instance = await serve({ registry: await Registry.create([repo]), prefs, port, hostname: '127.0.0.1', noGit: true });
  try {
    const get = (path: string) => fetch('http://127.0.0.1:' + port + path);
    expect((await get('/api/raw?p=repo/private/file.md')).status).toBe(404);
    expect((await (await get('/api/settings')).json()).hiddenFilesInvalid).toBe(true);
    await expect(prefs.updateSettings({ editLink: false })).rejects.toThrow(/hiddenFiles/);
    expect(await Bun.file(cfg).text()).toBe(json);
  } finally {
    instance.server.stop(true);
    instance.watcher.close();
    instance.control?.stop();
    await rm(base, { recursive: true, force: true });
  }
});

test('a name rule covers descendants even when served through a nested project', async () => {
  const repo = await realpath(await mkdtemp(join(tmpdir(), 'env-folders-')));
  try {
    const inner = join(repo, '.env.local/deeper');
    await mkdir(inner, { recursive: true });
    await writeFile(join(inner, 'note.md'), 'invented');
    const registry = await Registry.create([repo, inner]);
    const [outer, nested] = registry.list();
    expect(await registry.resolve(outer!.id + '/.env.local/deeper/note.md')).toBeNull();
    expect(await registry.resolve(nested!.id + '/note.md')).toBeNull();
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test('a resolved document must still be the checked path at open, including its parents', async () => {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'env-read-')));
  const repo = join(base, 'repo');
  await mkdir(join(repo, 'notes'), { recursive: true });
  await mkdir(join(repo, '.env.local'));
  await writeFile(join(repo, 'notes/page.md'), 'ordinary');
  await writeFile(join(repo, '.env.local/page.md'), 'invented');
  const registry = await Registry.create([repo]);
  const resolve = registry.resolve.bind(registry);
  let change: (() => Promise<void>) | undefined;
  registry.resolve = async (...args) => {
    const loc = await resolve(...args);
    if (change && loc?.rel === 'notes/page.md') {
      const replace = change;
      change = undefined;
      await replace();
    }
    return loc;
  };
  const port = testPort(61886);
  const instance = await serve({ registry, prefs: await Prefs.load(join(base, 'prefs.json')), port, hostname: '127.0.0.1', noGit: true });
  try {
    const large = '0123456789'.repeat(150000);
    await writeFile(join(repo, 'large.txt'), large);
    const raw = (range = '', method = 'GET') => fetch('http://127.0.0.1:' + port + '/api/raw?p=repo/large.txt', { method, headers: { range } });
    expect((await (await raw()).text()) === large).toBe(true);
    expect((await raw('', 'HEAD')).headers.get('content-length')).toBe(String(large.length));
    const part = await raw('bytes=20001-21000');
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe('bytes 20001-21000/' + large.length);
    expect(part.headers.get('content-length')).toBe('1000');
    expect(await part.text()).toBe(large.slice(20001, 21001));
    expect(await (await raw('bytes=-7')).text()).toBe(large.slice(-7));
    expect((await (await raw('bytes=4567-')).text()) === large.slice(4567)).toBe(true);
    expect((await raw('bytes=1500000-')).status).toBe(416);
    for (const route of ['/api/raw?p=', '/api/doc?p=', '/api/source?p=', '/']) {
      for (const path of ['notes/page.md', 'notes']) {
        const at = join(repo, path);
        change = async () => {
          await rename(at, at + '.saved');
          await symlink(join(repo, '.env.local', path === 'notes' ? '' : 'page.md'), at);
        };
        const res = await fetch('http://127.0.0.1:' + port + route + 'repo/notes/page.md', { headers: { accept: 'text/markdown' } });
        expect([route, path, res.status]).toEqual([route, path, 404]);
        expect(await res.text()).not.toContain('invented');
        await unlink(at);
        await rename(at + '.saved', at);
      }
    }
  } finally {
    instance.server.stop(true);
    instance.watcher.close();
    instance.control?.stop();
    await rm(base, { recursive: true, force: true });
  }
});
