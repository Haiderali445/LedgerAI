import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface LoadingStateProps {
  label?: string;
  className?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  label = 'Loading…',
  className,
}) => (
  <div
    role="status"
    aria-live="polite"
    className={cn(
      'flex items-center justify-center gap-2.5 rounded-md border border-borderSubtle bg-surface px-4 py-8 text-xs font-medium text-ink-secondary',
      className
    )}
  >
    <Loader2 className="h-4 w-4 animate-spin text-pine" />
    <span>{label}</span>
  </div>
);
