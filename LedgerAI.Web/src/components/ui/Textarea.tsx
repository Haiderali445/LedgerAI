import React, { forwardRef } from 'react';
import { cn } from '@/lib/cn';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, className, id, rows = 3, ...props }, ref) => {
    const textareaId = id || props.name;

    return (
      <div className="w-full space-y-1">
        {label && (
          <label htmlFor={textareaId} className="block text-xs font-medium text-ink-secondary">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          className={cn(
            'block w-full rounded-md border border-borderStrong bg-surface text-ink-primary placeholder:text-ink-muted text-sm py-2 px-3 focus:border-pine focus:outline-none focus:ring-2 focus:ring-pine/20 transition-colors resize-y',
            error && 'border-status-danger focus:border-status-danger focus:ring-status-danger/20',
            className
          )}
          {...props}
        />
        {error && <p className="text-[11px] text-status-danger font-medium">{error}</p>}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';
