import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { BRAINSTORM_FILE, PLANS_DIR, planFolder, planTitle, PROJECT_TEMPLATE } from '../lib/plan-dialog';
import { fileUrl } from '../lib/urls';
import { api, ApiError } from './api';
import { follow } from './PageHead';

/**
 * Plan something new: one row — `lead` (Run Flow's Plan the project), the new plan's name, Create brainstorm — then
 * the template (ours first, the default) and the path it will get, `Plans/<folder>/BRAINSTORM.md`, opened at once.
 * A name already taken offers its brainstorm instead.
 */
export function PlanNew({ rootId, go, lead }: { rootId: string; go: (url: string) => void; lead?: ComponentChildren }) {
  const [templates, setTemplates] = useState<{ id: string; title: string }[] | null>(null);
  const [pick, setPick] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [existing, setExisting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    api.planTemplates().then(
      (got) => {
        if (!live) return;
        const kinds = got.templates.filter((t) => t.id !== PROJECT_TEMPLATE);
        setTemplates(kinds);
        setPick((cur) => cur || kinds[0]?.id || '');
      },
      (err: Error) => live && setError(err.message),
    );
    return () => {
      live = false;
    };
  }, []);

  const title = planTitle(name);
  const folder = title && planFolder(title);
  const rel = folder ? `${PLANS_DIR}/${folder}/${BRAINSTORM_FILE}` : '';
  useEffect(() => setExisting(null), [rel]);

  const create = async (e: Event) => {
    e.preventDefault();
    if (busy || !folder || !pick) return;
    setBusy(true);
    setError(null);
    try {
      const made = await api.planNew(rootId, pick, name);
      go(made.url);
    } catch (err) {
      if (err instanceof ApiError && err.reason === 'exists') setExisting(fileUrl(rootId, rel));
      else setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (templates && !templates.length) return <>{lead}</>;
  const kind = templates?.find((t) => t.id === pick)?.title ?? 'New plan';
  return (
    <form class="plan-new" onSubmit={(e) => void create(e)} aria-label="Plan something new">
      <div class="plan-row">
        {lead}
        <input
          type="text"
          class="plan-name"
          value={name}
          maxLength={120}
          aria-label={`${kind} name`}
          placeholder={`${kind} name…`}
          onInput={(e) => setName((e.target as HTMLInputElement).value)}
        />
        {!existing && (
          <button type="submit" class="flow-go" disabled={!folder || !pick || busy}>
            Create brainstorm
          </button>
        )}
      </div>
      <div class="plan-under">
        <div class="plan-kinds" role="radiogroup" aria-label="Template">
          {(templates ?? []).map((t) => (
            <label key={t.id} class={`plan-kind${pick === t.id ? ' on' : ''}`}>
              <input type="radio" name="plan-kind" checked={pick === t.id} onChange={() => setPick(t.id)} />
              {t.title}
            </label>
          ))}
        </div>
        <span class="settings-hint plan-path">{rel ? <code>{rel}</code> : 'Name it with a letter or a digit — e.g. Search filters'}</span>
      </div>
      {existing && (
        <p class="plan-exists">
          This plan already has a brainstorm —{' '}
          <a href={existing} onClick={(e) => follow(e, () => go(existing))}>
            Open existing brainstorm
          </a>
        </p>
      )}
      {error && <p class="flow-error">{error}</p>}
    </form>
  );
}
