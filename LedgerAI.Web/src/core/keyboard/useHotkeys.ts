import { useEffect, useRef } from 'react';

export interface HotkeyBinding {
  /** Normalized key combo, e.g. 'f1', 'f2', 'ctrl+k', 'escape' */
  combo: string;
  handler: (event: KeyboardEvent) => void;
  /** Whether to trigger even when focused inside input/textarea/select/contenteditable */
  allowInInputs?: boolean;
}

function normalizeEventCombo(event: KeyboardEvent): string {
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('ctrl');
  if (event.altKey) parts.push('alt');
  if (event.shiftKey) parts.push('shift');

  const key = event.key.toLowerCase();
  if (key === 'unidentified' && /^F([1-9]|1[0-2])$/.test(event.code)) {
    parts.push(event.code.toLowerCase());
  } else {
    parts.push(key);
  }
  return parts.join('+');
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

/**
 * Registers deterministic global keyboard shortcuts using a single stable listener
 * (no stale closures, no duplicate listeners).
 */
export function useHotkeys(bindings: HotkeyBinding[]): void {
  const bindingsRef = useRef<HotkeyBinding[]>(bindings);
  bindingsRef.current = bindings;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;

      const eventCombo = normalizeEventCombo(event);
      const inEditable = isEditableTarget(event.target);

      for (const binding of bindingsRef.current) {
        if (binding.combo.toLowerCase() !== eventCombo) continue;
        if (inEditable && !binding.allowInInputs) return;

        event.preventDefault();
        binding.handler(event);
        return;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
