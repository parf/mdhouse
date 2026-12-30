import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { ApiError, api, isAdminDenial, type AbConfig, type AbInfo, type AdminState, type AuthorInfo, type RootInfo, type Settings as Options } from './api';
import type { AdminEntry } from './admin-entry';
import { IconTrash } from './icons';
import { abConfirmLine, spaceSummary, splitNames, syncDraft } from './ab-targets';
import { isViewer, switchConfirm, VIEWER_SIGN_IN, type InstanceMode } from './viewer-text';
import { ADD_PATH_MAX, accessBadge, accessMode, accessSource, addPathProblem, customName, groupProjects, modeTarget, removable, selectedProject, storedTitle } from './project-groups';
import { automationUrl } from './automation-model';
import { follow } from './PageHead';
import { SettingsNav, settingsUrl, usersUrl } from './SettingsNav';
import { StoredRwTag } from './viewer';
import { loadSign, saveSign } from './sign';

/** Where to start when nothing handles the edit link's URLs yet. */
const EDIT_HELP = `https://www.google.com/search?q=${encodeURIComponent(
  'linux xdg configure edit protocol to open files in my editor',
)}`;

/** Where a name comes from, for the hint under the name field. */
const AUTHOR_FROM: Record<AuthorInfo['source'], string> = { github: 'your GitHub login', cookie: 'this browser', prefs: 'settings', git: 'git', login: 'your login' };

interface Props {
  roots: RootInfo[];
  /** The live channel refreshes `roots`; this is only for an immediate re-read. */
  onChanged: () => void;
  gear?: preact.ComponentChildren;
  options: Options;
  onOptions: (o: Options) => void;
  /** A root's folder page, and moving there in the app. */
  rootUrl: (id: string) => string;
  go: (url: string) => void;
  /** What the latest `#admin=` sign-in link came to, if there was one. */
  entry: { outcome: AdminEntry };
  admin: AdminState | null;
  refreshAdmin: (clear?: boolean) => Promise<void>;
  /** The address's query: `?tab=instance`, `?project=<id>`; Projects otherwise. */
  search?: string;
  /** The project on screen elsewhere: Projects opens on it. */
  rootId?: string;
  /** Reopen Add project when the picker requests it from an already open Settings page. */
  addProjectRequest: number;
}

const SAVE_STALE = 'This project changed since it was shown. Check it and save again.';
const MODE_STALE = 'This project changed since it was shown. Check its access and choose again.';
const AB_STALE = "This project's Agent Bus settings changed since they were shown. Check them and save again.";
const AB_OFF_HINT = 'Enable the Agent Bus integration: mdhouse --agent-bus';
const ADD_SERVED = 'That folder is already served — it is shown above. Nothing changed.';
const ADD_STALE = 'mdhouse settings changed meanwhile, so nothing was added. Check and add again.';

/** The access a save keeps: the mode set for it; auto-RW stays conditional and is never made explicit. */
function savedAccess(root: RootInfo): string {
  const mode = accessMode(root);
  if (mode === 'rw') return 'read and write — set for this project';
  if (mode === 'ro') return 'read-only — set for this project';
  if (root.writable) return 'read-only; writable only while an auto-RW path covers it';
  return 'read-only';
}

/** What a mode change does, for its confirmation. */
function modeChange(root: RootInfo, to: 'rw' | 'ro', viewer: boolean): string {
  if (viewer) {
    const stored = accessMode(root) === 'rw' ? 'read and write' : 'read-only';
    return `Store project ${root.name} as ${to === 'ro' ? 'read-only' : 'read and write'}?\n\nFolder: ${root.path}\nStored now: ${stored}\n\nThis mdhouse is a Viewer: the project stays read-only; the stored mode takes effect in Workspace.`;
  }
  const now = `${root.writable ? 'read and write' : 'read-only'} — ${accessSource(root)}`;
  const after = to === 'ro' ? 'read-only, whatever auto-RW covers' : 'read and write';
  const lasts = root.saved ? 'Kept on every start.' : 'Lasts until mdhouse stops, unless the project is saved.';
  return `Make project ${root.name} ${to === 'ro' ? 'read-only' : 'read and write'}?\n\nFolder: ${root.path}\nNow: ${now}\nAfter: ${after}\n\n${lasts} Project files stay unchanged.`;
}

/** A folder's own name: the last part of its path. */
const folderName = (path: string) => path.split('/').filter(Boolean).pop() ?? path;

/** How to become the administrator — said wherever a control needs it. */
const NEEDS_ADMIN = 'Needs the administrator: run mdhouse admin in a terminal on this computer';
const SESSION_ENDED = 'run  mdhouse admin --workspace from cli';
/** The way back from Viewer, said before the switch and in its confirmation. */
const RECOVER = 'mdhouse admin --workspace';
const VIEWER_SWITCH = `Switch to Viewer?\n\nEvery project becomes read-only for everyone, including you: ticks, answers, edits, commits, marks and Agent Bus sends are refused and their controls disappear. This browser stops being the local administrator. Each project keeps its own RW/RO setting.\n\nTo switch back, run in a terminal on this computer:\n  ${RECOVER}`;

/** Only a failed sign-in needs a note: a successful one shows as the state itself. */
const ENTRY_NOTE: Partial<Record<AdminEntry, string>> = {
  invalid: '❌ That sign-in link is invalid, expired or already used. Run mdhouse admin for a new one.',
  failed: '❌ The sign-in did not reach mdhouse. Run mdhouse admin for a new link.',
};

/**
 * Settings. The Projects mdhouse serves — chosen and shown here, with what the server lets be
 * changed — then this browser's own setting, then the instance-wide ones.
 *
 * Adding takes a folder's full path and an access the administrator chooses; the server checks the
 * folder. Nothing completes or lists paths here — `mdhouse <dir>` in a terminal can.
 */
export function Settings({ roots, onChanged, gear, options, onOptions, rootUrl, go, entry, admin, refreshAdmin, search = '', rootId, addProjectRequest }: Props) {
  const [signOn, setSignOn] = useState(loadSign);
  const params = new URLSearchParams(search);
  const tab = params.get('tab') === 'instance' ? 'instance' : 'projects';
  const [busy, setBusy] = useState<string | null>(null);
  const [adminError, setAdminError] = useState('');
  const isAdmin = admin?.admin === true;
  const viewer = isViewer(options);
  // Add project is closed until asked for — `/settings#add-project` (the project chooser's Add new Project) opens it,
  // the form in sight and its path field focused once it is usable.
  const [addOpen, setAddOpen] = useState(() => location.hash === '#add-project');
  useEffect(() => {
    if (location.hash === '#add-project') setAddOpen(true);
  }, [addProjectRequest]);
  useEffect(() => {
    if (location.hash !== '#add-project' || tab !== 'projects' || !addOpen || admin === null) return;
    const form = document.getElementById('add-project');
    form?.scrollIntoView({ block: 'center' });
    form?.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus();
  }, [addProjectRequest, addOpen, admin, tab]);
  /** The refusal's text; an administrator denial also turns the protected controls off. */
  const refused = (err: unknown): string => {
    if (!isAdminDenial(err)) return (err as Error).message;
    void refreshAdmin(true);
    return SESSION_ENDED;
  };
  const signOut = async () => {
    setAdminError('');
    try {
      await api.adminLogout();
    } catch (err) {
      setAdminError((err as Error).message);
    }
    await refreshAdmin(true);
  };
  // The edit scheme as typed; saved on Enter or leaving the field, put back when the server refuses it.
  const [scheme, setScheme] = useState(options.editScheme);
  const [schemeError, setSchemeError] = useState<string | null>(null);
  useEffect(() => setScheme(options.editScheme), [options.editScheme]);
  // This browser's author name: saved on Enter or leaving the field; empty clears it.
  const [author, setAuthor] = useState<AuthorInfo | null>(null);
  const [authorDraft, setAuthorDraft] = useState('');
  const [authorError, setAuthorError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api.author().then(
      (a) => {
        if (!live) return;
        setAuthor(a);
        setAuthorDraft(a.cookie ?? '');
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  const saveAuthor = async () => {
    setAuthorError(null);
    if (!author || authorDraft.trim() === (author.cookie ?? '')) return setAuthorDraft(author?.cookie ?? '');
    try {
      const a = await api.setAuthor(authorDraft);
      setAuthor(a);
      setAuthorDraft(a.cookie ?? '');
    } catch (err) {
      setAuthorDraft(author.cookie ?? '');
      setAuthorError((err as Error).message);
    }
  };
  const saveScheme = async () => {
    setSchemeError(null);
    if (scheme.trim().replace(/:+$/, '').toLowerCase() === options.editScheme) return setScheme(options.editScheme);
    try {
      onOptions(await api.setSettings({ editScheme: scheme }));
    } catch (err) {
      if (!isAdminDenial(err)) setScheme(options.editScheme);
      setSchemeError(refused(err));
    }
  };
  const [error, setError] = useState('');
  const last = removable(roots).length === 1;
  // The project whose details show: the address's `?project=`, else the one on screen, else the first.
  const project = selectedProject(roots, params.get('project') ?? rootId ?? null);
  const pick = (id: string) => go(settingsUrl('projects', id));
  const projectGroups = groupProjects(roots);

  // The project's own name as typed, saved on Enter or leaving the field; a refusal keeps it to fix or retry.
  const ownName = project ? (customName(project) ?? '') : '';
  const [nameDraft, setNameDraft] = useState(ownName);
  const [nameError, setNameError] = useState('');
  useEffect(() => {
    setNameDraft(ownName);
    setNameError('');
  }, [project?.id, ownName]);
  const saveName = async () => {
    if (!project || project.kind === 'reference' || nameDraft.trim() === ownName) return;
    setNameError('');
    try {
      await api.setRootName(project.id, nameDraft);
      onChanged();
    } catch (err) {
      setNameError(refused(err));
    }
  };

  // A save confirms the stored name; one still being typed would be saved by the blur the click causes, after the confirmation.
  const nameDirty = nameDraft.trim() !== ownName;
  // The revision is taken before the Agent Bus settings are read: anything that changes after it was shown,
  // before or after that read, makes the save stale.
  const preparingSave = useRef(false);
  const save = async (root: RootInfo) => {
    const rev = (root as { saveRev?: unknown }).saveRev;
    if (typeof rev !== 'string' || nameDirty || preparingSave.current || busy !== null) return;
    preparingSave.current = true;
    setBusy(root.id);
    setError('');
    try {
      // Read now, not the copy on screen: the confirmation names what the save carries. It reaches no bus.
      let ab: string;
      try {
        ab = abConfirmLine((await api.abConfig()).roots[root.id]);
      } catch (err) {
        setError(`The Agent Bus settings could not be read — nothing was saved: ${(err as Error).message}`);
        return;
      }
      const name = customName(root) ?? `the folder's — ${folderName(root.path)}`;
      if (!confirm(`Save project ${root.name}?\n\nFolder: ${root.path}\nName: ${name}\nAccess: ${savedAccess(root)}\nAgent Bus: ${ab}\n\nmdhouse will serve it on every start. Project files stay unchanged.`)) return;
      await api.saveRoot(root.id, rev);
      onChanged();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.reason === 'stale') {
        setError(SAVE_STALE);
        onChanged();
      } else setError(refused(err));
    } finally {
      preparingSave.current = false;
      setBusy(null);
    }
  };

  // The mode is apart from the name: a name still being typed is saved by its own blur.
  const setMode = async (root: RootInfo) => {
    const to = modeTarget(root, viewer);
    const rev = (root as { accessRev?: unknown }).accessRev;
    if (!to || typeof rev !== 'string' || !confirm(modeChange(root, to, viewer))) return;
    setBusy(root.id);
    setError('');
    try {
      await api.setRootMode(root.id, to, rev);
      onChanged();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.reason === 'stale') {
        setError(MODE_STALE);
        onChanged();
      } else setError(refused(err));
    } finally {
      setBusy(null);
    }
  };

  // The folder to add, as typed, and its access: RW when ticked, else RO. A refusal keeps both; while any
  // project action is pending the form is off, so a success clears only what was sent.
  const [addPath, setAddPath] = useState('');
  const [addRw, setAddRw] = useState(false);
  const [addError, setAddError] = useState('');
  const addProblem = addPathProblem(addPath);
  // Set on entry, before the re-render that turns the form off: a second Enter or click sends nothing.
  const adding = useRef(false);
  const add = async () => {
    if (adding.current || !isAdmin || busy !== null || addProblem) return;
    adding.current = true;
    setBusy('add');
    setAddError('');
    try {
      const { id } = await api.addRoot(addPath, addRw ? 'rw' : 'ro');
      setAddPath('');
      setAddOpen(false);
      pick(id);
      setAddRw(false);
      onChanged();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.reason === 'served' && err.id) {
        pick(err.id);
        setAddError(ADD_SERVED);
      } else if (err instanceof ApiError && err.status === 409 && err.reason === 'stale') {
        setAddError(ADD_STALE);
        onChanged();
      } else setAddError(refused(err));
    } finally {
      adding.current = false;
      setBusy(null);
    }
  };

  // The stored Agent Bus settings: read without reaching any bus, again whenever the roots change.
  const [abConfig, setAbConfig] = useState<AbConfig | null>(null);
  const [abLoadError, setAbLoadError] = useState('');
  // A newer read, or a save's answer, supersedes an older read still on its way.
  const abSeq = useRef(0);
  const loadAb = () => {
    const seq = ++abSeq.current;
    return api.abConfig().then(
      (c) => {
        if (seq !== abSeq.current) return;
        setAbConfig(c);
        setAbLoadError('');
      },
      (err: Error) => seq === abSeq.current && setAbLoadError(err.message),
    );
  };
  useEffect(() => void loadAb(), [roots]);
  // The running agents, read from the bus when Settings opens with Agent Bus on, and again on request.
  const [abInfo, setAbInfo] = useState<AbInfo | null>(null);
  const [abChecking, setAbChecking] = useState(false);
  const [abCheckError, setAbCheckError] = useState('');
  const checkAb = async () => {
    if (abChecking) return;
    setAbChecking(true);
    setAbCheckError('');
    try {
      setAbInfo(await api.abInfo());
    } catch (err) {
      setAbCheckError((err as Error).message);
    } finally {
      setAbChecking(false);
    }
  };
  const abOn = !!abConfig?.enabled;
  useEffect(() => {
    if (abOn) void checkAb();
  }, [abOn]);
  const space = project ? abConfig?.roots[project.id] : undefined;
  // The project's own endpoint and default agents as typed; a refusal keeps them.
  const [abOpen, setAbOpen] = useState(false);
  const [endpointDraft, setEndpointDraft] = useState('');
  const [namesDraft, setNamesDraft] = useState('');
  const [abError, setAbError] = useState('');
  const storedEndpoint = space?.endpoint ?? '';
  const storedNames = (space?.default ?? []).join(' ');
  // New stored values move an untouched draft along and leave a typed one as it is; another project starts afresh.
  const abBase = useRef({ id: '', endpoint: '', names: '' });
  useEffect(() => {
    const base = abBase.current;
    const switched = base.id !== (project?.id ?? '');
    setEndpointDraft((d) => syncDraft(d, base.endpoint, storedEndpoint, switched));
    setNamesDraft((d) => syncDraft(d, base.names, storedNames, switched));
    abBase.current = { id: project?.id ?? '', endpoint: storedEndpoint, names: storedNames };
  }, [project?.id, storedEndpoint, storedNames]);
  useEffect(() => {
    setAbOpen(false);
    setAbError('');
  }, [project?.id]);
  const abDirty = endpointDraft.trim() !== storedEndpoint || splitNames(namesDraft).join(' ') !== storedNames;
  const abEditable = isAdmin && !!abConfig?.enabled && !!space && !space.error;
  const savingAb = useRef(false);
  // The project shown now: a save's answer touches the drafts and note only of the project it was for.
  const shownId = useRef(project?.id);
  shownId.current = project?.id;
  const saveAb = async (clear: boolean) => {
    if (!project || !space || !abEditable || savingAb.current || busy !== null) return;
    const endpoint = clear ? '' : endpointDraft.trim();
    const names = clear ? [] : splitNames(namesDraft);
    const dropped = splitNames(storedNames).filter((n) => !names.includes(n));
    if (!clear && splitNames(storedNames).length > 1 && dropped.length && !confirm(`Keep only ${names[0] ?? "the instance's default"} as the default agent of ${project.name}?\n\nNo longer a default: ${dropped.join(' ')}`)) return;
    if (space.hasCredential && endpoint !== storedEndpoint && !confirm(`${clear ? 'Clear' : 'Change'} the Agent Bus endpoint of ${project.name}?\n\nThe credential set on the server for ${storedEndpoint} is discarded with it.`)) return;
    savingAb.current = true;
    setBusy(project.id);
    setAbError('');
    try {
      const got = await api.setRootAb(project.id, endpoint, names, space.rev);
      ++abSeq.current;
      setAbConfig(got);
      // Saved: the drafts are what is stored now — if the reader is still on that project.
      if (shownId.current === project.id) {
        setEndpointDraft(got.roots[project.id]?.endpoint ?? '');
        setNamesDraft((got.roots[project.id]?.default ?? []).join(' '));
      }
      onChanged();
    } catch (err) {
      const message = err instanceof ApiError && err.status === 409 && err.reason === 'stale' ? AB_STALE : refused(err);
      if (shownId.current === project.id) setAbError(message);
      if (message === AB_STALE) void loadAb();
    } finally {
      savingAb.current = false;
      setBusy(null);
    }
  };

  const remove = async (root: RootInfo) => {
    const how = root.saved ? 'forget it and stop serving it' : 'stop serving it';
    if (!confirm(`Remove project ${root.name} (${root.path})?\n\nmdhouse will ${how}. Nothing on disk is touched.`)) return;
    setBusy(root.id);
    setError('');
    try {
      await api.removeRoot(root.id);
      onChanged();
    } catch (err) {
      setError(refused(err));
    } finally {
      setBusy(null);
    }
  };

  // The mode switch: the administrator only, after a confirmation that names what changes.
  const [modeBusy, setModeBusy] = useState(false);
  const [modeError, setModeError] = useState('');
  const mode: InstanceMode = viewer ? 'viewer' : 'workspace';
  const switchMode = async (to: InstanceMode) => {
    const question = to === 'viewer' ? VIEWER_SWITCH : switchConfirm(mode, to);
    if (!question || modeBusy || !isAdmin || !confirm(question)) return;
    setModeBusy(true);
    setModeError('');
    try {
      onOptions(await api.setSettings({ mode: to }));
      onChanged();
    } catch (err) {
      setModeError(refused(err));
    } finally {
      setModeBusy(false);
    }
  };

  const authorCard = (
    <>
        {author && viewer && (
          <p class="settings-hint">
            Your name: <b>{author.name}</b> <Info label="About your name">Signs your replies and quotes. A Viewer writes none, so it is shown, not edited.</Info>
          </p>
        )}
        {author && !viewer && (
          <div class="settings-option">
            <label class="settings-scheme-field">
              <b>Your name</b>
              <Info label="About your name">
                Signs your replies and quotes as <code>👤{author.name}</code>. Kept in this browser only. A label, not a login: it grants no
                access. {author.cookie ? 'Empty: back to the default.' : `Now taken from ${AUTHOR_FROM[author.source]}; type to override.`}
              </Info>
              <input
                class="settings-scheme"
                type="text"
                value={authorDraft}
                placeholder={author.cookie ? '' : author.name}
                maxLength={64}
                spellcheck={false}
                autocomplete="off"
                aria-label="Your author name in this browser"
                onInput={(e) => setAuthorDraft((e.target as HTMLInputElement).value)}
                onBlur={saveAuthor}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
            </label>
            {authorError && <span class="settings-error">{authorError}</span>}
          </div>
        )}
        {author && !viewer && (
          <div class="settings-option">
            <label>
              <input
                type="checkbox"
                checked={signOn}
                onChange={(e) => {
                  const on = (e.target as HTMLInputElement).checked;
                  setSignOn(on);
                  saveSign(on);
                }}
              />{' '}
              Sign my replies and quotes
            </label>{' '}
            <Info label="About signing">
              A reply, comment or verdict note starts with <code>👤{author.name}</code>; an added quote is <code>&gt; **{author.name}:** …</code>. Kept in this browser only.
            </Info>
          </div>
        )}
    </>
  );

  const linkTo = (url: string, text: preact.ComponentChildren, cls?: string) => (
    <a class={cls} href={url} onClick={(e) => follow(e, () => go(url))}>
      {text}
    </a>
  );
  // Who this browser is to mdhouse — one line above every tab, not a block of its own.
  const adminLine = (
    <div class="settings-adminbar" role="status">
      {admin?.admin && admin.local ? (
        <span>
          <b>Administrator</b>{' '}
          <Info label="Why you are the administrator">
            This request reaches mdhouse from this computer: no users are configured, and mdhouse sees it coming from loopback (this
            computer, or a proxy on it). Such a request is the administrator. Configure users to require a sign-in.
          </Info>
        </span>
      ) : admin?.admin ? (
        <span>
          <b>Administrator</b> — signed in
          {admin.expiresAt !== undefined && <> until {new Date(admin.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</>}{' '}
          <button type="button" class="admin-logout linklike" onClick={() => void signOut()}>
            Sign out
          </button>
        </span>
      ) : (
        admin && (
          <span>
            Not signed in · shared settings are read-only{' '}
            <Info label="How to sign in">
              Changing shared settings or managing projects requires the administrator. Run <code>mdhouse admin</code> in a terminal on this
              computer and open the link it prints: it works once, within 60 s.
            </Info>
          </span>
        )
      )}
      {ENTRY_NOTE[entry.outcome] && !isAdmin && <span class="settings-error">{ENTRY_NOTE[entry.outcome]}</span>}
      {adminError && <span class="settings-error">{adminError}</span>}
    </div>
  );

  // File access in one line: the Allow editing switch, then where that comes from — said once.
  const accessCell = (p: RootInfo) =>
    p.kind === 'reference' ? (
      <span class="tag">read-only</span>
    ) : viewer && !isAdmin ? (
      <StoredRwTag root={p} tag />
    ) : viewer ? (
      <span class="project-access">
        <button type="button" role="switch" aria-checked={accessMode(p) === 'rw'} class="project-mode stored" disabled={busy !== null || !modeTarget(p, true)} onClick={() => void setMode(p)} title={storedTitle(p)}>
          <span class="knob" aria-hidden="true" /> Allow editing
        </button>{' '}
        stored — takes effect in Workspace
      </span>
    ) : (
      <span class="project-access">
        <button
          type="button"
          role="switch"
          aria-checked={p.writable}
          class="project-mode"
          disabled={!isAdmin || busy !== null || !modeTarget(p)}
          onClick={() => void setMode(p)}
          title={!isAdmin ? NEEDS_ADMIN : !modeTarget(p) ? 'Cannot be changed here' : p.writable ? 'Make it read-only' : 'Make it read and write'}
        >
          <span class="knob" aria-hidden="true" /> Allow editing
        </button>{' '}
        {accessSource(p)}
      </span>
    );

  const projectsTab = (
    <section class="settings-projects">
      <div class="projects-pane">
        <nav class="project-list" aria-label="Projects">
          {projectGroups.map((group) => (
            <div class="project-group" key={group.key}>
              <h3>{group.title}</h3>
              {group.roots.map((root) => (
                <a
                  key={root.id}
                  class="project-pick"
                  href={settingsUrl('projects', root.id)}
                  aria-current={project?.id === root.id ? 'true' : undefined}
                  onClick={(e) => follow(e, () => pick(root.id))}
                  title={root.path}
                >
                  <span class="name">{root.name}</span>
                  {!viewer && accessBadge(root) && <span class="tag ro" title="Read-only">RO</span>}
                  {viewer && <StoredRwTag root={root} tag />}
                </a>
              ))}
            </div>
          ))}
        </nav>
        {project && roots.length > 1 && (
          <label class="project-picker">
            <span>Project</span>
            <select class="ab-select" value={project.id} onChange={(e) => pick(e.currentTarget.value)}>
              {projectGroups.map((group) => (
                <optgroup key={group.key} label={group.title}>
                  {group.roots.map((root) => (
                    <option key={root.id} value={root.id}>
                      {root.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        )}
        {project && (
          <div class="project-detail" role="region" aria-label={`Project ${project.name}`}>
            <header class="project-detail-heading">
              <h3>{linkTo(rootUrl(project.id), project.name, 'name')}</h3>
              {project.kind !== 'reference' && (
                <button
                  type="button"
                  class="icon-btn danger project-remove"
                  aria-label={`Remove Project ${project.name}`}
                  disabled={!isAdmin || last || busy !== null}
                  onClick={() => void remove(project)}
                  title={!isAdmin ? NEEDS_ADMIN : last ? 'The last project cannot be removed — mdhouse would have nothing to serve' : `Remove Project ${project.name}`}
                >
                  <IconTrash size={14} />
                </button>
              )}
            </header>
            {isAdmin && options.hiddenProjects?.filter(p => p.id === project.id).map(p => (
              <p key={p.id} class="settings-error" role="alert">⚠ Project hidden by <code>{p.rule}</code> in Instance → Hidden files.</p>
            ))}
            <dl class="project-facts">
              <dt>Folder</dt>
              <dd class="path" title={project.path}>
                {project.path}
              </dd>
              {(!viewer || isAdmin || accessMode(project) === 'rw') && (
                <>
                  <dt>
                    File access{' '}
                    <Info label="About file access">
                      <b>Allow editing</b> on: pages can be edited and saved. Off: view only.
                      {!project.saved && ' Unsaved project: the choice lasts until mdhouse stops.'} From a terminal: <code>mdhouse &lt;dir&gt; -p --rw</code>{' '}
                      adds a project kept on every start, with write access.
                    </Info>
                  </dt>
                  <dd>{accessCell(project)}</dd>
                </>
              )}
              <dt>
                Startup{' '}
                <Info label="About startup">
                  Saved: served on every start. Unsaved: served until mdhouse stops — <b>Save project</b> keeps it.
                </Info>
              </dt>
              <dd>
                {project.kind === 'reference' ? (
                  <span class="tag" title="mdhouse's own documentation — served on every start, read-only">
                    reference — always served
                  </span>
                ) : project.saved ? (
                  <span class="project-kept-default">served on every start</span>
                ) : (
                  <span class="project-kept">
                    <button
                      type="button"
                      class="project-save"
                      disabled={!isAdmin || nameDirty || busy !== null || typeof project.saveRev !== 'string'}
                      onClick={() => void save(project)}
                      title={!isAdmin ? NEEDS_ADMIN : nameDirty ? 'Finish editing the name first' : 'Save it: serve it on every start'}
                    >
                      Save project
                    </button>{' '}
                    unsaved — served until mdhouse stops
                  </span>
                )}
              </dd>
            </dl>
            {project.kind !== 'reference' && (
              <ul class="project-rows">
                <li>{linkTo(usersUrl({ project: project.id }), '👥 User Access')}</li>
                <li>{linkTo(automationUrl(project.id), 'Scheduled runs')}</li>
              </ul>
            )}
            {project.kind !== 'reference' && (
              <details class="project-more" open={nameDirty || !!nameError}>
                <summary>
                  Name <span class="settings-hint">{customName(project) ?? `the folder's — ${folderName(project.path)}`}</span>
                </summary>
                <form
                  class="project-name-field"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void saveName();
                  }}
                >
                  <input
                    class="settings-scheme project-name"
                    type="text"
                    value={nameDraft}
                    placeholder={folderName(project.path)}
                    maxLength={80}
                    spellcheck={false}
                    autocomplete="off"
                    aria-label={`Name of project ${project.name}`}
                    disabled={!isAdmin}
                    title={isAdmin ? undefined : NEEDS_ADMIN}
                    onInput={(e) => setNameDraft((e.target as HTMLInputElement).value)}
                  />
                  <button type="submit" disabled={!isAdmin || !nameDirty}>
                    Save
                  </button>
                  <button type="button" disabled={!nameDirty} onClick={() => setNameDraft(ownName)}>
                    Cancel
                  </button>
                  <span class="settings-hint">Shown instead of the folder name; empty: the folder name.{!project.saved && ' Unsaved project: kept until mdhouse stops.'}</span>
                  {nameError && <span class="settings-error">{nameError}</span>}
                </form>
              </details>
            )}
            {project.kind !== 'reference' && (
              <details class="project-more" open={abOpen} onToggle={(e) => setAbOpen((e.target as HTMLDetailsElement).open)}>
                <summary>
                  Agent Bus{' '}
                  <span class="settings-hint">{spaceSummary(space) ? <code class="project-ab-value">{spaceSummary(space)}</code> : "the instance's bus and default agent"}</span>
                </summary>
                {!abConfig ? (
                  <p class="settings-hint">{abLoadError || 'Loading the Agent Bus settings…'}</p>
                ) : (
                  <div class="project-ab-editor" role="group" aria-label={`Agent Bus for ${project.name}`}>
                    {!abConfig.enabled && <p class="settings-hint">{AB_OFF_HINT}</p>}
                    {space?.error && <p class="settings-error">The stored Agent Bus settings of this project cannot be used: {space.error}</p>}
                    <label class="settings-scheme-field">
                      <b>Endpoint</b>
                      <Info label="About the endpoint">
                        The Agent Bus this project talks to: a socket path or <code>http(s)://host:port</code>. Empty: the instance's bus.
                        {space?.hasCredential && ' A credential for it is set on the server; changing or clearing the endpoint discards it.'}
                      </Info>
                      <input
                        class="settings-scheme project-ab-endpoint"
                        type="text"
                        value={endpointDraft}
                        placeholder={abConfig.instance.endpoint ?? ''}
                        maxLength={1024}
                        spellcheck={false}
                        autocomplete="off"
                        aria-label={`Agent Bus endpoint of project ${project.name}`}
                        disabled={!abEditable || busy !== null}
                        title={isAdmin ? undefined : NEEDS_ADMIN}
                        onInput={(e) => setEndpointDraft((e.target as HTMLInputElement).value)}
                      />
                    </label>
                    <label class="settings-scheme-field">
                      <b>Default agent</b>
                      <Info label="About the default agent">
                        The agent a page in this project asks when the page names none with <code>&lt;!-- AB: name --&gt;</code>. Unset: the instance's
                        default agent. {!project.saved && 'Unsaved project: kept until mdhouse stops.'}
                      </Info>
                      <AgentSelect
                        class="project-ab-default"
                        value={splitNames(namesDraft)[0] ?? ''}
                        none={`instance default${abConfig.instance.default.length ? `: ${abConfig.instance.default.join(' ')}` : ''}`}
                        agents={abAgents(abInfo, [...splitNames(namesDraft), ...splitNames(storedNames)])}
                        extra={splitNames(namesDraft).slice(1)}
                        checked={abInfo?.enabled === true}
                        label={`Default agent of project ${project.name}`}
                        disabled={!abEditable || busy !== null}
                        title={isAdmin ? undefined : NEEDS_ADMIN}
                        onChange={setNamesDraft}
                      />
                    </label>
                    <div class="project-ab-actions">
                      <button type="button" class="project-ab-save" disabled={!abEditable || busy !== null || !abDirty} onClick={() => void saveAb(false)}>
                        Save
                      </button>
                      <button
                        type="button"
                        disabled={!abDirty || busy !== null}
                        onClick={() => {
                          setEndpointDraft(storedEndpoint);
                          setNamesDraft(storedNames);
                        }}
                      >
                        Cancel
                      </button>
                      <button type="button" class="project-ab-clear" disabled={!abEditable || busy !== null || !spaceSummary(space)} onClick={() => void saveAb(true)} title="Use the instance's bus and default agents">
                        Use instance defaults
                      </button>
                    </div>
                    {abError && <span class="settings-error">{abError}</span>}
                  </div>
                )}
              </details>
            )}
            {last && isAdmin && project.kind !== 'reference' && <p class="settings-hint">Keep at least one project.</p>}
          </div>
        )}
      </div>
      {error && <p class="settings-error">{error}</p>}
      <details class="project-add-box" open={addOpen} onToggle={(e) => setAddOpen((e.target as HTMLDetailsElement).open)}>
        <summary>Add project</summary>
        <form
          id="add-project"
          class="project-add"
          aria-label="Add project"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <label class="project-add-field">
            <span>
              Folder path{' '}
              <Info label="About adding a project">
                Enter an existing folder's full path, like <code>/home/me/notes</code>. It is served for this session; <b>Save project</b> in
                the project keeps it across restarts.
              </Info>
            </span>
            <input
              class="settings-scheme project-add-path"
              type="text"
              value={addPath}
              placeholder="/full/path/to/folder"
              maxLength={ADD_PATH_MAX}
              spellcheck={false}
              autocomplete="off"
              disabled={!isAdmin || busy !== null}
              title={isAdmin ? undefined : NEEDS_ADMIN}
              onInput={(e) => setAddPath((e.target as HTMLInputElement).value)}
            />
          </label>
          <div class="project-add-actions">
            {!viewer && (
              <label class="project-add-mode" title="Ticked: read and write; else read-only">
                <input type="checkbox" checked={addRw} disabled={!isAdmin || busy !== null} onChange={(e) => setAddRw((e.target as HTMLInputElement).checked)} /> Allow editing
              </label>
            )}
            <button
              type="submit"
              class="project-add-btn"
              disabled={!isAdmin || busy !== null || addProblem !== null}
              title={!isAdmin ? NEEDS_ADMIN : addProblem ?? `Serve this folder ${addRw ? 'read and write' : 'read-only'} until mdhouse stops`}
            >
              {addError ? 'Try again' : 'Add project'}
            </button>
          </div>
          {addPath && addProblem && <span class="settings-hint">{addProblem}</span>}
          {addError && <span class="settings-error">{addError}</span>}
        </form>
      </details>
    </section>
  );

  const instanceTab = (
    <>
      {author && (
        <section>
          <h2>Personal <span class="scope">this browser</span></h2>
          {authorCard}
        </section>
      )}
      <section>
        <h2>
          Documents <span class="scope">all projects</span>
        </h2>
        {/* One line: the option, then how to make it work. The link stays outside the label —
            inside one, a click can toggle the checkbox instead of opening the page. */}
        <div class="settings-option">
          <label>
            <input
              type="checkbox"
              disabled={!isAdmin}
              title={isAdmin ? undefined : NEEDS_ADMIN}
              checked={options.editLink}
              onChange={async (e) => {
                const editLink = (e.target as HTMLInputElement).checked;
                onOptions({ ...options, editLink });
                try {
                  onOptions(await api.setSettings({ editLink }));
                } catch (err) {
                  onOptions(options);
                  setError(refused(err));
                }
              }}
            />
            <span>
              <b>Edit link</b> — ✎ beside each title opens the file in your editor
            </span>
          </label>
          <Info label="About the edit link">
            The ✎ opens <code>{options.editScheme}:/full/path</code>, so your system needs a handler for <code>{options.editScheme}:</code> URLs —{' '}
            <a href={EDIT_HELP} target="_blank" rel="noopener noreferrer">
              how to set one up
            </a>
            . Another scheme, like <code>mdedit</code>, can open a different editor (e.g. Typora) than your usual <code>edit</code> one. Shared by
            every browser.
          </Info>
          {options.editLink && (
            <label class="settings-scheme-field">
              <b>Scheme</b>
              <input
                class="settings-scheme"
                type="text"
                disabled={!isAdmin}
                title={isAdmin ? undefined : NEEDS_ADMIN}
                value={scheme}
                spellcheck={false}
                autocapitalize="off"
                autocomplete="off"
                aria-label="Edit link URL scheme"
                onInput={(e) => setScheme((e.target as HTMLInputElement).value)}
                onBlur={saveScheme}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
            </label>
          )}
          {options.editLink && schemeError && <span class="settings-error">{schemeError}</span>}
        </div>
        {error && <p class="settings-error">{error}</p>}
      </section>
      {!viewer && !!options.autoRwPaths?.length && (
        <details class="settings-quiet">
          <summary>
            Auto-RW <span class="settings-hint">{options.autoRw ? 'on' : 'off'}</span>
          </summary>
          <div class="settings-option">
            <label>
              <input
                type="checkbox"
                disabled={!isAdmin}
                title={isAdmin ? undefined : NEEDS_ADMIN}
                checked={options.autoRw}
                onChange={async (e) => {
                  const autoRw = (e.target as HTMLInputElement).checked;
                  onOptions({ ...options, autoRw });
                  try {
                    onOptions(await api.setSettings({ autoRw }));
                    onChanged();
                  } catch (err) {
                    onOptions(options);
                    setError(refused(err));
                  }
                }}
              />
              <span>
                Folders under{' '}
                {options.autoRwPaths.map((p, i) => (
                  <>
                    {i > 0 && ', '}
                    <code>{p}</code>
                  </>
                ))}{' '}
                are writable.
              </span>
            </label>
            <Info label="About Auto-RW">
              Projects under these folders open with write access unless set to RO. The folders are set from a terminal:{' '}
              <code>mdhouse --auto-rw &lt;path,…&gt;</code>
            </Info>
          </div>
        </details>
      )}
      <details class="settings-quiet">
        <summary>
          Agent Bus <span class="settings-hint">{abConfig ? (abConfig.enabled ? 'on' : 'off') : '…'}</span>
        </summary>
        <AgentBusSettings
          isAdmin={isAdmin}
          refused={refused}
          config={abConfig}
          onConfig={() => void loadAb()}
          info={abInfo}
          checking={abChecking}
          checkError={abCheckError}
          onCheck={() => void checkAb()}
        />
      </details>
      {isAdmin && options.hiddenProjects?.map(({ id, rule }) => (
        <p key={id} class="settings-error" role="alert">⚠ Project <b>{id}</b> hidden by <code>{rule}</code>.</p>
      ))}
      {options.hiddenFilesInvalid ? (
        <p role="alert" class="settings-error">⚠ Fix hiddenFiles in prefs.json before saving settings. Use file names or absolute paths.</p>
      ) : isAdmin && (
        <details class="settings-quiet">
          <summary>Hidden files <span class="settings-hint">all projects</span></summary>
          {options.hiddenFiles ? (
            <HiddenFileSettings options={options} onOptions={onOptions} refused={refused} />
          ) : (
            <p class="settings-hint">Open Settings directly on the host to manage hidden files. A proxy cannot verify a local administrator.</p>
          )}
        </details>
      )}
      <section class="settings-mode danger-zone" aria-label="Danger zone">
        <h2>Danger zone</h2>
        <p>
          Mode: <b>{mode === 'workspace' ? 'Workspace' : 'Viewer'}</b> — {mode === 'workspace' ? 'each project is writable by its own RW/RO setting.' : 'every project is read-only for everyone.'}
        </p>
        {mode === 'workspace' && (
          <p class="settings-hint">
            Viewer makes every project read-only for everyone and this browser stops being the local administrator. To come back, run{' '}
            <code>{RECOVER}</code> in a terminal on this computer.
          </p>
        )}
        <button
          type="button"
          class={viewer ? 'mode-btn' : 'mode-btn danger'}
          disabled={!isAdmin || modeBusy}
          title={!isAdmin ? NEEDS_ADMIN : undefined}
          onClick={() => void switchMode(viewer ? 'workspace' : 'viewer')}
        >
          {viewer ? 'Switch to Workspace' : 'Switch to Viewer'}
        </button>
        {viewer && !isAdmin && (
          <p class="settings-hint">
            {VIEWER_SIGN_IN[0]}
            <code>{VIEWER_SIGN_IN[1]}</code>
            {VIEWER_SIGN_IN[2]}
          </p>
        )}
        {modeError && <p class="settings-error">{modeError}</p>}
      </section>
    </>
  );

  return (
    <div class="settings">
      <header class="home-head">
        <h1>Settings</h1>
        <span class="head-gear">{gear}</span>
      </header>
      <SettingsNav current={tab} go={go} />
      {adminLine}
      {tab === 'instance' ? instanceTab : projectsTab}
    </div>
  );
}

/**
 * An ⓘ whose help shows on mouseover or keyboard focus, and toggles on a click or tap, Enter or Space;
 * Escape hides it. The help is the control's accessible description. A click on it never reaches an
 * enclosing label, so it does not move focus to that label's field; a link inside the help still works.
 */
export function Info({ children, label = 'Help' }: { children: preact.ComponentChildren; label?: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const toggle = () => {
    setDismissed(false);
    setOpen((v) => !v);
  };
  return (
    <span
      class={`info${open ? ' open' : ''}${dismissed ? ' dismissed' : ''}`}
      tabIndex={0}
      role="button"
      aria-label={label}
      aria-expanded={open}
      aria-describedby={id}
      onClick={(e) => {
        if ((e.target as Element).closest('a')) return;
        e.preventDefault();
        e.stopPropagation();
        toggle();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setOpen(false);
          setDismissed(true);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggle();
        }
      }}
      onMouseLeave={() => setDismissed(false)}
      onBlur={() => {
        setOpen(false);
        setDismissed(false);
      }}
    >
      <span class="info-tip" role="tooltip" id={id}>
        {children}
      </span>
    </span>
  );
}

/** The agents to choose from: the running ones, plus the chosen ones even when they are not running. */
function abAgents(info: AbInfo | null, chosen: readonly string[]) {
  const running = info?.enabled ? info.agents : [];
  return [
    ...running.filter((a) => a.alive || chosen.includes(a.name)),
    ...chosen.filter((n) => !running.some((a) => a.name === n)).map((name) => ({ name, descr: '', alive: false })),
  ];
}

/** One agent out of `agents`, or none (`''`); an agent not running is marked once the list is checked. */
function AgentSelect(props: {
  class: string;
  value: string;
  none: string;
  agents: readonly { name: string; descr: string; alive: boolean }[];
  checked: boolean;
  label: string;
  disabled: boolean;
  title?: string;
  /** Further stored names beyond the shown one: listed, since a pick keeps only one. */
  extra?: readonly string[];
  onChange: (name: string) => void;
}) {
  const select = (
    <select
      class={`ab-select ${props.class}`}
      value={props.value}
      aria-label={props.label}
      disabled={props.disabled}
      title={props.title}
      onChange={(e) => props.onChange((e.target as HTMLSelectElement).value)}
    >
      <option value="">— {props.none} —</option>
      {props.agents.map((a) => (
        <option key={a.name} value={a.name}>
          {a.name}
          {props.checked && !a.alive ? ' — not running' : ''}
          {a.descr ? ` · ${a.descr}` : ''}
        </option>
      ))}
    </select>
  );
  if (!props.extra?.length) return select;
  return (
    <>
      {select}
      <span class="settings-hint">
        also {props.extra.join(' ')} — a new pick keeps only one
      </span>
    </>
  );
}

/** The Agent Bus section: off — how to turn it on; on — the connection, and the default agent. */
/**
 * The instance's Agent Bus settings: the connection, the default agent (one, from the running agents) and the
 * names filter. The agent list comes from the parent, read when Settings opens and on "Check again".
 */
function AgentBusSettings({
  isAdmin,
  refused,
  config,
  onConfig,
  info,
  checking,
  checkError,
  onCheck,
}: {
  isAdmin: boolean;
  refused: (err: unknown) => string;
  config: AbConfig | null;
  onConfig: () => void;
  info: AbInfo | null;
  checking: boolean;
  checkError: string;
  onCheck: () => void;
}) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const stored = config?.instance.filter ?? [];
  const [filter, setFilter] = useState<string | null>(null);
  useEffect(() => setFilter(stored.join('\n')), [stored.join('\n')]);
  const defaults = config?.instance.default ?? [];
  // The pick shown until the stored settings catch up, so the select does not snap back while saving.
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => setPicked(null), [defaults.join(' ')]);

  const saveFilter = async () => {
    if (saving || !isAdmin || filter === null) return;
    setSaving(true);
    setError('');
    try {
      await api.abFilter(filter.split('\n'));
      onConfig();
      onCheck();
    } catch (err) {
      setError(refused(err));
    } finally {
      setSaving(false);
    }
  };

  const setDefault = async (names: string[]) => {
    if (saving || !isAdmin || !config?.enabled) return;
    setSaving(true);
    setError('');
    try {
      await api.abDefault(names);
      onConfig();
    } catch (err) {
      setPicked(null);
      setError(refused(err));
    } finally {
      setSaving(false);
    }
  };

  const checked = info?.enabled === true;

  return (
    <section class="settings-ab">
      <h2>
        Agent Bus <span class="scope">all projects</span>
      </h2>
      {(error || checkError) && <p class="settings-error">{error || checkError}</p>}
      {config && !config.enabled && (
        <p class="settings-hint">
          Enable the Agent Bus integration: <code>mdhouse --agent-bus</code>
        </p>
      )}
      {config?.instance.attach && (
        <p class="settings-hint ab-attach">
          {config.instance.attach.managed ? 'Attach to the local assistant: ' : "mdhouse's automatic local session — not set up yet. Its attach command: "}
          <code>{config.instance.attach.command}</code>
        </p>
      )}
      {config?.enabled && (
        <>
          <p class="settings-hint">
            <code>{config.instance.endpoint}</code>
            {info?.enabled && <> · {info.connected ? '✅ connected' : `❌ not connected: ${info.error}`} · as <code>{info.me}</code></>}{' '}
            <button type="button" class="ab-check" disabled={checking} onClick={onCheck}>
              {checking ? 'Checking…' : checked ? 'Check again' : 'Check connection, list agents'}
            </button>
          </p>
          <p>
            <b>Default agent</b>{' '}
            <Info label="About the default agent">
              The agent a page asks when it names none with <code>&lt;!-- AB: name --&gt;</code> and its project sets no default agent of its
              own.
            </Info>
          </p>
          <AgentSelect
            class="ab-default"
            value={picked ?? defaults[0] ?? ''}
            none="none"
            agents={abAgents(info, defaults)}
            extra={picked === null ? defaults.slice(1) : []}
            checked={checked}
            label="Default agent of every project without its own"
            disabled={saving || !isAdmin}
            title={isAdmin ? undefined : NEEDS_ADMIN}
            onChange={(name) => {
              if (defaults.length > 1 && !confirm(`Keep only ${name || 'no agent'} as the default agent?\n\nNo longer a default: ${defaults.filter((n) => n !== name).join(' ')}`)) {
                setPicked(null);
                return;
              }
              setPicked(name);
              void setDefault(name ? [name] : []);
            }}
          />
          {info?.enabled && info.connected && !info.agents.some((a) => a.alive) && <p class="settings-hint">No agent is running</p>}
          <p>
            <b>Names filter</b>{' '}
            <Info label="About the names filter">
              Which agents the lists show: one regex per line, matched against the name without its <code>#</code> (<code>^claude</code> shows{' '}
              <code>#claude/…</code>). Empty: all agents. A default agent is always shown.
            </Info>
          </p>
          <textarea
            class="ab-filter"
            rows={4}
            spellcheck={false}
            value={filter ?? ''}
            onInput={(e) => setFilter((e.target as HTMLTextAreaElement).value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void saveFilter();
              }
            }}
          />
          <div>
            <button
              type="button"
              class="ab-filter-save"
              disabled={saving || !isAdmin || filter === stored.join('\n')}
              onClick={() => void saveFilter()}
              title={isAdmin ? 'Save — Ctrl+Enter' : NEEDS_ADMIN}
            >
              Save filter
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function HiddenFileSettings({ options, onOptions, refused }: Pick<Props, 'options' | 'onOptions'> & { refused: (error: unknown) => string }) {
  const stored = options.hiddenFiles!.join('\n');
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const changed = draft !== null && draft !== stored;
  const save = async () => {
    if (!changed || saving) return;
    const hiddenFiles = draft.split('\n');
    const removed = options.hiddenFiles!.filter(rule => !hiddenFiles.includes(rule));
    if (removed.length && !confirm(`Removing these rules may expose files in every project:\n\n${removed.join('\n')}\n\nSave changes?`)) return;
    setSaving(true);
    setError('');
    try {
      onOptions(await api.setSettings({ hiddenFiles }));
      setDraft(null);
    } catch (err) {
      setError(refused(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <p>Always hidden <code>{options.alwaysHidden?.join(' · ')}</code></p>
      <p class="settings-hint">
        One file name or absolute path per line. <code>*</code> matches within a name, <code>**</code> spans zero or more folders.
        {' '}A folder hides everything inside it.
      </p>
      <textarea
        aria-label="Hidden file rules"
        class="ab-filter"
        rows={8}
        spellcheck={false}
        disabled={saving}
        value={draft ?? stored}
        onInput={e => setDraft(e.currentTarget.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void save();
          }
        }}
      />
      <div>
        <button type="button" class="ab-filter-save" disabled={saving || !changed} onClick={() => void save()} title="Save — Ctrl+Enter">
          Save rules
        </button>
        {error && <p class="settings-error" role="alert">⚠ {error}</p>}
      </div>
    </>
  );
}
