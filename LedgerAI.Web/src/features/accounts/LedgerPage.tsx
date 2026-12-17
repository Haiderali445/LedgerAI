import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Eye, Printer, RotateCcw, Split } from 'lucide-react';
import { WorkbenchLayout } from '@/app/layouts/WorkbenchLayout';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { DataTableShell } from '@/components/data-table/DataTableShell';
import { LoadingState } from '@/components/feedback/LoadingState';
import { StatusPill } from '@/components/feedback/StatusPill';
import { ApiClientError } from '@/core/api/apiClient';
import { accountsApi } from '@/core/api/endpoints/accountsApi';
import { APP_PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/core/auth/authStore';
import { useTenant } from '@/core/tenant/tenantStore';
import { toast } from '@/core/feedback/toastStore';
import { formatCurrency } from '@/lib/formatCurrency';
import type { AccountDto, LedgerEntryDto } from '@/types/api.types';
import './ledgerPrint.css';

const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'Unable to process ledger operation.';

export const LedgerPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const tenant = useTenant();
  const canPost = hasPermission(APP_PERMISSIONS.LEDGER_POST);
  const canReverse = hasPermission(APP_PERMISSIONS.LEDGER_REVERSE);
  const canAllocate = hasPermission(APP_PERMISSIONS.LEDGER_ALLOCATE);

  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [entries, setEntries] = useState<LedgerEntryDto[]>([]);
  const [search, setSearch] = useState('');
  const [statementPreviewOpen, setStatementPreviewOpen] = useState(false);

  const [entryType, setEntryType] = useState<'DEBIT' | 'CREDIT'>('CREDIT');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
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
      const next = await accountsApi.list();
      setAccounts(next);
      setSelectedAccountId((curr) => curr || next[0]?.id || '');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadLedger = useCallback(async (acctId: string) => {
    if (!acctId) {
      setEntries([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setEntries(await accountsApi.getLedger(acctId));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    if (selectedAccountId) {
      void loadLedger(selectedAccountId);
    }
  }, [selectedAccountId, loadLedger]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === selectedAccountId) ?? null,
    [accounts, selectedAccountId]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((entry) =>
      `${entry.id} ${entry.invoiceId ?? ''} ${entry.orderId ?? ''} ${entry.entryType} ${entry.notes ?? ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [entries, search]);

  const handlePost = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedAccountId || !Number(amount)) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await accountsApi.postLedgerEntry(selectedAccountId, {
        entryType,
        amount: Number(amount),
        notes: notes.trim() || null,
        autoAllocateFifo: entryType === 'CREDIT',
      });
      setAmount('');
      setNotes('');
      const msg = `${entryType === 'CREDIT' ? 'Payment In (CREDIT)' : 'Payment Out / Charge (DEBIT)'} posted for ${selectedAccount?.name ?? 'account'}.`;
      setNotice(msg);
      toast.success(msg);
      await Promise.all([loadAccounts(), loadLedger(selectedAccountId)]);
    } catch (err) {
      const msg = errorText(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleReverse = async (entry: LedgerEntryDto) => {
    if (!selectedAccountId) return;
    if (!window.confirm(`Reverse ${entry.entryType} entry of ${formatCurrency(entry.amount)}?`)) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await accountsApi.reverseLedgerEntry(selectedAccountId, entry.id, { notes: 'Reversed from Ledger workspace.' });
      const msg = `Ledger entry reversed for ${selectedAccount?.name ?? 'account'}.`;
      setNotice(msg);
      toast.success(msg);
      await Promise.all([loadAccounts(), loadLedger(selectedAccountId)]);
    } catch (err) {
      const msg = errorText(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleAllocateFifo = async (entry: LedgerEntryDto) => {
    if (!selectedAccountId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await accountsApi.allocatePaymentFifo(selectedAccountId, { creditEntryId: entry.id });
      const count = res.allocations.length;
      const party = selectedAccount?.name ?? 'party';
      const msg = `FIFO allocated ${formatCurrency(res.totalAllocated)} for ${party} across ${count} open debit ${count === 1 ? 'entry' : 'entries'}; ${formatCurrency(res.remainingUnallocated)} unallocated credit remaining.`;
      setNotice(msg);
      toast.success(msg);
      await loadLedger(selectedAccountId);
    } catch (err) {
      const msg = errorText(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const downloadCsv = () => {
    const header = 'Date,Type,Amount,RunningBalance,InvoiceId,OrderId,Notes';
    const rows = filteredEntries.map((e) =>
      [
        new Date(e.createdAt).toISOString(),
        e.entryType,
        e.amount,
        e.runningBalance,
        e.invoiceId ?? '',
        e.orderId ?? '',
        `"${(e.notes ?? '').replace(/"/g, '""')}"`,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ledger-${selectedAccount?.accountCode ?? 'statement'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredEntries.length} ledger rows to CSV.`);
  };

  return (
    <>
    <WorkbenchLayout
      entryStrip={
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-ink-secondary">
              Account
              <select
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className="mt-1 block w-full rounded-md border border-borderStrong bg-surface px-3 py-2 text-sm text-ink-primary"
              >
                {accounts.map((acct) => (
                  <option key={acct.id} value={acct.id}>
                    {acct.accountCode} · {acct.name} ({formatCurrency(acct.currentBalance)})
                  </option>
                ))}
              </select>
            </label>
            <Input
              label="Search Ledger"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by invoice ID, order ID, or notes..."
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={downloadCsv} disabled={filteredEntries.length === 0}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setStatementPreviewOpen(true)} disabled={!selectedAccount}>
              <Eye className="h-4 w-4" />
              Statement Preview
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={() => { setStatementPreviewOpen(true); setTimeout(() => window.print(), 100); }} disabled={!selectedAccount}>
              <Printer className="h-4 w-4" />
              Print Statement
            </Button>
          </div>
        </div>
      }
      mainGrid={
        <div className="space-y-4">
          {error && <p role="alert" className="rounded-md border border-status-danger/30 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">{error}</p>}
          {notice && <p role="status" className="rounded-md border border-status-success/30 bg-status-success/10 px-3 py-2 text-xs text-status-success">{notice}</p>}
          {loading ? (
            <LoadingState label="Loading ledger entries…" />
          ) : (
          <DataTableShell
            columns={[
              { key: 'select', header: '' },
              { key: 'date', header: 'Date' },
              { key: 'type', header: 'Type' },
              { key: 'amount', header: 'Amount', align: 'right', mono: true },
              { key: 'balance', header: 'Running Balance', align: 'right', mono: true },
              { key: 'notes', header: 'Reference / Notes' },
              { key: 'actions', header: 'Actions', align: 'right' },
            ]}
            emptyMessage="No ledger entries match the search."
          >
            {filteredEntries.map((entry) => (
              <tr key={entry.id} className={selectedIds.has(entry.id) ? 'bg-elevated' : undefined}>
                <td className="px-3 py-2">
                  <input type="checkbox" checked={selectedIds.has(entry.id)} onChange={() => toggleRow(entry.id)} aria-label={`Select ledger entry ${entry.id}`} className="h-4 w-4 accent-pine" />
                </td>
                <td className="px-3 py-2 text-xs">{new Date(entry.createdAt).toLocaleString()}</td>
                <td className="px-3 py-2">
                  <StatusPill
                    label={entry.entryType === 'CREDIT' ? 'CREDIT · Payment In' : 'DEBIT · Payment Out'}
                    tone={entry.entryType === 'CREDIT' ? 'success' : 'warning'}
                  />
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{formatCurrency(entry.amount)}</td>
                <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">{formatCurrency(entry.runningBalance)}</td>
                <td className="px-3 py-2 text-xs text-ink-secondary">{entry.notes || entry.invoiceId || '—'}</td>
                <td className="px-3 py-2 text-right">
                  <div className="inline-flex items-center gap-1">
                    {entry.entryType === 'CREDIT' && canAllocate && (
                      <button
                        type="button"
                        title="FIFO allocate payment"
                        aria-label="FIFO allocate payment"
                        disabled={saving}
                        onClick={() => void handleAllocateFifo(entry)}
                        className="rounded p-1 text-pine hover:bg-elevated disabled:opacity-40"
                      >
                        <Split className="h-4 w-4" />
                      </button>
                    )}
                    {canReverse && (
                      <button
                        type="button"
                        title="Reverse ledger entry"
                        aria-label="Reverse ledger entry"
                        disabled={saving}
                        onClick={() => void handleReverse(entry)}
                        className="rounded p-1 text-status-danger hover:bg-elevated disabled:opacity-40"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </DataTableShell>
          )}
        </div>
      }
      summaryPanel={
        <form onSubmit={handlePost} className="space-y-3">
          <div className="border-b border-borderSubtle pb-2">
            <h2 className="text-sm font-bold text-ink-primary">Quick Ledger Posting</h2>
            {selectedAccount && (
              <p className="mt-0.5 text-xs text-ink-muted">
                Balance: <strong className="font-mono text-ink-primary">{formatCurrency(selectedAccount.currentBalance)}</strong>
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(['CREDIT', 'DEBIT'] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setEntryType(type)}
                className={`rounded-md border py-2 text-xs font-semibold ${
                  entryType === type ? 'border-pine bg-pine text-ink-inverse' : 'border-borderStrong bg-surface text-ink-secondary'
                }`}
              >
                {type === 'CREDIT' ? 'Payment In (CREDIT)' : 'Payment Out / Charge (DEBIT)'}
              </button>
            ))}
          </div>
          <Input
            label="Amount"
            type="number"
            min="0.01"
            step="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={!canPost}
          />
          <Textarea
            label="Notes / Voucher Ref"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={!canPost}
          />
          <Button type="submit" className="w-full" isLoading={saving} disabled={!canPost || !selectedAccountId}>
            Post Ledger Entry
          </Button>
        </form>
      }
    />

    <Modal
      isOpen={statementPreviewOpen}
      onClose={() => setStatementPreviewOpen(false)}
      title="Customer & Party Ledger Statement"
      maxWidth="3xl"
    >
      {selectedAccount && (
        <div className="space-y-4">
          <div className="flex justify-end gap-2 print:hidden">
            <Button type="button" variant="outline" size="sm" onClick={downloadCsv}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button type="button" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print / Save PDF
            </Button>
          </div>
          <article id="ledger-print-statement" className="rounded-md border border-borderSubtle bg-white p-5 text-[#17231d] space-y-4 text-xs">
            <header className="flex items-start justify-between border-b border-stone-300 pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-900">Account Statement</p>
                <h2 className="text-lg font-bold">{tenant.companyName || 'LedgerAI'}</h2>
                <p className="text-stone-600">Generated {new Date().toLocaleString()}</p>
              </div>
              <div className="text-right">
                <p className="font-bold text-sm">{selectedAccount.name}</p>
                <p className="font-mono text-stone-600">{selectedAccount.accountCode}</p>
                <p className="mt-1">Balance: <strong className="font-mono">{formatCurrency(selectedAccount.currentBalance)}</strong></p>
                <p>Credit Limit: <strong className="font-mono">{formatCurrency(selectedAccount.creditLimit)}</strong></p>
              </div>
            </header>
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-stone-300 text-[11px] uppercase text-stone-600">
                  <th className="py-1.5">Date</th>
                  <th className="py-1.5">Type</th>
                  <th className="py-1.5">Notes / Ref</th>
                  <th className="py-1.5 text-right">Amount</th>
                  <th className="py-1.5 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {filteredEntries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-1.5">{new Date(entry.createdAt).toLocaleDateString()}</td>
                    <td className="py-1.5 font-mono">{entry.entryType}</td>
                    <td className="py-1.5">{entry.notes || entry.invoiceId || '—'}</td>
                    <td className="py-1.5 text-right font-mono tabular-nums">{formatCurrency(entry.amount)}</td>
                    <td className="py-1.5 text-right font-mono tabular-nums font-semibold">{formatCurrency(entry.runningBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>
        </div>
      )}
    </Modal>
  </>
  );
};
