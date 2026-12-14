import React, { forwardRef } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  icon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, icon, className, id, ...props }, ref) => {
    const inputId = id || props.name;
    return (
      <div className="w-full space-y-1">
        {label && (
          <label htmlFor={inputId} className="block text-xs font-medium text-ink-secondary">
            {label}
          </label>
        )}
        <div className="relative rounded-md">
          {icon && (
            <div className="pointer-events-none absolute inset-y-0 left-0 pl-3 flex items-center text-ink-muted">
              {icon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            className={cn(
              'block w-full rounded-md border border-borderStrong bg-surface text-ink-primary placeholder:text-ink-muted text-sm py-2 px-3 focus:border-pine focus:outline-none focus:ring-2 focus:ring-pine/20 transition-colors',
              icon && 'pl-9',
              error && 'border-status-danger focus:border-status-danger focus:ring-status-danger/20',
              className
            )}
            {...props}
          />
        </div>
        {hint && !error && <p className="text-[11px] text-ink-muted">{hint}</p>}
        {error && <p className="text-xs text-status-danger">{error}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';
