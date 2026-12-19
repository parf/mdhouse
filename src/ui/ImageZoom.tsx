import { useEffect } from 'preact/hooks';
import { IconX } from './icons';

/** True when the page shows the image smaller than its own pixels. */
export function scaledDown(img: HTMLImageElement): boolean {
  return img.complete && (img.naturalWidth > img.clientWidth + 1 || img.naturalHeight > img.clientHeight + 1);
}

/** A document image at its own size, at most the window's width (a tall one scrolls); a click, Esc or × closes it. */
export function ImageZoom({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  return (
    <div class="modal-backdrop img-zoom" onClick={onClose} role="dialog" aria-modal="true" aria-label={alt || 'Image'}>
      <button class="modal-close icon-btn" onClick={onClose} title="Close (Esc)" aria-label="Close" autoFocus>
        <IconX size={15} />
      </button>
      <img src={src} alt={alt} />
    </div>
  );
}
