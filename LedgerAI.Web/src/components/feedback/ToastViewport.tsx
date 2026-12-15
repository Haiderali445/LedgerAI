import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { toastStore, useToasts, type ToastTone } from '@/core/feedback/toastStore';

const TONE_BORDER: Record<ToastTone, string> = {
  success: 'border-l-4 border-l-status-success border-borderSubtle',
  error: 'border-l-4 border-l-status-danger border-borderSubtle',
  warning: 'border-l-4 border-l-brass border-borderSubtle',
  info: 'border-l-4 border-l-pine border-borderSubtle',
};

const TONE_ICON: Record<ToastTone, string> = {
  success: 'text-status-success',
  error: 'text-status-danger',
  warning: 'text-brass',
  info: 'text-pine',
};

export const ToastViewport: React.FC = () => {
  const toasts = useToasts();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed top-4 right-4 z-[70] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0 print:hidden"
    >
      {toasts.map((item) => (
        <div
          key={item.id}
          role={item.tone === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-md border bg-surface px-3.5 py-3 text-xs shadow-drawer animate-fadeIn ${TONE_BORDER[item.tone]}`}
        >
          {item.tone === 'success' ? (
            <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${TONE_ICON[item.tone]}`} />
          ) : item.tone === 'error' || item.tone === 'warning' ? (
            <AlertCircle className={`mt-0.5 h-4 w-4 shrink-0 ${TONE_ICON[item.tone]}`} />
          ) : (
            <Info className={`mt-0.5 h-4 w-4 shrink-0 ${TONE_ICON[item.tone]}`} />
          )}
          <span className="flex-1 font-medium leading-relaxed text-ink-primary">{item.message}</span>
          <button
            type="button"
            onClick={() => toastStore.dismiss(item.id)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 text-ink-muted hover:bg-elevated hover:text-ink-primary"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
