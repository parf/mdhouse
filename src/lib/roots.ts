/**
 * Root registry, path addressing and the path jail.
 *
 * Every path that crosses the HTTP boundary is the opaque string `p = "<rootId>/<relpath>"`.
 * Nothing else in the codebase is allowed to turn a request value into an absolute path —
 * `resolve()` is the only door; `writeFile()`, `createFile()` and `makeDir()` are the only writes.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { constants } from 'node:fs';
import { chmod, lstat, mkdir, open, readlink, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { sep, resolve as resolvePath, relative, dirname, basename, join } from 'node:path';
import { HiddenFileError } from './checked-file';
import { HiddenFiles } from './hidden-files';
import { fileUrl, RESERVED } from './urls';

/**
 * `project`: a directory the user added. `reference`: mdhouse's own reference material — never
 * writable, never removed, and never counted as the user's project (`defaultRoot`, `single`).
 */
export type RootKind = 'project' | 'reference';

/**
 * A project's chosen access: `rw` and `ro` are explicit choices, `inherit` follows auto-rw. Explicit
 * `ro` beats auto-rw; explicit `rw` stays capped by reference protection.
 */
export type AccessMode = 'inherit' | 'rw' | 'ro';

export interface Root {
  /** Short slug used in URLs. Never contains a slash. */
  id: string;
  /** Absent means `project`. */
  readonly kind?: RootKind;
  /** Display name — the directory's basename, deduplicated if needed. */
  name: string;
  /** Absolute, symlink-resolved path. */
  path: string;
  /**
   * false => every write through writeFile() throws. True when its mode is `rw`, or `inherit` and
   * it sits under an auto-rw path with that setting on — worked out each time it is read. Always
   * false for a reference root, a root inside one, while the stored access policy is blocked and
   * while the instance is a Viewer.
   */
  readonly writable: boolean;
  /** The access chosen for a project root; absent on a reference root. */
  mode?: AccessMode;
}

export interface Resolved {
  root: Root;
  /** Path relative to the root, with forward slashes, never leading `/`. */
  rel: string;
  /** Absolute path on disk, proven to be inside the root. */
  abs: string;
}

/** Where `createFile` puts `name` in the real folder `folder` — one spelling for the create, its check and the write queue (`/` + `a.md` is `/a.md`). */
export const newFilePath = (folder: string, name: string): string => join(folder, name);

/** `createFile` found something at the name already — a file, a folder or a dangling link; it is left as it was. */
export class ExistsError extends Error {
  constructor(path: string) {
    super(`already exists: ${path}`);
    this.name = 'ExistsError';
  }
}

export class ReadOnlyError extends Error {
  constructor(path: string) {
    super(`refusing to write to a read-only root: ${path}`);
    this.name = 'ReadOnlyError';
  }
}

/** Why a directory cannot be added as a project: gone, not a directory, or a reference root. */
export class ProjectDirError extends Error {
  constructor(
    readonly code: 'missing' | 'not-a-directory' | 'reference' | 'overlap',
    message: string,
  ) {
    super(message);
    this.name = 'ProjectDirError';
  }
}

function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'root';
}

function isUnder(parent: string, child: string): boolean {
  return child === parent || child.startsWith(parent.endsWith(sep) ? parent : parent + sep);
}

/** Where `candidate` really is or would be created: its nearest existing ancestor resolved, the tail rebuilt onto it. */
async function realLocation(candidate: string): Promise<string | null> {
  const tail: string[] = [];
  let at = candidate;

  for (;;) {
    const real = await realpath(at).catch(() => null);
    if (real !== null) return tail.length ? resolvePath(real, ...tail.reverse()) : real;
    const parent = dirname(at);
    // Ran out of filesystem before finding anything that exists.
    if (parent === at) return null;
    tail.push(at.slice(parent.length + 1));
    at = parent;
  }
}

/** What one request may see of the served roots: Team scopes it to the actor's grants; absent, every root is visible. */
export interface RootScope {
  /** May the actor read this root at all. */
  allows(root: Root): boolean;
  /** May the actor write to it: a read-write grant, on top of the root's own writability. */
  canWrite(root: Root): boolean;
  /** A visitor without a Team session (Public): read-only, no derived instance state. */
  readonly guest?: boolean;
  /** Whether a root-relative path is withheld from this actor; `resolve` asks it of the requested and the real path. */
  hides?(root: Root, rel: string): Promise<boolean>;
}

/** A scoped request asked for a root it may not see and no fallback exists. */
export class RootScopeError extends Error {
  constructor() {
    super('no project is available to this account');
    this.name = 'RootScopeError';
  }
}

const scopes = new AsyncLocalStorage<RootScope>();

/** Runs `fn` (and everything it awaits) with the registry's lookups confined to `scope`. */
export const withRootScope = <T>(scope: RootScope, fn: () => T): T => scopes.run(scope, fn);
/** The scope of the request being served, if it has one. */
export const currentRootScope = (): RootScope | undefined => scopes.getStore();
const visible = (root: Root): boolean => scopes.getStore()?.allows(root) ?? true;

export class Registry {
  hiddenFiles = new HiddenFiles();

  /** Git also names deleted files, and paths above a project rooted in a subdirectory. */
  async fileHidden(path: string): Promise<boolean> {
    if (this.hiddenFiles.matches(path)) return true;
    const real = await realLocation(path);
    return real === null || this.hiddenFiles.matches(real);
  }

  private readonly byId = new Map<string, Root>();

  private constructor(roots: Root[]) {
    for (const root of roots) this.byId.set(root.id, root);
  }

  /**
   * @param specs directories, each a path or `{ path, mode }` / `{ path, writable }` — access
   *        belongs to the folder it was asked for, not to the process.
   * @param mode the mode for plain paths. `inherit` is the default: without auto-rw a viewer that
   *        cannot write cannot damage anything it is pointed at.
   */
  static async create(
    specs: Array<string | { path: string; mode: AccessMode } | { path: string; writable: boolean }>,
    mode: AccessMode | boolean = 'inherit',
  ): Promise<Registry> {
    const registry = new Registry([]);
    for (const spec of specs) {
      if (typeof spec === 'string') await registry.add(spec, mode);
      else await registry.add(spec.path, 'mode' in spec ? spec.mode : spec.writable);
    }
    return registry;
  }

  /**
   * Sets a project root's mode in place: `mdhouse <dir> --rw` against a running daemon, or the
   * settings page. False for an unknown id or a reference root.
   */
  setMode(id: string, mode: AccessMode): boolean {
    const root = this.byId.get(id);
    if (!root || root.kind === 'reference') return false;
    root.mode = mode;
    return true;
  }

  /** Is a folder writable without `--rw`? Set by the server to its auto-rw check. */
  autoRw: (dir: string) => boolean = () => false;

  /**
   * Is the stored access policy unreadable by this mdhouse (newer or malformed)? Then no root is
   * writable, whatever its mode — `--rw` included. Set by the server to the prefs check.
   */
  accessBlocked: () => boolean = () => false;

  /** Is the instance a Viewer? Then no root is writable, whatever its mode. Set by the server to the prefs mode. */
  viewer: () => boolean = () => false;

  /** Is it served on a network address with no access policy? Then no root is writable. Set by the server (`exposureOk`). */
  exposed: () => boolean = () => false;

  /** The instance's own directories (config, state, runtime), real locations: never served through a root that holds them. */
  private readonly hiddenDirs: string[] = [];
  private teamProjects: readonly string[] | null = null;

  /** Keep Team project boundaries independent of the current request's grants. */
  setTeamProjects(paths: readonly string[] | null): void {
    this.teamProjects = paths;
  }

  /** The parent project cannot address a separately registered or retained child project. */
  insideNestedProject(rootPath: string, path: string): boolean {
    if (!this.teamProjects) return false;
    const contains = (project: string) => project !== rootPath && isUnder(rootPath, project) && isUnder(project, path);
    for (const root of this.byId.values()) if (root.kind !== 'reference' && contains(root.path)) return true;
    return this.teamProjects.some(contains);
  }

  /** Hides `dirs` from every path a request names (`resolve`), so from every route; each by its real location. */
  async hide(dirs: string[]): Promise<void> {
    for (const d of dirs) {
      const abs = resolvePath(d);
      for (const at of [abs, await realLocation(abs)]) if (at && !this.hiddenDirs.includes(at)) this.hiddenDirs.push(at);
    }
  }

  /** Is `path` an instance directory (config, state, runtime) or inside one? Served as a root, it would hand out prefs, tokens and the Team policy. */
  inInstanceDir(path: string): boolean {
    return this.hiddenDirs.some((d) => isUnder(d, path));
  }

  /**
   * Whether the real path `abs`, served from `rootPath`, is in a hidden instance directory that lies
   * strictly inside that root (`mdhouse ~`). A root that is, or is inside, an instance directory was
   * asked for by name and is served as asked.
   */
  hidden(rootPath: string, abs: string): boolean {
    return this.hiddenDirs.some((d) => d !== rootPath && isUnder(rootPath, d) && isUnder(d, abs));
  }

  /**
   * Serve one more directory, for the lifetime of the process.
   *
   * A second `mdhouse <dir>` against a port already in use hands its directory here rather
   * than failing, so the registry has to grow after construction. A directory already served
   * returns the root it already has: asking twice is how you get its URL, not a duplicate.
   */
  async add(spec: string, access: AccessMode | boolean = 'inherit'): Promise<Root> {
    // `true` is `--rw`; `false` asks for nothing.
    return this.install(await this.prepare(spec), access === true ? 'rw' : access === false ? 'inherit' : access);
  }

  /**
   * The canonical (symlink-resolved) directory `spec` names, ready for `install` — nothing is served
   * yet. Throws a `ProjectDirError` when it is gone, not a directory, or a reference root itself.
   */
  async prepare(spec: string): Promise<string> {
    const abs = await realpath(resolvePath(spec)).catch((err: NodeJS.ErrnoException) => {
      if (err.code === 'ENOENT' || err.code === 'ENOTDIR') throw new ProjectDirError('missing', `${spec}: no such directory`);
      throw err;
    });
    if (!(await stat(abs)).isDirectory()) throw new ProjectDirError('not-a-directory', `${abs} is not a directory`);
    this.refuseReference(abs);
    return abs;
  }

  private refuseReference(abs: string): void {
    if (this.all().some((r) => r.kind === 'reference' && r.path === abs)) {
      throw new ProjectDirError('reference', `${abs} is mdhouse's reference material — it cannot be added as a project`);
    }
  }

  /**
   * Serves a directory `prepare` returned, in `mode` from the moment it is visible — synchronous, so
   * nothing sees it half set up. A directory already served returns its root unchanged.
   */
  install(abs: string, mode: AccessMode): Root {
    this.refuseReference(abs);
    const existing = this.all().find((r) => r.path === abs);
    if (existing) return existing;

    const name = abs.split(sep).filter(Boolean).pop() ?? abs;
    // A root id leads the page address, so it never takes a server route's name (urls.ts).
    let id = slugify(name);
    for (let n = 2; this.byId.has(id) || RESERVED.has(id); n++) id = `${slugify(name)}-${n}`;

    const registry = this;
    const root: Root = {
      id,
      name,
      path: abs,
      kind: 'project',
      mode,
      get writable() {
        const on = this.mode === 'rw' || (this.mode === 'inherit' && registry.autoRw(this.path));
        return on && !registry.inReference(this.path) && !registry.accessBlocked() && !registry.viewer() && !registry.exposed();
      },
    };
    this.byId.set(id, root);
    return root;
  }

  /**
   * Serve mdhouse's reference material: read-only for good, irremovable. Its id starts with `_`,
   * which no project slug does, so project ids never shift. Throws for a directory already
   * served, or an id that is taken, reserved or not `_[a-z0-9-]+`. `name` defaults to the
   * directory's basename.
   */
  async addReference(spec: string, id = '_mdhouse', name?: string): Promise<Root> {
    const abs = await realpath(resolvePath(spec));
    if (!/^_[a-z0-9][a-z0-9-]*$/.test(id) || RESERVED.has(id)) throw new Error(`not a reference root id: ${id}`);
    if (this.byId.has(id)) throw new Error(`root id already in use: ${id}`);
    if (this.all().some((r) => r.path === abs)) throw new Error(`${abs} is already served`);
    const root: Root = { id, name: name ?? abs.split(sep).filter(Boolean).pop() ?? abs, path: abs, kind: 'reference', writable: false };
    this.byId.set(id, root);
    return root;
  }

  /**
   * The reference root `id`, whatever the request's project scope: mdhouse's own shipped files (plan templates),
   * read by the server itself and never through a request path. Undefined when there is no such reference root.
   */
  ownReference(id = '_mdhouse'): Root | undefined {
    const root = this.byId.get(id);
    return root?.kind === 'reference' ? root : undefined;
  }

  /** Is `abs` (symlink-resolved) a reference root or inside one? */
  inReference(abs: string): boolean {
    return this.all().some((r) => r.kind === 'reference' && isUnder(r.path, abs));
  }

  /** May this location be written: its root is writable and it is not reference material. */
  writableAt(loc: Resolved): boolean {
    return this.byId.get(loc.root.id) === loc.root && loc.root.writable && !this.inReference(loc.abs) &&
      !this.insideNestedProject(loc.root.path, loc.abs) && (scopes.getStore()?.canWrite(loc.root) ?? true);
  }

  /** Stop serving a project root. Its id becomes free; paths under it no longer resolve. */
  remove(id: string): boolean {
    if (this.byId.get(id)?.kind === 'reference') return false;
    return this.byId.delete(id);
  }

  /** Every served root, whoever asks: for the instance's own safety checks, never for an answer to a scoped request. */
  all(): Root[] {
    return [...this.byId.values()];
  }

  list(): Root[] {
    return this.all().filter(visible);
  }

  get(id: string): Root | undefined {
    const root = this.byId.get(id);
    return root && visible(root) ? root : undefined;
  }

  /** The roots the user added — every root but reference ones. */
  projects(): Root[] {
    return this.list().filter((r) => r.kind !== 'reference');
  }

  /** One project root served. */
  get single(): boolean {
    return this.projects().length === 1;
  }

  /** The root a bare, unprefixed path belongs to: the first project root. Throws when there is none. */
  defaultRoot(): Root {
    const root = this.projects()[0];
    if (!root) throw scopes.getStore() ? new RootScopeError() : new Error('no project root is served');
    return root;
  }

  /** Build the wire path for a file inside a root. */
  encode(root: Root, rel: string): string {
    return `${root.id}/${rel.split(sep).join('/')}`;
  }

  /** A file's page: `/<rootId>/<rel>` (urls.ts). */
  docUrl(root: Root, rel: string): string {
    return fileUrl(root.id, rel.split(sep).join('/'));
  }

  /**
   * Inverse of docUrl: a page path back to a location. Reads `/<rootId>/<rel>`, `/agents/<rel>`, and the old
   * `/d/<rootId>/<rel>` and single-root `/d/<rel>`: there a leading segment naming a root wins
   * only when it leads somewhere, else the path is under the first root.
   */
  async fromDocUrl(urlPath: string, reportHidden = false): Promise<Resolved | null> {
    const legacy = /^\/?d\//.test(urlPath);
    const path = urlPath.replace(/^\/?d\//, '').replace(/^\/+/, '');
    if (!path) return null;

    const decoded = path
      .split('/')
      .map((seg) => {
        try {
          return decodeURIComponent(seg);
        } catch {
          return seg;
        }
      })
      .join('/');

    const first = decoded.split('/')[0]!;
    if (!legacy && first === 'agents') return this.resolve(`_mdhouse${decoded.slice(first.length)}`, reportHidden);
    if (this.get(first)) {
      const asRoot = await this.resolve(decoded, reportHidden);
      if (asRoot && (!legacy || (await stat(asRoot.abs).catch(() => null)))) return asRoot;
    }
    return legacy ? this.resolve(`${this.defaultRoot().id}/${decoded}`, reportHidden) : null;
  }

  /**
   * Turn a wire path into a real location, or null if it is malformed, escapes its root or lands in a hidden instance directory.
   *
   * Two gates: a textual one (no `..` segments, no NUL) and a filesystem one (the resolved
   * path, symlinks followed, must still be inside the root). The second is what actually
   * matters — the first just fails fast and cheaply.
   */
  async resolve(p: string, reportHidden = false): Promise<Resolved | null> {
    if (!p || p.includes('\0')) return null;

    const slash = p.indexOf('/');
    const id = slash === -1 ? p : p.slice(0, slash);
    const rel = slash === -1 ? '' : p.slice(slash + 1);

    const root = this.get(id);
    if (!root) return null;
    if (rel.split('/').some((seg) => seg === '..')) return null;

    const candidate = resolvePath(root.path, rel);
    if (this.insideNestedProject(root.path, candidate)) return null;
    const abs = await realLocation(candidate);
    if (this.hiddenFiles.matches(candidate) || (abs && abs !== candidate && this.hiddenFiles.matches(abs))) {
      if (reportHidden) throw new HiddenFileError();
      return null;
    }
    if (this.get(id) !== root || abs === null || !isUnder(root.path, abs) || this.hidden(root.path, abs) || this.insideNestedProject(root.path, candidate) || this.insideNestedProject(root.path, abs)) return null;
    const real = relative(root.path, abs).split(sep).join('/');
    const scope = scopes.getStore();
    if (scope?.hides && ((await scope.hides(root, rel)) || (await scope.hides(root, real)) || this.get(id) !== root)) return null;

    return { root, rel: real, abs };
  }

  /**
   * The only write to a served tree — every document write route goes through it, so none can
   * reach a read-only tree by forgetting a check. `parents` creates missing folders on the way.
   */
  async writeFile(p: string, data: string | Uint8Array, opts: { parents?: boolean } = {}): Promise<Resolved> {
    const loc = await this.resolve(p);
    if (!loc) throw new Error(`path outside any root: ${p}`);
    if (!this.writableAt(loc)) throw new ReadOnlyError(loc.abs);
    if (opts.parents) await mkdir(dirname(loc.abs), { recursive: true });
    // Whole or not at all: a temp file beside the document, renamed over it — a write cut short
    // (disk full, a crash) leaves the document as it was. Through a symlink to its target; the
    // file keeps its mode.
    const target = await realpath(loc.abs).catch(() => loc.abs);
    const tmp = `${dirname(target)}/.${basename(target)}.${process.pid}.${Date.now().toString(36)}.mdhouse-tmp`;
    const mode = (await stat(target).catch(() => null))?.mode;
    try {
      await writeFile(tmp, data, mode === undefined ? undefined : { mode: mode & 0o7777 });
      if (mode !== undefined) await chmod(tmp, mode & 0o7777);
      // Everything above awaited, and a ban, a revoked grant or a swapped link may have come in meanwhile: the scope, the jail and
      // the target are asked again after the last await, with nothing between that answer and the rename.
      const again = await this.resolve(p);
      const now = await realpath(loc.abs).catch(() => loc.abs);
      if (!again || !this.writableAt(again)) throw new ReadOnlyError(loc.abs);
      if (again.abs !== loc.abs || now !== target) throw new Error(`the path changed while it was written: ${p}`);
      await rename(tmp, target);
    } catch (err) {
      await unlink(tmp).catch(() => {});
      throw err;
    }
    return loc;
  }

  /**
   * Creates the file `name`, holding `data` (empty by default), in the existing folder `dir` (a wire path).
   * `name` is one path segment. Never creates folders; never follows or replaces anything at the name: `O_EXCL`
   * refuses an existing entry, a dangling symlink included (`ExistsError`). Null when `dir` is not a served folder now;
   * `ReadOnlyError` when it may not be written. The folder and its write access are asked again right before the create.
   *
   * The created file is bound to the checked folder through its open handle: its location (`/proc/self/fd`, Linux) and
   * the folder's identity (dev+ino, captured at the last check) must still match. A file that landed elsewhere — the
   * folder swapped for a link meanwhile — is left where it is, logged, and the answer is null. Nothing is ever removed.
   * Residual: a grant revoked between the last `writableAt` and the `open` itself is not seen; a swap made and undone
   * between the `open` and the identity check is not seen. Without `/proc` only the identity check runs.
   */
  async createFile(dir: string, name: string, data: string = ''): Promise<Resolved | null> {
    if (!name || name === '.' || name === '..' || /[/\\\0]/.test(name)) throw new Error(`not one file name: ${name}`);
    const first = await this.resolve(dir);
    if (!first) return null;
    if (!this.writableAt(first)) throw new ReadOnlyError(first.abs);
    // A ban, a revoked grant or a swapped folder may have come in meanwhile: asked again, then the create. A `dir`
    // that is not a folder fails the create itself (`ENOTDIR`).
    const loc = await this.resolve(dir);
    if (!loc || loc.abs !== first.abs) return null;
    const folder = await lstat(loc.abs).catch(() => null);
    if (!folder?.isDirectory()) return null;
    if (!this.writableAt(loc)) throw new ReadOnlyError(loc.abs);
    const abs = newFilePath(loc.abs, name);
    if (this.hiddenFiles.matches(abs)) return null;
    const fh = await open(abs, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o666).catch((err: NodeJS.ErrnoException) => {
      if (err.code === 'EEXIST') throw new ExistsError(abs);
      if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return null;
      throw err;
    });
    if (!fh) return null;
    try {
      const made = await fh.stat();
      const at = await readlink(`/proc/self/fd/${fh.fd}`).catch(() => null);
      const [nowFolder, nowFile] = await Promise.all([lstat(loc.abs).catch(() => null), lstat(abs).catch(() => null)]);
      const same = (a: { dev: number; ino: number } | null, b: { dev: number; ino: number }) => !!a && a.dev === b.dev && a.ino === b.ino;
      if ((at !== null && at !== abs) || !nowFolder?.isDirectory() || !same(nowFolder, folder) || !same(nowFile, made)) {
        console.error(`mdhouse  a new file landed outside its checked folder ${loc.abs} and was left there: ${at ?? abs}`);
        return null;
      }
      // the file is this call's own (O_EXCL, bound above): a write cut short removes it rather than leave it empty
      if (data) await fh.writeFile(data).catch(async (err: unknown) => {
        await fh.close();
        await unlink(abs).catch(() => {});
        throw err;
      });
    } finally {
      await fh.close().catch(() => {});
    }
    return { root: loc.root, rel: loc.rel ? `${loc.rel}/${name}` : name, abs };
  }

  /**
   * Makes the folder `name` in the existing folder `dir` (a wire path), or finds it made: `name` is one path segment.
   * A real folder already there is returned as it is; a file or a link at the name is `ExistsError`, left as it was.
   * Null when `dir` is not a served folder now, or the folder does not resolve inside the jail afterwards;
   * `ReadOnlyError` when it may not be written. Write access is asked again right before the `mkdir`.
   */
  async makeDir(dir: string, name: string): Promise<Resolved | null> {
    if (!name || name === '.' || name === '..' || /[/\\\0]/.test(name)) throw new Error(`not one folder name: ${name}`);
    const loc = await this.resolve(dir);
    if (!loc) return null;
    if (!(await lstat(loc.abs).catch(() => null))?.isDirectory()) return null;
    if (!this.writableAt(loc)) throw new ReadOnlyError(loc.abs);
    const abs = join(loc.abs, name);
    if (this.hiddenFiles.matches(abs)) return null;
    await mkdir(abs).catch(async (err: NodeJS.ErrnoException) => {
      if (err.code !== 'EEXIST') throw err;
      if (!(await lstat(abs).catch(() => null))?.isDirectory()) throw new ExistsError(abs);
    });
    const made = await this.resolve(loc.rel ? `${this.encode(loc.root, loc.rel)}/${name}` : `${loc.root.id}/${name}`);
    if (!made || made.abs !== abs) return null;
    return made;
  }
}
