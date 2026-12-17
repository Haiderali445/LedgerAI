import { useSyncExternalStore } from 'react';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  tone: ToastTone;
  message: string;
}

type Listener = () => void;

class ToastStore {
  private toasts: ToastItem[] = [];
  private listeners = new Set<Listener>();

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.toasts;

  private emit() {
    this.listeners.forEach((l) => l());
  }

  push(tone: ToastTone, message: string, durationMs = 4200): string {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    this.toasts = [...this.toasts, { id, tone, message }].slice(-5);
    this.emit();
    if (typeof window !== 'undefined' && durationMs > 0) {
      window.setTimeout(() => this.dismiss(id), durationMs);
    }
    return id;
  }

  dismiss(id: string) {
    if (!this.toasts.some((t) => t.id === id)) return;
    this.toasts = this.toasts.filter((t) => t.id !== id);
    this.emit();
  }
}

export const toastStore = new ToastStore();

export const toast = {
  success: (message: string) => toastStore.push('success', message),
  error: (message: string) => toastStore.push('error', message, 6000),
  info: (message: string) => toastStore.push('info', message),
  warning: (message: string) => toastStore.push('warning', message, 5000),
};

export function useToasts(): ToastItem[] {
  return useSyncExternalStore(toastStore.subscribe, toastStore.getSnapshot, toastStore.getSnapshot);
}
