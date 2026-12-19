import { editTarget } from '../lib/urls';
import { IconEdit } from './icons';

/** Alt+E in a form: by the key, not the character — on a Mac Option+E types an accent. */
export const isEditKey = (e: KeyboardEvent) => e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyE';

/**
 * The form's ✎: opens the file at the form's line, as Alt+E does. `labeled` spells it out with its key — the Q&A
 * form's ⋯ More row.
 */
export function EditLink({ href, onOpen, labeled }: { href: string; onOpen: () => void; labeled?: boolean }) {
  return (
    <a class="form-edit" href={href} onClick={onOpen} title={`Edit ${editTarget(href)} (Alt+E)`} aria-label="Edit in external editor">
      {labeled ? (
        <>
          ↗ Open in editor <span class="n">E</span>
        </>
      ) : (
        <IconEdit size={14} />
      )}
    </a>
  );
}

/**
 * What a form shows once the file was handed to the external editor: the form is set aside. `External editor` ·
 * `Opened <file>` (from the edit link), then Back (the primary, with your text) at the left and Close at the right.
 */
export function OpenedNotice({ onBack, onClose, href }: { onBack: () => void; onClose: () => void; href?: string | null }) {
  const file = href ? editTarget(href).replace(/:\d+$/, '').split('/').pop() : '';
  return (
    <div class="form-opened" role="status">
      <strong>External editor</strong>
      <span class="opened-what">{file ? `Opened ${file}` : 'Opened in your editor'}</span>
      <button class="opened-back" onClick={onBack} title="Back to the form, with your text">
        Back
      </button>
      <button
        class="answer-cancel"
        ref={(b) => b?.focus()}
        onClick={onClose}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        title="Close (Esc)"
      >
        Close
      </button>
    </div>
  );
}
