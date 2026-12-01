/** The `~/mdhouse` workspace and the installed-reference instruction for the first-launch Ask AI assistant. */
import { constants, realpathSync, statSync } from 'node:fs';
import { lstat, mkdir, open } from 'node:fs/promises';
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

/** The one-line instruction given once to a newly started assistant. */
export const startupInstruction = (ref: string): string => `Read and follow ${ref}.`;

const files = (ref: string): [string, string][] => [
  ['README.md', '# mdhouse\n\nThe mdhouse workspace: Markdown projects, one per folder, and the home of the local Ask AI assistant.\n'],
  ['AGENTS.md', `# Agent instructions\n\n${startupInstruction(ref)}\n`],
  ['CLAUDE.md', 'Read AGENTS.md.\n'],
];

const NEW_FILE = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW;

/**
 * Creates `<home>/mdhouse` when missing, then each absent README.md, AGENTS.md and CLAUDE.md.
 * Never overwrites, appends to or follows an existing entry: a name that exists in any form,
 * including one a concurrent start just made, counts as present. Returns the directory and the
 * absolute paths it created. Throws `symlink` or `not-a-directory` for an unusable `<home>/mdhouse`,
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
    let fh;
    try {
      fh = await open(path, NEW_FILE, 0o644);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'EEXIST') continue;
      throw io(path, err);
    }
    try {
      await fh.writeFile(text);
    } catch (err) {
      throw io(path, err);
    } finally {
      await fh.close();
    }
    created.push(path);
  }
  return { dir, created };
}

function io(path: string, err: unknown): FirstLaunchError {
  return new FirstLaunchError('io', `mdhouse: ${path}: ${(err as Error).message}`);
}
