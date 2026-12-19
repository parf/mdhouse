import { dirUrl as rootPageUrl } from '../lib/urls';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { flowPageUrl } from './flow-model';
import { useTeam } from './team';
import { IconClock, IconDiff, IconDoc, IconGit, IconGitMark, IconStar, IconUser } from './icons';

export type HomeView = 'favorites' | 'recent' | 'mine' | 'changes' | 'commits' | 'files';

export const VIEWS: Array<{ id: HomeView; label: string; param: string; Icon: (p: { size?: number }) => preact.JSX.Element; git?: true }> = [
  { id: 'favorites', label: 'Favs', param: 'favs', Icon: (p) => <IconStar {...p} filled /> },
  { id: 'recent', label: 'Recent', param: '', Icon: IconClock },
  { id: 'mine', label: 'Mine', param: 'mine', Icon: IconUser },
  { id: 'changes', label: 'Changes', param: 'changes', Icon: IconDiff, git: true },
  { id: 'commits', label: 'Commits', param: 'commits', Icon: IconGit, git: true },
  { id: 'files', label: 'Tracked', param: 'files', Icon: IconDoc, git: true },
];

/** `?git` is Recent, `?git=favs` / `mine` / `changes` / `commits` / `files` the others; `changes` may add `&file=<root-relative path>`. */
export const viewOf = (search: string): HomeView =>
  VIEWS.find((v) => v.param && v.param === new URLSearchParams(search).get('git'))?.id ?? 'recent';
export const viewQuery = (id: HomeView) => {
  const param = VIEWS.find((v) => v.id === id)?.param;
  return param ? `?git=${param}` : '?git';
};

/** A link's click: a plain left click runs `run` in the app; a middle or modified click is the browser's (a new tab). */
export function follow(e: MouseEvent, run: () => void) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  run();
}

/** True for a click inside a link — a clickable row leaves those to the link. */
export const inLink = (e: MouseEvent) => !!(e.target as Element | null)?.closest('a');

/** A real link, so a middle click opens a tab; a plain click stays in the app. */
function Link(props: { href: string; go: (url: string) => void; class?: string; title?: string; role?: 'tab'; selected?: boolean; children: preact.ComponentChildren }) {
  return (
    <a
      class={props.class}
      href={props.href}
      title={props.title}
      role={props.role}
      aria-selected={props.role ? props.selected : undefined}
      onClick={(e) => follow(e, () => props.go(props.href))}
    >
      {props.children}
    </a>
  );
}

/**
 * The git view's tabs, then Flows, for the folder at `dirUrl`. `view` marks the open tab; null marks none.
 * A folder page shows them all, after a GIT group mark. A document's title row (`docRow`) shows
 * Changes n and Flows, the rest behind ⋯.
 */
export function HeadTabs({ dirUrl, view, repo, go, flowHref, flowOn, docRow, changes }: { dirUrl: string; view: HomeView | null; repo: boolean; go: (url: string) => void; flowHref?: string; flowOn?: boolean; docRow?: boolean; changes?: number }) {
  // Active Team access: every tab here is a Git view or Flows, which it refuses — none offered.
  if (useTeam()) return null;
  // Favorites has no tab: `?git=favs` still opens, the sidebar's Favorites tab is where favorites live.
  const views = VIEWS.filter((v) => v.id !== 'favorites' && (!v.git || repo));
  const tab = ({ id, label, Icon }: (typeof VIEWS)[number]) => (
    <Link key={id} role="tab" selected={view === id} href={dirUrl + viewQuery(id)} go={go}>
      <Icon size={12} />
      <span>{label}</span>
      {id === 'changes' && !!changes && <span class="n">{changes}</span>}
    </Link>
  );
  // Always offered: the page says when this project or this reader cannot run one.
  const flows = flowHref && (
    <Link class="flow-tab" role="tab" selected={!!flowOn} href={flowHref} go={go} title="Flows: run an AI step on this page, its folder or the project">
      <span>Flows</span>
    </Link>
  );
  if (!docRow)
    return (
      <div class="tabs head-tabs" role="tablist">
        {repo && (
          <span class="git-mark" aria-hidden="true">
            <IconGitMark size={13} />
            GIT
          </span>
        )}
        {views.map(tab)}
        {flows}
      </div>
    );
  const changesTab = views.find((v) => v.id === 'changes');
  return (
    <div class="tabs head-tabs doc-head-tabs" role="tablist">
      {changesTab && tab(changesTab)}
      {flows}
      <MoreTabs names={views.filter((v) => v.id !== 'changes').map((v) => v.label)}>{views.filter((v) => v.id !== 'changes').map(tab)}</MoreTabs>
    </div>
  );
}

/** ⋯ and the project's other tabs under it: opens on a click or Enter, closes on Esc, a pick or a click outside. */
function MoreTabs({ names, children }: { names: string[]; children: preact.ComponentChildren }) {
  const box = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      if (box.current?.contains(document.activeElement)) button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return (
    <span
      ref={box}
      class="head-more"
      onFocusOut={(e) => {
        if (!box.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button ref={button} type="button" class="head-more-btn" aria-haspopup="true" aria-expanded={open} title={names.join(', ')} aria-label={`More: ${names.join(', ')}`} onClick={() => setOpen((v) => !v)}>
        ⋯
      </button>
      {open && (
        <span class="head-more-menu" onClick={(e) => e.defaultPrevented && setOpen(false)}>
          {children}
        </span>
      )}
    </span>
  );
}

interface Props {
  /** The folder's root name, and its path in the root ('' for the root itself). */
  rootName: string;
  dir: string;
  /** The folder's page url, `/<rootId>/…/`; its git view is the same plus `?git`. */
  dirUrl: string;
  /** A parent folder's url, for the breadcrumbs — the same kind of page as this one. */
  crumbUrl: (dir: string) => string;
  /** The git view's current tab; null on the folder page. */
  view: HomeView | null;
  /** The folder is inside a repo: GIT, Commits and Files show. */
  repo: boolean;
  go: (url: string) => void;
  onAbout?: () => void;
  gear?: preact.ComponentChildren;
  /** The view chips on the title (`ViewChips`). */
  chips?: preact.ComponentChildren;
  /** The project's id: with it, the tabs end with Flows. */
  rootId?: string;
}

/**
 * The header of a folder's page and of its git view — one layout for both, so switching
 * between them moves nothing. The name leads to the other view; the tabs on the right are
 * the git view's own tabs under a GIT mark, then Flows.
 */
export function PageHead({ rootName, dir, dirUrl, crumbUrl, view, repo, go, onAbout, gear, chips, rootId }: Props) {
  const segments = dir ? dir.split('/') : [];
  const name = segments.at(-1) ?? rootName;
  const onGit = view !== null;
  return (
    <>
      {dir && (
        <nav class="crumbs head-crumbs">
          <Link class="crumb" href={crumbUrl('')} go={go}>
            {rootName}
          </Link>
          {segments.slice(0, -1).map((seg, i) => (
            <span key={i}>
              <span class="sep">/</span>
              <Link class="crumb" href={crumbUrl(segments.slice(0, i + 1).join('/'))} go={go}>
                {seg}
              </Link>
            </span>
          ))}
        </nav>
      )}
      <header class="home-head">
        <h1>
          <button class="mark" onClick={onAbout} title="About mdhouse" aria-label="About mdhouse" />
          {onGit || !repo ? (
            <Link class="head-name" href={dirUrl} go={go} title="Every file in this folder, as a list">
              {name}/
            </Link>
          ) : (
            <Link class="head-name" href={`${dirUrl}?git`} go={go} title="What changed here, by commit">
              {name}/
            </Link>
          )}
          {chips}
        </h1>
        <div class="head-right">
        <HeadTabs dirUrl={dirUrl} view={view} repo={repo} go={go} flowHref={rootId ? flowPageUrl(rootPageUrl(rootId, ''), dir ? `${dir}/` : '') : undefined} />
        {gear}
        </div>
      </header>
    </>
  );
}
