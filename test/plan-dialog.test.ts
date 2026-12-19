import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { requestText } from '../src/lib/agent-bus';
import { barSteps, dialogState, primaryStep, fillTemplate, hideable, isPlanDialog, planFolder, planTitle, templateId, templateTitle } from '../src/lib/plan-dialog';
import { Prefs } from '../src/lib/prefs';
import { ExistsError, ReadOnlyError, Registry } from '../src/lib/roots';
import { serve } from '../src/server';
import { testPort } from './ports';

const SHIPPED = join(import.meta.dir, '..', 'agents', 'templates', 'plan');

describe('plan dialog helpers', () => {
  test('the mark counts outside code only', () => {
    expect(isPlanDialog('# A\n<!-- mdhouse: plan-dialog -->\n')).toBe(true);
    expect(isPlanDialog('# A\n<!--mdhouse:plan-dialog-->')).toBe(true);
    expect(isPlanDialog('# A\n```\n<!-- mdhouse: plan-dialog -->\n```\n')).toBe(false);
    expect(isPlanDialog('# A `<!-- mdhouse: plan-dialog -->`')).toBe(false);
    expect(isPlanDialog('# A\n<!-- AB: #x -->')).toBe(false);
  });

  test('titles and folders', () => {
    expect(planTitle('  Search   filters ')).toBe('Search filters');
    for (const bad of ['', '   ', 'a\nb', 'a\x07', 'x'.repeat(121), 3, null]) expect(planTitle(bad)).toBeNull();
    expect(planFolder('Search filters v2')).toBe('search-filters-v2');
    expect(planFolder('Поиск: фильтры')).toBe('поиск-фильтры');
    expect(planFolder('../../etc')).toBe('etc');
    expect(planFolder('...')).toBeNull();
    for (const r of ['Done', 'brainstorm', 'Flows', 'templates']) expect(planFolder(r)).toBeNull();
    expect(planFolder('a'.repeat(70))!.length).toBe(64);
  });

  test('templates: ids, titles, the heading replaced', () => {
    expect(templateId('new-feature.md')).toBe('new-feature');
    for (const bad of ['New.md', '../x.md', 'x.txt', '.md', '-x.md']) expect(templateId(bad)).toBeNull();
    expect(fillTemplate('# New feature\n<!-- m -->\n\n## Start\n# Not this\n', 'Search')).toBe('# Search\n<!-- m -->\n\n## Start\n# Not this\n');
    expect(fillTemplate('no heading\n', 'Search')).toBe('# Search\n\nno heading\n');
    expect(templateTitle('# Business idea\n', 'x')).toBe('Business idea');
    expect(templateTitle('none', 'x')).toBe('x');
  });

  test('every shipped template is a plan dialog with three opening prompts', async () => {
    const files = (await readdir(SHIPPED)).filter((f) => f.endsWith('.md'));
    expect(files.sort()).toEqual(['business-idea.md', 'new-feature.md', 'project.md']);
    for (const f of files) {
      const src = readFileSync(join(SHIPPED, f), 'utf8');
      expect([f, isPlanDialog(src)]).toEqual([f, true]);
      const start = src.split('## Start here')[1]!.split('\n## ')[0]!;
      expect([f, start.match(/^- ❓ Q\d+ /gm)?.length]).toEqual([f, 3]);
    }
  });

  test('dialog state: rounds, the plan line, the AI ending the session in its last round', () => {
    const head = '# X\n<!-- mdhouse: plan-dialog -->\n\n- ❓ Q1 Who?\n';
    expect(dialogState(head)).toEqual({ rounds: 0, plan: false, ended: false, finished: false });
    const planned = '# X\nPlan: [README.md](README.md)\n';
    expect(dialogState(planned)).toEqual({ rounds: 0, plan: true, ended: false, finished: false });
    const two = `${head}\n## Round 1\n\n- ❓ G1.1 A?\n\n## Round 2\n\n- ❓ G2.1 B?\n`;
    expect(dialogState(two)).toEqual({ rounds: 2, plan: false, ended: false, finished: false });
    expect(dialogState(`${two}\n## Round 3\n\nNo more questions — the plan covers it.\n`)).toEqual({ rounds: 3, plan: false, ended: true, finished: false });
    // only the last round ends it; a later section after it does not hide the marker
    expect(dialogState(`${head}\n## Round 1\n\nNo more questions.\n\n## Round 2\n\n- ❓ G2.1 B?\n`).ended).toBe(false);
    expect(dialogState(`${head}\n## Round 1\n\nNo more questions.\n\n## Notes\n\nx\n`).ended).toBe(true);
    // code shows examples, never a round or the marker
    expect(dialogState(`${head}\n\`\`\`\n## Round 1\nNo more questions\n\`\`\`\n`)).toEqual({ rounds: 0, plan: false, ended: false, finished: false });
    // the phrase inside a question is not the marker
    expect(dialogState(`${head}\n## Round 1\n\n- ❓ G1.1 No more questions after this one?\n`).ended).toBe(false);
  });

  test('finished: the line above the first section, never one inside a section or in code', () => {
    const head = '# X\nPlan: [README.md](README.md)\nFinished — 📅2026-12-18\n\n## Start here\n';
    expect(dialogState(head).finished).toBe(true);
    expect(dialogState('# X\nFinished - 📅2026-12-18\n').finished).toBe(true);
    expect(dialogState('# X\n\n## Round 1\n\nFinished — 📅2026-12-18\n').finished).toBe(false);
    expect(dialogState('# X\n```\nFinished — 📅2026-12-18\n```\n').finished).toBe(false);
    expect(dialogState('# X\nFinished soon\n').finished).toBe(false);
  });

  test('bar steps: generate until a plan, more until the AI ends the rounds, finish once planned, nothing once finished', () => {
    const s = (rounds: number, plan: boolean, ended = false, finished = false) => barSteps({ rounds, plan, ended, finished });
    expect(s(0, false)).toEqual(['send', 'generate']);
    expect(s(1, false)).toEqual(['send', 'generate', 'more']);
    expect(s(1, true)).toEqual(['send', 'more', 'finish']);
    expect(s(3, true, true)).toEqual(['send', 'finish']);
    expect(s(3, true, true, true)).toEqual([]);
  });

  test('the filled step: Send while questions wait, then Generate plan, then Finish; none once finished', () => {
    const st = (rounds: number, plan: boolean, ended = false, finished = false) => ({ rounds, plan, ended, finished });
    const n = (answered: number, total: number) => ({ answered, total });
    expect(primaryStep(st(1, false), n(4, 6))).toBe('send');
    expect(primaryStep(st(1, false), n(6, 6))).toBe('generate');
    expect(primaryStep(st(0, false), n(0, 0))).toBe('generate');
    expect(primaryStep(st(1, true), n(6, 6))).toBe('finish');
    expect(primaryStep(st(2, true), n(5, 7))).toBe('send');
    expect(primaryStep(st(1, true, false, true), n(6, 6))).toBeNull();
  });

  test('hide: open Grill-Me questions nobody touched — never template ones, answered or "don\'t know"', () => {
    const row = (id: string | null, k: string, touched = false) => ({ id, key: k.split(' '), touched });
    expect(hideable(row('G1.1', '❓ open'))).toBe(true);
    expect(hideable(row('G12.3', '⁉️ open'))).toBe(true);
    expect(hideable(row('Q1', '❓ open'))).toBe(false);
    expect(hideable(row(null, '❓ open'))).toBe(false);
    expect(hideable(row('G1.1', '❓'))).toBe(false);
    expect(hideable(row('G1.1', '❓ open', true))).toBe(false);
    expect(hideable(row('G1.1', '🔴 open'))).toBe(false);
    expect(hideable(row('G1', '❓ open'))).toBe(false);
  });

  test('a dialog request names its step and the protocol', () => {
    expect(requestText('dialog', '/p/Plans/x/BRAINSTORM.md', 'http://h/p/Plans/x/BRAINSTORM.md', 'generate', '/ref/plan-dialog.md')).toBe(
      'mdhouse: Plan dialog — step "generate" in /p/Plans/x/BRAINSTORM.md. Follow /ref/plan-dialog.md, then reply.\nPage: http://h/p/Plans/x/BRAINSTORM.md',
    );
  });
});

describe('Registry.makeDir', () => {
  test('makes one folder or finds it; never over a file or a link; refuses read-only', async () => {
    const dir = await realpath(await mkdtemp(join(tmpdir(), 'mdhouse-makedir-')));
    try {
      await mkdir(join(dir, 'p', 'have'), { recursive: true });
      await mkdir(join(dir, 'out'));
      await writeFile(join(dir, 'p', 'file'), 'x');
      await symlink(join(dir, 'out'), join(dir, 'p', 'link'));
      const registry = await Registry.create([join(dir, 'p')], 'rw');
      const id = registry.list()[0]!.id;
      expect(await registry.makeDir(id, 'new')).toMatchObject({ rel: 'new', abs: join(dir, 'p', 'new') });
      expect(await registry.makeDir(`${id}/new`, 'deeper')).toMatchObject({ rel: 'new/deeper' });
      expect(await registry.makeDir(id, 'have')).toMatchObject({ rel: 'have' });
      await expect(registry.makeDir(id, 'file')).rejects.toBeInstanceOf(ExistsError);
      await expect(registry.makeDir(id, 'link')).rejects.toBeInstanceOf(ExistsError);
      expect(await registry.makeDir(`${id}/missing`, 'x')).toBeNull();
      expect(existsSync(join(dir, 'p', 'missing'))).toBe(false);
      for (const bad of ['', '.', '..', 'a/b', 'a\\b']) await expect(registry.makeDir(id, bad)).rejects.toThrow('not one folder name');
      registry.setMode(id, 'ro');
      await expect(registry.makeDir(id, 'ro')).rejects.toBeInstanceOf(ReadOnlyError);
      expect(existsSync(join(dir, 'p', 'ro'))).toBe(false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('createFile writes the given text, exclusively', async () => {
    const dir = await realpath(await mkdtemp(join(tmpdir(), 'mdhouse-createdata-')));
    try {
      const registry = await Registry.create([dir], 'rw');
      const id = registry.list()[0]!.id;
      await registry.createFile(id, 'a.md', '# A\n');
      expect(readFileSync(join(dir, 'a.md'), 'utf8')).toBe('# A\n');
      await expect(registry.createFile(id, 'a.md', 'other')).rejects.toBeInstanceOf(ExistsError);
      expect(readFileSync(join(dir, 'a.md'), 'utf8')).toBe('# A\n');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

/** A server over a writable project `rw`, a read-only project `ro` and the shipped reference templates. */
async function start(port: number) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'mdhouse-plan-')));
  const rw = join(dir, 'rw');
  const ro = join(dir, 'ro');
  const ref = join(dir, 'ref');
  for (const d of [rw, ro, join(ref, 'templates', 'plan'), join(rw, 'hidden')]) await mkdir(d, { recursive: true });
  for (const f of ['new-feature.md', 'business-idea.md']) await writeFile(join(ref, 'templates', 'plan', f), readFileSync(join(SHIPPED, f)));
  await writeFile(join(rw, '.mdhouseignore'), 'secret\n');
  const prefs = await Prefs.load(join(dir, 'prefs.json'));
  const registry = await Registry.create([rw, ro]);
  const rwId = registry.list().find((r) => r.path === rw)!.id;
  const roId = registry.list().find((r) => r.path === ro)!.id;
  registry.setMode(rwId, 'rw');
  registry.setMode(roId, 'ro');
  await registry.addReference(ref, '_mdhouse');
  const s = await serve({ registry, prefs, port, hostname: '127.0.0.1', noGit: true });
  const origin = `http://127.0.0.1:${port}`;
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${origin}/api/plan/new`, { method: 'POST', headers: { 'content-type': 'application/json', origin, ...headers }, body: JSON.stringify(body) });
  const stop = async () => {
    s.server.stop(true);
    s.watcher.close();
    s.control?.stop();
    await rm(dir, { recursive: true, force: true });
  };
  return { dir, rw, ro, rwId, roId, origin, post, stop };
}

describe('POST /api/plan/new', () => {
  test('creates Plans/<folder>/BRAINSTORM.md from the template, once', async () => {
    const t = await start(testPort(61963));
    try {
      const list = (await (await fetch(`${t.origin}/api/plan/templates`)).json()) as { templates: { id: string; title: string }[] };
      expect(list.templates).toEqual([
        { id: 'new-feature', title: 'New feature' },
        { id: 'business-idea', title: 'Business idea' },
      ]);
      const res = await t.post({ root: t.rwId, template: 'new-feature', name: 'Search filters' });
      expect(res.status).toBe(201);
      expect(await res.json()).toEqual({ p: `${t.rwId}/Plans/search-filters/BRAINSTORM.md`, url: `/${t.rwId}/Plans/search-filters/BRAINSTORM.md` });
      const made = readFileSync(join(t.rw, 'Plans', 'search-filters', 'BRAINSTORM.md'), 'utf8');
      expect(made.split('\n')[0]).toBe('# Search filters');
      expect(isPlanDialog(made)).toBe(true);
      const doc = (await (await fetch(`${t.origin}/api/doc?p=${encodeURIComponent(`${t.rwId}/Plans/search-filters/BRAINSTORM.md`)}`)).json()) as { dialog?: unknown };
      expect(doc.dialog).toEqual({ rounds: 0, plan: false, ended: false, finished: false });

      await writeFile(join(t.rw, 'Plans', 'search-filters', 'BRAINSTORM.md'), 'edited by hand\n');
      const again = await t.post({ root: t.rwId, template: 'business-idea', name: 'search FILTERS' });
      expect(again.status).toBe(409);
      expect(await again.json()).toMatchObject({ reason: 'exists', url: `/${t.rwId}/Plans/search-filters/BRAINSTORM.md` });
      expect(readFileSync(join(t.rw, 'Plans', 'search-filters', 'BRAINSTORM.md'), 'utf8')).toBe('edited by hand\n');
    } finally {
      await t.stop();
    }
  });

  test('refuses: cross-origin, bad shape, bad name, bad template, unknown or read-only project, excluded path', async () => {
    const t = await start(testPort(61964));
    try {
      expect((await t.post({ root: t.rwId, template: 'new-feature', name: 'X' }, { origin: 'http://evil.example' })).status).toBe(403);
      expect((await t.post({ root: t.rwId, template: 'new-feature' })).status).toBe(400);
      expect((await t.post({ root: t.rwId, template: 'new-feature', name: 'X', extra: 1 })).status).toBe(400);
      expect((await t.post({ root: t.rwId, template: 'new-feature', name: '...' })).status).toBe(400);
      expect((await t.post({ root: t.rwId, template: '../x', name: 'X' })).status).toBe(400);
      expect((await t.post({ root: t.rwId, template: 'missing', name: 'X' })).status).toBe(404);
      expect((await t.post({ root: 'nope', template: 'new-feature', name: 'X' })).status).toBe(404);
      expect((await t.post({ root: '_mdhouse', template: 'new-feature', name: 'X' })).status).toBe(404);
      expect((await t.post({ root: t.roId, template: 'new-feature', name: 'X' })).status).toBe(403);
      expect((await t.post({ root: t.rwId, template: 'new-feature', name: 'Secret' })).status).toBe(404);
      expect(existsSync(join(t.ro, 'Plans'))).toBe(false);
      expect(existsSync(join(t.rw, 'Plans', 'secret'))).toBe(false);
    } finally {
      await t.stop();
    }
  });
});
