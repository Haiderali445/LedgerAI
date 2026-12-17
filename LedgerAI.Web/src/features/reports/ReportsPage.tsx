import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Card } from '@/components/ui/Card';
import { DataTableShell } from '@/components/data-table/DataTableShell';
import { ModuleSubTabs } from '@/components/navigation/ModuleSubTabs';
import { ROUTES } from '@/constants/routes';
import { accountsApi } from '@/core/api/endpoints/accountsApi';
import { invoicesApi } from '@/core/api/endpoints/invoicesApi';
import { RISK_TIERS_ORDERED, RiskTier, normalizeEnumValue } from '@/types/enums';
import type { AccountDto, InvoiceDto } from '@/types/api.types';
import { formatCurrency } from '@/lib/formatCurrency';
import { ApiClientError } from '@/core/api/apiClient';

const buckets = [
  { label: '0–30 Days', max: 30 },
  { label: '31–60 Days', max: 60 },
  { label: '61–90 Days', max: 90 },
  { label: '90+ Days', max: Infinity },
];
const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'The report data could not be loaded.';

export const ReportsPage: React.FC = () => {
  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [invoices, setInvoices] = useState<InvoiceDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const toggleRow = (id: string) =>
    setSelectedIds((curr) => {
      const next = new Set(curr);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  useEffect(() => {
    let cancelled = false;
    Promise.all([accountsApi.list(), invoicesApi.list()])
      .then(([nextAccounts, nextInvoices]) => {
        if (cancelled) return;
        setAccounts(nextAccounts);
        setInvoices(nextInvoices);
      })
      .catch((loadError: unknown) => { if (!cancelled) setError(errorText(loadError)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const openInvoices = invoices.filter((invoice) =>
    invoice.balanceDue > 0 && !['void', 'voided'].includes(invoice.invoiceStatus.toLowerCase())
  );
  const aging = useMemo(() => buckets.map((bucket, index) => {
    const balance = openInvoices.reduce((total, invoice) => {
      const basis = invoice.dueDate ?? invoice.issuedAt.slice(0, 10);
      const due = new Date(`${basis}T00:00:00`);
      const daysPastDue = Math.max(0, Math.floor((Date.now() - due.getTime()) / 86_400_000));
      const matches = index === 0 ? daysPastDue <= bucket.max : daysPastDue > buckets[index - 1].max && daysPastDue <= bucket.max;
      return total + (matches ? invoice.balanceDue : 0);
    }, 0);
    return { ...bucket, balance };
  }), [openInvoices]);
  const highRiskAccounts = accounts.filter((account) => {
    const risk = normalizeEnumValue(account.riskTier, RISK_TIERS_ORDERED);
    return account.isActive && (risk === RiskTier.High || risk === RiskTier.Critical ||
      (account.creditLimit > 0 && account.currentBalance > account.creditLimit));
  }).sort((a, b) => b.currentBalance - a.currentBalance);

  return (
    <OverviewLayout
      summaryStrip={
        <div className="space-y-4">
          <ModuleSubTabs tabs={[
            { label: 'Audit & Decision Logs', to: ROUTES.APP.AUDIT },
            { label: 'Aging & Risk Reports', to: ROUTES.APP.REPORTS },
          ]} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {aging.map((bucket) => <Card key={bucket.label} padding="sm"><p className="text-[11px] font-mono uppercase tracking-wider text-ink-muted">{bucket.label}</p><p className="mt-1 text-lg font-bold font-mono tabular-nums text-ink-primary">{loading ? '—' : formatCurrency(bucket.balance)}</p></Card>)}
          </div>
        </div>
      }
      mainContent={
        <div className="space-y-4">
          {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">{error}</p>}
          <Card padding="lg">
            <div className="flex items-center gap-2"><BarChart3 className="h-4 w-4 text-emerald-900" /><h2 className="text-sm font-bold text-ink-primary">Invoice aging &amp; credit risk</h2></div>
            <p className="mt-2 text-xs text-ink-muted">Aging is calculated from invoice due date (or issue date when no due date is set). Risk accounts are flagged by risk tier or credit-limit exposure.</p>
            {loading && <p role="status" className="mt-3 text-xs text-ink-muted">Loading current report data…</p>}
          </Card>
          <h3 className="text-sm font-bold text-ink-primary">Open invoices</h3>
          <DataTableShell columns={[{ key: 'select', header: '' }, { key: 'invoiceNumber', header: 'Invoice', mono: true }, { key: 'account', header: 'Account' }, { key: 'dueDate', header: 'Due date' }, { key: 'balanceDue', header: 'Balance due', align: 'right', mono: true }, { key: 'days', header: 'Days overdue', align: 'right', mono: true }]} emptyMessage={loading ? 'Loading open invoices…' : 'No invoices have an outstanding balance.'}>
            {openInvoices.map((invoice) => {
              const due = new Date(`${invoice.dueDate ?? invoice.issuedAt.slice(0, 10)}T00:00:00`);
              const daysPastDue = Math.max(0, Math.floor((Date.now() - due.getTime()) / 86_400_000));
              return <tr key={invoice.id} className={selectedIds.has(invoice.id) ? 'bg-elevated' : undefined}><td className="px-3 py-2"><input type="checkbox" checked={selectedIds.has(invoice.id)} onChange={() => toggleRow(invoice.id)} aria-label={`Select invoice ${invoice.invoiceNumber}`} className="h-4 w-4 accent-pine" /></td><td className="px-3 py-2 font-mono">{invoice.invoiceNumber}</td><td className="px-3 py-2">{accounts.find((account) => account.id === invoice.accountId)?.name ?? invoice.accountId}</td><td className="px-3 py-2">{invoice.dueDate ?? 'Not set'}</td><td className="px-3 py-2 text-right tabular-nums">{formatCurrency(invoice.balanceDue)}</td><td className="px-3 py-2 text-right tabular-nums">{daysPastDue}</td></tr>;
            })}
          </DataTableShell>
          <h3 className="text-sm font-bold text-ink-primary">Credit risk watchlist</h3>
          <DataTableShell columns={[{ key: 'select', header: '' }, { key: 'accountCode', header: 'Account', mono: true }, { key: 'name', header: 'Name' }, { key: 'riskTier', header: 'Risk tier' }, { key: 'currentBalance', header: 'Balance', align: 'right', mono: true }, { key: 'creditLimit', header: 'Credit limit', align: 'right', mono: true }]} emptyMessage="No active accounts are flagged by risk tier or limit exposure.">
            {highRiskAccounts.map((account) => <tr key={account.id} className={selectedIds.has(account.id) ? 'bg-elevated' : undefined}><td className="px-3 py-2"><input type="checkbox" checked={selectedIds.has(account.id)} onChange={() => toggleRow(account.id)} aria-label={`Select account ${account.name}`} className="h-4 w-4 accent-pine" /></td><td className="px-3 py-2 font-mono">{account.accountCode}</td><td className="px-3 py-2">{account.name}</td><td className="px-3 py-2">{account.riskTier}</td><td className="px-3 py-2 text-right tabular-nums">{formatCurrency(account.currentBalance)}</td><td className="px-3 py-2 text-right tabular-nums">{formatCurrency(account.creditLimit)}</td></tr>)}
          </DataTableShell>
        </div>
      }
    />
  );
};
