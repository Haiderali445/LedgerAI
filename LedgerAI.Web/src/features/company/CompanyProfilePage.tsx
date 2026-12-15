import React, { useCallback, useEffect, useRef, useState } from 'react';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { usePrimaryFocus } from '@/core/keyboard/usePrimaryFocus';
import { ApiClientError } from '@/core/api/apiClient';
import { toast } from '@/core/feedback/toastStore';
import { companyApi } from '@/core/api/endpoints/companyApi';
import type { UpdateCompanyProfileDto } from '@/types/api.types';

export const CompanyProfilePage: React.FC = () => {
  const nameRef = useRef<HTMLInputElement>(null);
  usePrimaryFocus(nameRef);
  const [profile, setProfile] = useState<UpdateCompanyProfileDto>({
    businessName: '',
    domainSlug: '',
    whatsAppPhoneNumberId: '',
    ntnNo: '',
    strnNo: '',
    currencyCode: 'PKR',
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    setError(null);
    try {
      const current = await companyApi.getProfile();
      setProfile({
        businessName: current.businessName,
        domainSlug: current.domainSlug ?? '',
        whatsAppPhoneNumberId: current.whatsAppPhoneNumberId ?? '',
        ntnNo: current.ntnNo ?? '',
        strnNo: current.strnNo ?? '',
        currencyCode: current.currencyCode,
      });
    } catch (loadError) {
      setError(loadError instanceof ApiClientError ? loadError.message : 'Unable to load company profile.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setIsSaving(true);
    try {
      const updated = await companyApi.updateProfile(profile);
      setProfile({
        businessName: updated.businessName,
        domainSlug: updated.domainSlug ?? '',
        whatsAppPhoneNumberId: updated.whatsAppPhoneNumberId ?? '',
        ntnNo: updated.ntnNo ?? '',
        strnNo: updated.strnNo ?? '',
        currencyCode: updated.currencyCode,
      });
      setNotice('Company profile updated.');
      toast.success('Company profile updated.');
    } catch (saveError) {
      const msg = saveError instanceof ApiClientError ? saveError.message : 'Unable to update company profile.';
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <OverviewLayout
      mainContent={
        <form onSubmit={handleSubmit}>
          <Card padding="lg" className="space-y-5">
          <div className="border-b border-borderSubtle pb-3">
            <h2 className="text-sm font-bold text-ink-primary">Company Profile</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Manage the tenant profile used by your workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input ref={nameRef} label="Company Name" value={profile.businessName} onChange={(event) => setProfile({ ...profile, businessName: event.target.value })} required disabled={isLoading} />
            <Input label="Domain Slug" value={profile.domainSlug ?? ''} onChange={(event) => setProfile({ ...profile, domainSlug: event.target.value })} disabled={isLoading} />
            <Input label="NTN" value={profile.ntnNo ?? ''} onChange={(event) => setProfile({ ...profile, ntnNo: event.target.value })} disabled={isLoading} />
            <Input label="STRN" value={profile.strnNo ?? ''} onChange={(event) => setProfile({ ...profile, strnNo: event.target.value })} disabled={isLoading} />
            <Input label="Default Currency" maxLength={3} value={profile.currencyCode} onChange={(event) => setProfile({ ...profile, currencyCode: event.target.value })} className="font-mono" disabled={isLoading} required />
          </div>

          {error && <p role="alert" className="text-xs text-status-danger">{error}</p>}
          {notice && <p role="status" className="text-xs text-status-success">{notice}</p>}

          <div className="pt-3 border-t border-borderSubtle flex justify-end">
            <Button type="submit" variant="primary" size="md" isLoading={isSaving} disabled={isLoading}>
              Save Company Profile
            </Button>
          </div>
          </Card>
        </form>
      }
      sidePanel={
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-ink-primary">Tenant Isolation</h3>
          <p className="text-xs text-ink-muted leading-relaxed">
            Every request attaches <code className="font-mono text-pine">X-Tenant-Id</code> (GUID) and{' '}
            <code className="font-mono text-pine">X-Correlation-ID</code> for PostgreSQL RLS enforcement.
          </p>
        </div>
      }
    />
  );
};
