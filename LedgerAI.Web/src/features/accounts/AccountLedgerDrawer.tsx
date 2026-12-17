import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { StatusPill } from '@/components/feedback/StatusPill';
import { accountsApi } from '@/core/api/endpoints/accountsApi';
import { ApiClientError } from '@/core/api/apiClient';
import { toast } from '@/core/feedback/toastStore';
import { ROUTES } from '@/constants/routes';
import { formatCurrency } from '@/lib/formatCurrency';
import { ACCOUNT_TYPES_ORDERED, AccountType, RISK_TIERS_ORDERED, normalizeEnumValue } from '@/types/enums';
import type { AccountDto, LedgerEntryDto, PaymentAllocationDto } from '@/types/api.types';
import { APP_PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/core/auth/authStore';

interface AccountLedgerDrawerProps {
  account: AccountDto;
  onClose: () => void;
  onUpdated: () => void | Promise<void>;
}

export const AccountLedgerDrawer: React.FC<AccountLedgerDrawerProps> = ({ account, onClose, onUpdated }) => {
  const [entries, setEntries] = useState<LedgerEntryDto[]>([]);
  const [allocations, setAllocations] = useState<PaymentAllocationDto[]>([]);
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { hasPermission } = useAuth();
  const canPostLedger = hasPermission(APP_PERMISSIONS.LEDGER_POST);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextEntries, nextAllocations] = await Promise.all([
        accountsApi.getLedger(account.id),
        accountsApi.getAllocations(account.id),
      ]);
      setEntries(nextEntries);
      setAllocations(nextAllocations);
    } catch (loadError) {
      setError(loadError instanceof ApiClientError ? loadError.message : 'Unable to load this account ledger.');
    } finally {
      setLoading(false);
    }
  }, [account.id]);

  useEffect(() => {
    void loadLedger();
  }, [loadLedger]);

  const postPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a payment amount greater than zero.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await accountsApi.postLedgerEntry(account.id, {
        entryType: 'CREDIT',
        amount: parsedAmount,
        notes: notes.trim() || null,
        autoAllocateFifo: true,
      });
      setAmount('');
      setNotes('');
      setNotice('Payment In (CREDIT) posted and FIFO allocation requested.');
      toast.success(`Payment In posted for ${account.name}.`);
      await loadLedger();
      await onUpdated();
    } catch (postError) {
      const msg = postError instanceof ApiClientError ? postError.message : 'Unable to post this payment.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const accountRoute = ROUTES.APP.ACCOUNT_DETAIL.replace(':id', account.id);
  const allocatedByCredit = allocations.reduce<Record<string, number>>((totals, allocation) => {
    totals[allocation.creditEntryId] = (totals[allocation.creditEntryId] ?? 0) + allocation.amount;
    return totals;
  }, {});

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30" role="dialog" aria-modal="true" aria-labelledby="account-ledger-drawer-title">
      <button type="button" className="absolute inset-0 cursor-default" aria-label="Close account ledger" onClick={onClose} />
      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-stone-200 bg-[#FBFAF7] p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900">Customer Ledger</p>
            <h2 id="account-ledger-drawer-title" className="mt-1 text-lg font-bold">{account.name}</h2>
            <p className="text-xs text-stone-600">{account.accountCode} · {normalizeEnumValue(account.accountType, ACCOUNT_TYPES_ORDERED) ?? 'Account'}</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>Close</Button>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 rounded-lg border border-stone-200 bg-white p-3 text-sm">
          <span>Current balance</span><strong className="text-right tabular-nums">{formatCurrency(account.currentBalance)}</strong>
          <span>Credit limit</span><strong className="text-right tabular-nums">{formatCurrency(account.creditLimit)}</strong>
          <span>Risk tier</span><span className="text-right"><StatusPill label={normalizeEnumValue(account.riskTier, RISK_TIERS_ORDERED) ?? 'Not rated'} /></span>
          <span>Status</span><span className="text-right"><StatusPill label={account.isActive ? 'Active' : 'Inactive'} tone={account.isActive ? 'success' : 'neutral'} /></span>
        </div>
        {normalizeEnumValue(account.accountType, ACCOUNT_TYPES_ORDERED) === AccountType.Customer && account.creditLimit > 0 && account.currentBalance >= account.creditLimit && <p className="mt-3 rounded-md bg-amber-50 p-3 text-xs text-amber-900">Current balance is at or above the credit limit. The server remains authoritative for credit exposure and reservations.</p>}
        {canPostLedger && normalizeEnumValue(account.accountType, ACCOUNT_TYPES_ORDERED) === AccountType.Customer && <form onSubmit={postPayment} className="mt-5 space-y-3 rounded-lg border border-stone-200 bg-white p-4">
          <h3 className="text-sm font-bold">Quick Payment In (CREDIT)</h3>
          <Input label="Amount" type="number" min="0.01" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} />
          <Input label="Reference or notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
          <Button type="submit" isLoading={saving}>Post payment</Button>
        </form>}
        {error && <div role="alert" className="mt-4 flex items-center justify-between gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-xs text-red-900"><span>{error}</span><Button type="button" size="sm" variant="outline" onClick={() => void loadLedger()}>Retry</Button></div>}
        {notice && <p role="status" aria-live="polite" className="mt-4 rounded-md border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900">{notice}</p>}
        <section className="mt-5 flex-1">
          <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-bold">Recent ledger entries</h3><Link to={accountRoute} className="text-xs font-semibold text-emerald-900 underline" onClick={onClose}>Open full ledger</Link></div>
          {loading ? <p role="status" className="py-6 text-center text-xs text-stone-600">Loading ledger…</p> : entries.length ? <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">{entries.slice(0, 20).map((entry) => {
            const allocated = allocatedByCredit[entry.id] ?? 0;
            const unallocated = entry.entryType.toUpperCase() === 'CREDIT' ? Math.max(0, entry.amount - allocated) : 0;
            return <li key={entry.id} className="flex items-center justify-between gap-3 p-3 text-xs"><div><p className="font-semibold">{entry.entryType} · {new Date(entry.createdAt).toLocaleDateString()}</p><p className="mt-1 text-stone-600">{entry.notes || 'No description'}</p>{unallocated > 0 && <p className="mt-1 text-emerald-900">Unallocated: {formatCurrency(unallocated)}</p>}</div><strong className="shrink-0 tabular-nums">{formatCurrency(entry.amount)}</strong></li>;
          })}</ul> : <p className="rounded-lg border border-dashed border-stone-300 p-6 text-center text-xs text-stone-600">No ledger entries yet.</p>}
        </section>
      </aside>
    </div>
  );
};
