import React from 'react';
import { cn } from '@/lib/cn';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'brand' | 'accent';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  className,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center font-medium rounded-md transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-pine/40 focus:ring-offset-1 focus:ring-offset-canvas disabled:opacity-50 disabled:cursor-not-allowed';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    brand: 'bg-pine hover:bg-pine-hover text-ink-inverse border border-pine shadow-card',
    primary: 'bg-pine hover:bg-pine-hover text-ink-inverse border border-pine shadow-card',
    accent: 'bg-brass hover:bg-brass/90 text-ink-inverse border border-brass shadow-card',
    secondary: 'bg-elevated hover:bg-parchment-elevated text-ink-primary border border-borderSubtle',
    outline: 'bg-surface hover:bg-elevated text-ink-primary border border-borderStrong',
    danger: 'bg-status-danger hover:bg-status-danger/90 text-ink-inverse border border-status-danger',
    ghost: 'text-ink-secondary hover:text-ink-primary hover:bg-elevated',
  };

  const sizes = {
    sm: 'text-xs px-2.5 py-1.5 gap-1.5',
    md: 'text-sm px-3.5 py-2 gap-2',
    lg: 'text-sm px-5 py-2.5 gap-2 font-semibold',
  };

  return (
    <button
      className={cn(baseStyles, variants[variant], sizes[size], className)}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && (
        <svg className="animate-spin h-4 w-4 mr-1 text-current" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
        </svg>
      )}
      {children}
    </button>
  );
};
