import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { WorkbenchLayout } from '@/app/layouts/WorkbenchLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { DataTableShell } from '@/components/data-table/DataTableShell';
import { StatusPill } from '@/components/feedback/StatusPill';
import { ApiClientError } from '@/core/api/apiClient';
import { accountsApi } from '@/core/api/endpoints/accountsApi';
import { ROUTES } from '@/constants/routes';
import { formatCurrency } from '@/lib/formatCurrency';
import type { AccountDto, LedgerEntryDto, PaymentAllocationDto } from '@/types/api.types';

const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'Unable to load or update this account.';

export const AccountDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [account, setAccount] = useState<AccountDto | null>(null);
  const [entries, setEntries] = useState<LedgerEntryDto[]>([]);
  const [allocations, setAllocations] = useState<PaymentAllocationDto[]>([]);
  const [entryType, setEntryType] = useState<'DEBIT' | 'CREDIT'>('CREDIT');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAccount = useCallback(async () => {
    if (!id) {
      setError('Account ID is missing from the route.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [nextAccount, nextEntries, nextAllocations] = await Promise.all([
        accountsApi.getById(id),
        accountsApi.getLedger(id),
        accountsApi.getAllocations(id),
      ]);
      setAccount(nextAccount);
      setEntries(nextEntries);
      setAllocations(nextAllocations);
    } catch (loadError) {
      setError(errorText(loadError));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  const postEntry = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!id) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await accountsApi.postLedgerEntry(id, {
        entryType,
        amount: Number(amount),
        notes: notes.trim() || null,
        autoAllocateFifo: entryType === 'CREDIT',
      });
      setAmount('');
      setNotes('');
      setNotice(`${entryType === 'CREDIT' ? 'Payment' : 'Debit'} posted to the ledger.`);
      await loadAccount();
    } catch (postError) {
      setError(errorText(postError));
    } finally {
      setSaving(false);
    }
  };

  const reverseEntry = async (entry: LedgerEntryDto) => {
    if (!id || !window.confirm(`Reverse this ${entry.entryType.toLowerCase()} ledger entry?`)) return;
    setSaving(true);
    setError(null);
    try {
      await accountsApi.reverseLedgerEntry(id, entry.id, { notes: 'Reversed from account ledger.' });
      setNotice('Ledger entry reversed.');
      await loadAccount();
    } catch (reverseError) {
      setError(errorText(reverseError));
    } finally {
      setSaving(false);
    }
  };

  const allocateCredit = async (entry: LedgerEntryDto) => {
    if (!id) return;
    setSaving(true);
    setError(null);
    try {
      await accountsApi.allocatePaymentFifo(id, { creditEntryId: entry.id });
      setNotice('Payment allocated against outstanding debit entries.');
      await loadAccount();
    } catch (allocationError) {
      setError(errorText(allocationError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <WorkbenchLayout
      entryStrip={
        <form onSubmit={postEntry} className="grid grid-cols-1 items-end gap-3 md:grid-cols-12">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-ink-secondary">Entry type<select value={entryType} onChange={(event) => setEntryType(event.target.value as typeof entryType)} className="mt-1 block w-full rounded-md border border-borderStrong bg-surface px-3 py-2 text-sm"><option value="CREDIT">Credit / Payment</option><option value="DEBIT">Debit / Charge</option></select></label>
          </div>
          <div className="md:col-span-3"><Input label="Amount" type="number" min="0.01" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} className="font-mono" /></div>
          <div className="md:col-span-5"><Input label="Notes / Reference" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Payment reference or notes..." /></div>
          <div className="md:col-span-2"><Button type="submit" variant="primary" size="md" className="w-full" disabled={!id} isLoading={saving}>Post Entry</Button></div>
        </form>
      }
      mainGrid={
        <div className="space-y-3">
          {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">{error}</p>}
          {notice && <p role="status" aria-live="polite" className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>}
          <DataTableShell
            columns={[
              { key: 'createdAt', header: 'Date', mono: true },
              { key: 'entryType', header: 'Entry Type', mono: true },
              { key: 'notes', header: 'Notes' },
              { key: 'amount', header: 'Amount', align: 'right', mono: true },
              { key: 'runningBalance', header: 'Running Balance', align: 'right', mono: true },
              { key: 'actions', header: 'Actions' },
            ]}
            emptyMessage={loading ? 'Loading account ledger…' : 'No ledger entries have been posted.'}
          >
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td className="px-3 py-2">{new Date(entry.createdAt).toLocaleString()}</td>
                <td className="px-3 py-2 font-mono">{entry.entryType}</td>
                <td className="px-3 py-2">{entry.notes || '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(entry.amount)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(entry.runningBalance)}</td>
                <td className="px-3 py-2"><div className="flex gap-2">{entry.entryType.toLowerCase() === 'credit' && <button type="button" disabled={saving} className="text-emerald-900 underline disabled:opacity-50" onClick={() => void allocateCredit(entry)}>Allocate FIFO</button>}<button type="button" disabled={saving} className="text-red-800 underline disabled:opacity-50" onClick={() => void reverseEntry(entry)}>Reverse</button></div></td>
              </tr>
            ))}
          </DataTableShell>
          <div className="flex justify-end"><Link to={ROUTES.APP.ACCOUNTS} className="text-xs font-semibold text-emerald-900 underline">Back to accounts</Link></div>
        </div>
      }
      summaryPanel={
        <>
          <div className="flex items-center justify-between border-b border-borderSubtle pb-3">
            <h2 className="text-sm font-bold text-ink-primary">Account Exposure</h2>
            <StatusPill label={account?.isActive ? 'Active' : 'Inactive'} tone={account?.isActive ? 'success' : 'warning'} />
          </div>
          {loading && <p role="status" className="text-xs text-ink-muted">Loading account summary…</p>}
          {account && <div className="space-y-2 text-xs">
            <p className="font-semibold text-ink-primary">{account.name}</p>
            <p className="font-mono text-ink-muted">{account.accountCode} · {account.accountType}</p>
            <div className="flex justify-between text-ink-secondary"><span>Current balance</span><span className="tabular-nums font-bold text-ink-primary">{formatCurrency(account.currentBalance)}</span></div>
            <div className="flex justify-between text-ink-secondary"><span>Credit limit</span><span className="tabular-nums">{formatCurrency(account.creditLimit)}</span></div>
            <div className="flex justify-between text-ink-secondary"><span>Risk tier</span><span>{account.riskTier}</span></div>
          </div>}
          <div className="border-t border-borderSubtle pt-3">
            <h3 className="text-xs font-bold text-ink-primary">Payment allocations ({allocations.length})</h3>
            <ul className="mt-2 space-y-1 text-[10px] text-ink-muted">
              {allocations.slice(0, 5).map((allocation) => <li key={allocation.id} className="flex justify-between gap-2"><span className="truncate font-mono">{allocation.creditEntryId.slice(0, 8)} → {allocation.debitEntryId.slice(0, 8)}</span><span>{formatCurrency(allocation.amount)}</span></li>)}
              {allocations.length === 0 && <li>No payment allocations recorded.</li>}
            </ul>
          </div>
        </>
      }
    />
  );
};
