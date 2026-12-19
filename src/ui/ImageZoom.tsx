import { useEffect, useRef } from 'preact/hooks';
import { IconX } from './icons';

/** True when the page shows the image smaller than its own pixels. */
export function scaledDown(img: HTMLImageElement): boolean {
  return img.complete && (img.naturalWidth > img.clientWidth + 1 || img.naturalHeight > img.clientHeight + 1);
}

/**
 * A document image at its own size, at most the window's width (a tall one scrolls); a click, Esc or × closes it.
 * While open, every key belongs to it: the page's shortcuts do not fire behind it and Tab stays on ×.
 * Closing returns focus to the image.
 */
export function ImageZoom({ img, onClose }: { img: HTMLImageElement; onClose: () => void }) {
  const closeBtn = useRef<HTMLButtonElement>(null);
  const close = () => {
    onClose();
    if (!img.isConnected) return;
    if (!img.hasAttribute('tabindex')) img.tabIndex = -1;
    img.focus({ preventScroll: true });
  };

  useEffect(() => {
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape' || e.key === 'Tab') e.preventDefault();
      if (e.key === 'Escape') close();
      else if (e.key === 'Tab') closeBtn.current?.focus();
    };
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, [img]);

  return (
    <div class="modal-backdrop img-zoom" onClick={close} role="dialog" aria-modal="true" aria-label={img.alt || 'Image'}>
      <button ref={closeBtn} class="modal-close icon-btn" onClick={close} title="Close (Esc)" aria-label="Close">
        <IconX size={15} />
      </button>
      <img src={img.currentSrc || img.src} alt={img.alt} />
    </div>
  );
}
