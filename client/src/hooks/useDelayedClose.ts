import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Reusable delayed-unmount helper for panels, dropdowns, and popovers
 * so CSS exit animations complete before the element is unmounted.
 */
export function useDelayedClose(durationMs: number) {
  const [isClosing, setIsClosing] = useState(false);
  const timerRef = useRef<number | null>(null);

  const cancelClose = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIsClosing(false);
  }, []);

  const triggerClose = useCallback(
    (onDone: () => void) => {
      if (isClosing) return;
      setIsClosing(true);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setIsClosing(false);
        onDone();
      }, durationMs);
    },
    [durationMs, isClosing],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return { isClosing, triggerClose, cancelClose };
}
