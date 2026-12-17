import React from 'react';
import { NavLink } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface ModuleNavItemProps {
  to: string;
  label: string;
  icon: LucideIcon;
  shortcut?: string;
  collapsed?: boolean;
  onClick?: () => void;
}

export const ModuleNavItem: React.FC<ModuleNavItemProps> = ({
  to,
  label,
  icon: Icon,
  shortcut,
  collapsed = false,
  onClick,
}) => {
  const tooltip = shortcut ? `${label} (${shortcut})` : label;

  return (
    <NavLink
      to={to}
      onClick={onClick}
      title={collapsed ? tooltip : undefined}
      aria-label={label}
      className={({ isActive }) =>
        cn(
          'flex items-center rounded-md text-xs font-medium transition-colors',
          collapsed ? 'justify-center px-2 py-2' : 'justify-between px-2.5 py-2',
          isActive
            ? 'bg-surface/15 text-ink-inverse border border-parchment/20'
            : 'text-ink-inverse/80 hover:text-ink-inverse hover:bg-surface/10 border border-transparent'
        )
      }
    >
      <span className={cn('flex items-center min-w-0', !collapsed && 'gap-2.5')}>
        <Icon className="w-4 h-4 shrink-0" />
        {!collapsed && <span className="truncate">{label}</span>}
      </span>
      {!collapsed && shortcut && (
        <kbd className="hidden xl:inline-block text-[10px] font-mono text-ink-inverse/60 px-1.5 py-0.5 rounded-sm bg-surface/10">
          {shortcut}
        </kbd>
      )}
    </NavLink>
  );
};
