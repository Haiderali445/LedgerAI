import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, LayoutDashboard } from 'lucide-react';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/feedback/EmptyState';
import { accountsApi } from '@/core/api/endpoints/accountsApi';
import { invoicesApi } from '@/core/api/endpoints/invoicesApi';
import { ordersApi } from '@/core/api/endpoints/ordersApi';
import { ACCOUNT_TYPES_ORDERED, ORDER_STATUSES_ORDERED, RISK_TIERS_ORDERED, AccountType, RiskTier, normalizeEnumValue } from '@/types/enums';
import type { AccountDto, InvoiceDto, OrderDto } from '@/types/api.types';
import { formatCurrency } from '@/lib/formatCurrency';
import { ApiClientError } from '@/core/api/apiClient';

const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'Dashboard data could not be loaded.';

export const DashboardPage: React.FC = () => {
  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [invoices, setInvoices] = useState<InvoiceDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([accountsApi.list(), ordersApi.list(), invoicesApi.list()])
      .then(([nextAccounts, nextOrders, nextInvoices]) => {
        if (cancelled) return;
        setAccounts(nextAccounts);
        setOrders(nextOrders);
        setInvoices(nextInvoices);
      })
      .catch((loadError: unknown) => { if (!cancelled) setError(errorText(loadError)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const receivables = useMemo(() => accounts
    .filter((account) => normalizeEnumValue(account.accountType, ACCOUNT_TYPES_ORDERED) === AccountType.Customer)
    .reduce((sum, account) => sum + Math.max(account.currentBalance, 0), 0), [accounts]);
  const payables = useMemo(() => accounts
    .filter((account) => normalizeEnumValue(account.accountType, ACCOUNT_TYPES_ORDERED) === AccountType.Supplier)
    .reduce((sum, account) => sum + Math.max(account.currentBalance, 0), 0), [accounts]);
  const activeOrders = orders.filter((order) => {
    const status = normalizeEnumValue(order.orderStatus, ORDER_STATUSES_ORDERED);
    return status === 'PendingApproval' || status === 'Validated';
  }).length;
  const openInvoices = invoices.filter((invoice) =>
    invoice.balanceDue > 0 && !['void', 'voided'].includes(invoice.invoiceStatus.toLowerCase())
  ).length;
  const riskAccounts = accounts.filter((account) => {
    const tier = normalizeEnumValue(account.riskTier, RISK_TIERS_ORDERED);
    return account.isActive && (tier === RiskTier.High || tier === RiskTier.Critical ||
      (account.creditLimit > 0 && account.currentBalance > account.creditLimit));
  }).sort((left, right) => right.currentBalance - left.currentBalance);

  const kpis = [
    { label: 'Accounts Receivable', value: formatCurrency(receivables), hint: 'Customer debit balances' },
    { label: 'Accounts Payable', value: formatCurrency(payables), hint: 'Supplier balances' },
    { label: 'Active Orders', value: String(activeOrders), hint: 'Awaiting approval or fulfilment' },
    { label: 'Open Invoices', value: String(openInvoices), hint: 'Invoices with balance due' },
  ];

  return (
    <OverviewLayout
      summaryStrip={
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((kpi) => <Card key={kpi.label} padding="sm"><p className="text-[11px] font-mono uppercase tracking-wider text-ink-muted">{kpi.label}</p><p className="mt-1 text-xl font-bold font-mono tabular-nums text-ink-primary">{loading ? '—' : kpi.value}</p><p className="mt-0.5 text-[11px] text-ink-muted">{kpi.hint}</p></Card>)}
        </div>
      }
      mainContent={
        <div className="space-y-4">
          {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">{error}</p>}
          <Card padding="lg">
            <div className="flex items-center gap-2"><LayoutDashboard className="h-4 w-4 text-emerald-900" /><h2 className="text-sm font-bold text-ink-primary">Business &amp; credit ledger overview</h2></div>
            <p className="mt-2 text-xs text-ink-muted">Live totals from account balances, order lifecycle states, and invoice balances.</p>
            {loading && <p role="status" className="mt-3 text-xs text-ink-muted">Loading operational summary…</p>}
          </Card>
          <Card padding="lg">
            <div className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-800" /><h2 className="text-sm font-bold text-ink-primary">Credit risk watchlist</h2></div>
            {riskAccounts.length === 0 ? <p className="mt-2 text-xs text-ink-muted">{loading ? 'Loading account risk…' : 'No active accounts exceed their credit limit or carry a high/critical risk tier.'}</p> : (
              <ul className="mt-3 divide-y divide-borderSubtle">
                {riskAccounts.slice(0, 8).map((account) => <li key={account.id} className="flex items-center justify-between gap-3 py-2 text-xs"><span><span className="font-semibold">{account.name}</span><span className="ml-2 font-mono text-ink-muted">{account.accountCode}</span></span><span className="text-right"><span className="block font-semibold">{formatCurrency(account.currentBalance)}</span><span className="text-[10px] text-amber-800">{account.riskTier} risk</span></span></li>)}
              </ul>
            )}
          </Card>
        </div>
      }
    />
  );
};
