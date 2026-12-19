import { useRef, useState } from 'preact/hooks';
import { FlowApiError, flowApi } from './flow-api';
import { ApiError } from './api';
import { actionIds, assertionError, barOutcomes, flowReasonText, isTerminal, refusedNote, outcomeError, showsBar, type DocFlow, type FlowAction, type FlowOutcome, type FlowRunStatus } from './flow-model';
import { IconAlert } from './icons';
import { useViewer } from './viewer';

const api = flowApi();
const OUTCOME_LABEL: Record<FlowOutcome, string> = { complete: '✓ Done', blocked: '⛔ Blocked', failed: '✕ Failed' };
/** Where the run stands, in words; a finished run leads with its glyph. */
const STATUS_WORD: Record<FlowRunStatus, string> = {
  running: 'In progress',
  held: 'Held',
  complete: '✓ Done',
  blocked: '⛔ Blocked',
  failed: '✕ Failed',
  cancelled: 'Cancelled',
  partial: 'Partial',
  unsupported: 'Unsupported',
};

interface Props {
  flow: DocFlow;
  root: string;
  path: string;
  /** The run moved: the page reads it again. */
  onChanged: () => void;
}

/**
 * On a run document: where the run is, and the few things a person asserts to move it on. A required item still
 * waiting on a person carries the 3px action edge; the outcomes hang from the note as tabs, Cancel run at the far
 * right, and cancelling asks again with the note as its reason. Everything shown
 * comes from the server's reading of the run's own state (`doc.flow`), never from the document's markup.
 * A Viewer, or a run nobody can act on, has no bar.
 */
export function FlowBar({ flow, root, path, onChanged }: Props) {
  const viewer = useViewer();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const going = useRef(false);
  const ids = useRef(actionIds()).current;
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  if (viewer) return null;
  const refused = refusedNote(flow);
  if (refused)
    return (
      <section class="flow-bar refused" aria-label="Flow run">
        <p class="flow-error">
          <IconAlert size={15} />
          {refused}
        </p>
      </section>
    );
  if (!showsBar(flow)) return null;
  const open = !isTerminal(flow.status);
  const outcomes = barOutcomes(flow);

  const send = async (action: FlowAction) => {
    if (going.current) return;
    going.current = true;
    setBusy(true);
    setError(null);
    try {
      await api.event({ root, path, expectedVersion: flow.version, clientId: ids.idFor(JSON.stringify([root, path, flow.version, action])), action });
      ids.settle();
      setText('');
      setCancelling(false);
      onChanged();
    } catch (e) {
      if (!(e instanceof ApiError)) {
        // No answer at all: the same press, with the same id, may be sent again — the server replays what it recorded.
        setError('No answer from the server — press again to retry.');
        return;
      }
      ids.settle();
      const err = e as FlowApiError;
      setError(flowReasonText(err.reason, err.message));
      if (err.reason === 'stale') onChanged();
    } finally {
      going.current = false;
      setBusy(false);
    }
  };
  const assert = (kind: 'evidence' | 'question', action: FlowAction) => {
    const bad = assertionError(kind, text);
    if (bad) return setError(bad);
    void send(action);
  };
  const outcome = (o: FlowOutcome) => {
    const bad = outcomeError(o, text);
    if (bad) return setError(bad);
    void send({ type: 'outcome', outcome: o, text: text.trim() });
  };

  return (
    <section
      class={`flow-bar${cancelling ? ' wait-me' : ''}`}
      aria-label="Flow run"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && cancelling) {
          e.preventDefault();
          e.stopPropagation();
          setCancelling(false);
        }
      }}
    >
      <div class="flow-bar-head">
        {open ? (
          <>
            <h2 class="flow-node">{flow.node.title}</h2>
            <span class={`flow-status s-${flow.status}`}>{STATUS_WORD[flow.status]}</span>
          </>
        ) : (
          <>
            <span class={`flow-status s-${flow.status}`}>{STATUS_WORD[flow.status]}</span>
            <h2 class="flow-node">{flow.node.title}</h2>
          </>
        )}
      </div>
      {flow.holds.length > 0 && (
        <ul class="flow-holds">
          {flow.holds.map((h, i) => (
            <li key={i}>{h}</li>
          ))}
        </ul>
      )}
      {open && (
        <>
          {!cancelling && flow.evidence.length > 0 && (
            <ul class="flow-items">
              {flow.evidence.map((ev) => (
                <li key={`e:${ev.label}`} class={ev.required && ev.status === 'missing' ? 'wait-me' : ''}>
                  <span class="flow-label">
                    {ev.label} <span class="flow-state">{ev.status === 'supplied' ? 'Supplied' : ev.required ? 'Missing' : 'Missing · optional'}</span>
                  </span>
                  <button type="button" class="link-btn flow-mini" disabled={busy} onClick={() => assert('evidence', { type: 'evidence', label: ev.label, status: ev.status === 'supplied' ? 'missing' : 'supplied', note: text.trim() })}>
                    {ev.status === 'supplied' ? 'Mark missing' : 'Mark supplied'}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!cancelling && flow.questions.length > 0 && (
            <ul class="flow-items">
              {flow.questions.map((q) => (
                <li key={`q:${q.id}`} class={q.required && q.status === 'unanswered' ? 'wait-me' : ''}>
                  <span class="flow-label">
                    <span class={`flow-q ${q.status}`} aria-hidden="true">
                      ?
                    </span>{' '}
                    {q.title}
                    <span class="sr-only">
                      {' '}
                      — {q.status}
                      {q.required ? ', required' : ''}
                    </span>
                  </span>
                  <button type="button" class="link-btn flow-mini" disabled={busy} onClick={() => assert('question', { type: 'question', questionId: q.id, status: q.status === 'answered' ? 'unanswered' : 'answered', turn: text.trim() })}>
                    {q.status === 'answered' ? 'Reopen' : 'Mark answered'}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {cancelling && <h3 class="flow-confirm">Cancel this run?</h3>}
          <textarea
            class="flow-text"
            rows={3}
            placeholder={cancelling ? 'Why — the reason goes into the run' : 'A note for the action you press — required for every outcome, evidence and answer'}
            value={text}
            onInput={(e) => {
              setText((e.target as HTMLTextAreaElement).value);
              setError(null);
            }}
            aria-label={cancelling ? 'Reason for cancelling' : 'Note for the next action'}
          />
          <div class="flow-bar-actions field-tabs">
            {!cancelling ? (
              <>
                {outcomes.map((o) => (
                  <button type="button" key={o} class={o === 'complete' ? 'primary' : o === 'failed' ? 'danger' : ''} disabled={busy} onClick={() => outcome(o)}>
                    {OUTCOME_LABEL[o]}
                  </button>
                ))}
                <button type="button" class="end" disabled={busy} onClick={() => setCancelling(true)}>
                  Cancel run
                </button>
              </>
            ) : (
              <>
                <button type="button" class="danger" disabled={busy} onClick={() => void send({ type: 'cancel', reason: text.trim() || 'cancelled from the page' })} title="Cancels the run with the note above as its reason">
                  Confirm cancel
                </button>
                <button type="button" class="end" disabled={busy} onClick={() => setCancelling(false)} title="Keep the run — Esc">
                  <kbd class="kb">Esc</kbd>
                </button>
              </>
            )}
          </div>
        </>
      )}
      {error && (
        <p class="flow-error" role="alert">
          <IconAlert size={15} />
          {error}
        </p>
      )}
    </section>
  );
}
