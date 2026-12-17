import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mail, MessageSquare } from 'lucide-react';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { StatusPill } from '@/components/feedback/StatusPill';
import { usePrimaryFocus } from '@/core/keyboard/usePrimaryFocus';
import { ApiClientError } from '@/core/api/apiClient';
import { companyApi } from '@/core/api/endpoints/companyApi';
import { APP_ENTITLEMENTS } from '@/constants/permissions';
import { useAuth } from '@/core/auth/authStore';
import type { UpdateCompanyProfileDto } from '@/types/api.types';

export const ChannelsPage: React.FC = () => {
  const phoneIdRef = useRef<HTMLInputElement>(null);
  usePrimaryFocus(phoneIdRef);
  const { hasEntitlement } = useAuth();
  const [profile, setProfile] = useState<UpdateCompanyProfileDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const canUseWhatsApp = hasEntitlement(APP_ENTITLEMENTS.WHATSAPP);
  const canUseEmail = hasEntitlement(APP_ENTITLEMENTS.EMAIL);

  const loadProfile = useCallback(async () => {
    try {
      const current = await companyApi.getProfile();
      setProfile({
        businessName: current.businessName,
        domainSlug: current.domainSlug,
        whatsAppPhoneNumberId: current.whatsAppPhoneNumberId,
        ntnNo: current.ntnNo,
        strnNo: current.strnNo,
        currencyCode: current.currencyCode,
      });
    } catch (loadError) {
      setError(loadError instanceof ApiClientError ? loadError.message : 'Unable to load channel settings.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const saveWhatsApp = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!profile) return;
    setError(null);
    setNotice(null);
    setIsSaving(true);
    try {
      const updated = await companyApi.updateProfile(profile);
      setProfile(updated);
      setNotice('WhatsApp phone number setting saved.');
    } catch (saveError) {
      setError(saveError instanceof ApiClientError ? saveError.message : 'Unable to save the WhatsApp setting.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <OverviewLayout
      mainContent={
        <div className="space-y-4">
          {error && <p role="alert" className="text-xs text-status-danger">{error}</p>}
          {notice && <p role="status" className="text-xs text-status-success">{notice}</p>}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {canUseWhatsApp ? (
              <Card padding="lg" className="space-y-4">
                <div className="flex items-center justify-between border-b border-borderSubtle pb-3">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-pine" />
                    <h2 className="text-sm font-bold text-ink-primary">WhatsApp Cloud API</h2>
                  </div>
                  <StatusPill label="Webhook verification unavailable" tone="warning" />
                </div>
                <form onSubmit={saveWhatsApp} className="space-y-4">
                  <Input
                    ref={phoneIdRef}
                    label="WhatsApp Phone Number ID"
                    placeholder="Meta Cloud API phone_number_id"
                    value={profile?.whatsAppPhoneNumberId ?? ''}
                    onChange={(event) => profile && setProfile({ ...profile, whatsAppPhoneNumberId: event.target.value })}
                    className="font-mono"
                    disabled={isLoading || !profile}
                  />
                  <Button type="submit" variant="primary" size="sm" isLoading={isSaving} disabled={isLoading || !profile}>
                    Save Phone Number ID
                  </Button>
                </form>
                <p className="text-xs text-ink-muted">The value is saved to the company profile. Webhook verification requires a separate backend API.</p>
              </Card>
            ) : (
              <Card padding="lg" className="space-y-2">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-pine" />
                  <h2 className="text-sm font-bold text-ink-primary">WhatsApp Cloud API</h2>
                </div>
                <p className="text-xs text-ink-muted">This workspace is not entitled to use WhatsApp.</p>
              </Card>
            )}

            <Card padding="lg" className="space-y-4">
              <div className="flex items-center justify-between border-b border-borderSubtle pb-3">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-brass" />
                  <h2 className="text-sm font-bold text-ink-primary">Email Channel</h2>
                </div>
                <StatusPill label={canUseEmail ? 'Backend API unavailable' : 'Not entitled'} tone="neutral" />
              </div>
              <p className="text-xs text-ink-muted">
                {canUseEmail
                  ? 'Email delivery and verification controls are unavailable until the backend exposes a company email settings API.'
                  : 'This workspace is not entitled to use email integrations.'}
              </p>
            </Card>
          </div>
        </div>
      }
    />
  );
};
