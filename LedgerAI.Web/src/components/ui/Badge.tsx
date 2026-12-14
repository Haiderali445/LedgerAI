import React from 'react';
import { cn } from '@/lib/cn';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'brand' | 'accent';
  size?: 'sm' | 'md';
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  className,
  variant = 'neutral',
  size = 'md',
  ...props
}) => {
  const baseStyles = 'inline-flex items-center font-medium rounded-sm border';

  const variants: Record<NonNullable<BadgeProps['variant']>, string> = {
    brand: 'bg-pine-soft text-pine border-pine/20',
    accent: 'bg-brass-soft text-brass border-brass/30',
    success: 'bg-status-successBg text-status-success border-status-success/20',
    warning: 'bg-status-warningBg text-status-warning border-status-warning/25',
    danger: 'bg-status-dangerBg text-status-danger border-status-danger/20',
    info: 'bg-status-infoBg text-status-info border-status-info/20',
    neutral: 'bg-elevated text-ink-secondary border-borderSubtle',
  };

  const sizes = {
    sm: 'text-[11px] px-2 py-0.5',
    md: 'text-xs px-2.5 py-0.5',
  };

  return (
    <span className={cn(baseStyles, variants[variant], sizes[size], className)} {...props}>
      {children}
    </span>
  );
};
