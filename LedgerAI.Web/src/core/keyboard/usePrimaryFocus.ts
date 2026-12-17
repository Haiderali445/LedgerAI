import { useEffect, type RefObject } from 'react';

/**
 * Automatically focuses the primary entry input of a workbench or form on mount.
 */
export function usePrimaryFocus<T extends HTMLElement>(
  ref: RefObject<T | null>,
  enabled = true
): void {
  useEffect(() => {
    if (!enabled) return;
    const frame = requestAnimationFrame(() => {
      ref.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [ref, enabled]);
}
