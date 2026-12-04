import { useEffect } from 'react';

let lockCount = 0;
let previousOverflow = '';

/**
 * Reference-counted body scroll lock with Escape-key support.
 * Prevents stuck `overflow: hidden` when multiple overlays open/close or routes change.
 */
export function useOverlayBehavior(isOpen, onClose) {
  useEffect(() => {
    if (!isOpen) return undefined;

    if (lockCount === 0) {
      previousOverflow = document.body.style.overflow || '';
      document.body.style.overflow = 'hidden';
    }
    lockCount += 1;

    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) {
        document.body.style.overflow = previousOverflow;
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || typeof onClose !== 'function') return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);
}

export function resetBodyScrollLock() {
  lockCount = 0;
  if (typeof document !== 'undefined') {
    document.body.style.overflow = '';
  }
}
