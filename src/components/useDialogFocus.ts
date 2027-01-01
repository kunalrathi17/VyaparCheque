import { useEffect, useRef, type RefObject } from 'react';

const activeDialogStack: symbol[] = [];

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

interface UseDialogFocusOptions {
  open: boolean;
  onClose: () => void;
  canClose?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * Coordinates a LIFO dialog stack across nested modals/drawers:
 * - One Escape keypress closes only the topmost dialog
 * - Tab / Shift+Tab cycles focus inside the topmost dialog
 * - Closing restores focus to the triggering element cleanly
 */
export function useDialogFocus<T extends HTMLElement = HTMLDivElement>({
  open,
  onClose,
  canClose = true,
  initialFocusRef,
}: UseDialogFocusOptions): RefObject<T | null> {
  const containerRef = useRef<T | null>(null);
  const onCloseRef = useRef(onClose);
  const canCloseRef = useRef(canClose);

  useEffect(() => {
    onCloseRef.current = onClose;
    canCloseRef.current = canClose;
  }, [onClose, canClose]);

  useEffect(() => {
    if (!open) return;

    const dialogId = Symbol('dialog');
    const previousFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    activeDialogStack.push(dialogId);

    const frame = window.requestAnimationFrame(() => {
      if (activeDialogStack[activeDialogStack.length - 1] !== dialogId) return;
      const target = initialFocusRef?.current;
      if (target && document.contains(target)) {
        target.focus();
        return;
      }
      const container = containerRef.current;
      if (!container) return;
      if (container.contains(document.activeElement)) return;
      const focusables = getFocusableElements(container);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        container.focus();
      }
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (activeDialogStack[activeDialogStack.length - 1] !== dialogId) return;

      if (event.key === 'Escape') {
        if (!canCloseRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab') {
        const container = containerRef.current;
        if (!container) return;
        const focusables = getFocusableElements(container);
        if (focusables.length === 0) {
          event.preventDefault();
          container.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (event.shiftKey) {
          if (active === first || !container.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !container.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', handleKeyDown, true);

      const idx = activeDialogStack.lastIndexOf(dialogId);
      if (idx !== -1) {
        activeDialogStack.splice(idx, 1);
      }

      if (previousFocused && document.contains(previousFocused)) {
        window.requestAnimationFrame(() => {
          if (document.contains(previousFocused)) {
            previousFocused.focus();
          }
        });
      }
    };
  }, [open, initialFocusRef]);

  return containerRef;
}
