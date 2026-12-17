import React from 'react';
import { cn } from '@/lib/cn';

export interface MasterDetailLayoutProps {
  /** Optional top filter / toolbar bar */
  toolbar?: React.ReactNode;
  /** Left/main queue or log stream */
  masterQueue: React.ReactNode;
  /** Right-side inspection, trace, or verification panel */
  detailInspector: React.ReactNode;
  className?: string;
}

/**
 * Sub-Master Layout 2: Master-Detail Queue & Verification (AI Inbox, Audit Logs).
 */
export const MasterDetailLayout: React.FC<MasterDetailLayoutProps> = ({
  toolbar,
  masterQueue,
  detailInspector,
  className,
}) => {
  return (
    <div className={cn('space-y-4', className)}>
      {toolbar && (
        <section className="bg-surface border border-borderSubtle rounded-lg p-3 shadow-card">
          {toolbar}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-5 xl:col-span-5 min-w-0 bg-surface border border-borderSubtle rounded-lg shadow-card overflow-hidden">
          {masterQueue}
        </section>
        <aside className="lg:col-span-7 xl:col-span-7 min-w-0 bg-surface border border-borderSubtle rounded-lg p-4 shadow-card lg:sticky lg:top-20">
          {detailInspector}
        </aside>
      </div>
    </div>
  );
};
