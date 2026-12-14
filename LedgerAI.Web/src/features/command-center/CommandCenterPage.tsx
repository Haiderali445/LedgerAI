import React from 'react';
import { Activity } from 'lucide-react';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/feedback/EmptyState';
import { StatusPill } from '@/components/feedback/StatusPill';

export const CommandCenterPage: React.FC = () => {
  const telemetrySlots = [
    { label: 'API Status', value: 'Pending Check', hint: 'GET /api/metadata' },
    { label: 'SignalR Hub', value: 'Standby', hint: '/hubs/ledger' },
    { label: 'Pending Order Approvals', value: '0', hint: 'GET /api/orders?status=PendingApproval' },
    { label: 'AI Intent Extractor', value: 'Ready', hint: 'POST /api/aichat/message' },
  ];

  return (
    <OverviewLayout
      summaryStrip={
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {telemetrySlots.map((slot) => (
            <Card key={slot.label} padding="sm">
              <p className="text-[11px] font-mono uppercase tracking-wider text-ink-muted">{slot.label}</p>
              <p className="mt-1 text-base font-bold font-mono text-ink-primary">{slot.value}</p>
              <p className="mt-0.5 text-[11px] font-mono text-ink-muted">{slot.hint}</p>
            </Card>
          ))}
        </div>
      }
      mainContent={
        <EmptyState
          icon={Activity}
          title="Live Operational Command Center"
          description="Real-time SignalR notifications, pending order approvals, and live system metadata from /api/metadata will stream here."
        />
      }
      sidePanel={
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-borderSubtle pb-2">
            <h2 className="text-sm font-bold text-ink-primary">Runtime Diagnostics</h2>
            <StatusPill label="Live Ops" tone="accent" />
          </div>
          <p className="text-xs text-ink-muted">
            Dedicated operational view separated from business KPIs on Dashboard.
          </p>
        </div>
      }
    />
  );
};
