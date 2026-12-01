import { describe, expect, test } from 'bun:test';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ensureWorkspace, FirstLaunchError, installedReference, REPLY_ROUTE_RULE, startupInstruction } from '../src/lib/first-launch-files';

const REF = '/opt/mdhouse/agents/README.md';

function withHome(fn: (home: string) => Promise<void>): () => Promise<void> {
  return async () => {
    const home = mkdtempSync(join(tmpdir(), 'mdh-first-launch-'));
    try {
      await fn(home);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  };
}

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (err) {
    expect(err).toBeInstanceOf(FirstLaunchError);
    return (err as FirstLaunchError).code;
  }
  throw new Error('expected a FirstLaunchError');
}

describe('installedReference', () => {
  test('is the real absolute path of this install\'s agents/README.md', () => {
    const ref = installedReference();
    expect(ref).toBe(realpathSync(resolve(import.meta.dir, '../agents/README.md')));
    expect(ref.startsWith('/')).toBe(true);
    expect(existsSync(ref)).toBe(true);
  });
});

describe('startupInstruction', () => {
  test('is one line naming the reference', () => {
    expect(startupInstruction(REF)).toBe(`Read and follow ${REF}. Always answer user requests received through Agent Bus through Agent Bus on the request’s return route, including topic and tag.`);
    expect(startupInstruction(REF)).not.toContain('\n');
    expect(startupInstruction(REF)).toEndWith(REPLY_ROUTE_RULE);
  });
});

describe('ensureWorkspace', () => {
  test('creates the folder and three files', withHome(async (home) => {
    const dir = join(home, 'mdhouse');
    const r = await ensureWorkspace(home, REF);
    expect(r.dir).toBe(dir);
    expect(r.created).toEqual([dir, join(dir, 'README.md'), join(dir, 'AGENTS.md'), join(dir, 'CLAUDE.md')]);
    expect(lstatSync(dir).mode & 0o777).toBe(0o700 & ~process.umask());
    expect(readFileSync(join(dir, 'CLAUDE.md'), 'utf8')).toBe('Read AGENTS.md.\n');
    expect(readFileSync(join(dir, 'AGENTS.md'), 'utf8')).toBe(`# Agent instructions\n\nRead and follow ${REF}. Always answer user requests received through Agent Bus through Agent Bus on the request’s return route, including topic and tag.\n`);
    expect(readFileSync(join(dir, 'README.md'), 'utf8')).toStartWith('# mdhouse\n');
  }));

  test('defaults to the installed reference', withHome(async (home) => {
    await ensureWorkspace(home);
    expect(readFileSync(join(home, 'mdhouse', 'AGENTS.md'), 'utf8')).toContain(startupInstruction(installedReference()));
  }));

  test('keeps existing files and creates only the missing ones', withHome(async (home) => {
    const dir = join(home, 'mdhouse');
    mkdirSync(dir);
    writeFileSync(join(dir, 'AGENTS.md'), 'mine\n');
    const r = await ensureWorkspace(home, REF);
    expect(r.created).toEqual([join(dir, 'README.md'), join(dir, 'CLAUDE.md')]);
    expect(readFileSync(join(dir, 'AGENTS.md'), 'utf8')).toBe('mine\n');
    expect(readFileSync(join(dir, 'AGENTS.md'), 'utf8')).not.toContain(REPLY_ROUTE_RULE);
  }));

  test('a second run creates nothing', withHome(async (home) => {
    await ensureWorkspace(home, REF);
    const before = readFileSync(join(home, 'mdhouse', 'AGENTS.md'), 'utf8');
    expect((await ensureWorkspace(home, REF + '.other')).created).toEqual([]);
    expect(readFileSync(join(home, 'mdhouse', 'AGENTS.md'), 'utf8')).toBe(before);
  }));

  test('concurrent runs create each entry once', withHome(async (home) => {
    const runs = await Promise.all(Array.from({ length: 8 }, () => ensureWorkspace(home, REF)));
    const all = runs.flatMap((r) => r.created);
    expect(all.length).toBe(4);
    expect(new Set(all).size).toBe(4);
  }));

  test('never shows a partial file and leaves no temp files', withHome(async (home) => {
    for (let round = 0; round < 20; round++) {
      const root = join(home, String(round));
      mkdirSync(root);
      const dir = join(root, 'mdhouse');
      const seen: string[] = [];
      let done = false;
      const watch = (async () => {
        while (!done) {
          try {
            seen.push(readFileSync(join(dir, 'AGENTS.md'), 'utf8'));
          } catch {
            // Not created yet.
          }
          await Bun.sleep(0);
        }
      })();
      await Promise.all(Array.from({ length: 8 }, () => ensureWorkspace(root, REF)));
      done = true;
      await watch;
      const full = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
      expect(seen.filter((t) => t !== full)).toEqual([]);
      expect(readdirSync(dir).sort()).toEqual(['AGENTS.md', 'CLAUDE.md', 'README.md']);
    }
  }));

  test('keeps another writer\'s temp file', withHome(async (home) => {
    const dir = join(home, 'mdhouse');
    mkdirSync(dir);
    const foreign = join(dir, '.AGENTS.md.1.other.tmp');
    writeFileSync(foreign, 'theirs');
    await ensureWorkspace(home, REF);
    expect(readFileSync(foreign, 'utf8')).toBe('theirs');
    expect(readdirSync(dir).sort()).toEqual(['.AGENTS.md.1.other.tmp', 'AGENTS.md', 'CLAUDE.md', 'README.md']);
  }));

  test('does not follow a symlinked file', withHome(async (home) => {
    const dir = join(home, 'mdhouse');
    const target = join(home, 'target');
    mkdirSync(dir);
    writeFileSync(target, 'outside\n');
    symlinkSync(target, join(dir, 'CLAUDE.md'));
    symlinkSync(join(home, 'dangling'), join(dir, 'README.md'));
    const r = await ensureWorkspace(home, REF);
    expect(r.created).toEqual([join(dir, 'AGENTS.md')]);
    expect(readFileSync(target, 'utf8')).toBe('outside\n');
    expect(existsSync(join(home, 'dangling'))).toBe(false);
    expect(readdirSync(dir).sort()).toEqual(['AGENTS.md', 'CLAUDE.md', 'README.md']);
  }));

  test('refuses a symlinked folder', withHome(async (home) => {
    const real = join(home, 'elsewhere');
    mkdirSync(real);
    symlinkSync(real, join(home, 'mdhouse'));
    expect(await code(ensureWorkspace(home, REF))).toBe('symlink');
    expect(existsSync(join(real, 'AGENTS.md'))).toBe(false);
  }));

  test('refuses a file in place of the folder', withHome(async (home) => {
    writeFileSync(join(home, 'mdhouse'), 'x');
    expect(await code(ensureWorkspace(home, REF))).toBe('not-a-directory');
  }));

  test('reports a missing home as io', withHome(async (home) => {
    expect(await code(ensureWorkspace(join(home, 'absent'), REF))).toBe('io');
  }));
});
