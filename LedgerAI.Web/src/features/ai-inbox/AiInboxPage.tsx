import React, { useRef } from 'react';
import { Inbox } from 'lucide-react';
import { MasterDetailLayout } from '@/app/layouts/MasterDetailLayout';
import { Input } from '@/components/ui/Input';
import { EmptyState } from '@/components/feedback/EmptyState';
import { StatusPill } from '@/components/feedback/StatusPill';
import { usePrimaryFocus } from '@/core/keyboard/usePrimaryFocus';

export const AiInboxPage: React.FC = () => {
  const filterRef = useRef<HTMLInputElement>(null);
  usePrimaryFocus(filterRef);

  return (
    <MasterDetailLayout
      toolbar={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="max-w-sm w-full">
            <Input ref={filterRef} placeholder="Filter AI Ingress queue by sender, wamid, or intent..." />
          </div>
          <div className="flex items-center gap-2">
            <StatusPill label="Approval Gate Active" tone="accent" />
            <StatusPill label="Awaiting Inbound List API" tone="neutral" />
          </div>
        </div>
      }
      masterQueue={
        <div className="p-4">
          <EmptyState
            icon={Inbox}
            title="AI Ingress Queue"
            description="Inbound WhatsApp and voice order proposals will appear here once an inbound listing endpoint is exposed on LedgerAI.Api."
          />
        </div>
      }
      detailInspector={
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-borderSubtle pb-3">
            <h2 className="text-sm font-bold text-ink-primary">Intent &amp; Guardrail Inspector</h2>
            <StatusPill label="POST /api/aichat/message" tone="info" />
          </div>
          <p className="text-xs text-ink-muted">
            Select an inbound message to review extracted items, confidence score, stock availability, and credit limit checks before approval.
          </p>
        </div>
      }
    />
  );
};
