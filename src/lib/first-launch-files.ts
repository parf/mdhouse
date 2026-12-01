/** The `~/mdhouse` workspace and the installed-reference instruction for the first-launch Ask AI assistant. */
import { constants, realpathSync, statSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { link, lstat, mkdir, open, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export type FirstLaunchCode = 'reference-missing' | 'not-a-directory' | 'symlink' | 'io';

export class FirstLaunchError extends Error {
  constructor(readonly code: FirstLaunchCode, message: string) {
    super(message);
    this.name = 'FirstLaunchError';
  }
}

/**
 * Returns the absolute real path of the running install's `agents/README.md`.
 * Under npx/bunx the path points into a package cache and goes stale once the cache is cleared.
 * Throws `reference-missing` when the file is absent (a broken install).
 */
export function installedReference(): string {
  try {
    const ref = realpathSync(fileURLToPath(new URL('../../agents/README.md', import.meta.url)));
    if (statSync(ref).isFile()) return ref;
  } catch {
    // Falls through to the typed error.
  }
  throw new FirstLaunchError('reference-missing', 'mdhouse: the reference agents/README.md is missing — a broken install');
}

/** The rule that sends an Agent Bus request's answer back on its return route. */
export const REPLY_ROUTE_RULE = 'Always answer user requests received through Agent Bus through Agent Bus on the request’s return route, including topic and tag.';

/** The one-line instruction given once to a newly started assistant and written into AGENTS.md. */
export const startupInstruction = (ref: string): string => `Read and follow ${ref}. ${REPLY_ROUTE_RULE}`;

const files = (ref: string): [string, string][] => [
  ['README.md', '# mdhouse\n\nThe mdhouse workspace: Markdown projects, one per folder, and the home of the local Ask AI assistant.\n'],
  ['AGENTS.md', `# Agent instructions\n\n${startupInstruction(ref)}\n`],
  ['CLAUDE.md', 'Read AGENTS.md.\n'],
];

const NEW_FILE = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW;

/**
 * Creates `<home>/mdhouse` when missing, then each absent README.md, AGENTS.md and CLAUDE.md.
 * Each file is written and fsynced under a unique temp name, then hard-linked into place, so a
 * final name never holds a partial file. Never overwrites, appends to or follows an existing entry:
 * a name that exists in any form, including one a concurrent start just made, counts as present.
 * Returns the directory and the absolute paths it created. Throws `symlink` or `not-a-directory` for an unusable `<home>/mdhouse`,
 * `io` for any other failure.
 */
export async function ensureWorkspace(home: string, ref: string = installedReference()): Promise<{ dir: string; created: string[] }> {
  const dir = join(home, 'mdhouse');
  const created: string[] = [];
  try {
    await mkdir(dir, { mode: 0o700 });
    created.push(dir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw io(dir, err);
  }
  const st = await lstat(dir).catch((err) => { throw io(dir, err); });
  if (st.isSymbolicLink()) throw new FirstLaunchError('symlink', `mdhouse: ${dir} is a symlink`);
  if (!st.isDirectory()) throw new FirstLaunchError('not-a-directory', `mdhouse: ${dir} is not a directory`);

  for (const [name, text] of files(ref)) {
    const path = join(dir, name);
    if (await createFile(dir, name, text)) created.push(path);
  }
  return { dir, created };
}

/** Writes `text` to a fresh temp file in `dir`, fsyncs it and links it to `name`. False when `name` exists. Removes only its own temp file. */
async function createFile(dir: string, name: string, text: string): Promise<boolean> {
  const path = join(dir, name);
  const tmp = join(dir, `.${name}.${process.pid}.${randomUUID()}.tmp`);
  let fh;
  try {
    fh = await open(tmp, NEW_FILE, 0o644);
  } catch (err) {
    throw io(tmp, err);
  }
  try {
    try {
      await fh.writeFile(text);
      await fh.sync();
    } finally {
      await fh.close();
    }
    try {
      await link(tmp, path);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'EEXIST') return false;
      throw err;
    }
    await syncDir(dir);
    return true;
  } catch (err) {
    throw err instanceof FirstLaunchError ? err : io(path, err);
  } finally {
    await unlink(tmp).catch(() => {});
  }
}

/** Fsyncs a directory so a new link survives a crash. */
async function syncDir(dir: string): Promise<void> {
  const fh = await open(dir, constants.O_RDONLY | constants.O_DIRECTORY);
  try {
    await fh.sync();
  } finally {
    await fh.close();
  }
}

function io(path: string, err: unknown): FirstLaunchError {
  return new FirstLaunchError('io', `mdhouse: ${path}: ${(err as Error).message}`);
}
