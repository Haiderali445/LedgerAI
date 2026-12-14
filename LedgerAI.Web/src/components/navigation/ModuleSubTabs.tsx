import React from 'react';
import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/cn';

export interface SubTabItem {
  label: string;
  to?: string;
  active?: boolean;
  onClick?: () => void;
}

export interface ModuleSubTabsProps {
  tabs: SubTabItem[];
  className?: string;
}

/**
 * Keeps sub-tables and sub-views inside their parent module rather than bloating the sidebar.
 */
export const ModuleSubTabs: React.FC<ModuleSubTabsProps> = ({ tabs, className }) => {
  return (
    <div
      className={cn(
        'flex items-center gap-1 border-b border-borderSubtle pb-2 overflow-x-auto',
        className
      )}
    >
      {tabs.map((tab) => {
        if (tab.to) {
          return (
            <NavLink
              key={tab.label}
              to={tab.to}
              className={({ isActive }) =>
                cn(
                  'px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors',
                  isActive
                    ? 'bg-pine text-ink-inverse'
                    : 'text-ink-secondary hover:text-ink-primary hover:bg-elevated'
                )
              }
            >
              {tab.label}
            </NavLink>
          );
        }

        return (
          <button
            key={tab.label}
            type="button"
            onClick={tab.onClick}
            className={cn(
              'px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors',
              tab.active
                ? 'bg-pine text-ink-inverse'
                : 'text-ink-secondary hover:text-ink-primary hover:bg-elevated'
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
};
