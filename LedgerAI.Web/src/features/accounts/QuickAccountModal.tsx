import React, { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { ApiClientError } from '@/core/api/apiClient';
import { accountsApi } from '@/core/api/endpoints/accountsApi';
import { toast } from '@/core/feedback/toastStore';
import { enumToNumber } from '@/lib/enumSerialization';
import { nextCodeSuggestion } from '@/lib/codeSuggestion';
import type { AccountDto } from '@/types/api.types';
import {
  ACCOUNT_TYPES_ORDERED,
  AccountType,
  RISK_TIERS_ORDERED,
  RiskTier,
} from '@/types/enums';

export interface QuickAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingAccounts: AccountDto[];
  defaultType?: AccountType;
  onCreated: (account: AccountDto) => void;
}

export const QuickAccountModal: React.FC<QuickAccountModalProps> = ({
  isOpen,
  onClose,
  existingAccounts,
  defaultType = AccountType.Customer,
  onCreated,
}) => {
  const [accountCode, setAccountCode] = useState('');
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState<AccountType>(defaultType);
  const [phoneNo, setPhoneNo] = useState('');
  const [creditLimit, setCreditLimit] = useState('0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setAccountCode(
      nextCodeSuggestion(
        existingAccounts.map((a) => a.accountCode),
        defaultType === AccountType.Supplier ? 'SUP' : 'CUST'
      )
    );
    setName('');
    setAccountType(defaultType);
    setPhoneNo('');
    setCreditLimit('0');
    setError(null);
  }, [isOpen, existingAccounts, defaultType]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!accountCode.trim() || !name.trim()) {
      setError('Account code and name are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await accountsApi.create({
        accountCode: accountCode.trim(),
        accountType: enumToNumber(accountType, ACCOUNT_TYPES_ORDERED),
        name: name.trim(),
        phoneNo: phoneNo.trim() || null,
        openingBalance: 0,
        openingBalanceType: 'DR',
        creditLimit: Math.max(0, Number(creditLimit) || 0),
        riskTier: enumToNumber(RiskTier.Low, RISK_TIERS_ORDERED),
        isActive: true,
      });
      toast.success(`Account ${created.accountCode} · ${created.name} created.`);
      onCreated(created);
      onClose();
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to create account.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Quick Create Customer / Seller"
      description="Create a party account and select it immediately without leaving your order."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && (
          <p role="alert" className="rounded-md border border-status-danger/30 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
            {error}
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Account Code"
            required
            value={accountCode}
            onChange={(e) => setAccountCode(e.target.value)}
          />
          <label className="block text-xs font-medium text-ink-secondary">
            Account Type
            <select
              value={accountType}
              onChange={(e) => setAccountType(e.target.value as AccountType)}
              className="mt-1 block w-full rounded-md border border-borderStrong bg-surface px-3 py-2 text-sm text-ink-primary"
            >
              <option value={AccountType.Customer}>Customer</option>
              <option value={AccountType.Supplier}>Seller / Supplier</option>
              <option value={AccountType.Transporter}>Transporter</option>
            </select>
          </label>
        </div>
        <Input
          label="Party Name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Al-Noor Traders"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Phone Number"
            value={phoneNo}
            onChange={(e) => setPhoneNo(e.target.value)}
            placeholder="0300-1234567"
          />
          <Input
            label="Credit Limit"
            type="number"
            min="0"
            step="0.01"
            value={creditLimit}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setCreditLimit(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" isLoading={saving}>
            Create & Select
          </Button>
        </div>
      </form>
    </Modal>
  );
};
