import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Shield } from 'lucide-react';
import { MasterDetailLayout } from '@/app/layouts/MasterDetailLayout';
import { Input } from '@/components/ui/Input';
import { ModuleSubTabs } from '@/components/navigation/ModuleSubTabs';
import { ROUTES } from '@/constants/routes';
import { auditApi } from '@/core/api/endpoints/auditApi';
import { ApiClientError } from '@/core/api/apiClient';
import { usePrimaryFocus } from '@/core/keyboard/usePrimaryFocus';
import type { AuditLogDto } from '@/types/api.types';

const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'Unable to load tenant audit history.';

function formatSnapshot(value?: string | null): string {
  if (!value) return 'No recorded values.';
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

export const AuditLogsPage: React.FC = () => {
  const searchRef = useRef<HTMLInputElement>(null);
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [selected, setSelected] = useState<AuditLogDto | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  usePrimaryFocus(searchRef);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    auditApi.list({ limit: 200 })
      .then((result) => {
        if (cancelled) return;
        setLogs(result);
        setSelected(result[0] ?? null);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) setError(errorText(loadError));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const filteredLogs = useMemo(() => logs.filter((log) =>
    `${log.actionTaken} ${log.entityName} ${log.actorSnapshot} ${log.entityId ?? ''} ${log.correlationId ?? ''}`
      .toLowerCase().includes(query.toLowerCase())
  ), [logs, query]);

  return (
    <div className="space-y-4">
      <ModuleSubTabs
        tabs={[
          { label: 'Audit & Decision Logs', to: ROUTES.APP.AUDIT },
          { label: 'Aging & Risk Reports', to: ROUTES.APP.REPORTS },
        ]}
      />
      {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">{error}</p>}
      <MasterDetailLayout
        toolbar={
          <div className="flex items-center justify-between gap-3">
            <Input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter by action, user, entity, or correlation ID..." aria-label="Filter audit events" className="font-mono" />
            <span className="shrink-0 text-[10px] text-ink-muted">{filteredLogs.length} events</span>
          </div>
        }
        masterQueue={
          <div className="divide-y divide-borderSubtle">
            {loading ? <p role="status" className="p-6 text-center text-xs text-ink-muted">Loading tenant audit history…</p> :
              filteredLogs.length === 0 ? <p className="p-6 text-center text-xs text-ink-muted">No audit events match the filter.</p> :
                filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className={`flex items-start gap-2.5 px-4 py-3 transition-colors ${selected?.id === log.id ? 'bg-elevated' : 'hover:bg-elevated/40'}`}
                  >
                    <input
                      type="checkbox"
                      checked={selected?.id === log.id}
                      onChange={() => setSelected(selected?.id === log.id ? null : log)}
                      aria-label={`Select audit event ${log.actionTaken}`}
                      className="mt-0.5 h-4 w-4 accent-pine"
                    />
                    <button
                      type="button"
                      aria-current={selected?.id === log.id ? 'true' : undefined}
                      onClick={() => setSelected(log)}
                      className="block flex-1 min-w-0 text-left focus-visible:outline-none"
                    >
                      <span className="flex items-start justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold text-ink-primary">{log.actionTaken}</span>
                          <span className="mt-1 block truncate text-[10px] text-ink-muted">{log.entityName} · {log.actorSnapshot}</span>
                        </span>
                        <time className="shrink-0 text-[9px] text-ink-muted" dateTime={log.createdAt}>{new Date(log.createdAt).toLocaleString()}</time>
                      </span>
                    </button>
                  </div>
                ))
            }
          </div>
        }
        detailInspector={
          selected ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-borderSubtle pb-3">
                <Shield aria-hidden="true" className="h-4 w-4 text-emerald-900" />
                <div><h2 className="text-sm font-bold text-ink-primary">{selected.actionTaken}</h2><p className="text-[10px] text-ink-muted">{selected.entityName} · {selected.actorSnapshot}</p></div>
              </div>
              <dl className="grid gap-2 text-[10px] sm:grid-cols-2">
                <div><dt className="text-ink-muted">Event ID</dt><dd className="break-all font-mono">{selected.id}</dd></div>
                <div><dt className="text-ink-muted">Occurred</dt><dd>{new Date(selected.createdAt).toLocaleString()}</dd></div>
                <div><dt className="text-ink-muted">Entity ID</dt><dd className="break-all font-mono">{selected.entityId || '—'}</dd></div>
                <div><dt className="text-ink-muted">Correlation ID</dt><dd className="break-all font-mono">{selected.correlationId || '—'}</dd></div>
              </dl>
              <section><h3 className="text-xs font-bold">Before</h3><pre className="mt-2 max-h-64 overflow-auto rounded-md bg-[#F7F6F2] p-3 text-[10px] leading-relaxed">{formatSnapshot(selected.oldValuesJson)}</pre></section>
              <section><h3 className="text-xs font-bold">After</h3><pre className="mt-2 max-h-64 overflow-auto rounded-md bg-[#F7F6F2] p-3 text-[10px] leading-relaxed">{formatSnapshot(selected.newValuesJson)}</pre></section>
            </div>
          ) : <p className="text-xs text-ink-muted">Select an audit event to inspect the recorded change.</p>
        }
      />
    </div>
  );
};
