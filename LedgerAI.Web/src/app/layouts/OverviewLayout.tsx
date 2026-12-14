import React from 'react';
import { cn } from '@/lib/cn';

export interface OverviewLayoutProps {
  /** Top KPI summary strip */
  summaryStrip?: React.ReactNode;
  /** Filter / search / action bar */
  filterBar?: React.ReactNode;
  /** Main table, form, or report canvas */
  mainContent: React.ReactNode;
  /** Optional side detail or slide-over slot */
  sidePanel?: React.ReactNode;
  className?: string;
}

/**
 * Sub-Master Layout 3: Overview & Directory (Dashboard, Catalog, Inventory, Khata, Company, Reports).
 */
export const OverviewLayout: React.FC<OverviewLayoutProps> = ({
  summaryStrip,
  filterBar,
  mainContent,
  sidePanel,
  className,
}) => {
  return (
    <div className={cn('space-y-4', className)}>
      {summaryStrip && <section>{summaryStrip}</section>}

      {filterBar && (
        <section className="bg-surface border border-borderSubtle rounded-lg p-3 shadow-card">
          {filterBar}
        </section>
      )}

      <div className={cn('grid grid-cols-1 gap-4 items-start', sidePanel && 'xl:grid-cols-12')}>
        <section className={cn('min-w-0', sidePanel ? 'xl:col-span-8' : 'w-full')}>
          {mainContent}
        </section>
        {sidePanel && (
          <aside className="xl:col-span-4 bg-surface border border-borderSubtle rounded-lg p-4 shadow-card xl:sticky xl:top-20">
            {sidePanel}
          </aside>
        )}
      </div>
    </div>
  );
};
