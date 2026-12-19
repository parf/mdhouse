import { render as mount } from 'preact';
import { fetchesHistory, gitStateOf, heldConfirmed, heldFor, holdAnswer, showsHistory, type Held, type HistoryAsk } from './git-state';
import { GitStateBadge } from './GitStateBadge';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { safeHtml } from './safe-html';
import { renderMermaid } from './mermaid-render';
import { loadWide, saveWide } from './wide';
import { api, type DocPayload, type DocAuthors, type HistoryPayload } from './api';
import type { Mark } from '../lib/prefs';
import { IconStar, IconMute, IconLink, IconClock, IconGit, IconWide, IconDiff, IconDiffDoc, IconEdit, IconCode, IconEye, IconEyeOff, IconBus } from './icons';
import { AgentBusPanel, type AbState } from './AgentBusPanel';
import { useViewer } from './viewer';
import { canOpenEditor, editPageUrl } from './edit-page';
import { fileSize, timeAgo } from './format';
import { Ago } from './Ago';
import { Diff, DiffHead } from './Diff';
import { markChanges } from './mark-changes';
import { QaEditor, type QaKind } from './QaEditor';
import { actOf, formFor, itemsOf, markFolded, nextIndex, openItems, openSuggestion, openTarget, tasksOf, wireQa, type Act, type QaTarget } from './qa-page';
import type { QaAction, QaChange } from '../lib/qa';
import { AddEditor } from './AddEditor';
import type { FileDiff } from '../lib/git';
import { QA_UNFILTER, QaStrip } from './QaStrip';
import { DialogBar } from './DialogBar';
import { usePhone } from './phone';
import { ASK_EVENT, ASK_STATE } from './nav';
import { FlowBar } from './FlowBar';
import { follow, HeadTabs } from './PageHead';
import { PopMenu } from './PopMenu';
import { useTeam } from './team';
import { flowPageUrl } from './flow-model';
import { editTarget, isPageHref } from '../lib/urls';
import { loadDraft } from './edit-source';
import { NewFile } from './NewFile';
import { ImageZoom, scaledDown } from './ImageZoom';
import { canCreateFile, newFileDir } from './create-file';

/** The two diff views; either can be the one a toggle turns on. */
type DiffView = 'patch' | 'marked';
/** What the page is showing: the document, the patch, or the document with the change on it. */
type DocView = 'doc' | DiffView;

/** The tooltip for a diff button, which depends on what there is to compare. */
/** Drafts of documents left with a form open, by document url: back on it, the form opens again with the text. */
const keptDrafts = new Map<string, { qa?: { editing: object; text: string }; add?: { editing: object; text: string } }>();

const whatDiff = (dirty: boolean, how: string) =>
  `${dirty ? 'Show your uncommitted changes' : 'Compare with the previous revision'} — ${how}`;

interface Props {
  doc: DocPayload | null;
  /** Changes when the file's Git metadata does (a commit that leaves the file clean); history and authors are asked again. */
  metadataRevision?: string | null;
  loading: boolean;
  error: string | null;
  /** Line to scroll to and flash, from a search hit. */
  jumpLine: number | null;
  /** `line`: a body line to scroll to and flash. */
  onNavigate: (url: string, line?: number) => void;
  onMark: (path: string, mark: Mark, on: boolean) => void;
  /** A breadcrumb folder: open its page, and reveal it in the sidebar tree. */
  onOpenDir: (dir: string) => void;
  /** A breadcrumb folder's page url. */
  dirUrl: (dir: string) => string;
  /** The settings button, placed on the title's line. */
  gear?: preact.ComponentChildren;
  /** The root, first in the breadcrumb, linking to its folder page. */
  rootName?: string;
  rootDirUrl?: string;
  /** How many files the root's repo has changed — the head's Changes n; undefined when not known. */
  changes?: number;
  /** The root's git view; the button shows only when the root is inside a repo. */
  onOpenRootDir?: () => void;
  /** `edit:/full/path` for this document, or null when the edit link is turned off. */
  editHref?: string | null;
  /** Fetch this document again — after a checkbox write, so the page matches the file. */
  onReload?: () => void;
  /** The file failed to open but is still favorited / muted: the marks the error page offers to take off. */
  deadMarks?: Mark[];
  onUnmark?: (mark: Mark) => void;
  /** The Agent Bus panel opened: the left sidebar makes room. */
  onAgentPanel?: () => void;
  /** The ▾ Views menu on the title — the document's views and its folder's. */
  chips?: preact.ComponentChildren;
  /** May the document be written now: its project's current access (`liveWritable`), not the copy it was loaded with. */
  writable: boolean;
}

/** What an empty form's 💬 needs before it is on — its tooltip says so. */
const NEEDS: Partial<Record<QaKind, string>> = {
  question: 'write your answer',
  finding: 'write what was done, or Dismiss',
  option: 'write a comment',
  comment: 'write a comment',
  task: 'write your reply',
};

export function Doc({
  doc,
  metadataRevision = null,
  loading,
  error,
  jumpLine,
  onNavigate,
  onMark,
  onOpenDir,
  dirUrl,
  gear,
  rootName,
  rootDirUrl,
  changes,
  onOpenRootDir,
  editHref,
  onReload,
  deadMarks = [],
  onUnmark,
  onAgentPanel,
  chips,
  writable,
}: Props) {
  const body = useRef<HTMLDivElement>(null);
  /** The token of the render on the page: html and token come in one payload, and change together. */
  const actToken = doc?.actToken ?? '';
  const safeBody = useMemo(() => (doc ? safeHtml(doc.html) : ''), [doc?.html]);
  /** The file line the page landed on (`#L<n>`) — the ✎ link opens the file there. */
  const [atLine, setAtLine] = useState<number | null>(null);
  const [zoom, setZoom] = useState<HTMLImageElement | null>(null);
  /** An HTML file: its source instead of the page it renders. */
  const [source, setSource] = useState(false);
  useEffect(() => setSource(false), [doc?.url]);
  /** The whole source is edited on the editor page (`?edit`); a draft kept for this document is offered there. */
  const kept = doc?.kind === 'md' ? loadDraft(`${doc.root}/${doc.rel}`) : null;
  const canEdit = canOpenEditor(doc, { writable, viewer: useViewer(), draft: !!kept });
  const editPage = doc ? editPageUrl(doc.url) : '';
  const phone = usePhone();
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => setMoreOpen(false), [doc?.url, phone]);
  const [tocOpen, setTocOpen] = useState(true);
  /** Deepest heading level the contents list shows. H1–H2 by default; the H3 chip widens it. */
  const [tocDepth, setTocDepth] = useState(2);
  /**
   * Full-bleed reading. The measure is capped at 900px because prose is easier to read that
   * way, but a document that is mostly wide tables or long code lines wants the window. Kept
   * across navigation and reloads, one setting for all documents — it is a way of reading, not
   * a property of one file.
   */
  const [fullWidth, setFullWidth] = useState(loadWide);
  useEffect(() => saveWide(fullWidth), [fullWidth]);

  /**
   * Git history, fetched on its own once the document is up.
   *
   * It carries the authorship line in the header as well as the panel beside the text.
   * Finding the commit that created a file costs a `--follow --diff-filter=A --reverse` log,
   * which git cannot answer without walking the whole history — most of a second on a large
   * repository. That used to be inside `/api/doc`, so every document waited on it before a
   * word was rendered. Now the page paints first and the two names arrive a moment later.
   */
  // The answer is held with its file, so the previous file's commits never show for this one.
  const [held, setHeld] = useState<Held<HistoryPayload> | null>(null);
  const docRootId = doc?.root;
  const [rootInRepo, setRootInRepo] = useState(false);
  useEffect(() => {
    let live = true;
    setRootInRepo(false);
    if (docRootId)
      api
        .git(`${docRootId}/`)
        .then(() => live && setRootInRepo(true))
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [docRootId]);
  const [logFailed, setLogFailed] = useState(false);
  const docPath = doc ? `${doc.root}/${doc.rel}` : null;

  const log = heldFor(held, docPath);
  const docGitState = gitStateOf(doc);
  const currentAsk: HistoryAsk | null = docPath ? { path: docPath, revision: metadataRevision, state: docGitState } : null;
  const askNow = useRef<HistoryAsk | null>(null);
  askNow.current = currentAsk;
  // An untracked file's history counts only when asked for this very revision and state; a tracked one keeps
  // the previous answer on screen while the fresh one is on its way.
  const historyShown = showsHistory(docGitState, docGitState === 'untracked' ? heldConfirmed(held, currentAsk) : log);

  useEffect(() => {
    setLogFailed(false);
  }, [docPath]);
  // Asked again when the file's git status or state changes — a commit adds to its history — without
  // clearing the panel first. A Gitignored file is not asked at all; a change of file or state
  // drops the answer still in flight.
  useEffect(() => {
    if (!docPath || !fetchesHistory(docGitState)) return;
    const ask: HistoryAsk = { path: docPath, revision: metadataRevision, state: docGitState };
    let live = true;
    api
      .history(docPath)
      .then((h) => live && askNow.current && setHeld((prev) => holdAnswer(prev, ask, askNow.current!, h)))
      .catch(() => live && setLogFailed(true));
    return () => {
      live = false;
    };
  }, [docPath, doc?.status, docGitState, metadataRevision]);

  /**
   * Diff mode: the same document shown as what changed rather than as text.
   *
   * Every file opens as a document; a diff shows only when asked — the buttons, the history
   * rows, or the "uncommitted file" mark under the title, which says there is work outstanding.
   */
  const [view, setView] = useState<DocView>('doc');
  /** Which of the two diff views to open on: whichever was last asked for. */
  const [diffView, setDiffView] = useState<DiffView>('patch');
  const [diffRev, setDiffRev] = useState<string | null>(null);
  const [diff, setDiff] = useState<FileDiff | null>(null);
  const dirty = doc?.status === 'modified' || doc?.status === 'staged' || doc?.status === 'untracked';
  const diffOn = view !== 'doc';
  // The header's compare-with-previous-revision buttons need a history to compare with or work to show;
  // while a diff is on screen they stay, as the way back to the document.
  const diffButtons = dirty || historyShown || diffOn;

  // A new document opens as the document — not again when its status changes while it is open.
  const viewDecidedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!doc || viewDecidedFor.current === doc.url) return;
    viewDecidedFor.current = doc.url;
    setDiffRev(null);
    setView('doc');
  }, [doc?.url]);

  useEffect(() => {
    setDiff(null);
    if (!docPath || !diffOn) return;

    let live = true;
    api
      .diff(docPath, diffRev ?? undefined)
      .then((d) => live && setDiff(d))
      .catch(() => live && setDiff({ kind: 'none', added: 0, removed: 0, hunks: [], truncated: false }));
    return () => {
      live = false;
    };
  }, [docPath, diffOn, diffRev, doc?.status]);

  /** The file's uncommitted changes, counted for the History panel's top row. */
  const [local, setLocal] = useState<{ added: number; removed: number } | null>(null);
  useEffect(() => {
    setLocal(null);
    if (!docPath || !dirty) return;
    let live = true;
    api
      .diff(docPath)
      .then((d) => live && setLocal({ added: d.added, removed: d.removed }))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [docPath, dirty, doc?.mtime]);

  /**
   * The marked-up document: the change marks laid over the rendered text, and taken off again
   * when the view or the diff changes. Only possible when the diff describes the file on disk
   * — an older revision is a text this page is not showing.
   */
  const overlaid = view === 'marked' && diff?.current === true && diff.hunks.length > 0;

  /** Turn a diff view on, switch to it, or — clicking the one already on — go back to the text. */
  const pick = (next: DiffView) => {
    setDiffView(next);
    if (view === next) {
      setView('doc');
      setDiffRev(null);
    } else {
      setView(next);
    }
  };

  useEffect(() => {
    if (!overlaid || !diff || !body.current) return;
    return markChanges(body.current, diff, doc?.lineOffset ?? 0);
  }, [overlaid, diff, doc?.url, doc?.html]);

  // In-app navigation: a link to a page in a root does not reload the page.
  // An image shown smaller than its own size, outside a link, opens at its size.
  useEffect(() => {
    const el = body.current;
    if (!el) return;

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
      if (!link) {
        const img = e.target instanceof HTMLImageElement ? e.target : null;
        if (img && scaledDown(img)) setZoom(img);
        return;
      }

      const href = link.getAttribute('href') ?? '';
      if (isPageHref(href)) {
        e.preventDefault();
        // `#L557` here: a line of this file — the body's line once front matter is counted out.
        // In another file, its page reads the hash with its own front matter.
        const at = /#L(\d+)$/.exec(href);
        const here = href.split('#')[0] === doc?.url;
        onNavigate(href, at && here ? Number(at[1]) - (doc?.lineOffset ?? 0) : undefined);
      } else if (href.startsWith('#')) {
        e.preventDefault();
        const target = el.querySelector(`[id="${CSS.escape(href.slice(1))}"]`);
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.replaceState(null, '', href);
        // A heading's `#` also copies its link, and says "Copied".
        if (link.classList.contains('header-anchor') && doc) {
          void navigator.clipboard?.writeText(`${location.origin}${doc.url.split('#')[0]}${href}`).catch(() => {});
          link.dataset.copied = '';
          link.title = 'Copied';
          setTimeout(() => {
            delete link.dataset.copied;
            link.title = 'Copy link';
          }, 1500);
        }
      }
    };

    // The zoom-in cursor marks only an image that opens larger.
    const onOver = (e: MouseEvent) => {
      const img = e.target;
      if (img instanceof HTMLImageElement) img.classList.toggle('zoomable', !img.closest('a[href]') && scaledDown(img));
    };

    el.addEventListener('click', onClick);
    el.addEventListener('mouseover', onOver);
    return () => {
      el.removeEventListener('click', onClick);
      el.removeEventListener('mouseover', onOver);
    };
  }, [onNavigate, !error && !!doc]);

  useEffect(() => setZoom(null), [doc?.url]);

  useEffect(() => {
    const container = body.current;
    if (!doc?.hasMermaid || !container) return;
    let live = true;
    void renderMermaid(container, () => live && body.current === container);
    return () => { live = false; };
  }, [doc?.url, doc?.hasMermaid, safeBody, actToken]);

  /**
   * Checkboxes you can tick, on a writable folder and in the plain document view (a diff view
   * is about what changed, not a place to change it). A click asks the server to flip that one
   * line — refused if the file moved on since this page was rendered — and the document is then
   * fetched again, so every box carries the fingerprint of the file as it now is.
   */
  const [taskNote, setTaskNote] = useState<string | null>(null);
  useEffect(() => setTaskNote(null), [doc?.url]);
  useEffect(() => {
    const el = body.current;
    if (!el || !doc) return;
    const editable = writable && view === 'doc' && doc.kind === 'md';
    for (const box of el.querySelectorAll<HTMLInputElement>('.task-checkbox')) box.disabled = !editable || !actOf(box, actToken);
    if (!editable) return;

    const onChange = async (e: Event) => {
      const box = e.target as HTMLInputElement;
      const own = box.classList?.contains('task-checkbox') ? actOf(box, actToken) : null;
      if (!own) return;
      box.disabled = true;
      try {
        const d = docNow.current ?? doc;
        await api.toggleTask(`${d.root}/${d.rel}`, own.line, own.hash);
        setTaskNote(null);
      } catch (err) {
        // Put the box back as it was. The reload below may bring identical HTML (nothing was
        // written), and then nothing else would re-enable it.
        box.checked = !box.checked;
        box.disabled = false;
        setTaskNote(
          (err as { status?: number }).status === 409
            ? 'The file changed since this page was loaded — it has been reloaded; tick again.'
            : (err as Error).message,
        );
      } finally {
        onReload?.();
      }
    };
    el.addEventListener('change', onChange);
    return () => el.removeEventListener('change', onChange);
  }, [doc?.url, doc?.html, writable, view]);

  /**
   * Q&A in place (qa-page.ts, QaEditor). In a writable folder and the plain document view, an
   * item's first glyph, its 💬 / 💡 buttons and its replies open a form under it; 🎯, a pick, a
   * tick and ✓ Confirm picks write at once. The draft lives here, not in the DOM: the HTML is replaced
   * whenever the file changes, and the form is mounted again under the same item with the text
   * the reader typed. Leaving the document keeps the draft for when the reader comes back.
   */
  type Editing = QaTarget & { id: number; note: string | null; saving: boolean };
  const [editing, setEditing] = useState<Editing | null>(null);
  // For the handlers, which read the page as it is at the click.
  const editingNow = useRef(editing);
  editingNow.current = editing;
  const docNow = useRef(doc);
  docNow.current = doc;
  // The text being written, as the editor reports it: what Save sends.
  const draft = useRef('');
  const opened = useRef(0);
  const answerable = !!doc && writable && view === 'doc' && doc.kind === 'md';

  // Who a signed reply is from, for the 👤 tooltip.
  const [me, setMe] = useState('');
  useEffect(() => {
    if (!doc || !answerable) return;
    let live = true;
    api.qaMe(`${doc.root}/${doc.rel}`).then((r) => live && setMe(r.me), () => {});
    return () => {
      live = false;
    };
  }, [doc?.url, answerable]);

  const openForm = async (t: QaTarget) => {
    const d = docNow.current;
    if (!d) return;
    nextFrom.current = { url: d.url, line: t.line };
    savedAt.current = null;
    // The same button again, while its form is open: closes it, as Cancel does.
    const cur = editingNow.current;
    if (cur && cur.line === t.line && cur.kind === t.kind && cur.at === t.at && cur.first === t.first) {
      setEditing(null);
      return;
    }
    let text = '';
    if (t.kind === 'edit') {
      try {
        text = (await api.qaReply(`${d.root}/${d.rel}`, t.line, t.hash, t.at ?? 0)).text;
      } catch (err) {
        setTaskNote(`Could not open the reply: ${(err as Error).message}`);
        onReload?.();
        return;
      }
      if (docNow.current?.url !== d.url) return; // the reader has moved on to another document
    }
    draft.current = text;
    setEditing({ ...t, id: ++opened.current, note: null, saving: false });
  };

  /**
   * One change at once — 🎯, a pick, a tick, ✓ Confirm picks, a 💡's ✓ / ✗ — then the page as the file now is.
   * A 💡's ✓ / ✗ while its own form is open takes the typed text as the reason, and closes the form.
   */
  const acting = useRef(false);
  const act = async (line: number, hash: string, change: QaChange) => {
    const d = docNow.current;
    if (!d || acting.current) return;
    const e = editingNow.current;
    const own = change.op === 'verdict' && e?.kind === 'proposal' && e.line === line && e.at === change.sug;
    const sent: QaChange = own && change.op === 'verdict' ? { ...change, text: draft.current.trim() ? draft.current : '' } : change;
    acting.current = true;
    try {
      await api.qa({ p: `${d.root}/${d.rel}`, line, hash, ...sent });
      if (own) {
        draft.current = '';
        setEditing(null);
      }
      setTaskNote(null);
      // A verdict, a pick, ✓ Confirm picks answer the item: Next ❓ shows under it and steps on from it.
      if (change.op === 'verdict' || change.op === 'done' || (change.op === 'pick' && change.on)) {
        nextFrom.current = { url: d.url, line };
        savedAt.current = { url: d.url, line };
      }
    } catch (err) {
      setTaskNote(
        (err as { status?: number }).status === 409
          ? 'The file changed since this page was loaded — it has been reloaded; try again.'
          : (err as Error).message,
      );
    } finally {
      acting.current = false;
      onReload?.();
    }
  };

  /**
   * ✓ Accept on every open 💡 of a section, one verdict at a time from the bottom up: a verdict adds lines inside its
   * own item only, so each item above keeps the line and fingerprint the page rendered. A stale item stops the run.
   */
  const acceptAll = async (items: Act[]) => {
    const d = docNow.current;
    if (!d || acting.current) return;
    acting.current = true;
    const order = [...items].sort((a, b) => b.line - a.line);
    let done = 0;
    try {
      for (const a of order) {
        await api.qa({ p: `${d.root}/${d.rel}`, line: a.line, hash: a.hash, op: 'verdict', sug: a.reply ?? 0, yes: true });
        done++;
      }
      setTaskNote(null);
    } catch (err) {
      const left = `Accepted ${done} of ${order.length}`;
      setTaskNote(
        (err as { status?: number }).status === 409
          ? `${left} — the file changed since this page was loaded; it has been reloaded, try again.`
          : `${left}: ${(err as Error).message}`,
      );
    } finally {
      acting.current = false;
      onReload?.();
    }
  };

  useEffect(() => {
    const el = body.current;
    if (!el || !doc) return;
    const unfold = markFolded(el);
    openTarget(el, decodeURIComponent(location.hash.slice(1)));
    return unfold;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.url, doc?.html]);
  // The Q&A controls follow the access on its own: a mode change only turns them on or off.
  useEffect(() => {
    const el = body.current;
    if (!el || !doc || !answerable) return;
    return wireQa(el, {
      open: (t) => void openForm(t),
      act: (line, hash, change) => void act(line, hash, change),
      close: () => setEditing(null),
    }, actToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.url, doc?.html, answerable]);

  /** The ✎ link: at the line the page landed on, if any. */
  const editAt = editHref && atLine !== null ? `${editHref}:${atLine}` : editHref;

  const viewer = useViewer();

  /** The Agent Bus popup — only while the integration is on (the payload names the page's agents), never on reference material. */
  const [abOpen, setAbOpen] = useState(false);
  const [abState, setAbState] = useState<AbState>('idle');
  // A Viewer sends nothing to agents, so the button, the panel and the `a` key are not there at all.
  const team = useTeam();
  // Active Team access refuses the Agent Bus and Git for now: no ask button, no Git link, chip or history.
  const abOn = !viewer && !team && doc?.kind === 'md' && !!doc.ab && !doc.reference;
  /** The panel takes the right side; the left sidebar closes to make room. */
  const openAbNow = useRef(() => {});
  const openAb = () => {
    setAbOpen(true);
    onAgentPanel?.();
  };
  openAbNow.current = openAb;
  useEffect(() => {
    if (!abOn) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'a' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable]')) return;
      e.preventDefault();
      if (abOpenNow.current) setAbOpen(false);
      else openAb();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abOn]);
  // The phone's bottom bar asks the page to open or close the panel, and is told whether it is open.
  const abOpenNow = useRef(false);
  abOpenNow.current = abOpen;
  useEffect(() => {
    if (!abOn) return;
    const onAsk = () => (abOpenNow.current ? setAbOpen(false) : openAb());
    window.addEventListener(ASK_EVENT, onAsk);
    return () => window.removeEventListener(ASK_EVENT, onAsk);
  }, [abOn]);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(ASK_STATE, { detail: abOpen }));
    return () => void window.dispatchEvent(new CustomEvent(ASK_STATE, { detail: false }));
  }, [abOpen]);

  /** Document shortcuts use the same targets as the edit links. */
  useEffect(() => {
    if (!canEdit && !editAt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'e' && e.key !== 'x') return;
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')) return;
      if (e.key === 'e' && canEdit) {
        e.preventDefault();
        onNavigate(editPage);
      } else if (e.key === 'x' && editAt) {
        e.preventDefault();
        location.href = editAt;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canEdit, editAt, editPage, onNavigate]);

  // The editor's element: made once per opened form, and moved — never rebuilt — when the page
  // is re-rendered from a changed file, so the text, the cursor and undo survive another
  // program writing to the file. Focus is given back if the move took it away.
  const host = useRef<HTMLElement | null>(null);
  const [hostTick, setHostTick] = useState(0);
  const hadFocus = useRef(false);
  const placedFor = useRef(0);
  useEffect(() => {
    if (!editing) return;
    const spot = document.createElement('div');
    spot.className = 'answer-host';
    spot.addEventListener('focusin', () => (hadFocus.current = true));
    // Taken out of the page with the old HTML is not the reader leaving it.
    spot.addEventListener('focusout', () => queueMicrotask(() => spot.isConnected && (hadFocus.current = false)));
    host.current = spot;
    setHostTick((n) => n + 1);
    return () => {
      mount(null, spot);
      spot.remove();
      if (host.current === spot) host.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id]);

  // Where the form stands: in its item, placed again whenever the HTML changes — whatever the access, so a
  // form open when writing stopped keeps its text in view; the save is what gets refused.
  useEffect(() => {
    const el = body.current;
    const spot = host.current;
    if (!el || !spot || !editing || !doc) return;
    // The item by its fingerprint and line; else the same fingerprint nearest its old line —
    // lines added above move it, and two items may read alike; else whatever is on its line.
    const all = (editing.kind === 'task' ? tasksOf : itemsOf)(el, actToken).map(({ li, act }) => ({ li, line: act.line, hash: act.hash }));
    const alike = all.filter((b) => b.hash === editing.hash);
    const found =
      alike.find((b) => b.line === editing.line) ??
      alike.sort((a, b) => Math.abs(a.line - editing.line) - Math.abs(b.line - editing.line))[0] ??
      all.find((b) => b.line === editing.line);
    const item = found?.li;
    const refocus = () => {
      const area = spot.querySelector('textarea');
      if (!area) return;
      if (placedFor.current !== editing.id) {
        // Just opened: the editor was rendered before it stood in the page, so focus it now.
        placedFor.current = editing.id;
        area.focus();
        area.selectionStart = area.selectionEnd = area.value.length;
        area.scrollIntoView({ block: 'nearest' });
      } else if (hadFocus.current && !spot.contains(document.activeElement)) area.focus();
    };
    if (!item) {
      // Gone from the file: the form stays — at the top of the page — with the text and a note.
      el.prepend(spot);
      refocus();
      setEditing((e) => (e && !e.note ? { ...e, note: 'That item is no longer in the file — your text is kept.' } : e));
      return;
    }
    // Follow the item to its new line; if it changed, take it as it now is but say so.
    const line = found!.line;
    const hash = found!.hash;
    if (line !== editing.line || hash !== editing.hash) {
      const id = editing.id;
      setEditing((e) =>
        e && e.id === id
          ? {
              ...e,
              line,
              hash,
              at: e.at === undefined ? undefined : e.at + line - e.line,
              note: hash !== e.hash ? 'The item was changed in the file meanwhile — have a look; your text is kept.' : e.note,
            }
          : e,
      );
    }
    const box = item.querySelector<HTMLElement>(':scope > details') ?? item;
    if (box instanceof HTMLDetailsElement) box.open = true;
    const sub = editing.at ? item.querySelector<HTMLElement>(`.c-wrap[data-line="${editing.at}"], .reply[data-line="${editing.at}"]`) : null;
    let hidden: HTMLElement | null = null;
    if (editing.kind === 'option' && sub) sub.append(spot);
    else if (editing.kind === 'edit' && sub) {
      hidden = sub;
      sub.hidden = true;
      sub.after(spot);
    } else if (editing.kind === 'proposal' && sub) sub.after(spot);
    else {
      const nested = box.querySelector(editing.kind === 'task' ? ':scope > :is(ul, ol)' : ':scope > ul.items');
      nested ? nested.before(spot) : box.append(spot);
    }
    refocus();
    return () => {
      if (hidden) hidden.hidden = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id, editing?.line, editing?.hash, doc?.html, hostTick]);

  // The form, rendered into its place on every change; Preact updates it in place.
  const saving = useRef(false);
  /** Saved with Ctrl+Shift+Enter: once the page is back, open the next open question. */
  const nextAfter = useRef<{ url: string; line: number } | null>(null);
  useEffect(() => {
    const after = nextAfter.current;
    if (!after || !doc || !answerable || after.url !== doc.url) return;
    nextAfter.current = null;
    goNext(after.line);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.html, answerable]);

  /**
   * Next ❓ (n): the open questions and issues — the set Ctrl+Shift+Enter steps through — counted on a
   * writable page; Next opens the one below the item last opened or saved, wrapping to the top. It
   * shows in the strip and, after a save, in the saved line under the saved item.
   */
  const [openCount, setOpenCount] = useState(0);
  useEffect(() => {
    const el = body.current;
    setOpenCount(el && answerable ? openItems(el, actToken).length : 0);
  }, [doc?.html, answerable, actToken]);
  /** The page's 🎯 items — read from the render's own marked controls — for Ask AI's Send. */
  const [targetCount, setTargetCount] = useState(0);
  useEffect(() => {
    const el = body.current;
    setTargetCount(el ? itemsOf(el, actToken).filter(({ act }) => act.k.includes('🎯')).length : 0);
  }, [doc?.html, actToken]);
  const goNext = (from: number | null) => {
    const el = body.current;
    if (!el) return;
    const items = openItems(el, actToken);
    const next = items[nextIndex(items.map((x) => x.act.line), from)];
    if (!next) return setTaskNote('No open question left.');
    // A strip filter that hides it gives way.
    if (next.li.classList.contains('qa-hide')) window.dispatchEvent(new CustomEvent(QA_UNFILTER));
    next.li.scrollIntoView({ block: 'center' });
    void openForm(formFor(next.act));
  };
  const goNextNow = useRef(goNext);
  goNextNow.current = goNext;
  const nextFrom = useRef<{ url: string; line: number } | null>(null);
  const nextFromHere = () => {
    const f = nextFrom.current;
    goNext(f && f.url === docNow.current?.url ? f.line : null);
  };
  /** The item a reply was last saved on, while no other form has opened since. */
  const savedAt = useRef<{ url: string; line: number } | null>(null);
  /**
   * The saved line under the saved item: `✓ Saved` `On this page only` (its tooltip names the file and says the AI was
   * not told), then at the right Next ? (n) and, with Ask AI on, Ask AI.
   */
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    for (const old of el.querySelectorAll('div.qa-saved')) old.remove();
    const at = savedAt.current;
    if (!at || !doc || at.url !== doc.url || !answerable || editingNow.current) return;
    const li = itemsOf(el, actToken).find(({ act }) => act.line === at.line)?.li;
    if (!li) return;
    const line = document.createElement('div');
    line.className = 'qa-saved';
    const note = document.createElement('span');
    note.className = 'qa-saved-note';
    note.title = `Saved to ${doc.rel.split('/').pop()} · not sent to the AI`;
    const done = document.createElement('strong');
    done.textContent = '✓ Saved';
    const where = document.createElement('span');
    where.className = 'qa-saved-where';
    where.textContent = 'On this page only';
    note.append(done, ' ', where);
    line.append(note);
    const button = (cls: string, text: string, tip: string, go: () => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.textContent = text;
      b.title = tip;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        go();
      });
      line.append(b);
    };
    if (openCount) button('qa-next', `Next ? (${openCount})`, 'Open the next open question — after the last it starts at the top', () => goNextNow.current(at.line));
    if (abOn) button('qa-send', 'Ask AI', 'Ask AI — send this page to an agent', () => openAbNow.current());
    li.append(line);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.html, answerable, openCount, editing, abOn]);
  useEffect(() => {
    const spot = host.current;
    if (!spot || !editing || !doc) return;
    const asks = editing.kind === 'question' || editing.kind === 'finding';
    const sug = asks && body.current ? openSuggestion(body.current, actToken, editing.line, editing.hash) : undefined;
    const save = async (action: string | null, sign: boolean, next: boolean) => {
      if (saving.current) return; // a repeated Ctrl+Enter before the first save is back
      saving.current = true;
      setEditing((e) => (e ? { ...e, saving: true, note: null } : e));
      const text = draft.current;
      // An empty Reply on an item with an open 💡 takes the 💡 as it is.
      const change: QaChange =
        action === 'answer' && sug !== undefined
          ? { op: 'verdict', sug, yes: true, text: '' }
          : editing.kind === 'edit'
          ? { op: 'edit', reply: editing.at ?? 0, text }
          : editing.kind === 'proposal' && (action === 'yes' || action === 'no')
            ? { op: 'verdict', sug: editing.at ?? 0, yes: action === 'yes', text }
            : editing.kind === 'option' && action !== 'elaborate'
              ? { op: 'say', text, sign, under: editing.at ?? 0, action: 'pick' }
              : { op: 'say', text, sign, ...(action ? { action: action as QaAction } : {}) };
      try {
        if (editing.kind === 'task') await api.taskComment(`${doc.root}/${doc.rel}`, editing.line, editing.hash, text, sign);
        else await api.qa({ p: `${doc.root}/${doc.rel}`, line: editing.line, hash: editing.hash, ...change });
        if (next) nextAfter.current = { url: doc.url, line: editing.line };
        else savedAt.current = { url: doc.url, line: editing.line };
        draft.current = '';
        setEditing(null);
      } catch (err) {
        setEditing((e) =>
          e
            ? {
                ...e,
                saving: false,
                note:
                  (err as { status?: number }).status === 409
                    ? 'The file changed since this page was loaded — it has been reloaded, and your text is kept. Save again.'
                    : (err as Error).message,
              }
            : e,
        );
      } finally {
        saving.current = false;
        onReload?.();
      }
    };
    mount(
      <QaEditor
        key={editing.id}
        kind={editing.kind}
        issue={editing.issue}
        answers={sug !== undefined}
        needs={NEEDS[editing.kind]}
        initial={draft.current}
        onText={(text) => (draft.current = text)}
        onAct={(action, sign, next) => void save(action, sign, next)}
        onCancel={() => setEditing(null)}
        saving={editing.saving}
        note={editing.note}
        editHref={editHref ? `${editHref}:${(editing.at ?? editing.line) + (doc.lineOffset ?? 0)}` : null}
      />,
      spot,
    );
  }, [editing, hostTick, me]);

  /**
   * Adding under a heading. In a writable folder and the plain document view, hovering a heading
   * shows, after its # link: ✎ to open the file at that line (the `edit:` link, when it is on),
   * ↓ to add a block right under the heading, and ⇊ to add one at the end of its section. Adding
   * works like answering: an editor in place, the draft kept across reloads, one write.
   */
  type Adding = { id: number; line: number; hash: string; where: 'below' | 'end'; note: string | null; saving: boolean };
  const [adding, setAdding] = useState<Adding | null>(null);
  const addingNow = useRef(adding);
  addingNow.current = adding;
  const addDraft = useRef('');

  // Writing stopped with a form open: the text stays, and the form says why a save would be refused.
  useEffect(() => {
    if (answerable || !doc) return;
    const note = 'This project is read-only now — your text is kept.';
    setEditing((e) => (e && !e.note ? { ...e, note } : e));
    setAdding((a) => (a && !a.note ? { ...a, note } : a));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answerable]);

  // Leaving a document with a form open keeps its draft; coming back opens the form again with it.
  useEffect(() => {
    const url = doc?.url;
    const kept = url ? keptDrafts.get(url) : undefined;
    if (url) keptDrafts.delete(url);
    if (kept?.qa) {
      draft.current = kept.qa.text;
      setEditing({ ...(kept.qa.editing as Editing), id: ++opened.current, saving: false, note: 'Your draft from before you left this page.' });
    } else setEditing(null);
    if (kept?.add) {
      addDraft.current = kept.add.text;
      setAdding({ ...(kept.add.editing as Adding), id: ++opened.current, saving: false, note: 'Your draft from before you left this page.' });
    } else setAdding(null);
    return () => {
      if (!url) return;
      const qa = editingNow.current && draft.current.trim() ? { editing: editingNow.current, text: draft.current } : undefined;
      const add = addingNow.current && addDraft.current.trim() ? { editing: addingNow.current, text: addDraft.current } : undefined;
      if (qa || add) keptDrafts.set(url, { qa, add });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.url]);

  // Closing the tab or reloading with a draft open asks first.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if ((editingNow.current && draft.current.trim()) || (addingNow.current && addDraft.current.trim())) e.preventDefault();
    };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, []);

  useEffect(() => {
    const el = body.current;
    if (!el) return;
    for (const old of el.querySelectorAll('.heading-actions, .heading-accept-all')) old.remove();
    if (!answerable || !doc) return;
    // The add buttons this page made, each with the heading it was made for: a click acts on what is
    // recorded here, never on what the clicked node or its neighbours say.
    const made = new WeakMap<HTMLElement, { line: number; hash: string }>();
    // Every open 💡's ✓ under each heading, up to the next heading of any level — read from the 💡's own marked button.
    const accepts = new Map<HTMLElement, Act[]>();
    let under: HTMLElement | null = null;
    for (const n of el.querySelectorAll<HTMLElement>(':is(h1, h2, h3, h4, h5, h6)[data-act], button.accept[data-act]')) {
      const a = actOf(n, actToken);
      if (!a) continue;
      if (n.matches('button')) {
        // a 💡 on an option is not the item's own: its ✓ stays one at a time
        if (under && a.reply !== undefined && !n.closest('.opts')) accepts.set(under, [...(accepts.get(under) ?? []), a]);
      } else under = n;
    }
    const acceptsOf = new WeakMap<HTMLElement, Act[]>();
    for (const h of el.querySelectorAll<HTMLElement>(':is(h1, h2, h3, h4, h5, h6)[data-act]')) {
      const own = actOf(h, actToken);
      if (!own) continue;
      const actions = document.createElement('span');
      actions.className = 'heading-actions';
      // On touch the actions sit behind one ⋯ (see .heading-menu); with a pointer: ✎ and ＋ ▾, whose two places open under it.
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'heading-more';
      more.textContent = '⋯';
      more.title = 'Section actions';
      more.setAttribute('aria-label', 'Section actions');
      more.setAttribute('aria-haspopup', 'true');
      more.setAttribute('aria-expanded', 'false');
      const menu = document.createElement('span');
      menu.className = 'heading-menu';
      const label = (el: HTMLElement, glyph: string, text: string) => {
        const g = document.createElement('span');
        g.className = 'ga';
        g.textContent = glyph;
        g.setAttribute('aria-hidden', 'true');
        const t = document.createElement('span');
        t.className = 'tl';
        t.textContent = text;
        el.append(g, t);
      };
      if (editHref) {
        const line = own.line + (doc.lineOffset ?? 0);
        const edit = document.createElement('a');
        edit.className = 'heading-act heading-edit';
        edit.href = `${editHref}:${line}`;
        label(edit, '✎', 'Edit section');
        edit.title = `Edit at line ${line}`;
        menu.append(edit);
      }
      const addMore = document.createElement('button');
      addMore.type = 'button';
      addMore.className = 'heading-act heading-add-more';
      addMore.textContent = '＋ Add ▾';
      addMore.title = 'Add a block: after the heading or at the end of the section';
      addMore.setAttribute('aria-label', 'Add');
      addMore.setAttribute('aria-haspopup', 'true');
      addMore.setAttribute('aria-expanded', 'false');
      menu.append(addMore);
      for (const [where, glyph, text, title] of [
        ['below', '＋', 'Add after heading', 'Add a block right under this heading'],
        ['end', '＋', 'Add at end', 'Add a block at the end of this section'],
      ] as const) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'heading-act heading-add';
        b.dataset.where = where;
        made.set(b, { line: own.line, hash: own.hash });
        label(b, glyph, text);
        b.title = title;
        menu.append(b);
      }
      actions.append(more, menu);
      (h.querySelector('.header-anchor') ?? h.lastChild)?.after(actions);
      const open = accepts.get(h) ?? [];
      if (open.length > 1) {
        const all = document.createElement('button');
        all.type = 'button';
        all.className = 'heading-accept-all';
        all.textContent = `✓ Accept all ${open.length}`;
        all.title = `Accept every open 💡 in this section (${open.length})`;
        acceptsOf.set(all, open);
        actions.after(all);
      }
    }
    const closeMenus = (except?: Element | null) => {
      for (const m of el.querySelectorAll('.heading-actions:is(.open, .adding)')) {
        if (m === except) continue;
        m.classList.remove('open', 'adding');
        m.querySelector('.heading-more')?.setAttribute('aria-expanded', 'false');
        m.querySelector('.heading-add-more')?.setAttribute('aria-expanded', 'false');
      }
    };
    const click = (e: Event) => {
      const target = e.target as HTMLElement;
      const toggle = target.closest<HTMLElement>('.heading-more');
      if (toggle) {
        const box = toggle.closest('.heading-actions')!;
        closeMenus(box);
        toggle.setAttribute('aria-expanded', String(box.classList.toggle('open')));
        return;
      }
      const addMore = target.closest<HTMLElement>('.heading-add-more');
      if (addMore) {
        const box = addMore.closest('.heading-actions')!;
        closeMenus(box);
        const on = box.classList.toggle('adding');
        addMore.setAttribute('aria-expanded', String(on));
        if (on) box.querySelector<HTMLElement>('.heading-add')?.focus();
        return;
      }

      closeMenus();
      const every = target.closest<HTMLElement>('.heading-accept-all');
      const list = every && acceptsOf.get(every);
      if (list) {
        e.preventDefault();
        every.setAttribute('disabled', '');
        void acceptAll(list);
        return;
      }
      const b = target.closest<HTMLElement>('.heading-add');
      const own = b && made.get(b);
      if (!b || !own) return;
      e.preventDefault();
      const line = own.line;
      const where = b.dataset.where === 'end' ? 'end' : 'below';
      // The same button again, while its editor is open: closes it, as Cancel does.
      const open = addingNow.current;
      if (open && open.line === line && open.where === where) {
        setAdding(null);
        return;
      }
      addDraft.current = '';
      setAdding({ id: ++opened.current, line, hash: own.hash, where, note: null, saving: false });
    };
    el.addEventListener('click', click);
    return () => el.removeEventListener('click', click);
  }, [doc?.html, answerable, editHref, doc?.lineOffset, actToken]);

  // The add editor's element: made once per opened editor and moved on re-render, like the
  // answer editor's.
  const addHost = useRef<HTMLElement | null>(null);
  const [addTick, setAddTick] = useState(0);
  const addFocused = useRef(false);
  const addPlacedFor = useRef(0);
  useEffect(() => {
    if (!adding) return;
    const spot = document.createElement('div');
    spot.className = 'add-host';
    spot.addEventListener('focusin', () => (addFocused.current = true));
    spot.addEventListener('focusout', () => queueMicrotask(() => spot.isConnected && (addFocused.current = false)));
    addHost.current = spot;
    setAddTick((n) => n + 1);
    return () => {
      mount(null, spot);
      spot.remove();
      if (addHost.current === spot) addHost.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adding?.id]);

  useEffect(() => {
    const el = body.current;
    const spot = addHost.current;
    // Placed whatever the access, as the answer form is.
    if (!el || !spot || !adding) return;
    // The heading by its own marked identity: fingerprint and line, else the same fingerprint nearest its old line.
    const all = [...el.querySelectorAll<HTMLElement>(':is(h1, h2, h3, h4, h5, h6)[data-act]')].flatMap((el) => {
      const own = actOf(el, actToken);
      return own ? [{ el, line: own.line, hash: own.hash }] : [];
    });
    const alike = all.filter((x) => x.hash === adding.hash);
    const found =
      alike.find((x) => x.line === adding.line) ??
      alike.sort((a, b) => Math.abs(a.line - adding.line) - Math.abs(b.line - adding.line))[0] ??
      all.find((x) => x.line === adding.line);
    const h = found?.el;
    if (found && found.hash !== adding.hash) {
      // Edited in place: take it as it now is, and say so before anything is added under it.
      const hash = found.hash;
      setAdding((a) => (a && a.id === adding.id ? { ...a, hash, note: 'The heading was changed in the file meanwhile — have a look; your text is kept.' } : a));
    }
    if (!h) {
      el.prepend(spot);
      setAdding((a) => (a && !a.note ? { ...a, note: 'That heading is no longer in the file — your text is kept.' } : a));
    } else {
      const line = found!.line;
      if (line !== adding.line) setAdding((a) => (a && a.id === adding.id ? { ...a, line } : a));
      if (adding.where === 'below') h.after(spot);
      else {
        // Before the next heading of this level or higher, or at the end of the document.
        const level = Number(h.tagName[1]);
        let next = h.nextElementSibling;
        while (next && !(/^H[1-6]$/.test(next.tagName) && Number(next.tagName[1]) <= level)) next = next.nextElementSibling;
        next ? next.before(spot) : h.parentElement?.append(spot);
      }
    }
    const area = spot.querySelector('textarea');
    if (area && addPlacedFor.current !== adding.id) {
      addPlacedFor.current = adding.id;
      area.focus();
      area.scrollIntoView({ block: 'nearest' });
    } else if (area && addFocused.current && !spot.contains(document.activeElement)) area.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adding?.id, adding?.line, adding?.hash, doc?.html, addTick]);

  const addSaving = useRef(false);
  useEffect(() => {
    const spot = addHost.current;
    if (!spot || !adding || !doc) return;
    const add = async (kind: string) => {
      if (addSaving.current) return;
      addSaving.current = true;
      setAdding((a) => (a ? { ...a, saving: true, note: null } : a));
      try {
        await api.insertBlock({
          p: `${doc.root}/${doc.rel}`,
          line: adding.line,
          hash: adding.hash,
          where: adding.where,
          kind,
          text: addDraft.current,
        });
        addDraft.current = '';
        setAdding(null);
      } catch (err) {
        setAdding((a) =>
          a
            ? {
                ...a,
                saving: false,
                note:
                  (err as { status?: number }).status === 409
                    ? 'The heading changed since this page was loaded — it has been reloaded, and your text is kept.'
                    : (err as Error).message,
              }
            : a,
        );
      } finally {
        addSaving.current = false;
        onReload?.();
      }
    };
    mount(
      <AddEditor
        key={adding.id}
        initial={addDraft.current}
        onText={(text) => (addDraft.current = text)}
        onAdd={(kind) => void add(kind)}
        onCancel={() => setAdding(null)}
        saving={adding.saving}
        note={adding.note}
        editHref={editHref ? `${editHref}:${adding.line + (doc.lineOffset ?? 0)}` : null}
      />,
      spot,
    );
  }, [adding, addTick]);

  // Each document starts at the default depth; H3 is a per-document choice, not a mode.
  useEffect(() => setTocDepth(2), [doc?.url]);

  // Land on the right place: an explicit line from a search hit wins over the URL hash.
  useEffect(() => {
    const el = body.current;
    setAtLine(null);
    if (!el || !doc) return;

    const fileLine = /^#L(\d+)$/.exec(location.hash);
    if (doc.kind !== 'md') {
      // A file shown by lines: the line stays marked until another is asked for.
      for (const old of el.querySelectorAll('.line.hl')) old.classList.remove('hl');
      const n = jumpLine ?? (fileLine ? Number(fileLine[1]) : null);
      const line = n === null ? null : el.querySelector<HTMLElement>(`[id="L${n}"]`);
      if (line) {
        line.classList.add('hl');
        line.scrollIntoView({ block: 'center' });
        setAtLine(n);
      } else el.closest('main')?.scrollTo({ top: 0 });
      return;
    }
    if (fileLine) setAtLine(Number(fileLine[1]));
    else if (jumpLine !== null) setAtLine(jumpLine + (doc.lineOffset ?? 0));
    const target =
      jumpLine !== null
        ? nearestByLine(el, jumpLine)
        : fileLine
          ? nearestByLine(el, Number(fileLine[1]) - (doc.lineOffset ?? 0))
          : location.hash
          ? el.querySelector<HTMLElement>(`[id="${CSS.escape(decodeURIComponent(location.hash.slice(1)))}"]`)
          : null;

    if (target) {
      target.scrollIntoView({ block: 'start' });
      target.classList.add('flash');
      setTimeout(() => target.classList.remove('flash'), 1500);
    } else {
      el.closest('main')?.scrollTo({ top: 0 });
    }
  }, [doc?.url, jumpLine]);

  if (error) {
    return (
      <div class="notice">
        {gear && <div class="notice-gear">{gear}</div>}
        <h2>Can’t open that</h2>
        <p>{error}</p>
        {deadMarks.length > 0 && (
          <p class="dead-marks">
            {deadMarks.includes('favorite') && (
              <button class="git-btn" onClick={() => onUnmark?.('favorite')}>
                ★ Unfavorite
              </button>
            )}
            {deadMarks.includes('muted') && (
              <button class="git-btn" onClick={() => onUnmark?.('muted')}>
                Unmute
              </button>
            )}
          </p>
        )}
      </div>
    );
  }

  if (!doc) {
    return (
      <div class="notice">
        {loading ? (
          <div class="spinner" />
        ) : (
          <>
            <h2>mdhouse</h2>
            <p>Pick a file on the left, or press <code>/</code> to search.</p>
          </>
        )}
      </div>
    );
  }

  const isFav = doc.marks.includes('favorite');
  const isMuted = doc.marks.includes('muted');
  const dirs = doc.rel.split('/').slice(0, -1);
  const name = doc.rel.split('/').pop()!;
  const md = doc.kind === 'md';
  // A Markdown file is titled by its name; any other by its name with the extension.
  const title = md ? name.replace(/\.mdx?$/i, '') : name;
  /** Shown by lines, in the body: code, text, an HTML file's source. */
  const byLines = doc.kind === 'code' || doc.kind === 'text' || (doc.kind === 'html' && source);
  const listed = doc.headings.filter((h) => h.level <= tocDepth);
  const hasSubs = doc.headings.some((h) => h.level === 3);

  /** Uncommitted changes in a writable folder: back to the last commit, after a confirm. */
  const resetButton = diff?.kind === 'working' && diff.hunks.length > 0 && writable && (
    <button
      class="diff-reset"
      title="Throw away the uncommitted changes in this file: git checkout HEAD -- file"
      onClick={async () => {
        if (!confirm(`Discard the changes to ${doc.rel}? It goes back to the last commit; its uncommitted changes are lost.`)) return;
        try {
          await api.gitReset(`${doc.root}/${doc.rel}`, diff.hash ?? '');
          setView('doc');
          onReload?.();
        } catch (err) {
          setTaskNote(`Could not discard the changes: ${(err as Error).message}`);
          onReload?.();
        }
      }}
    >
      Discard changes to {doc.rel.split('/').pop()}
    </button>
  );

  const extEditEl = editAt && (
    <a class="icon-btn edit-link" href={editAt} title={`Open ${editTarget(editAt)} in your editor (x)`} aria-label="Open in editor" aria-keyshortcuts="X">
      <span class="glyph" aria-hidden="true">↗</span>
      <span class="lbl">Open in editor</span>
    </a>
  );
  const editBtn = canEdit && (
    <a class="icon-btn doc-src-btn worded" href={editPage} onClick={(e) => follow(e, () => onNavigate(editPage))} title="Edit the whole source (e)" aria-keyshortcuts="E">
      <IconEdit size={15} />
      <span class="lbl">Edit</span>
    </a>
  );
  const askBtn = abOn && (
    <button
      class={`icon-btn ab-btn worded ${abState}`}
      aria-pressed={abOpen}
      title={`Ask AI (a)${abState === 'waiting' ? ' — waiting for a reply' : abState === 'answered' ? ' — a reply came' : ''}`}
      onClick={() => (abOpen ? setAbOpen(false) : openAb())}
    >
      <IconBus size={15} />
      <span class="lbl">Ask AI</span>
    </button>
  );
  /** One Changes toggle: on, it shows the change as a patch or marked on the page — the switch beside it picks which. */
  const changesToggle = diffButtons && (
    <span class="diff-switch" role="group" aria-label="Changes">
      <button
        class="icon-btn worded"
        aria-pressed={view !== 'doc'}
        title={view !== 'doc' ? 'Show the document' : whatDiff(dirty, md ? 'as a patch or marked on the page' : 'as a patch')}
        onClick={() => (view === 'doc' ? pick(md ? diffView : 'patch') : pick(view as DiffView))}
      >
        <IconDiff size={15} />
        <span class="lbl">Changes</span>
      </button>
      {view !== 'doc' && md && (
        <span class="seg">
          {(['patch', 'marked'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} title={v === 'patch' ? 'As a patch' : 'Marked on the page'} onClick={() => view !== v && pick(v)}>
              {v}
            </button>
          ))}
        </span>
      )}
    </span>
  );
  /** Set once and left: Width, and Mute — behind ⋯ on a desktop. */
  const setOnce = (
    <PopMenu label="More document actions" title="Width, Mute" btnClass="icon-btn doc-set-more">
      <button type="button" role="menuitemcheckbox" aria-checked={fullWidth} onClick={() => setFullWidth((w) => !w)}>
        <IconWide size={14} inward={fullWidth} /> {fullWidth ? 'Reading column' : 'Full width'}
      </button>
      {!viewer && (
        <button type="button" role="menuitemcheckbox" aria-checked={isMuted} onClick={() => onMark(doc.rel, 'muted', !isMuted)}>
          <IconMute size={14} /> {isMuted ? 'Unmute' : 'Mute'}
        </button>
      )}
    </PopMenu>
  );
  const htmlSource = doc.kind === 'html' && (
    <button class="icon-btn src-toggle" aria-pressed={source} title={source ? 'Show the page' : 'Show the source'} onClick={() => setSource((v) => !v)}>
      &lt;/&gt;
      <span class="lbl">{source ? 'Show the page' : 'Show the source'}</span>
    </button>
  );
  const copyLink = (
    <button class="icon-btn" title="Copy link" onClick={() => void navigator.clipboard?.writeText(location.origin + doc.url)}>
      <IconLink size={15} />
      <span class="lbl">Copy link</span>
    </button>
  );
  /** The file's uncommitted state: one chip that opens Changes scoped to this file, where it is reviewed and committed. */
  const changesUrl = rootInRepo && rootDirUrl ? `${rootDirUrl}?git=changes&file=${encodeURIComponent(doc.rel)}` : null;
  const statusChip = dirty && changesUrl && !team && (
    <a class="status-chip" href={changesUrl} title="Review and commit this file in Changes" onClick={(e) => follow(e, () => onNavigate(changesUrl))}>
      {doc.status === 'untracked' ? 'untracked' : 'modified'} · Changes
    </a>
  );
  const actionBtns = (
    <>
        <button
          class="icon-btn"
          aria-pressed={fullWidth}
          title={fullWidth ? 'Back to a reading column' : 'Use the full window width'}
          onClick={() => setFullWidth((w) => !w)}
        >
          <IconWide size={15} inward={fullWidth} />
          <span class="lbl">{fullWidth ? 'Reading column' : 'Full width'}</span>
        </button>
        {/* Two ways to look at the same change: the patch, and the document with the
            change marked on it. Either one toggles back to the plain document. */}
        {diffButtons && (
          <>
            <button
              class="icon-btn"
              aria-pressed={view === 'patch'}
              title={view === 'patch' ? 'Show the document' : whatDiff(dirty, 'as a patch')}
              onClick={() => pick('patch')}
            >
              <IconDiff size={15} />
          <span class="lbl">{view === 'patch' ? 'Show the document' : 'Compare as a patch'}</span>
            </button>
            {md && (
              <button
                class="icon-btn"
                aria-pressed={view === 'marked'}
                title={view === 'marked' ? 'Show the document' : whatDiff(dirty, 'marked on the whole document')}
                onClick={() => pick('marked')}
              >
                <IconDiffDoc size={15} />
          <span class="lbl">{view === 'marked' ? 'Show the document' : 'Compare, marked on the page'}</span>
              </button>
            )}
          </>
        )}
        {doc.kind === 'html' && (
          <button
            class="icon-btn src-toggle"
            aria-pressed={source}
            title={source ? 'Show the page' : 'Show the source'}
            onClick={() => setSource((v) => !v)}
          >
            &lt;/&gt;
          <span class="lbl">{source ? 'Show the page' : 'Show the source'}</span>
          </button>
        )}
        {!viewer && (
          <>
            <button
              class="icon-btn fav-btn"
              title={isFav ? 'Unfavorite' : 'Favorite'}
              aria-pressed={isFav}
              onClick={() => onMark(doc.rel, 'favorite', !isFav)}
            >
              <IconStar size={15} filled={isFav} />
          <span class="lbl">{isFav ? 'Unfavorite' : 'Favorite'}</span>
            </button>
            <button
              class="icon-btn"
              title={isMuted ? 'Unmute' : 'Mute'}
              aria-pressed={isMuted}
              onClick={() => onMark(doc.rel, 'muted', !isMuted)}
            >
              <IconMute size={15} />
          <span class="lbl">{isMuted ? 'Unmute' : 'Mute'}</span>
            </button>
          </>
        )}
        {askBtn}
        <button
          class="icon-btn"
          title="Copy link"
          onClick={() => void navigator.clipboard?.writeText(location.origin + doc.url)}
        >
          <IconLink size={15} />
          <span class="lbl">Copy link</span>
        </button>
    </>
  );
  const sections = doc.headings.filter((h) => h.level <= 3).length;
  const contextCounts = [sections > 1 && `${sections} sections`, log?.commits.length ? `${log.commits.length} commits` : false, dirty && 'uncommitted']
    .filter(Boolean)
    .join(' · ');

  return (
    <article class={`doc-wrap${fullWidth ? ' full' : ''}`}>
      <header class="doc-head">
        <div class="crumbs">
          {/* The root leads, and opens its own folder page — every file in it, as a list. */}
          {rootName && rootDirUrl && (
            <span>
              <a
                class="crumb root"
                href={rootDirUrl}
                title={`${rootName}/ — every file, as a list`}
                onClick={(e) => {
                  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  onOpenRootDir?.();
                }}
              >
                {rootName}
              </a>
              {dirs.length > 0 && <span class="sep"> / </span>}
            </span>
          )}
          {dirs.map((d, i) => {
            // Each crumb addresses the path up to and including itself. The last one is the
            // folder the document actually lives in — the part worth reading at a glance, so
            // it is set larger and bold, as in the recents list.
            const path = dirs.slice(0, i + 1).join('/');
            const last = i === dirs.length - 1;
            return (
              <span key={path}>
                <a
                  class={`crumb${last ? ' here' : ''}`}
                  href={dirUrl(path)}
                  onClick={(e) => follow(e, () => onOpenDir(path))}
                  title={`Open ${path}/ — every file in it`}
                >
                  {d}
                </a>
                {!last && <span class="sep"> / </span>}
              </span>
            );
          })}
          <NewFile
            key={doc.url}
            enabled={canCreateFile({ writable, viewer })}
            dir={newFileDir(doc.root, doc.rel)}
            where={`${[rootName ?? doc.root, ...dirs].join('/')}/`}
            go={onNavigate}
          />
        </div>

        {/* The ⚙ shares the title's line: the top of a document is the breadcrumb, and a gear
            pinned to the corner floated beside that instead. */}
        <div class="doc-title-row">
          <h1 class="doc-title">
            <span class="doc-title-text">{title}</span>
            {/* ★ ▾: the file's favorite — a plain click toggles it — then its views. */}
            {!phone && !viewer && (
              <span class="view-chips fav-chip">
                <button
                  type="button"
                  class={`view-chip fav${isFav ? ' on' : ' add'}`}
                  title={isFav ? 'Favorite — click to unfavorite' : 'Favorite'}
                  aria-label={isFav ? 'Unfavorite' : 'Favorite'}
                  aria-pressed={isFav}
                  onClick={() => onMark(doc.rel, 'favorite', !isFav)}
                >
                  <IconStar size={15} filled={isFav} />
                </button>
              </span>
            )}
            {!phone && chips}
          </h1>
          {/* The project's places: Changes n and Flows, the rest behind ⋯. A phone has its bottom bar. */}
          {!phone && rootDirUrl && <HeadTabs dirUrl={rootDirUrl} view={null} repo={rootInRepo} go={onNavigate} flowHref={flowPageUrl(rootDirUrl, doc.rel)} docRow changes={changes} />}
          {phone && editBtn}
          {phone && (
            <button
              type="button"
              class="icon-btn doc-more"
              aria-haspopup="true"
              aria-expanded={moreOpen}
              aria-label="More actions"
              title="More actions"
              onClick={() => setMoreOpen((v) => !v)}
            >
              ⋯
            </button>
          )}
          {gear}
        </div>

        <div class="doc-meta">
          <span>
            <IconClock size={12} /> <Ago at={doc.mtime} />
          </span>
          <Authors authors={log?.authors ?? null} />
          {statusChip}
          {doc.tasks.total > 0 && (
            <span>
              {doc.tasks.done}/{doc.tasks.total} done
            </span>
          )}

          {/* ✎ Edit first, ↗ hands the file to whatever handles `edit:` URLs (Settings turns it off where nothing does);
              Width and Mute behind ⋯. On a phone Edit stays in the title row and the rest is the ⋯ sheet. */}
          {!phone && (
            <span class="doc-actions">
              {editBtn}
              {extEditEl}
              {askBtn}
              {changesToggle}
              {htmlSource}
              {copyLink}
              {setOnce}
            </span>
          )}
        </div>
      </header>
      {phone && moreOpen && (
        <>
          <div class="sheet-scrim" onClick={() => setMoreOpen(false)} />
          <div class="doc-sheet" role="dialog" aria-label="More actions" onClick={() => setMoreOpen(false)}>
            {chips && (
              <div class="sheet-row">
                <span class="sheet-lbl">Views</span>
                {chips}
              </div>
            )}
            {actionBtns}
            {extEditEl}
          </div>
        </>
      )}
      {doc.flow && <FlowBar flow={doc.flow} root={doc.root} path={doc.rel} onChanged={() => onReload?.()} />}
      {abOn && (
        <AgentBusPanel
          key={doc.url}
          open={abOpen}
          onClose={() => setAbOpen(false)}
          p={`${doc.root}/${doc.rel}`}
          root={doc.root}
          named={doc.ab ?? []}
          targets={targetCount}
          onState={setAbState}
          onNavigate={onNavigate}
        />
      )}

      <details class="doc-context" open={!phone}>
        <summary>
          Context
          {contextCounts && <span class="ctx-n"> · {contextCounts}</span>}
        </summary>
        <div class="doc-aside">
          {gitStateOf(doc) && (
            <div class="doc-git">
              <GitStateBadge item={doc} full />
            </div>
          )}
          {doc.headings.filter((h) => h.level <= 3).length > 1 && (
            <details class="toc" open={tocOpen} onToggle={(e) => setTocOpen((e.target as HTMLDetailsElement).open)}>
              <summary>
                Table of contents
                {hasSubs && (
                  <button
                    class="depth"
                    aria-pressed={tocDepth === 3}
                    title={tocDepth === 3 ? 'Show H1–H2 only' : 'Include H3 headings'}
                    // Inside a <summary>, a click would otherwise fold the whole section away.
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setTocDepth((d) => (d === 3 ? 2 : 3));
                    }}
                  >
                    H3
                  </button>
                )}
              </summary>
              <ul>
                {listed.map((h) => (
                  <li data-level={h.level} key={h.slug}>
                    <a href={`#${h.slug}`}>{h.text}</a>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <History
            shown={historyShown && !team}
            log={log}
            failed={logFailed}
            activeRev={diffOn ? diffRev : null}
            local={dirty ? { ...(local ?? { added: 0, removed: 0 }), loading: !local, at: doc.mtime, isNew: doc.status === 'untracked' } : null}
            localOn={diffOn && diffRev === null}
            onPickLocal={() => {
              const showing = diffOn && diffRev === null;
              setDiffRev(null);
              setView(showing ? 'doc' : doc.kind === 'md' ? diffView : 'patch');
            }}
            onPickRev={(hash) => {
              // Clicking the revision already on screen puts the document back.
              const showing = diffOn && diffRev === hash;
              setDiffRev(showing ? null : hash);
              setView(showing ? 'doc' : doc.kind === 'md' ? diffView : 'patch');
            }}
          />
        </div>
      </details>

      {view === 'marked' && diff && diff.kind !== 'none' && (
        <DiffHead diff={diff}>
          {resetButton}
          {!diff.current && <span class="warn-note">this revision is not the file on disk</span>}
          {diff.current && !diff.hunks.length && <span class="sep">· nothing to mark</span>}
        </DiffHead>
      )}
      {view === 'marked' && !diff && <div class="spinner" />}
      {/* The marked view falls back to the patch when the marks cannot be trusted: a diff of an
          older revision describes a text this page is not showing. */}
      {(view === 'patch' || (view === 'marked' && diff?.current === false)) && (
        <Diff diff={diff} loading={!diff} actions={resetButton} />
      )}
      {/* Hidden rather than unmounted: the rendered body carries the link handler, the mermaid
          diagrams and the scroll target, and none of that should be rebuilt by a toggle. */}
      {taskNote && <p class="task-note">{taskNote}</p>}
      {view === 'doc' && md && <QaStrip body={body} html={doc.html} url={doc.url} next={answerable && openCount ? { n: openCount, go: nextFromHere } : null} />}
      {view === 'doc' && md && doc.dialog && writable && !viewer && (
        <DialogBar key={doc.url} p={`${doc.root}/${doc.rel}`} root={doc.root} named={doc.ab ?? []} body={body} html={doc.html} state={doc.dialog} canSend={abOn} onNavigate={onNavigate} />
      )}
      {view === 'doc' && !md && !byLines && <FileView doc={doc} />}
      {view === 'doc' && doc.tooBig && byLines && <FileView doc={doc} />}
      {kept && canEdit && (
        <p class="doc-draft-note">
          Unsaved edits of this document are kept in this browser.{' '}
          <a class="doc-edit-btn" href={editPage} onClick={(e) => follow(e, () => onNavigate(editPage))}>
            Edit to continue
          </a>
        </p>
      )}
      <div
        ref={body}
        class={md ? `md${overlaid ? ' marked' : ''}${answerable ? ' qa-rw' : ''}` : 'code-file'}
        hidden={view === 'patch' || (view === 'marked' && diff?.current === false) || (!md && (!byLines || !!doc.tooBig))}
        dangerouslySetInnerHTML={{ __html: safeBody }}
      />
      {zoom && <ImageZoom img={zoom} onClose={() => setZoom(null)} />}
    </article>
  );
}

/** A file the page does not show by lines: an image, a PDF, a page, a player — or a download. */
function FileView({ doc }: { doc: DocPayload }) {
  const name = doc.rel.split('/').pop()!;
  const download = (why: string) => (
    <p class="file-download">
      {why} · {fileSize(doc.size)} ·{' '}
      <a href={doc.raw} download={name}>
        Download
      </a>
    </p>
  );
  if (doc.tooBig) return download('Too big to show');
  switch (doc.kind) {
    case 'image':
      return (
        <div class="file-view">
          <img class="file-image" src={doc.raw} alt={name} />
        </div>
      );
    case 'pdf':
      return <iframe class="file-frame" src={doc.raw} title={name} />;
    case 'html':
      // Passive: no script runs in it. Sandboxed here, and by the server's CSP.
      return <iframe class="file-frame" src={doc.raw} title={name} sandbox="" />;
    case 'video':
      return <video class="file-media" src={doc.raw} controls preload="metadata" />;
    case 'audio':
      return <audio class="file-media" src={doc.raw} controls preload="metadata" />;
    default:
      return download('A binary file');
  }
}

/**
 * Who wrote the file and who last touched it, as `first … last` — collapsed to one name when
 * they are the same person, which in a plan folder they usually are — with the age of the
 * file beside the name that created it. The line above already says when it last changed, so
 * together they read as "touched six days ago, started a month ago by Andrei".
 */
function Authors({ authors }: { authors: DocAuthors | null }) {
  if (!authors) return null;
  const { created, last } = authors;

  // Either half is enough to call it one person. The same human commits under two addresses
  // often enough (a job change, a second machine), and whatever the emails say, rendering
  // "Serg Parf … Serg Parf" is noise.
  const same = !created || created.email === last.email || created.name === last.name;

  return (
    <span class="who" title={`Last commit ${last.hash}, ${timeAgo(last.at)}`}>
      {created ? created.name : last.name}
      {created && (
        <span class="born" title={`Created ${new Date(created.at).toLocaleString()}`}>
          (<Ago at={created.at} flame={false} />)
        </span>
      )}
      {!same && (
        <>
          <span class="sep"> … </span>
          {last.name}
        </>
      )}
    </span>
  );
}

/** The History panel shown or hidden: one setting for every document, kept in localStorage like wide mode. */
const LS_HISTORY = 'mdhouse.history';
const loadHistoryOpen = (): boolean => {
  try {
    return localStorage.getItem(LS_HISTORY) !== '0';
  } catch {
    return true;
  }
};
const saveHistoryOpen = (open: boolean) => {
  try {
    localStorage.setItem(LS_HISTORY, open ? '1' : '0');
  } catch {
    /* a per-viewer convenience; fine without it */
  }
};

/**
 * Per-file git history: the last commits to this file, with their line counts. Who created it
 * is in the header, from the same response.
 *
 * The request is `Doc`'s — the header wants the authorship out of the same response — so this
 * only renders what arrived. The panel is open by default: waiting for a click bought nothing
 * but a click, since the document was already on screen by then. Hidden, it stays hidden for every
 * document until shown again.
 */
function History({
  shown,
  log,
  failed,
  activeRev,
  onPickRev,
  local,
  localOn,
  onPickLocal,
}: {
  /** The history part is shown; the uncommitted-changes row is not part of it. */
  shown: boolean;
  /** Uncommitted changes to the file: always shown, even with the panel hidden. */
  local: { added: number; removed: number; loading: boolean; at: number; isNew: boolean } | null;
  localOn: boolean;
  onPickLocal: () => void;
  log: HistoryPayload | null;
  failed: boolean;
  /** The revision the page is diffing, so the row that produced it can say so. */
  activeRev: string | null;
  onPickRev: (hash: string) => void;
}) {
  const [open, setOpen] = useState(loadHistoryOpen);
  useEffect(() => saveHistoryOpen(open), [open]);

  // Without a file history to show, only the uncommitted-changes row can remain.
  if (!shown && !local) return null;

  return (
    <section class="gitlog">
      {shown && (
        <div class="summary" role="button" tabIndex={0} aria-expanded={open} onClick={() => setOpen(!open)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpen(!open))}>
          <IconGit size={12} /> History
          {/* Its state, at a glance: a closed panel otherwise reads as an empty one. */}
          <span class="gitlog-state" title={open ? 'Shown — click to hide' : 'Hidden — click to show'}>
            {open ? <IconEye size={13} /> : <IconEyeOff size={13} />}
          </span>
        </div>
      )}
      {/* Outside the folding part: the panel's hide never hides work not yet committed. */}
      {local && (
        <button class="commit local" aria-pressed={localOn} title="Your uncommitted changes to this file" onClick={onPickLocal}>
          <div class="commit-subject">
            <span class="local-dot">🟠</span> {local.isNew ? 'Not committed yet' : 'Uncommitted changes'}
          </div>
          <div class="commit-meta">
            <Ago at={local.at} flame={false} />
            {!local.loading && (
              <span class="churn">
                <span class="plus">+{local.added}</span>
                <span class="minus">−{local.removed}</span>
              </span>
            )}
          </div>
        </button>
      )}

      {shown && open && (
        <>
      {!log && !failed && <div class="spinner" />}
      {failed && <p class="empty">git is unavailable here.</p>}
      {log && !log.commits.length && <p class="empty">Not committed yet.</p>}

      {log?.commits.map((c) => (
        // A row is a question — what did this commit do to this file? — so it is a button.
        <button
          class="commit"
          key={c.hash}
          aria-pressed={activeRev === c.hash}
          title={`What ${c.hash.slice(0, 8)} changed here`}
          onClick={() => onPickRev(c.hash)}
        >
          <div class="commit-subject">{c.subject}</div>
          <div class="commit-meta">
            <span class="who">{c.author}</span>
            <Ago at={c.date} flame={false} />
            <code>{c.hash.slice(0, 8)}</code>
            {c.added !== undefined && (
              <span class="churn">
                <span class="plus">+{c.added}</span>
                <span class="minus">−{c.deleted}</span>
              </span>
            )}
          </div>
        </button>
      ))}
        </>
      )}
    </section>
  );
}

/** The rendered element whose source line is closest to (but not past) `line`. */
function nearestByLine(root: HTMLElement, line: number): HTMLElement | null {
  let best: HTMLElement | null = null;
  let bestLine = -1;
  for (const el of root.querySelectorAll<HTMLElement>('[data-line]')) {
    const at = Number(el.dataset.line);
    if (at <= line && at > bestLine) {
      bestLine = at;
      best = el;
    }
  }
  return best;
}
