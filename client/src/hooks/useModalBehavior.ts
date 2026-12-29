import { useCallback, useEffect, useRef, useState } from 'react';

const MODAL_EXIT_MS = 160;

interface UseModalBehaviorOptions {
  onClose?: () => void;
  closeOnEscape?: boolean;
  exitMs?: number;
}

/**
 * Shared modal lifecycle hook:
 * - Captures and restores focus to the trigger element on unmount
 * - Supports Escape key dismissal
 * - Delays unmount briefly so CSS exit animations play cleanly
 */
export function useModalBehavior({
  onClose,
  closeOnEscape = true,
  exitMs = MODAL_EXIT_MS,
}: UseModalBehaviorOptions) {
  const [isClosing, setIsClosing] = useState(false);
  const timerRef = useRef<number | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    triggerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      const el = triggerRef.current;
      if (el && el.isConnected) {
        window.requestAnimationFrame(() => el.focus({ preventScroll: true }));
      }
    };
  }, []);

  const requestClose = useCallback(() => {
    if (!onClose || isClosing) return;
    setIsClosing(true);
    timerRef.current = window.setTimeout(() => {
      onClose();
    }, exitMs);
  }, [onClose, isClosing, exitMs]);

  useEffect(() => {
    if (!closeOnEscape || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        requestClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeOnEscape, onClose, requestClose]);

  return { isClosing, requestClose };
}
