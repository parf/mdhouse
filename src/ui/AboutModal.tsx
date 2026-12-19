import { useEffect } from 'preact/hooks';
import { AGENT_INSTRUCTIONS_PATH } from '../lib/docs-cmd';
import { IconX } from './icons';
import { version } from '../../package.json';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function AboutModal({ open, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  const agentInstructions = new URL(AGENT_INSTRUCTIONS_PATH, location.origin).href;

  return (
    <div class="modal-backdrop" onClick={onClose} role="presentation">
      <div
        class="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button class="modal-close icon-btn" onClick={onClose} title="Close" aria-label="Close">
          <IconX size={15} />
        </button>

        <div class="about-header">
          <div class="about-mark-wrap">
            <span class="mark about-mark" aria-hidden="true" />
          </div>
          <h2 id="about-title" class="about-title">
            MDHOUSE version {version} - web viewer for Markdown trees
          </h2>
          <div class="about-links">
            <a href="https://github.com/parf/mdhouse" target="_blank" rel="noopener noreferrer">
              https://github.com/parf/mdhouse
            </a>
            {' - '}
            <a href="https://www.npmjs.com/package/mdhouse" target="_blank" rel="noopener noreferrer">
              npm
            </a>
          </div>
          <div class="about-links">
            {'Author: Serg Parf - '}
            <a href="https://parf.dev" target="_blank" rel="noopener noreferrer">
              https://parf.dev
            </a>
          </div>
          <div class="about-links">
            {'Agents Instructions: '}
            <a href={agentInstructions} target="_blank" rel="noopener noreferrer">{agentInstructions}</a>
          </div>
        </div>

        <hr class="about-divider" />

        <div class="about-shortcuts">
          <div class="about-section-title">Keyboard Shortcuts</div>
          <table class="shortcuts-table">
            <tbody>
              <tr>
                <td>
                  <kbd>Ctrl+B</kbd> / <kbd>⌘B</kbd>
                </td>
                <td>Cycle sidebar (bar → compact → open)</td>
              </tr>
              <tr>
                <td>
                  <kbd>/</kbd>, <kbd>Ctrl+K</kbd>, <kbd>Ctrl+P</kbd>
                </td>
                <td>Open sidebar and focus search</td>
              </tr>
              <tr>
                <td>
                  <kbd>Esc</kbd>
                </td>
                <td>Clear search query / close popup</td>
              </tr>
              <tr>
                <td>
                  <kbd>e</kbd>
                </td>
                <td>Open the mdhouse Markdown editor</td>
              </tr>
              <tr>
                <td>
                  <kbd>x</kbd>
                </td>
                <td>Open the document in an external editor (when enabled)</td>
              </tr>
              <tr>
                <td>
                  <kbd>a</kbd>
                </td>
                <td>Ask AI about the document (Agent Bus, when on)</td>
              </tr>
              <tr>
                <td>
                  <kbd>?</kbd>
                </td>
                <td>Show this shortcuts & about dialog</td>
              </tr>
              <tr class="shortcuts-group">
                <td colSpan={2}>In an answer or add form</td>
              </tr>
              <tr>
                <td>
                  <kbd>Ctrl+Enter</kbd>
                </td>
                <td>Save</td>
              </tr>
              <tr>
                <td>
                  <kbd>Ctrl+Shift+Enter</kbd>
                </td>
                <td>Save, and open the next unanswered question</td>
              </tr>
              <tr>
                <td>
                  <kbd>Alt+1</kbd>…<kbd>Alt+9</kbd>
                </td>
                <td>The form's action with that number: 1 Dismiss · 2 Elaborate · 3 Ticket · 4 Defer · 9 select 🎯</td>
              </tr>
              <tr>
                <td>
                  <kbd>Ctrl+Shift+Space</kbd>
                </td>
                <td>Voice input: start, and accept</td>
              </tr>
              <tr>
                <td>
                  <kbd>Alt+E</kbd>
                </td>
                <td>Open the file at this line in your editor</td>
              </tr>
              <tr>
                <td>
                  <kbd>Esc</kbd>
                </td>
                <td>Cancel</td>
              </tr>
              <tr class="shortcuts-group">
                <td colSpan={2}>In the editor</td>
              </tr>
              <tr>
                <td>
                  <kbd>Ctrl+S</kbd> / <kbd>⌘S</kbd>
                </td>
                <td>Save</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
