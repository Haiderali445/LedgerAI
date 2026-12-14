import React from 'react';
import { cn } from '@/lib/cn';

export interface WorkbenchLayoutProps {
  /** Horizontal top entry strip (party selector, SKU/scan input, quick actions) */
  entryStrip: React.ReactNode;
  /** Primary grid / line-item table / transaction canvas */
  mainGrid: React.ReactNode;
  /** Fixed right-hand column: calculators, totals, CASH/PARTIAL/CREDIT terms, dispatch/bilty */
  summaryPanel: React.ReactNode;
  className?: string;
}

/**
 * Sub-Master Layout 1: Operational Workbench (Orders, Invoicing, Party Khata Entry).
 */
export const WorkbenchLayout: React.FC<WorkbenchLayoutProps> = ({
  entryStrip,
  mainGrid,
  summaryPanel,
  className,
}) => {
  return (
    <div className={cn('space-y-4', className)}>
      {/* Top Horizontal Entry Bar Slot */}
      <section className="bg-surface border border-borderSubtle rounded-lg p-3 sm:p-4 shadow-card">
        {entryStrip}
      </section>

      {/* Main Grid + Fixed Right Calculator/Terms/Totals Column */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <section className="xl:col-span-8 min-w-0 space-y-4">{mainGrid}</section>
        <aside className="xl:col-span-4 bg-surface border border-borderSubtle rounded-lg p-4 shadow-card xl:sticky xl:top-20 space-y-4">
          {summaryPanel}
        </aside>
      </div>
    </div>
  );
};
