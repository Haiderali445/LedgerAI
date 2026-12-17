import React, { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusPill } from '@/components/feedback/StatusPill';
import { ApiClientError } from '@/core/api/apiClient';
import { metadataApi } from '@/core/api/endpoints/metadataApi';
import { ordersApi } from '@/core/api/endpoints/ordersApi';
import { ledgerHubClient } from '@/core/realtime/ledgerHubClient';
import { enumToNumber } from '@/lib/enumSerialization';
import { ORDER_STATUSES_ORDERED, OrderStatus } from '@/types/enums';
import type { OrderDto, SystemMetadataDto } from '@/types/api.types';

export const CommandCenterPage: React.FC = () => {
  const [metadata, setMetadata] = useState<SystemMetadataDto | null>(null);
  const [pendingOrders, setPendingOrders] = useState<OrderDto[]>([]);
  const [notifications, setNotifications] = useState<Array<{ id: string; text: string; at: string }>>([]);
  const [hubStatus, setHubStatus] = useState<'Connecting' | 'Connected'>('Connecting');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTelemetry = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [meta, pending] = await Promise.all([
        metadataApi.getMetadata(),
        ordersApi.list({ status: enumToNumber(OrderStatus.PendingApproval, ORDER_STATUSES_ORDERED) }),
      ]);
      setMetadata(meta);
      setPendingOrders(pending);
    } catch (loadError) {
      setError(loadError instanceof ApiClientError ? loadError.message : 'Unable to fetch system telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTelemetry();
    void ledgerHubClient.start().then(() => setHubStatus('Connected'));
    const unsubscribe = ledgerHubClient.on('ReceiveNotification', (payload) => {
      const text = typeof payload === 'string' ? payload : JSON.stringify(payload);
      setNotifications((curr) => [{ id: String(Date.now()), text, at: new Date().toLocaleTimeString() }, ...curr].slice(0, 20));
    });
    return () => {
      unsubscribe();
    };
  }, [loadTelemetry]);

  const telemetrySlots = [
    { label: 'API Status', value: metadata?.status ?? (loading ? 'Checking…' : 'Unavailable'), hint: metadata ? `${metadata.application} v${metadata.version}` : 'GET /api/metadata' },
    { label: 'SignalR Hub', value: hubStatus, hint: '/hubs/ledger' },
    { label: 'Pending Order Approvals', value: String(pendingOrders.length), hint: 'GET /api/orders?status=PendingApproval' },
    { label: 'Database Engine', value: metadata?.databaseEngine ?? '—', hint: metadata?.environment ?? 'Runtime' },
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
        <div className="space-y-4">
          {error && <p role="alert" className="rounded-md border border-status-danger/30 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">{error}</p>}
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center justify-between border-b border-borderSubtle pb-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-pine" />
                <h2 className="text-sm font-bold text-ink-primary">Live Operational Stream &amp; Pending Approvals</h2>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => void loadTelemetry()} isLoading={loading}>
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </Button>
            </div>
            {pendingOrders.length === 0 ? (
              <p className="text-xs text-ink-muted">No orders are currently awaiting approval.</p>
            ) : (
              <ul className="divide-y divide-borderSubtle text-xs">
                {pendingOrders.map((order) => (
                  <li key={order.id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-mono font-semibold text-ink-primary">{order.orderCode}</span>
                      {order.approvalReason && <span className="ml-2 text-ink-muted">· {order.approvalReason}</span>}
                    </div>
                    <StatusPill label="Pending Approval" tone="warning" />
                  </li>
                ))}
              </ul>
            )}
            {notifications.length > 0 && (
              <div className="border-t border-borderSubtle pt-3 space-y-1.5">
                <h3 className="text-xs font-bold text-ink-primary">Recent Hub Notifications</h3>
                {notifications.map((n) => (
                  <p key={n.id} className="text-xs text-ink-secondary">
                    <span className="font-mono text-ink-muted">[{n.at}]</span> {n.text}
                  </p>
                ))}
              </div>
            )}
          </Card>
        </div>
      }
      sidePanel={
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-borderSubtle pb-2">
            <h2 className="text-sm font-bold text-ink-primary">Runtime Diagnostics</h2>
            <StatusPill label={metadata?.status ?? 'Live Ops'} tone={metadata ? 'success' : 'accent'} />
          </div>
          {metadata ? (
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between"><dt className="text-ink-muted">Framework</dt><dd className="font-mono text-ink-primary">{metadata.framework}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-muted">Environment</dt><dd className="font-mono text-ink-primary">{metadata.environment}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-muted">Server UTC</dt><dd className="font-mono text-ink-primary">{new Date(metadata.serverTimeUtc).toLocaleString()}</dd></div>
            </dl>
          ) : (
            <p className="text-xs text-ink-muted">Dedicated operational view separated from business KPIs on Dashboard.</p>
          )}
        </div>
      }
    />
  );
};
