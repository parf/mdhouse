import { useEffect, useRef, useState } from 'preact/hooks';

/**
 * A ⋯ button (or `face`) and its menu of buttons: a popover (the top layer — no scroll box clips it), placed under the button's
 * right edge. A click or Enter opens it with focus on the first item; ↓ ↑ move; a pick or Esc closes it and focus
 * goes back to the button; a click outside closes it. No click inside reaches an enclosing link.
 * `settle`: a value a pick changes (a mark) — when it changes after a pick, focus goes back to the button, since the
 * change may have moved the button's row and a moved node loses focus.
 */
export function PopMenu({ label, title, btnClass, menuClass, settle, face = '⋯', children }: { label: string; title?: string; btnClass: string; menuClass?: string; settle?: unknown; face?: preact.ComponentChildren; children: preact.ComponentChildren }) {
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const refocus = useRef(false);
  useEffect(() => {
    const m = menu.current;
    if (!m) return;
    const toggled = (e: Event) => setOpen((e as ToggleEvent).newState === 'open');
    m.addEventListener('toggle', toggled);
    return () => m.removeEventListener('toggle', toggled);
  }, []);
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    button.current?.focus();
  }, [settle]);
  const close = () => {
    menu.current?.hidePopover();
    button.current?.focus();
  };
  return (
    <span class="pop">
      <button
        ref={button}
        type="button"
        class={btnClass}
        aria-label={label}
        title={title ?? label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const m = menu.current;
          if (!m) return;
          if (open) return m.hidePopover();
          refocus.current = false;
          const r = button.current!.getBoundingClientRect();
          m.style.top = `${r.bottom + 2}px`;
          m.style.right = `${Math.max(4, innerWidth - r.right)}px`;
          m.showPopover();
          m.querySelector<HTMLButtonElement>('button')?.focus();
        }}
      >
        {face}
      </button>
      <span
        ref={menu}
        popover="auto"
        role="menu"
        class={`pop-menu${menuClass ? ` ${menuClass}` : ''}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          // An item ran its own click first: the pick is made, the menu goes.
          if ((e.target as Element).closest('button')) {
            refocus.current = true;
            close();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            return close();
          }
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
          e.preventDefault();
          const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
          const at = items.indexOf(document.activeElement as HTMLButtonElement);
          items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
        }}
      >
        {children}
      </span>
    </span>
  );
}
