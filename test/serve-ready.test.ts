import { expect, test } from 'bun:test';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { askPing } from '../src/lib/control';
import { Prefs } from '../src/lib/prefs';
import { Registry } from '../src/lib/roots';
import { serve } from '../src/server';
import { testPort } from './ports';

/** Settles to 'held' when `p` has not answered within `ms`. */
const heldFor = (p: Promise<unknown>, ms: number) => Promise.race([p.then(() => 'answered'), Bun.sleep(ms).then(() => 'held')]);

test('nothing about the trees answers before `ready`: a fresh start names its root first', async () => {
  const port = testPort(61997);
  const base = await realpath(await mkdtemp(join(tmpdir(), 'mdhouse-ready-')));
  await writeFile(join(base, 'a.md'), '# a\n');
  await writeFile(join(base, 'prefs.json'), '{}');
  const prefs = await Prefs.load(join(base, 'prefs.json'));
  const registry = await Registry.create([base]);
  const { promise: ready, resolve: open } = Promise.withResolvers<void>();
  const s = await serve({ registry, prefs, port, hostname: '127.0.0.1', noGit: true, localAdmin: true, ready });
  try {
    const page = fetch(`http://127.0.0.1:${port}/api/roots`).then((r) => r.json() as Promise<{ roots: { path: string; name: string }[] }>);
    const ping = askPing(port);
    expect(await heldFor(page, 400)).toBe('held');
    expect(await heldFor(ping, 50)).toBe('held');

    await s.setRootName(base, 'Cold Session');
    open();
    expect((await page).roots.find((r) => r.path === base)?.name).toBe('Cold Session');
    const pinged = await ping;
    expect(pinged && !('error' in pinged) && pinged.roots.find((r) => r.path === base)?.name).toBe('Cold Session');
  } finally {
    open();
    s.server.stop(true);
    s.watcher.close();
    s.control?.stop();
    await rm(base, { recursive: true, force: true });
  }
});
