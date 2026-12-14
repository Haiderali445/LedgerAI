import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, CheckCircle2, PauseCircle, Search, SlidersHorizontal, UserRoundPlus } from 'lucide-react';
import { ApiClientError } from '@/core/api/apiClient';
import { companyApi } from '@/core/api/endpoints/companyApi';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { UserRole } from '@/types/enums';
import type {
  CompanyProfileDto,
  CreateUserDto,
  RegisterCompanyRequestDto,
  UpdateCompanyProfileDto,
  UserDto,
} from '@/types/api.types';

function getEntitlementGroups(features: Record<string, boolean>): Array<[string, Array<[string, string]>]> {
  const grouped = new Map<string, Array<[string, string]>>();
  Object.keys(features).forEach((key) => {
    const parts = key.split('.');
    const group = parts[0] ?? key;
    const nameParts = parts.slice(1);
    const name = nameParts.join('.').replace(/_/g, ' ');
    const label = name.replace(/\b\w/g, (letter) => letter.toUpperCase());
    const entries = grouped.get(group) ?? [];
    entries.push([key, label]);
    grouped.set(group, entries);
  });
  return Array.from(grouped.entries());
}

function formatFeatureLabel(key: string): string {
  return key.replace(/[._-]/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getFeatureDescription(key: string): string {
  const feature = key.split('.').slice(1).join('.').toLowerCase();
  const descriptions: Record<string, string> = {
    catalog: 'Product and category management for this workspace.',
    inventory: 'Stock, warehouse, batch, and movement operations.',
    orders: 'Order creation and lifecycle actions.',
    invoicing: 'Invoice creation, payment, and return workflows.',
    credit_ledger: 'Account balances, credit exposure, and ledger operations.',
    reports: 'Operational reporting and audit visibility.',
    ai: 'AI-assisted workflows and ingress features.',
    pos: 'Point-of-sale workflows.',
    offline_sync: 'Offline data synchronization.',
    whatsapp: 'WhatsApp messaging and ingress.',
    meta: 'Meta platform integrations.',
    email: 'Email channel operations.',
  };
  return descriptions[feature] ?? `${formatFeatureLabel(key)} access for this workspace.`;
}

function toProfileUpdate(company: CompanyProfileDto): UpdateCompanyProfileDto {
  return {
    businessName: company.businessName,
    domainSlug: company.domainSlug ?? null,
    whatsAppPhoneNumberId: company.whatsAppPhoneNumberId ?? null,
    ntnNo: company.ntnNo ?? null,
    strnNo: company.strnNo ?? null,
    currencyCode: company.currencyCode,
  };
}

const emptyCompanyForm = {
  tenantCode: '',
  businessName: '',
  currencyCode: 'PKR',
  domainSlug: '',
  ownerUserCode: '',
  ownerFullName: '',
  ownerEmail: '',
  ownerPassword: '',
  provisioningKey: '',
};

const emptyUserForm: { userCode: string; fullName: string; email: string; role: string; password: string } = {
  userCode: '',
  fullName: '',
  email: '',
  role: UserRole.Operator,
  password: '',
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ApiClientError)) return fallback;
  const details = error.errors.length > 0 ? ` ${error.errors.join(' ')}` : '';
  if (error.status === 403) return `Master Tenant access or provisioning key was rejected.${details}`;
  if (error.status === 409) return `A company with this code or domain already exists.${details}`;
  if (error.status === 400) return `Company data was rejected.${details}`;
  return `${error.message}${details}`;
}

export const PlatformCompaniesPage: React.FC = () => {
  const [companies, setCompanies] = useState<CompanyProfileDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [pendingCompanyId, setPendingCompanyId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [form, setForm] = useState(emptyCompanyForm);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [profileDraft, setProfileDraft] = useState<{ companyId: string; values: UpdateCompanyProfileDto } | null>(null);
  const [entitlementDraft, setEntitlementDraft] = useState<{ companyId: string; values: Record<string, boolean> } | null>(null);
  const [companyUsers, setCompanyUsers] = useState<UserDto[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [userForm, setUserForm] = useState(emptyUserForm);
  const [resetPasswords, setResetPasswords] = useState<Record<string, string>>({});

  const filteredCompanies = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return companies.filter((company) => {
      const matchesSearch = !query ||
        company.businessName.toLowerCase().includes(query) ||
        company.tenantCode.toLowerCase().includes(query) ||
        company.id.toLowerCase().includes(query);
      const matchesStatus = statusFilter === 'all' ||
        (statusFilter === 'active' ? company.isActive : !company.isActive);
      return matchesSearch && matchesStatus;
    });
  }, [companies, searchQuery, statusFilter]);

  const selectedCompany = filteredCompanies.find((company) => company.id === selectedCompanyId) ??
    filteredCompanies[0] ??
    null;
  const selectedProfile = selectedCompany
    ? profileDraft?.companyId === selectedCompany.id
      ? profileDraft.values
      : toProfileUpdate(selectedCompany)
    : null;
  const selectedFeatures = selectedCompany
    ? entitlementDraft?.companyId === selectedCompany.id
      ? entitlementDraft.values
      : selectedCompany.allowedFeatures
    : {};

  const loadCompanies = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setCompanies(await companyApi.listPlatformCompanies());
    } catch (loadError) {
      setError(getErrorMessage(loadError, 'Unable to load platform companies.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCompanies();
  }, [loadCompanies]);

  useEffect(() => {
    if (!selectedCompany) {
      setCompanyUsers([]);
      return;
    }

    let cancelled = false;
    setIsLoadingUsers(true);
    companyApi.listPlatformCompanyUsers(selectedCompany.id)
      .then((users) => {
        if (!cancelled) setCompanyUsers(users);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) setError(getErrorMessage(loadError, 'Unable to load company user accounts.'));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingUsers(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCompany?.id]);

  const handleCreateCompany = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!form.provisioningKey.trim()) {
      setError('Enter the configured provisioning key.');
      return;
    }

    setIsCreating(true);
    try {
      const request: RegisterCompanyRequestDto = {
        tenantCode: form.tenantCode.trim(),
        businessName: form.businessName.trim(),
        currencyCode: form.currencyCode.trim().toUpperCase() || 'PKR',
        domainSlug: form.domainSlug.trim() || null,
        ownerUserCode: form.ownerUserCode.trim(),
        ownerFullName: form.ownerFullName.trim(),
        ownerEmail: form.ownerEmail.trim(),
        ownerPassword: form.ownerPassword,
      };
      const created = await companyApi.register(request, form.provisioningKey.trim());
      setCompanies((current) => [...current, created].sort((a, b) => a.tenantCode.localeCompare(b.tenantCode)));
      setSelectedCompanyId(created.id);
      setSearchQuery('');
      setStatusFilter('all');
      setNotice(`${created.businessName} was provisioned. Company modules and platforms are off by default where applicable.`);
      setForm(emptyCompanyForm);
      setShowCreateForm(false);
    } catch (createError) {
      setError(getErrorMessage(createError, 'Unable to provision company.'));
    } finally {
      setIsCreating(false);
    }
  };

  const updateCompany = (company: CompanyProfileDto) => {
    setCompanies((current) => current.map((item) => item.id === company.id ? company : item));
  };

  const handleEntitlementChange = (company: CompanyProfileDto, key: string, enabled: boolean) => {
    setEntitlementDraft({
      companyId: company.id,
      values: { ...selectedFeatures, [key]: enabled },
    });
  };

  const handleEntitlementSave = async (company: CompanyProfileDto) => {
    setError(null);
    setNotice(null);
    setPendingCompanyId(company.id);
    try {
      const updated = await companyApi.updateCompanyEntitlements(company.id, selectedFeatures);
      updateCompany(updated);
      setEntitlementDraft(null);
      setNotice(`Module access saved for ${company.tenantCode}.`);
    } catch (updateError) {
      setError(getErrorMessage(updateError, 'Unable to update company access.'));
    } finally {
      setPendingCompanyId(null);
    }
  };

  const handleBulkEntitlementChange = async (company: CompanyProfileDto, enabled: boolean) => {
    setEntitlementDraft({
      companyId: company.id,
      values: Object.fromEntries(Object.keys(company.allowedFeatures).map((key) => [key, enabled])),
    });
  };

  const handleProfileSave = async (company: CompanyProfileDto) => {
    if (!selectedProfile) return;
    setError(null);
    setNotice(null);
    setPendingCompanyId(company.id);
    try {
      const updated = await companyApi.updatePlatformCompanyProfile(company.id, selectedProfile);
      updateCompany(updated);
      setProfileDraft({ companyId: updated.id, values: toProfileUpdate(updated) });
      setNotice(`Company profile saved for ${updated.tenantCode}.`);
    } catch (updateError) {
      setError(getErrorMessage(updateError, 'Unable to save company profile.'));
    } finally {
      setPendingCompanyId(null);
    }
  };

  const handleCreateCompanyUser = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedCompany) return;
    setError(null);
    setNotice(null);
    setIsCreatingUser(true);
    const request: CreateUserDto = {
      ...userForm,
      isActive: true,
    };
    try {
      const created = await companyApi.createPlatformCompanyUser(selectedCompany.id, request);
      setCompanyUsers((current) => [...current, created].sort((a, b) => a.userCode.localeCompare(b.userCode)));
      setUserForm(emptyUserForm);
      setNotice(`Account ${created.userCode} was created for ${selectedCompany.tenantCode}.`);
    } catch (createError) {
      setError(getErrorMessage(createError, 'Unable to create the company user account.'));
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handlePasswordReset = async (user: UserDto) => {
    if (!selectedCompany) return;
    const newPassword = resetPasswords[user.id] ?? '';
    setError(null);
    setNotice(null);
    setPendingUserId(user.id);
    try {
      await companyApi.resetPlatformCompanyUserPassword(selectedCompany.id, user.id, newPassword);
      setCompanyUsers((current) => current.map((item) => item.id === user.id ? { ...item, hasPassword: true } : item));
      setResetPasswords((current) => ({ ...current, [user.id]: '' }));
      setNotice(`Password reset for ${user.userCode}.`);
    } catch (resetError) {
      setError(getErrorMessage(resetError, 'Unable to reset the user password.'));
    } finally {
      setPendingUserId(null);
    }
  };

  const handleStatusChange = async (company: CompanyProfileDto) => {
    setError(null);
    setNotice(null);
    setPendingCompanyId(company.id);
    try {
      updateCompany(await companyApi.updateCompanyStatus(company.id, !company.isActive));
      setNotice(`${company.tenantCode} ${company.isActive ? 'deactivated' : 'activated'}.`);
    } catch (updateError) {
      setError(getErrorMessage(updateError, 'Unable to update company status.'));
    } finally {
      setPendingCompanyId(null);
    }
  };

  const activeCount = companies.filter((company) => company.isActive).length;
  const inactiveCount = companies.length - activeCount;

  return (
    <div className="space-y-5">
      <header className="rounded-xl bg-[#10251F] p-5 text-white shadow-lg sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/10">
              <Building2 className="h-5 w-5 text-[#D8C18B]" />
            </span>
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-white/65">Platform Master</p>
              <h2 className="mt-0.5 text-lg font-bold">Workspace Control Center</h2>
              <p className="mt-1 text-xs text-white/70">Provision companies and manage server-enforced access.</p>
            </div>
          </div>
          <Button type="button" onClick={() => setShowCreateForm((shown) => !shown)}>
            {showCreateForm ? 'Close provision form' : 'Provision company'}
          </Button>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-white/10 bg-white/[0.06] p-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-white/65">Total Provisioned Companies</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{companies.length}</p>
          </div>
          <div className="rounded-lg border border-emerald-200/20 bg-emerald-300/[0.08] p-3">
            <p className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-emerald-100/80">
              <CheckCircle2 className="h-3.5 w-3.5" /> Active Workspaces
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{activeCount}</p>
          </div>
          <div className="rounded-lg border border-amber-200/20 bg-amber-300/[0.08] p-3">
            <p className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-amber-100/80">
              <PauseCircle className="h-3.5 w-3.5" /> Suspended Workspaces
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{inactiveCount}</p>
          </div>
        </div>
      </header>

      <div className="grid gap-3 rounded-xl border border-borderStrong bg-surface p-3 shadow-card sm:grid-cols-[minmax(0,1fr)_190px]">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search business name, tenant code, or ID"
            aria-label="Search companies"
            className="w-full rounded-md border border-borderStrong bg-canvas py-2.5 pl-9 pr-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-pine focus:outline-none focus:ring-2 focus:ring-pine/20"
          />
        </label>
        <label className="relative block">
          <SlidersHorizontal className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
            aria-label="Filter companies by status"
            className="w-full appearance-none rounded-md border border-borderStrong bg-canvas py-2.5 pl-9 pr-3 text-sm font-medium text-ink-primary focus:border-pine focus:outline-none focus:ring-2 focus:ring-pine/20"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-status-danger/30 bg-status-dangerBg px-3 py-2.5 text-sm text-status-danger">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" aria-live="polite" className="rounded-md border border-status-success/30 bg-status-successBg px-3 py-2.5 text-sm text-status-success">
          {notice}
        </p>
      )}

      {showCreateForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-stone-950/60"
            aria-label="Close provision company dialog"
            onClick={() => setShowCreateForm(false)}
          />
          <div role="dialog" aria-modal="true" aria-labelledby="provision-company-title" className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-stone-200 bg-white p-5 shadow-2xl sm:p-7">
          <form onSubmit={handleCreateCompany} className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
              <h3 id="provision-company-title" className="text-sm font-bold text-ink-primary">Create company workspace</h3>
              <p className="mt-1 text-xs text-ink-muted">
                New workspaces start with external channels, POS, and offline sync disabled. Adjust access after creation.
              </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => setShowCreateForm(false)}>Close</Button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <Input label="Company Code *" value={form.tenantCode} onChange={(event) => setForm({ ...form, tenantCode: event.target.value })} required />
              <Input label="Business Name *" value={form.businessName} onChange={(event) => setForm({ ...form, businessName: event.target.value })} required />
              <Input label="Currency" maxLength={3} value={form.currencyCode} onChange={(event) => setForm({ ...form, currencyCode: event.target.value })} />
              <Input label="Domain Slug" value={form.domainSlug} onChange={(event) => setForm({ ...form, domainSlug: event.target.value })} />
              <Input label="Owner User Code *" value={form.ownerUserCode} onChange={(event) => setForm({ ...form, ownerUserCode: event.target.value })} required />
              <Input label="Owner Full Name *" value={form.ownerFullName} onChange={(event) => setForm({ ...form, ownerFullName: event.target.value })} required />
              <Input label="Owner Email *" type="email" value={form.ownerEmail} onChange={(event) => setForm({ ...form, ownerEmail: event.target.value })} required />
              <Input label="Owner Password *" type="password" autoComplete="new-password" value={form.ownerPassword} onChange={(event) => setForm({ ...form, ownerPassword: event.target.value })} required />
              <Input label="Provisioning Key *" type="password" autoComplete="off" value={form.provisioningKey} onChange={(event) => setForm({ ...form, provisioningKey: event.target.value })} required />
            </div>
            <div className="flex justify-end">
              <Button type="submit" isLoading={isCreating}>Create company</Button>
            </div>
          </form>
          </div>
        </div>
      )}

      {isLoading ? (
        <p className="py-10 text-center text-sm text-ink-muted">Loading platform companies…</p>
      ) : companies.length === 0 ? (
        <Card padding="lg">
          <p className="text-center text-sm text-ink-muted">No companies have been provisioned yet.</p>
        </Card>
      ) : filteredCompanies.length === 0 ? (
        <Card padding="lg">
          <p className="text-center text-sm text-ink-muted">No companies match the current search and status filter.</p>
        </Card>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(270px,0.72fr)_minmax(0,1.7fr)]">
          <Card padding="sm" className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-borderSubtle px-3 py-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-primary">Workspaces</h3>
              <span className="rounded-full bg-elevated px-2 py-0.5 text-[10px] font-mono text-ink-secondary">
                {filteredCompanies.length}
              </span>
            </div>
            <div className="max-h-[70vh] space-y-1 overflow-y-auto p-2">
              {filteredCompanies.map((company) => {
                const isSelected = selectedCompany?.id === company.id;
                return (
                  <button
                    key={company.id}
                    type="button"
                    onClick={() => {
                      setSelectedCompanyId(company.id);
                      setProfileDraft({ companyId: company.id, values: toProfileUpdate(company) });
                      setEntitlementDraft(null);
                      setUserForm(emptyUserForm);
                    }}
                    aria-current={isSelected ? 'true' : undefined}
                    className={`w-full rounded-lg border px-3 py-3 text-left transition-colors ${
                      isSelected
                        ? 'border-[#18382F] bg-[#18382F] text-white shadow-sm'
                        : 'border-transparent bg-canvas text-ink-primary hover:border-borderStrong hover:bg-elevated'
                    }`}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{company.businessName}</span>
                        <span className={`mt-1 block truncate font-mono text-[10px] ${isSelected ? 'text-white/70' : 'text-ink-muted'}`}>
                          {company.tenantCode}
                        </span>
                      </span>
                      <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${company.isActive ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                    </span>
                    <span className={`mt-2 block truncate text-[10px] ${isSelected ? 'text-white/60' : 'text-ink-muted'}`}>
                      {company.id}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          {selectedCompany && selectedProfile && (
            <div className="space-y-4">
              <Card padding="lg" className="space-y-5 border-t-4 border-t-[#113829]">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-borderSubtle pb-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#18382F] text-white">
                      <Building2 className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold text-ink-primary">{selectedCompany.businessName}</h3>
                      <p className="mt-1 break-all font-mono text-[10px] text-ink-muted">{selectedCompany.id}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                      selectedCompany.isActive ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
                    }`}>
                      {selectedCompany.isActive ? 'ACTIVE' : 'SUSPENDED'}
                    </span>
                    <Button
                      type="button"
                      variant={selectedCompany.isActive ? 'outline' : 'primary'}
                      size="sm"
                      disabled={pendingCompanyId === selectedCompany.id}
                      onClick={() => void handleStatusChange(selectedCompany)}
                    >
                      {selectedCompany.isActive ? 'Deactivate company' : 'Activate company'}
                    </Button>
                  </div>
                </div>

                <section>
                  <h4 className="text-[10px] font-mono font-semibold uppercase tracking-wider text-ink-muted">Company identity & status</h4>
                  <dl className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-md bg-canvas p-3">
                      <dt className="text-[10px] uppercase text-ink-muted">Tenant code</dt>
                      <dd className="mt-1 font-mono text-xs font-semibold text-ink-primary">{selectedCompany.tenantCode}</dd>
                    </div>
                    <div className="rounded-md bg-canvas p-3">
                      <dt className="text-[10px] uppercase text-ink-muted">Domain slug</dt>
                      <dd className="mt-1 text-xs font-semibold text-ink-primary">{selectedCompany.domainSlug || 'Not set'}</dd>
                    </div>
                    <div className="rounded-md bg-canvas p-3">
                      <dt className="text-[10px] uppercase text-ink-muted">Currency</dt>
                      <dd className="mt-1 font-mono text-xs font-semibold text-ink-primary">{selectedCompany.currencyCode}</dd>
                    </div>
                    <div className="rounded-md bg-canvas p-3">
                      <dt className="text-[10px] uppercase text-ink-muted">Created</dt>
                      <dd className="mt-1 text-xs font-semibold text-ink-primary">
                        {new Date(selectedCompany.createdAt).toLocaleDateString()}
                      </dd>
                    </div>
                  </dl>
                </section>

                <section className="border-t border-borderSubtle pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-ink-primary">Server-enforced access</h4>
                      <p className="mt-1 text-xs text-ink-muted">Changes are saved to the platform entitlement endpoint.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={pendingCompanyId === selectedCompany.id}
                        onClick={() => void handleBulkEntitlementChange(selectedCompany, true)}
                      >
                        Enable All
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={pendingCompanyId === selectedCompany.id}
                        onClick={() => void handleBulkEntitlementChange(selectedCompany, false)}
                      >
                        Reset / Disable All
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={pendingCompanyId === selectedCompany.id}
                        isLoading={pendingCompanyId === selectedCompany.id}
                        onClick={() => void handleEntitlementSave(selectedCompany)}
                      >
                        Save Entitlements
                      </Button>
                    </div>
                  </div>

                  {getEntitlementGroups(selectedFeatures).length > 0 ? (
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      {getEntitlementGroups(selectedFeatures).map(([group, entries]) => (
                        <fieldset key={group} className="rounded-lg border border-borderSubtle p-3">
                          <legend className="px-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-ink-muted">
                            {formatFeatureLabel(group)} access
                          </legend>
                          <div className="space-y-1.5">
                            {entries.map(([key, label]) => (
                              <label
                                key={key}
                                className="flex cursor-pointer items-center justify-between gap-3 rounded-md bg-[#F7F6F2] px-3 py-2.5 text-xs"
                              >
                                <span>
                                  <span className="block font-medium text-ink-primary">{label}</span>
                                  <span className="mt-0.5 block text-[10px] text-ink-muted">{getFeatureDescription(key)}</span>
                                  <code className="mt-1 block font-mono text-[9px] text-ink-muted">{key}</code>
                                </span>
                                <span className="flex shrink-0 items-center gap-2">
                                  <span className={`text-[9px] font-semibold ${selectedFeatures[key] ? 'text-emerald-800' : 'text-stone-600'}`}>
                                    {selectedFeatures[key] ? 'ON' : 'OFF'}
                                  </span>
                                  <input
                                    type="checkbox"
                                    role="switch"
                                    checked={selectedFeatures[key] ?? false}
                                    disabled={pendingCompanyId === selectedCompany.id}
                                    onChange={(event) => handleEntitlementChange(selectedCompany, key, event.target.checked)}
                                    aria-label={`${label} enabled for ${selectedCompany.businessName}`}
                                    className="h-4 w-4 accent-[#113829] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829]"
                                  />
                                </span>
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-4 rounded-md bg-canvas p-3 text-xs text-ink-muted">
                      No entitlement keys were returned for this workspace.
                    </p>
                  )}
                </section>

                <section className="border-t border-borderSubtle pt-4">
                  <h4 className="text-sm font-bold text-ink-primary">Company profile & settings</h4>
                  <p className="mt-1 text-xs text-ink-muted">
                    Update the company settings managed by the platform. Tenant code and platform authority remain immutable.
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Business name"
                      required
                      value={selectedProfile.businessName}
                      onChange={(event) => setProfileDraft({ companyId: selectedCompany.id, values: { ...selectedProfile, businessName: event.target.value } })}
                    />
                    <Input
                      label="Domain slug"
                      value={selectedProfile.domainSlug ?? ''}
                      onChange={(event) => setProfileDraft({ companyId: selectedCompany.id, values: { ...selectedProfile, domainSlug: event.target.value || null } })}
                    />
                    <Input
                      label="WhatsApp phone number ID"
                      value={selectedProfile.whatsAppPhoneNumberId ?? ''}
                      onChange={(event) => setProfileDraft({ companyId: selectedCompany.id, values: { ...selectedProfile, whatsAppPhoneNumberId: event.target.value || null } })}
                    />
                    <Input
                      label="Currency code"
                      maxLength={3}
                      required
                      value={selectedProfile.currencyCode}
                      onChange={(event) => setProfileDraft({ companyId: selectedCompany.id, values: { ...selectedProfile, currencyCode: event.target.value.toUpperCase() } })}
                    />
                    <Input
                      label="NTN"
                      value={selectedProfile.ntnNo ?? ''}
                      onChange={(event) => setProfileDraft({ companyId: selectedCompany.id, values: { ...selectedProfile, ntnNo: event.target.value || null } })}
                    />
                    <Input
                      label="STRN"
                      value={selectedProfile.strnNo ?? ''}
                      onChange={(event) => setProfileDraft({ companyId: selectedCompany.id, values: { ...selectedProfile, strnNo: event.target.value || null } })}
                    />
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Button
                      type="button"
                      disabled={pendingCompanyId === selectedCompany.id}
                      isLoading={pendingCompanyId === selectedCompany.id}
                      onClick={() => void handleProfileSave(selectedCompany)}
                    >
                      Save Company Profile
                    </Button>
                  </div>
                </section>

                <section className="border-t border-borderSubtle pt-4">
                  <div className="flex items-start gap-2">
                    <UserRoundPlus aria-hidden="true" className="mt-0.5 h-4 w-4 text-emerald-900" />
                    <div>
                      <h4 className="text-sm font-bold text-ink-primary">Company user accounts</h4>
                      <p className="mt-1 text-xs text-ink-muted">Provision Owners, Admins, Managers, or operational staff accounts and reset passwords.</p>
                    </div>
                  </div>

                  <form onSubmit={handleCreateCompanyUser} className="mt-4 rounded-lg border border-borderSubtle bg-[#F7F6F2] p-3">
                    <h5 className="text-xs font-semibold text-ink-primary">Create account</h5>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <Input label="User code" required value={userForm.userCode} onChange={(event) => setUserForm({ ...userForm, userCode: event.target.value })} />
                      <Input label="Full name" required value={userForm.fullName} onChange={(event) => setUserForm({ ...userForm, fullName: event.target.value })} />
                      <Input label="Email" type="email" required value={userForm.email} onChange={(event) => setUserForm({ ...userForm, email: event.target.value })} />
                      <label className="block text-xs font-medium text-ink-secondary">
                        Role
                        <select
                          value={userForm.role}
                          onChange={(event) => setUserForm({ ...userForm, role: event.target.value })}
                          className="mt-1.5 block w-full rounded-md border border-borderStrong bg-white px-3 py-2 text-sm text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829]"
                        >
                          {Object.values(UserRole).map((role) => (
                            <option key={role} value={role}>{role === UserRole.Operator ? 'Operator (Staff)' : role}</option>
                          ))}
                        </select>
                      </label>
                      <Input label="Initial password" type="password" autoComplete="new-password" minLength={12} required value={userForm.password} onChange={(event) => setUserForm({ ...userForm, password: event.target.value })} />
                    </div>
                    <div className="mt-3 flex justify-end">
                      <Button type="submit" isLoading={isCreatingUser}>Create company account</Button>
                    </div>
                  </form>

                  <div className="mt-4 overflow-x-auto rounded-lg border border-borderSubtle">
                    <table className="w-full min-w-[680px] text-left text-xs">
                      <thead className="bg-[#F7F6F2] text-[10px] uppercase tracking-wider text-ink-muted">
                        <tr>
                          <th className="px-3 py-2.5">User</th>
                          <th className="px-3 py-2.5">Role / Status</th>
                          <th className="px-3 py-2.5">Password reset</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-borderSubtle bg-white">
                        {isLoadingUsers ? (
                          <tr><td colSpan={3} className="px-3 py-5 text-center text-ink-muted">Loading company accounts…</td></tr>
                        ) : companyUsers.length === 0 ? (
                          <tr><td colSpan={3} className="px-3 py-5 text-center text-ink-muted">No company accounts found.</td></tr>
                        ) : companyUsers.map((companyUser) => (
                          <tr key={companyUser.id}>
                            <td className="px-3 py-3">
                              <span className="block font-semibold text-ink-primary">{companyUser.fullName}</span>
                              <span className="mt-0.5 block text-[10px] text-ink-muted">{companyUser.email} · <code>{companyUser.userCode}</code></span>
                            </td>
                            <td className="px-3 py-3">
                              <span className="rounded-full bg-stone-100 px-2 py-1 text-[10px] font-semibold text-stone-800">{companyUser.role}</span>
                              <span className={`ml-2 rounded-full px-2 py-1 text-[10px] font-semibold ${companyUser.isActive ? 'bg-emerald-100 text-emerald-950' : 'bg-amber-100 text-amber-950'}`}>
                                {companyUser.isActive ? 'ACTIVE' : 'INACTIVE'}
                              </span>
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-2">
                                <input
                                  type="password"
                                  autoComplete="new-password"
                                  minLength={12}
                                  required
                                  aria-label={`New password for ${companyUser.userCode}`}
                                  value={resetPasswords[companyUser.id] ?? ''}
                                  onChange={(event) => setResetPasswords((current) => ({ ...current, [companyUser.id]: event.target.value }))}
                                  className="min-w-0 flex-1 rounded-md border border-borderStrong px-2 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829]"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={pendingUserId === companyUser.id || (resetPasswords[companyUser.id] ?? '').length < 12}
                                  isLoading={pendingUserId === companyUser.id}
                                  onClick={() => void handlePasswordReset(companyUser)}
                                >
                                  Reset
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
