import { useEffect, useMemo, useState } from 'preact/hooks';
import { DELIVERY_DIR, latestIssues, REPORTS_DIR, type FlowStep, type IssuesState } from '../lib/flow-steps';
import { BRAINSTORM_FILE, brainstormFiles, PLANS_DIR, PROJECT_TEMPLATE } from '../lib/plan-dialog';
import { fileUrl } from '../lib/urls';
import { useAiTurn } from './ai-turn';
import { api, ApiError, type AbRootInfo } from './api';
import { resolveTargets } from './ab-targets';
import { follow } from './PageHead';
import { PlanNew } from './PlanNew';
import { settingsUrl } from './SettingsNav';

type Go = (url: string) => void;

/** Each step's button and what it does, for its tooltip. */
const STEP: Record<FlowStep, [label: string, tip: string]> = {
  detect: ['Detect issues', 'The AI reviews the commits since the last review and writes today’s issues file — never code'],
  resolve: ['Resolve issues', 'The AI does what you decided on the issues page and records each outcome there'],
  'docs-new': ['Write documentation', 'The AI writes the documentation the project lacks'],
  'docs-update': ['Update documentation', 'The AI finds docs the code no longer matches and proposes each fix as 💡'],
  report: ['Code review', 'The AI reviews every branch since the last review: what each person did, and errors as issues to triage'],
  'report-week': ['This week', 'The AI reviews every branch over the last 7 days: what each person did, and errors as issues to triage'],
  delivery: ['Feature delivery', 'The AI writes what landed on the main branch in the last 7 days — by feature and by person, for everyone'],
};

/** What may stop every AI button: the reader, the project, the bus, the agent. `none` = no default agent. */
export type AiBlock = string | 'none' | null;

/**
 * Run Flow's first screen: buttons grouped in sections — Plans · Issues · Docs · Work report. One click starts a step;
 * the AI writes its result as a page in the project. A button that cannot run says why.
 */
export function FlowSections({ rootId, files, blocked, aiOff, go }: {
  rootId: string;
  /** The project's files when its tree is loaded: brainstorms to resume, the newest issues file and report. */
  files: Array<{ rel: string; mtime: number }> | null;
  /** The reader or the project cannot start anything: a Viewer, Team access, a read-only project. */
  blocked: string | null;
  /** Only the AI is off for this reader: Team access. */
  aiOff: string | null;
  go: Go;
}) {
  const [info, setInfo] = useState<AbRootInfo | null>(null);
  const [infoError, setInfoError] = useState<string | null>(null);
  useEffect(() => {
    if (blocked || aiOff) return;
    let live = true;
    api.abRootInfo(rootId).then(
      (got) => live && setInfo(got),
      (err: Error) => live && setInfoError(err.message),
    );
    return () => {
      live = false;
    };
  }, [rootId, blocked, aiOff]);

  const targets = info?.enabled ? resolveTargets({ picked: null, named: [], spaceDefault: info.spaceDefault, instanceDefault: info.default, agents: info.agents }) : null;
  const ai: AiBlock =
    blocked ??
    aiOff ??
    (infoError
      ? infoError
      : !info
        ? 'Checking the Agent Bus…'
        : !info.enabled
          ? 'Ask AI is off — start mdhouse with --agent-bus'
          : info.connected === false
            ? 'The Agent Bus is not reachable'
            : !targets?.targets.length
              ? 'none'
              : targets.unavailable.length
                ? `Not running: ${targets.unavailable.join(', ')}`
                : null);
  const send = targets?.targets ?? [];

  const rels = useMemo(() => files?.map((f) => f.rel) ?? [], [files]);
  const issues = latestIssues(rels);
  const issuesAt = issues ? (files?.find((f) => f.rel === issues)?.mtime ?? 0) : 0;
  const report = useMemo(() => newest(rels, REPORTS_DIR), [rels]);
  const delivery = useMemo(() => newest(rels, DELIVERY_DIR), [rels]);

  return (
    <div class="flow-sections">
      {ai && ai !== 'Checking the Agent Bus…' && <AiNote block={ai} go={go} />}
      <section class="flow-section" aria-labelledby="flow-s-plans">
        <h2 id="flow-s-plans">Plans</h2>
        <Resume rootId={rootId} files={files} go={go} />
        {blocked ? (
          <p class="settings-hint">{blocked}</p>
        ) : (
          <>
            <PlanProject rootId={rootId} go={go} />
            <PlanNew rootId={rootId} go={go} />
          </>
        )}
      </section>

      <section class="flow-section" aria-labelledby="flow-s-issues">
        <h2 id="flow-s-issues">Issues</h2>
        <IssuesSection rootId={rootId} rel={issues} at={issuesAt} ai={ai} targets={send} go={go} />
      </section>

      <section class="flow-section" aria-labelledby="flow-s-docs">
        <h2 id="flow-s-docs">Docs</h2>
        <div class="flow-buttons">
          <StepButton rootId={rootId} step="docs-new" p={`${rootId}/`} ai={ai} targets={send} />
          <StepButton rootId={rootId} step="docs-update" p={`${rootId}/`} ai={ai} targets={send} />
        </div>
      </section>

      <section class="flow-section" aria-labelledby="flow-s-report">
        <h2 id="flow-s-report">Work report</h2>
        <div class="flow-buttons">
          <StepButton rootId={rootId} step="report" p={`${rootId}/`} ai={ai} targets={send} />
          <StepButton rootId={rootId} step="report-week" p={`${rootId}/`} ai={ai} targets={send} />
          {report && <FileLink rootId={rootId} rel={report} label="Latest code review" go={go} />}
        </div>
        <div class="flow-buttons">
          <StepButton rootId={rootId} step="delivery" p={`${rootId}/`} ai={ai} targets={send} />
          {delivery && <FileLink rootId={rootId} rel={delivery} label="Latest delivery report" go={go} />}
        </div>
      </section>
    </div>
  );
}

/** The newest `.md` under `dir` among project-relative paths (day files sort by name). */
const newest = (rels: string[], dir: string): string | null => rels.filter((r) => r.startsWith(`${dir}/`) && r.endsWith('.md')).sort().at(-1) ?? null;

/** Plan the project: the Project template's brainstorm, `Plans/project/BRAINSTORM.md` — made once, then opened. */
function PlanProject({ rootId, go }: { rootId: string; go: Go }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      go((await api.planNew(rootId, PROJECT_TEMPLATE, 'Project')).url);
    } catch (err) {
      if (err instanceof ApiError && err.reason === 'exists') go(fileUrl(rootId, `${PLANS_DIR}/project/${BRAINSTORM_FILE}`));
      else setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div class="flow-buttons flow-plan-project">
      <button type="button" class="flow-go" title="A brainstorm for the whole project's plan — Plans/README.md and Plans/TODO.md" disabled={busy} onClick={() => void open()}>
        Plan the project
      </button>
      {error && <span class="flow-error">{error}</span>}
    </div>
  );
}

function AiNote({ block, go }: { block: string; go: Go }) {
  const instance = settingsUrl('instance');
  return (
    <p class="flow-ai-note" role="status">
      {block === 'none' ? (
        <>
          No default agent for Ask AI —{' '}
          <a href={instance} onClick={(e) => follow(e, () => go(instance))}>
            set one up in Settings
          </a>
        </>
      ) : (
        block
      )}
    </p>
  );
}

function FileLink({ rootId, rel, label, go }: { rootId: string; rel: string; label: string; go: Go }) {
  const url = fileUrl(rootId, rel);
  return (
    <a class="flow-file" href={url} onClick={(e) => follow(e, () => go(url))}>
      {label} · <code>{rel.split('/').at(-1)!.replace(/\.md$/, '')}</code>
    </a>
  );
}

/** Unfinished brainstorms: the newest few under Plans/, each read as a page — finished ones drop out. */
function Resume({ rootId, files, go }: { rootId: string; files: Array<{ rel: string; mtime: number }> | null; go: Go }) {
  const [resume, setResume] = useState<Array<{ title: string; url: string }>>([]);
  const candidates = useMemo(() => (files ? brainstormFiles(files) : []), [files]);
  const key = candidates.join('\n');
  useEffect(() => {
    let live = true;
    void Promise.all(
      candidates.map(async (rel) => {
        try {
          const d = await api.doc(`${rootId}/${rel}`);
          if (!('html' in d) || !d.dialog || d.dialog.finished) return null;
          return { title: d.headings.find((h) => h.level === 1)?.text ?? rel.split('/')[1]!, url: fileUrl(rootId, rel) };
        } catch {
          return null;
        }
      }),
    ).then((got) => live && setResume(got.filter((r): r is { title: string; url: string } => !!r)));
    return () => {
      live = false;
    };
  }, [rootId, key]);
  if (!resume.length) return null;
  return (
    <ul class="flow-resume" aria-label="Unfinished brainstorms">
      {resume.map((r) => (
        <li key={r.url}>
          <a class="flow-go" href={r.url} onClick={(e) => follow(e, () => go(r.url))}>
            Resume {r.title}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Detect, then the newest issues file and how far it is triaged, then Resolve N — armed once something is triaged. */
function IssuesSection({ rootId, rel, at, ai, targets, go }: { rootId: string; rel: string | null; at: number; ai: AiBlock; targets: string[]; go: Go }) {
  const [state, setState] = useState<IssuesState | null>(null);
  useEffect(() => {
    setState(null);
    if (!rel) return;
    let live = true;
    api.doc(`${rootId}/${rel}`).then(
      (d) => live && setState('issues' in d && d.issues ? d.issues : null),
      () => live && setState(null),
    );
    return () => {
      live = false;
    };
  }, [rootId, rel, at]);

  const todo = state?.todo ?? 0;
  const why = !rel ? 'No issues file yet — Detect issues first' : !state ? null : todo ? null : 'Nothing triaged yet — ✓ / ✗ the issues on their page first';
  return (
    <>
      <div class="flow-buttons">
        <StepButton rootId={rootId} step="detect" p={`${rootId}/`} ai={ai} targets={targets} />
        {rel && <FileLink rootId={rootId} rel={rel} label="Latest issues" go={go} />}
      </div>
      {rel && state && (
        <p class="settings-hint flow-issues-state">
          {todo} to resolve · {state.open} untriaged{state.waitMe ? ` · ${state.waitMe} waiting on you` : ''}
        </p>
      )}
      <div class="flow-buttons">
        <StepButton rootId={rootId} step="resolve" p={rel ? `${rootId}/${rel}` : ''} ai={ai} targets={targets} label={todo ? `Resolve ${todo} issue${todo === 1 ? '' : 's'}` : undefined} off={why ?? (state ? null : 'Reading the issues file…')} />
      </div>
    </>
  );
}

/** One step's button: one turn in flight per project and step; "…" while the AI writes. */
function StepButton({ rootId, step, p, ai, targets, label, off = null }: { rootId: string; step: FlowStep; p: string; ai: AiBlock; targets: string[]; label?: string; off?: string | null }) {
  const { working, failed, start } = useAiTurn(`mdhouse.flowTurn.${rootId}.${step}`);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const why = ai === 'none' ? 'No default agent for Ask AI' : (ai ?? off);
  const run = async () => {
    if (sending || working || why) return;
    setSending(true);
    setError(null);
    try {
      const got = await api.abSend({ p, targets, action: 'flow', note: step });
      start({ job: got.job, targets });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };
  return (
    <span class="flow-step">
      <button type="button" class="flow-go" data-step={step} title={why ?? STEP[step][1]} disabled={!!why || sending || working} onClick={() => void run()}>
        {label ?? STEP[step][0]}
      </button>
      {working ? (
        <span class="flow-step-state" aria-live="polite">
          AI is writing<span class="ab-dots" aria-hidden="true" />
        </span>
      ) : failed ? (
        <span class="flow-step-state" aria-live="polite">
          No answer from the AI — it may still be writing; the page updates when it does
        </span>
      ) : off && !ai ? (
        <span class="flow-step-state">{off}</span>
      ) : null}
      {error && <span class="flow-error">{error}</span>}
    </span>
  );
}
