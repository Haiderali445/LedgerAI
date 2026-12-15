import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { DataTableShell } from '@/components/data-table/DataTableShell';
import { StatusPill } from '@/components/feedback/StatusPill';
import { ApiClientError } from '@/core/api/apiClient';
import { accountsApi } from '@/core/api/endpoints/accountsApi';
import { ROUTES } from '@/constants/routes';
import { formatCurrency } from '@/lib/formatCurrency';
import type { AccountDto } from '@/types/api.types';
import { ACCOUNT_TYPES_ORDERED, AccountType, RISK_TIERS_ORDERED, normalizeEnumValue } from '@/types/enums';

export const AccountCategoriesPage: React.FC = () => {
  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [selectedType, setSelectedType] = useState<AccountType | 'ALL'>('ALL');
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

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setAccounts(await accountsApi.list());
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load account categories.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const categorySummaries = useMemo(
    () =>
      ACCOUNT_TYPES_ORDERED.map((type) => {
        const matching = accounts.filter(
          (a) => normalizeEnumValue(a.accountType, ACCOUNT_TYPES_ORDERED) === type
        );
        return {
          type,
          count: matching.length,
          activeCount: matching.filter((a) => a.isActive).length,
          totalBalance: matching.reduce((sum, a) => sum + a.currentBalance, 0),
          totalLimit: matching.reduce((sum, a) => sum + a.creditLimit, 0),
        };
      }),
    [accounts]
  );

  const visibleAccounts = useMemo(
    () =>
      selectedType === 'ALL'
        ? accounts
        : accounts.filter(
            (a) => normalizeEnumValue(a.accountType, ACCOUNT_TYPES_ORDERED) === selectedType
          ),
    [accounts, selectedType]
  );

  return (
    <OverviewLayout
      summaryStrip={
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
          {categorySummaries.map((cat) => {
            const active = selectedType === cat.type;
            return (
              <button
                key={cat.type}
                type="button"
                onClick={() => setSelectedType(active ? 'ALL' : cat.type)}
                className={`rounded-md border p-3 text-left transition-colors shadow-card ${
                  active ? 'border-pine bg-elevated ring-1 ring-pine/30' : 'border-borderSubtle bg-surface hover:border-borderStrong'
                }`}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{cat.type}</p>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums text-ink-primary">{cat.count}</p>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-brass">{formatCurrency(cat.totalBalance)}</p>
              </button>
            );
          })}
        </div>
      }
      filterBar={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-ink-primary">
              {selectedType === 'ALL' ? 'All Account Categories' : `${selectedType} Accounts`}
            </h2>
            <p className="text-xs text-ink-muted">Click a category card above to filter parties by ledger classification.</p>
          </div>
          {selectedType !== 'ALL' && (
            <Button type="button" variant="outline" size="sm" onClick={() => setSelectedType('ALL')}>
              Show All Categories
            </Button>
          )}
        </div>
      }
      mainContent={
        <div className="space-y-4">
          {error && (
            <div role="alert" className="flex items-center justify-between rounded-md border border-status-danger/30 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
              <span>{error}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => void loadAccounts()}>
                Retry
              </Button>
            </div>
          )}
          <Card padding="sm">
            <DataTableShell
              columns={[
                { key: 'select', header: '' },
                { key: 'code', header: 'Code', mono: true },
                { key: 'name', header: 'Account Name' },
                { key: 'type', header: 'Category' },
                { key: 'balance', header: 'Balance', align: 'right', mono: true },
                { key: 'limit', header: 'Credit Limit', align: 'right', mono: true },
                { key: 'risk', header: 'Risk Tier' },
                { key: 'actions', header: 'Actions', align: 'right' },
              ]}
              emptyMessage={loading ? 'Loading account categories…' : 'No accounts in this category.'}
            >
              {visibleAccounts.map((account) => (
                <tr key={account.id} className={selectedIds.has(account.id) ? 'bg-elevated' : undefined}>
                  <td className="px-3 py-2">
                    <input type="checkbox" checked={selectedIds.has(account.id)} onChange={() => toggleRow(account.id)} aria-label={`Select ${account.name}`} className="h-4 w-4 accent-pine" />
                  </td>
                  <td className="px-3 py-2 font-mono">{account.accountCode}</td>
                  <td className="px-3 py-2 font-medium">{account.name}</td>
                  <td className="px-3 py-2">
                    <StatusPill label={normalizeEnumValue(account.accountType, ACCOUNT_TYPES_ORDERED) ?? 'Other'} tone="neutral" />
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{formatCurrency(account.currentBalance)}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{formatCurrency(account.creditLimit)}</td>
                  <td className="px-3 py-2">
                    <StatusPill label={normalizeEnumValue(account.riskTier, RISK_TIERS_ORDERED) ?? 'Low'} tone="info" />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Link
                      to={`${ROUTES.APP.ACCOUNTS}/${account.id}`}
                      title="Open account ledger"
                      className="inline-flex items-center gap-1 rounded p-1 text-pine hover:bg-elevated"
                    >
                      <Eye className="h-4 w-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </DataTableShell>
          </Card>
        </div>
      }
    />
  );
};
