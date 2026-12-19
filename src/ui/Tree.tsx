import { useViewer } from './viewer';
import type { Node, DirNode, FileNode } from './tree-model';
import type { Mark } from '../lib/prefs';
import { IconChevron, IconFolder, IconStar, IconMute } from './icons';
import { docName, fileSize, shortAgo } from './format';
import { Ago, RecentHeat } from './Ago';
import { follow } from './PageHead';
import { PopMenu } from './PopMenu';
import { gitStateClass, shownStatus } from './git-state';
import { GitStateBadge } from './GitStateBadge';
import { MD_EXT } from '../lib/filetypes';

interface Props {
  nodes: Node[];
  expanded: Set<string>;
  current: string | null;
  compact: boolean;
  onToggleDir: (path: string) => void;
  /** Open a folder's own page — the count badge on its row. */
  onOpenDirPage: (path: string) => void;
  onOpen: (path: string) => void;
  /** A document's URL, for the row's link. */
  fileUrl: (path: string) => string;
  onMark: (path: string, mark: Mark, on: boolean) => void;
}

const STATUS_LABEL: Record<string, string> = {
  modified: 'M',
  untracked: 'U',
  staged: 'S',
  deleted: 'D',
};

/** Files this small are stubs, or close to it, and are marked at the end of their row. */
export const sizeClass = (size: number) => (size < 101 ? 'tiny' : size < 500 ? 'small' : '');

/**
 * ∅ for a file under 101 bytes; the size itself, in violet, for one under 500; nothing for
 * anything bigger. The struck-through name already says "small" — an S tile beside it only
 * said it twice, where the number says how small. ∅ stays: it means "stub", which a number
 * does not.
 */
export function SizeMark({ size, end }: { size: number | undefined; end?: boolean }) {
  const small = size ? sizeClass(size) : '';
  if (!small) return null;
  if (small === 'small') {
    return (
      <span class={`size-num small${end ? ' end' : ''}`} title={`${size} bytes`}>
        {size}
      </span>
    );
  }
  return (
    <span class={`size-mark tiny${end ? ' end' : ''}`} title={`${size} B`} aria-label={`${size} bytes`}>
      ∅
    </span>
  );
}

/**
 * One level of nesting: the 12px chevron slot, the row's 5px gap, and the 1px of empty space
 * the folder icon leaves inside its box. A child's chevron lands under its parent's folder
 * icon, and a file's name — which has no chevron — starts on the drawn edge of that icon, so
 * the depth of a row can be read off the icon above it.
 */
const INDENT_STEP = 18;

function Row({ node, depth, ...p }: Props & { node: Node; depth: number }) {
  const viewer = useViewer();
  const indent = 8 + depth * INDENT_STEP;

  if (node.kind === 'dir') {
    const dir = node as DirNode;
    const open = p.expanded.has(dir.path);
    // An ancestor of the open document: bold, so the way down to it reads at a glance.
    const onPath = !!p.current?.startsWith(`${dir.path}/`);
    return (
      <>
        <button
          class={`row dir${onPath ? ' on-path' : ''}`}
          style={{ '--indent': `${indent}px` }}
          data-dir={dir.path}
          aria-current={p.current === `${dir.path}/` ? 'true' : undefined}
          onClick={() => p.onToggleDir(dir.path)}
          title={dir.path}
        >
          <span class="twist">
            <IconChevron size={12} open={open} />
          </span>
          <span class="ico">
            <IconFolder size={14} />
          </span>
          <span class="label">{dir.name}</span>
          {/* The name toggles the folder; the count opens its page, every file beneath it. A
              span, not a link: a row is a button, and a button cannot hold another control. */}
          <span
            class="badge count"
            role="link"
            tabIndex={0}
            title={`Open ${dir.path}/ — all ${dir.count} files`}
            onClick={(e) => {
              e.stopPropagation();
              p.onOpenDirPage(dir.path);
            }}
            // Reachable from the keyboard too; the key must not also toggle the row around it.
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              e.stopPropagation();
              p.onOpenDirPage(dir.path);
            }}
          >
            {dir.count}
          </span>
        </button>
        {open && dir.children.map((child) => <Row key={child.path} {...p} node={child} depth={depth + 1} />)}
      </>
    );
  }

  const file = node as FileNode;
  const marks = file.file.marks ?? [];
  const isFav = marks.includes('favorite');
  const isMuted = marks.includes('muted');
  const status = shownStatus(file.file.status);
  const size = file.file.size;
  // Nearly empty is a Markdown file's mark: a small other file is not a stub.
  const small = MD_EXT.test(file.path) ? sizeClass(size) : '';

  return (
    <a
      class={`row file${gitStateClass(file.file)}${isMuted ? ' muted' : ''}${isFav ? ' fav' : ''}${small ? ` ${small}` : ''}`}
      style={{ '--indent': `${indent}px` }}
      aria-current={p.current === file.path ? 'true' : undefined}
      href={p.fileUrl(file.path)}
      onClick={(e) => follow(e, () => p.onOpen(file.path))}
      title={`${file.path} · ${size < 1000 ? `${size} B` : fileSize(size)}`}
    >
      {/* No page icon: a Markdown row is the default and an other file's name keeps its extension, and no empty
          chevron slot either — the name starts under the `>` of the folders beside it, as far
          left as the row goes. A favourite's star stands in that spot when there is one. */}
      {isFav && (
        <span class="twist">
          <IconStar size={12} filled />
        </span>
      )}
      <span class="label">{docName(file.name)}</span>
      {small === 'tiny' && <SizeMark size={size} end />}

      <RecentHeat at={file.file.mtime} />

      <GitStateBadge item={file.file} />

      {status && (
        <span class={`badge ${status}`} title={status}>
          {STATUS_LABEL[status]}
        </span>
      )}

      {/* Compact has room for a size too, but not beside the ∅ mark, which already says it. */}
      {/* The open sidebar has room for when, as well as how big: the age, heat-coloured like
          every other age, just ahead of the size. */}
      {!p.compact && (
        <span class="badge age">
          <Ago at={file.file.mtime} flame={false} format={shortAgo} />
        </span>
      )}
      {(!p.compact || small !== 'tiny') && <span class={`badge size${small ? ` ${small}` : ''}`}>{fileSize(size)}</span>}

      {/* The marks are shared settings, which a Viewer does not change: no menu. */}
      {/* Marks are a Markdown file's: an ALL tree's other files have none. */}
      {!viewer && MD_EXT.test(file.path) && (
        <FileActions
          name={docName(file.name)}
          fav={isFav}
          muted={isMuted}
          onFav={() => p.onMark(file.path, 'favorite', !isFav)}
          onMute={() => p.onMark(file.path, 'muted', !isMuted)}
        />
      )}
    </a>
  );
}

/** ⋯ File actions: ★ Favorite and Mute, on every Markdown row — pointer, touch and keyboard. */
function FileActions({ name, fav, muted, onFav, onMute }: { name: string; fav: boolean; muted: boolean; onFav: () => void; onMute: () => void }) {
  return (
    <span class="file-actions">
      <PopMenu label={`File actions: ${name}`} title="File actions" btnClass="file-more" settle={`${fav}${muted}`}>
        <button type="button" role="menuitemcheckbox" aria-checked={fav} onClick={onFav}>
          <IconStar size={13} filled={fav} /> {fav ? 'Unfavorite' : 'Favorite'}
        </button>
        <button type="button" role="menuitemcheckbox" aria-checked={muted} onClick={onMute}>
          <IconMute size={13} /> {muted ? 'Unmute' : 'Mute'}
        </button>
      </PopMenu>
    </span>
  );
}

export function Tree(props: Props) {
  if (!props.nodes.length) return <p class="empty">No Markdown files here.</p>;
  return (
    <div class="tree">
      {props.nodes.map((node) => (
        <Row key={node.path} {...props} node={node} depth={0} />
      ))}
    </div>
  );
}
