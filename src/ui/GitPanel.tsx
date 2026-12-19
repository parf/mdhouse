import { useEffect, useState } from 'preact/hooks';
import { api, GitRefusal, type GitCommit, type GitInfo, type RemoteState } from './api';
import { Ago } from './Ago';
import { Dir } from './Home';
import { sizeClass, SizeMark } from './Tree';
import { docName, fileSize } from './format';
import { IconChevron } from './icons';
import { follow, inLink } from './PageHead';

const LS_UNPUSHED = 'mdhouse.unpushedOpen';

/** A repo path's root-relative path — null outside the root. */
function targetOf(info: GitInfo, path: string): string | null {
  const prefix = info.rootRel ? `${info.rootRel}/` : '';
  return path.startsWith(prefix) ? path.slice(prefix.length) : null;
}

/** A repo file: its page when it is under the root, else plain text. */
function FileLink({ info, path, onOpen, fileUrl, label }: { info: GitInfo; path: string; onOpen: (rel: string) => void; fileUrl: (rel: string) => string; label?: string }) {
  const rel = targetOf(info, path);
  const text = label ?? path;
  if (rel === null) return <span class="git-file plain">{text}</span>;
  return (
    <a class="git-file" href={fileUrl(rel)} onClick={(e) => follow(e, () => onOpen(rel))}>
      {text}
    </a>
  );
}

const REMOTE_TEXT: Record<RemoteState['state'], (r: RemoteState) => string> = {
  same: () => 'up to date with origin',
  ahead: (r) => `ahead of origin by ${r.ahead} — not pushed`,
  behind: (r) => `origin is ${r.behind} commit${r.behind === 1 ? '' : 's'} ahead — pull`,
  new: () => 'origin has new commits — pull',
  diverged: (r) => `diverged: ${r.ahead} here, ${r.behind} on origin`,
  none: (r) => r.message ?? 'no origin',
};

/**
 * The repo on its host, and whether origin moved — ls-remote, no fetch. Asked by itself once the
 * page is up (the server keeps the answer 30 seconds); the button asks afresh.
 */
export function RemoteBar({ p, info, onState }: { p: string; info: GitInfo; onState?: (r: RemoteState | null) => void }) {
  const [remote, setRemote] = useState<RemoteState | 'checking' | null>(null);
  useEffect(() => onState?.(remote === 'checking' ? null : remote), [remote]);
  const head = info.head?.commit?.hash;
  // Asked again when the branch moved against origin — a pull or push here (or in a terminal)
  // makes the last answer wrong.
  const moved = `${info.sync?.last?.at}:${info.sync?.ahead}:${info.sync?.behind}`;
  useEffect(() => {
    let live = true;
    setRemote('checking');
    void api
      .gitRemote(p)
      .then((r) => live && setRemote(r))
      .catch((e) => live && setRemote({ state: 'none', message: (e as Error).message }));
    return () => {
      live = false;
    };
  }, [p, head, moved]);
  return (
    <div class="git-remote">
      <button
        class="git-btn"
        disabled={remote === 'checking'}
        onClick={async () => {
          setRemote('checking');
          setRemote(await api.gitRemote(p, true).catch((e) => ({ state: 'none' as const, message: (e as Error).message })));
        }}
        title="Ask origin again — read-only, nothing is fetched"
      >
        ↻ Check origin
      </button>
      {remote && remote !== 'checking' && <span class={`git-remote-state ${remote.state}`}>{REMOTE_TEXT[remote.state](remote)}</span>}
      {remote === 'checking' && <span class="git-remote-state">asking origin…</span>}
    </div>
  );
}

/**
 * Commit, pull and push, in a writable folder. Commit is a link to the Changes tab, where every changed
 * tracked file starts ticked and each is seen before it goes. Pull and push with uncommitted files ask
 * first, and only go when those are all Markdown. With no origin both are off and say why.
 */
export function GitActions({ p, info, onDone, remote, changesUrl, go }: {
  p: string;
  info: GitInfo;
  onDone: () => void;
  remote?: RemoteState | null;
  /** The project's Changes tab, and the app's navigation for it. */
  changesUrl: string;
  go: (url: string) => void;
}) {
  const busyGit = info.sync?.busy ?? null;
  // What origin said: nothing new there — Pull is off; something new — Pull stands out.
  // No remote named origin — both off, with the fix; origin not answering leaves them on.
  const noOrigin = remote?.noOrigin ? 'No remote named origin — add one in a terminal: git remote add origin <url>' : null;
  // Nothing to push: the branch is on origin and holds no commit origin lacks.
  // Local, so right the moment a push lands — `origin/<branch>` moves with it.
  const ahead = info.sync?.ahead ?? 0;
  const nothingToPush = !!info.sync?.upstream && ahead === 0;
  const toPull = remote ? (remote.state === 'same' || remote.state === 'ahead' ? 'none' : remote.state === 'none' ? null : 'some') : null;
  const files = info.dirty.filter((f) => f.code !== '??');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<{ text: string; ok?: boolean } | null>(null);
  const [confirm, setConfirm] = useState<{ action: 'pull' | 'push'; files: GitInfo['dirty'] } | null>(null);

  const sync = async (action: 'pull' | 'push', confirmed: boolean) => {
    setBusy(action);
    setNote(null);
    setConfirm(null);
    try {
      const r = await api.gitSync(p, action, confirmed);
      setNote({ text: r.output || `${action} done`, ok: true });
      onDone();
    } catch (e) {
      if (e instanceof GitRefusal && e.confirm) setConfirm({ action, files: e.files });
      else setNote({ text: (e as Error).message });
    } finally {
      setBusy('');
    }
  };

  return (
    <div class="git-actions">
      <div class="git-buttons">
        {files.length > 0 && (
          <a class="git-btn" href={changesUrl} onClick={(e) => follow(e, () => go(changesUrl))} title="The Changes tab: each file, its diff and a tick, then Commit">
            Commit {files.length} file{files.length === 1 ? '' : 's'}…
          </a>
        )}
        <button
          class={`git-btn${toPull === 'some' ? ' bright' : ''}`}
          disabled={!!busy || !!busyGit || toPull === 'none' || !!noOrigin}
          onClick={() => void sync('pull', false)}
          title={noOrigin ?? (toPull === 'none' ? 'Nothing to pull — origin has nothing new' : toPull === 'some' ? 'origin has new commits — git pull --ff-only' : 'git pull --ff-only')}
        >
          {busy === 'pull' ? 'Pulling…' : 'Pull'}
        </button>
        <button
          class="git-btn"
          disabled={!!busy || !!busyGit || nothingToPush || !!noOrigin}
          onClick={() => void sync('push', false)}
          title={noOrigin ?? (nothingToPush ? 'Nothing to push — origin has every commit' : 'git push')}
        >
          {busy === 'push' ? 'Pushing…' : nothingToPush ? 'Nothing to push' : ahead > 0 ? `Push ${ahead}` : 'Push'}
        </button>
        {busyGit && <span class="git-busy">{busyGit} — finish it in a terminal first</span>}
        {noOrigin && !busyGit && <span class="git-busy">{noOrigin}</span>}
      </div>

      {confirm && (
        <div class="git-confirm">
          <b>You have uncommitted files</b>
          <ul>
            {confirm.files.map((f) => (
              <li key={f.path}>
                <code>{f.code.trim() || 'M'}</code> {f.path}
              </li>
            ))}
          </ul>
          <button class="git-btn" onClick={() => void sync(confirm.action, true)}>
            {confirm.action === 'pull' ? 'Pull' : 'Push'} anyway
          </button>
          <button class="git-btn quiet" onClick={() => setConfirm(null)}>
            Cancel
          </button>
        </div>
      )}

      {note && <pre class={note.ok ? 'git-note ok' : 'git-note'}>{note.text}</pre>}
    </div>
  );
}

/** Every commit that touched the folder, any file type; a click shows its files. */
export function CommitsView({ p, info, onOpen, fileUrl, revision }: { p: string; info: GitInfo; onOpen: (rel: string) => void; fileUrl: (rel: string) => string; revision: number }) {
  const [commits, setCommits] = useState<GitCommit[] | null>(null);
  const [more, setMore] = useState(true);
  const [open, setOpen] = useState<Set<string>>(new Set());
  // Commits origin does not have yet, tagged unpushed.
  const notOnOrigin = new Set(info.sync?.unpushed.map((c) => c.hash));

  useEffect(() => {
    let live = true;
    void api.gitCommits(p).then((r) => {
      if (!live) return;
      setCommits(r.commits);
      setMore(r.commits.length === 50);
    });
    return () => {
      live = false;
    };
  }, [p, revision]);

  if (!commits) return <div class="spinner" />;
  if (!commits.length) return <p class="empty">No commits here yet.</p>;
  const prefix = info.dir ? `${info.dir}/` : '';
  return (
    <div class="git-commits">
      {commits.map((c) => {
        const shown = open.has(c.hash);
        return (
          <div class="git-commit-row" key={c.hash}>
            <button
              class="git-commit-line"
              aria-expanded={shown}
              onClick={() =>
                setOpen((s) => {
                  const n = new Set(s);
                  n.has(c.hash) ? n.delete(c.hash) : n.add(c.hash);
                  return n;
                })
              }
            >
              {notOnOrigin.has(c.hash) && <span class="sync-chip warn unpushed-tag">unpushed</span>}
              <span class="subject">{c.subject}</span>
              <span class="count">{c.files.length}</span>
              <span class="when">
                <Ago at={c.date} />
              </span>
              <span class="who">{c.author}</span>
            </button>
            <span class="sha">{c.hash.slice(0, 8)}</span>
            {shown && (
              <ul class="git-commit-files">
                {c.files.map((f) => (
                  <li key={f.path}>
                    <code class={`st st-${f.status}`}>{f.status}</code>{' '}
                    {f.status === 'D' ? (
                      <span class="git-file plain">{f.path.slice(prefix.length) || f.path}</span>
                    ) : (
                      <FileLink info={info} path={f.path} onOpen={onOpen} fileUrl={fileUrl} label={f.path.startsWith(prefix) ? f.path.slice(prefix.length) : f.path} />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      {more && (
        <button
          class="git-btn more"
          onClick={async () => {
            const r = await api.gitCommits(p, commits.length);
            setCommits([...commits, ...r.commits]);
            setMore(r.commits.length === 50);
          }}
        >
          More
        </button>
      )}
    </div>
  );
}

/** Every file git tracks under the folder, each opening its page. */
export function FilesView({ p, info, onOpen, fileUrl, revision }: { p: string; info: GitInfo; onOpen: (rel: string) => void; fileUrl: (rel: string) => string; revision: number }) {
  const [files, setFiles] = useState<string[] | null>(null);
  const [capped, setCapped] = useState(false);
  useEffect(() => {
    let live = true;
    void api.gitFiles(p).then((r) => {
      if (!live) return;
      setFiles(r.files);
      setCapped(r.capped);
    });
    return () => {
      live = false;
    };
  }, [p, revision]);
  if (!files) return <div class="spinner" />;
  if (!files.length) return <p class="empty">git tracks no files here.</p>;
  const prefix = info.dir ? `${info.dir}/` : '';
  let lastDir = '\0';
  return (
    <>
      <ul class="git-files">
        {files.map((path) => {
          const rel = path.slice(prefix.length);
          const cut = rel.lastIndexOf('/');
          const dir = cut < 0 ? '' : rel.slice(0, cut);
          const head = dir !== lastDir;
          lastDir = dir;
          return (
            <li key={path} class={head ? 'first' : ''}>
              <span class="git-dir">{head ? (dir ? `${dir}/` : '') : ''}</span>
              <FileLink info={info} path={path} onOpen={onOpen} fileUrl={fileUrl} label={rel.slice(cut + 1)} />
            </li>
          );
        })}
      </ul>
      {capped && <p class="empty">The first {files.length} only.</p>}
    </>
  );
}

const CHANGE: Record<string, string> = { M: 'modified', A: 'added', D: 'deleted', R: 'renamed', C: 'copied', T: 'type changed', U: 'conflict' };
/** `git status` letters as a word: `??` new, ` M` modified, `A ` added (staged)… */
function changeOf(code: string): string {
  if (code === '??') return 'new';
  if (code.includes('U') || code === 'AA' || code === 'DD') return 'conflict';
  const letter = code.trim()[0] ?? 'M';
  return CHANGE[letter] ?? letter;
}

/**
 * What this checkout has that origin does not, in two lists: the commits not pushed, and the
 * files changed or added and not committed — every file type.
 */
export function SyncLists({ info, onOpen, fileUrl, commits }: { info: GitInfo; onOpen: (rel: string) => void; fileUrl: (rel: string) => string; commits?: boolean }) {
  const isMine = (email: string, author: string) => !!info.me && (info.me.email ? email === info.me.email : author === info.me.name);
  const unpushed = info.sync?.unpushed ?? [];
  const prefix = info.rootRel ? `${info.rootRel}/` : '';
  // A long run of unpushed work would push everything else off the page: the newest few, then
  // the rest on request.
  const [allUnpushed, setAllUnpushed] = useState(false);
  const shown = allUnpushed ? unpushed : unpushed.slice(0, 5);
  // Folded or not, kept for the next visit: the count in the heading says enough once you know.
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(LS_UNPUSHED) !== '0';
    } catch {
      return true;
    }
  });
  const toggle = () => {
    setOpen(!open);
    try {
      localStorage.setItem(LS_UNPUSHED, open ? '0' : '1');
    } catch {
      /* a per-viewer convenience; fine without it */
    }
  };
  return (
    <>
      {/* The Commits tab marks them in its own list instead. */}
      {unpushed.length > 0 && !commits && (
        <section class="git-list git-unpushed">
          <h2>
            <button class="fold" aria-expanded={open} onClick={toggle} title={open ? 'Hide' : 'Show'}>
              <IconChevron open={open} size={12} />
              Unpushed commits <span class="n">{unpushed.length}{unpushed.length === 100 ? '+' : ''}</span>
            </button>
          </h2>
          {open && <>
          <ul>
            {shown.map((c) => (
              <li key={c.hash}>
                <span class="subject">{c.subject}</span>
                <span class="when">
                  <Ago at={c.date} />
                </span>
                {/* Unpushed work is nearly always your own: a name only when it is someone else's. */}
                {!isMine(c.email, c.author) && <span class="who">{c.author}</span>}
                <span class="sha">{c.hash.slice(0, 8)}</span>
              </li>
            ))}
          </ul>
          {shown.length < unpushed.length && (
            <button class="git-btn more" onClick={() => setAllUnpushed(true)}>
              All {unpushed.length}
            </button>
          )}
          </>}
        </section>
      )}
      {info.dirty.length > 0 && <ChangedFiles info={info} onOpen={onOpen} fileUrl={fileUrl} />}
    </>
  );
}

/**
 * The changed and added files, laid out as a folder page lays out its files: folder (named once
 * for a run), file, age, size — newest first. A file under the root opens its page.
 */
function ChangedFiles({ info, onOpen, fileUrl }: { info: GitInfo; onOpen: (rel: string) => void; fileUrl: (rel: string) => string }) {
  const prefix = info.rootRel ? `${info.rootRel}/` : '';
  const files = [...info.dirty]
    .map((f) => {
      const cut = f.path.lastIndexOf('/');
      return { ...f, dir: cut < 0 ? '' : f.path.slice(0, cut), name: f.path.slice(cut + 1) };
    })
    .sort((a, b) => a.dir.localeCompare(b.dir) || (b.mtime ?? 0) - (a.mtime ?? 0));
  return (
    <section class="git-list git-changed">
      <h2>
        Changed / added files <span class="n">{files.length}</span>
      </h2>
      <table class="home-table dir-table">
        <tbody>
          {files.map((f, i) => {
            let span = 0;
            if (i === 0 || files[i - 1]!.dir !== f.dir) {
              span = 1;
              while (i + span < files.length && files[i + span]!.dir === f.dir) span++;
            }
            const opens = f.path.startsWith(prefix) && f.size !== undefined;
            const small = f.size !== undefined ? sizeClass(f.size) : '';
            const change = changeOf(f.code);
            return (
              <tr
                key={f.path}
                class={`file${opens ? '' : ' other'}${small ? ` ${small}` : ''}`}
                onClick={opens ? (e) => !inLink(e) && onOpen(f.path.slice(prefix.length)) : undefined}
                title={f.path}
              >
                {span > 0 && (
                  <td class="dir" rowSpan={span}>
                    <Dir dir={f.dir} />
                  </td>
                )}
                <td class="name">
                  {opens ? (
                    <a class="link" href={fileUrl(f.path.slice(prefix.length))} onClick={(e) => follow(e, () => onOpen(f.path.slice(prefix.length)))}>
                      {f.md ? docName(f.name) : f.name}
                    </a>
                  ) : (
                    <span class="plain">{f.md ? docName(f.name) : f.name}</span>
                  )}
                  {/* The same tags the front page's Uncommitted rows carry. */}
                  <span class={`tag ch-${change.replace(' ', '-')}`}>{change}</span>
                  {small === 'tiny' && <SizeMark size={f.size} />}
                </td>
                <td class="when">{f.mtime !== undefined && <Ago at={f.mtime} />}</td>
                <td class={`size${small === 'small' ? ' small' : ''}`}>{f.size !== undefined ? fileSize(f.size) : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
