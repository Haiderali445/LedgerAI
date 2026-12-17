import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  action,
  className,
}) => {
  return (
    <div
      className={cn(
        'border border-dashed border-borderStrong rounded-lg bg-surface/70 p-8 text-center flex flex-col items-center justify-center',
        className
      )}
    >
      {Icon && (
        <div className="w-10 h-10 rounded-md bg-elevated border border-borderSubtle flex items-center justify-center text-pine mb-3">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-ink-primary">{title}</h3>
      <p className="mt-1 text-xs text-ink-muted max-w-md">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
