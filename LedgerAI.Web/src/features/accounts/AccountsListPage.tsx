import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, Eye, Pencil } from 'lucide-react';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { DataTableShell } from '@/components/data-table/DataTableShell';
import { Modal } from '@/components/ui/Modal';
import { StatusPill } from '@/components/feedback/StatusPill';
import { LoadingState } from '@/components/feedback/LoadingState';
import { ApiClientError } from '@/core/api/apiClient';
import { toast } from '@/core/feedback/toastStore';
import { accountsApi } from '@/core/api/endpoints/accountsApi';
import { ROUTES } from '@/constants/routes';
import { ACCOUNT_TYPES_ORDERED, AccountType, RISK_TIERS_ORDERED, RiskTier, normalizeEnumValue } from '@/types/enums';
import type { AccountDto, CreateAccountDto } from '@/types/api.types';
import { enumToNumber } from '@/lib/enumSerialization';
import { nextCodeSuggestion } from '@/lib/codeSuggestion';
import { formatCurrency } from '@/lib/formatCurrency';
import { AccountLedgerDrawer } from './AccountLedgerDrawer';

const emptyAccount = (): CreateAccountDto => ({
  accountCode: '',
  accountType: AccountType.Customer,
  name: '',
  openingBalance: 0,
  openingBalanceType: 'DR',
  creditLimit: 0,
  riskTier: RiskTier.Low,
  isActive: true,
});
const textError = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'The account request failed. Please try again.';

export const AccountsListPage: React.FC = () => {
  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<CreateAccountDto>(emptyAccount());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedAccount, setSelectedAccount] = useState<AccountDto | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setAccounts(await accountsApi.list());
    } catch (loadError) {
      setError(textError(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const filteredAccounts = useMemo(() => accounts.filter((account) =>
    `${account.accountCode} ${account.name} ${account.phoneNo ?? ''} ${account.mobileNo ?? ''}`
      .toLowerCase().includes(query.toLowerCase())
  ), [accounts, query]);

  const editAccount = (account: AccountDto) => {
    setEditingId(account.id);
    setForm({
      ...emptyAccount(),
      accountCode: account.accountCode,
      accountType: normalizeEnumValue(account.accountType, ACCOUNT_TYPES_ORDERED) ?? AccountType.Customer,
      name: account.name,
      subCategory: account.subCategory ?? null,
      cnicNo: account.cnicNo ?? null,
      phoneNo: account.phoneNo ?? null,
      mobileNo: account.mobileNo ?? null,
      whatsAppWamidRef: account.whatsAppWamidRef ?? null,
      email: account.email ?? null,
      ntnNo: account.ntnNo ?? null,
      strnNo: account.strnNo ?? null,
      ibanNo: account.ibanNo ?? null,
      bankAccountNo: account.bankAccountNo ?? null,
      contactPerson: account.contactPerson ?? null,
      cpContactNo: account.cpContactNo ?? null,
      address: account.address ?? null,
      businessAddress: account.businessAddress ?? null,
      remarks: account.remarks ?? null,
      metadataJson: account.metadataJson,
      creditLimit: account.creditLimit,
      riskTier: normalizeEnumValue(account.riskTier, RISK_TIERS_ORDERED) ?? RiskTier.Low,
      isActive: account.isActive,
    });
    setShowForm(true);
    setError(null);
  };

  const saveAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        ...form,
        accountType: enumToNumber(form.accountType, ACCOUNT_TYPES_ORDERED),
        riskTier: enumToNumber(form.riskTier, RISK_TIERS_ORDERED),
      };
      if (editingId) {
        const { openingBalance: _openingBalance, openingBalanceType: _openingBalanceType, ...updatePayload } = payload;
        const saved = await accountsApi.update(editingId, updatePayload);
        setAccounts((current) => current.map((item) => item.id === saved.id ? saved : item));
        setNotice(`Account ${saved.accountCode} updated.`);
        toast.success(`Account ${saved.accountCode} updated.`);
      } else {
        const saved = await accountsApi.create(payload);
        setAccounts((current) => [...current, saved]);
        setNotice(`Account ${saved.accountCode} created.`);
        toast.success(`Account ${saved.accountCode} created.`);
      }
      setShowForm(false);
    } catch (saveError) {
      const msg = textError(saveError);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (account: AccountDto) => {
    if (!window.confirm(`Deactivate ${account.name} (${account.accountCode})?`)) return;
    setError(null);
    try {
      const saved = await accountsApi.softDelete(account.id);
      setAccounts((current) => current.map((item) => item.id === saved.id ? saved : item));
      setNotice(`Account ${saved.accountCode} deactivated.`);
      toast.success(`Account ${saved.accountCode} deactivated.`);
    } catch (deleteError) {
      const msg = textError(deleteError);
      setError(msg);
      toast.error(msg);
    }
  };

  const beginCreate = () => {
    setEditingId(null);
    setForm({ ...emptyAccount(), accountCode: nextCodeSuggestion(accounts.map((account) => account.accountCode), 'ACC') });
    setShowForm(true);
    setError(null);
  };

  return (
    <>
      <OverviewLayout
        summaryStrip={
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
              <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Total Accounts</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">{accounts.length}</p>
            </div>
            <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
              <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Active Parties</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-status-success">{accounts.filter((a) => a.isActive).length}</p>
            </div>
            <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
              <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Credit Exposure</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-brass">{formatCurrency(accounts.reduce((sum, a) => sum + a.currentBalance, 0))}</p>
            </div>
            <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
              <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Total Credit Limit</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">{formatCurrency(accounts.reduce((sum, a) => sum + a.creditLimit, 0))}</p>
            </div>
          </div>
        }
        filterBar={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search account code, name, or phone..." aria-label="Search accounts" />
          <Button type="button" onClick={beginCreate}>+ New Account</Button>
        </div>
      }
        mainContent={
        <div className="space-y-4">
          {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900"><span>{error}</span><Button type="button" variant="outline" size="sm" onClick={() => void loadAccounts()}>Retry</Button></div>}
          {notice && <p role="status" aria-live="polite" className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>}
          <Modal isOpen={showForm} onClose={() => setShowForm(false)} title={editingId ? 'Edit account' : 'Create account'} maxWidth="2xl">
            <form onSubmit={saveAccount} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Input label="Account code (suggested)" required value={form.accountCode} onChange={(event) => setForm({ ...form, accountCode: event.target.value })} />
              <Input label="Account name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
              <label className="text-xs font-medium">Account type<select value={form.accountType} onChange={(event) => setForm({ ...form, accountType: event.target.value as AccountType })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm">{Object.values(AccountType).map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
              <Input label="Credit limit" type="number" min="0" step="0.01" value={form.creditLimit} onChange={(event) => setForm({ ...form, creditLimit: Number(event.target.value) })} />
              {!editingId && <><Input label="Opening balance" type="number" step="0.01" value={form.openingBalance} onChange={(event) => setForm({ ...form, openingBalance: Number(event.target.value) })} /><label className="text-xs font-medium">Opening balance type<select value={form.openingBalanceType ?? 'DR'} onChange={(event) => setForm({ ...form, openingBalanceType: event.target.value })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="DR">Debit</option><option value="CR">Credit</option></select></label></>}
              <label className="text-xs font-medium">Risk tier<select value={form.riskTier} onChange={(event) => setForm({ ...form, riskTier: event.target.value as RiskTier })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm">{Object.values(RiskTier).map((tier) => <option key={tier} value={tier}>{tier}</option>)}</select></label>
              <Input label="Phone" value={form.phoneNo ?? ''} onChange={(event) => setForm({ ...form, phoneNo: event.target.value || null })} />
              <Input label="Mobile" value={form.mobileNo ?? ''} onChange={(event) => setForm({ ...form, mobileNo: event.target.value || null })} />
              <Input label="Email" type="email" value={form.email ?? ''} onChange={(event) => setForm({ ...form, email: event.target.value || null })} />
              <Input label="Subcategory" value={form.subCategory ?? ''} onChange={(event) => setForm({ ...form, subCategory: event.target.value || null })} />
              <Input label="Contact person" value={form.contactPerson ?? ''} onChange={(event) => setForm({ ...form, contactPerson: event.target.value || null })} />
              <Input label="Contact person phone" value={form.cpContactNo ?? ''} onChange={(event) => setForm({ ...form, cpContactNo: event.target.value || null })} />
              <Input label="NTN" value={form.ntnNo ?? ''} onChange={(event) => setForm({ ...form, ntnNo: event.target.value || null })} />
              <Input label="STRN" value={form.strnNo ?? ''} onChange={(event) => setForm({ ...form, strnNo: event.target.value || null })} />
              <Input label="CNIC" value={form.cnicNo ?? ''} onChange={(event) => setForm({ ...form, cnicNo: event.target.value || null })} />
              <Input label="WhatsApp reference" value={form.whatsAppWamidRef ?? ''} onChange={(event) => setForm({ ...form, whatsAppWamidRef: event.target.value || null })} />
              <Input label="IBAN" value={form.ibanNo ?? ''} onChange={(event) => setForm({ ...form, ibanNo: event.target.value || null })} />
              <Input label="Bank account" value={form.bankAccountNo ?? ''} onChange={(event) => setForm({ ...form, bankAccountNo: event.target.value || null })} />
              <Input label="Address" value={form.address ?? ''} onChange={(event) => setForm({ ...form, address: event.target.value || null })} />
              <Input label="Business address" value={form.businessAddress ?? ''} onChange={(event) => setForm({ ...form, businessAddress: event.target.value || null })} />
              <Input label="Remarks" value={form.remarks ?? ''} onChange={(event) => setForm({ ...form, remarks: event.target.value || null })} />
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} />Active</label>
              <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-4"><Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button><Button type="submit" isLoading={saving}>{editingId ? 'Save changes' : 'Create account'}</Button></div>
            </form>
          </Modal>
          {loading ? <LoadingState label="Loading accounts…" /> : (
            <DataTableShell
              columns={[
                { key: 'select', header: '' },
                { key: 'accountCode', header: 'Account Code', mono: true },
                { key: 'name', header: 'Account Name' },
                { key: 'accountType', header: 'Account Type' },
                { key: 'creditLimit', header: 'Credit Limit', align: 'right', mono: true },
                { key: 'currentBalance', header: 'Current Balance', align: 'right', mono: true },
                { key: 'riskTier', header: 'Risk Tier' },
                { key: 'actions', header: 'Actions', align: 'right' },
              ]}
              emptyMessage="No accounts match your search."
            >
              {filteredAccounts.map((account) => {
                const isSelected = selectedAccount?.id === account.id;
                return (
                  <tr key={account.id} className={isSelected ? 'bg-elevated' : undefined}>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => setSelectedAccount(isSelected ? null : account)}
                        aria-label={`Select ${account.name}`}
                        className="h-4 w-4 accent-pine"
                      />
                    </td>
                    <td className="px-3 py-2 font-mono"><Link className="text-emerald-900 underline" to={ROUTES.APP.ACCOUNT_DETAIL.replace(':id', account.id)}>{account.accountCode}</Link></td>
                    <td className="px-3 py-2">{account.name}</td><td className="px-3 py-2">{normalizeEnumValue(account.accountType, ACCOUNT_TYPES_ORDERED) ?? 'Other'}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(account.creditLimit)}</td><td className="px-3 py-2 text-right tabular-nums">{formatCurrency(account.currentBalance)}</td>
                    <td className="px-3 py-2"><StatusPill label={normalizeEnumValue(account.riskTier, RISK_TIERS_ORDERED) ?? 'Not rated'} /></td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" title="Inspect ledger" aria-label={`Inspect ledger for ${account.name}`} className="rounded p-1 text-pine hover:bg-elevated" onClick={() => setSelectedAccount(account)}><Eye className="h-4 w-4" /></button>
                        <button type="button" title="Edit account" aria-label={`Edit ${account.name}`} className="rounded p-1 text-ink-secondary hover:bg-elevated hover:text-ink-primary" onClick={() => editAccount(account)}><Pencil className="h-4 w-4" /></button>
                        {account.isActive && <button type="button" title="Deactivate account" aria-label={`Deactivate ${account.name}`} className="rounded p-1 text-status-danger hover:bg-elevated" onClick={() => void deactivate(account)}><Ban className="h-4 w-4" /></button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </DataTableShell>
          )}
        </div>
        }
      />
      {selectedAccount && <AccountLedgerDrawer account={selectedAccount} onClose={() => setSelectedAccount(null)} onUpdated={async () => { await loadAccounts(); setSelectedAccount(await accountsApi.getById(selectedAccount.id)); }} />}
    </>
  );
};
