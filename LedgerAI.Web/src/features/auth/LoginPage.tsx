import React, { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { SplitAuthLayout } from '@/components/auth/SplitAuthLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { ROUTES } from '@/constants/routes';
import { usePrimaryFocus } from '@/core/keyboard/usePrimaryFocus';
import { authApi } from '@/core/api/endpoints/authApi';
import { authStore, getPostLoginRoute } from '@/core/auth/authStore';
import { ApiClientError } from '@/core/api/apiClient';

const GUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const tenantRef = useRef<HTMLInputElement>(null);
  usePrimaryFocus(tenantRef);

  const [companyRef, setCompanyRef] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const status = (location.state as { status?: string } | null)?.status;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedCompany = companyRef.trim();
    const trimmedIdentifier = identifier.trim();

    if (!trimmedCompany || !trimmedIdentifier || !password) {
      setError('Company code/ID, email or user code, and password are required.');
      return;
    }

    const isGuid = GUID_REGEX.test(trimmedCompany);
    setIsSubmitting(true);
    try {
      const response = await authApi.login({
        tenantId: isGuid ? trimmedCompany : null,
        tenantCode: isGuid ? null : trimmedCompany,
        identifier: trimmedIdentifier,
        password,
      });

      authStore.setSession({
        accessToken: response.accessToken,
        expiresAtUtc: response.expiresAtUtc,
        user: response.user,
      });
      const user = await authApi.me();
      authStore.updateUser(user);

      navigate(
        (location.state as { from?: { pathname?: string } })?.from?.pathname || getPostLoginRoute(user),
        { replace: true }
      );
    } catch (err) {
      authStore.clearSession();
      setError(err instanceof ApiClientError ? err.message : 'Unable to sign in. Please verify your credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SplitAuthLayout
      eyebrow="BUSINESS ACCESS"
      title="Sign in to Company"
      subtitle="Access your company ledger, inventory, and financial controls."
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Link to={ROUTES.AUTH.STAFF_LOGIN} className="text-ink-secondary hover:text-ink-primary hover:underline">
            Staff sign in
          </Link>
          <span aria-hidden="true">·</span>
          <Link to={ROUTES.AUTH.PLATFORM_LOGIN} className="text-ink-secondary hover:text-ink-primary hover:underline">
            Platform sign in
          </Link>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {status && <div role="status" aria-live="polite" className="rounded-md border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-700">{status}</div>}
        <Input
          ref={tenantRef}
          label="Company Code or Tenant ID"
          placeholder="e.g. MASTER-PKR"
          value={companyRef}
          onChange={(e) => setCompanyRef(e.target.value)}
          autoComplete="organization"
        />
        <Input
          label="Email or User Code"
          placeholder="owner@ledgerai.local"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          autoComplete="username"
        />
        <Input
          label="Password"
          type="password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
        />

        {error && (
          <div role="alert" className="rounded-md bg-status-dangerBg border border-status-danger/25 px-3 py-2 text-xs text-status-danger">
            {error}
          </div>
        )}
        {isSubmitting && <p role="status" aria-live="polite" className="sr-only">Signing in and opening your workspace.</p>}

        <Button
          type="submit"
          size="lg"
          isLoading={isSubmitting}
          className="w-full bg-[#18382F] text-white hover:bg-[#122B24] disabled:bg-[#18382F] disabled:text-[#B8CEC5] disabled:opacity-100 border-[#18382F]"
        >
          Sign In to Company
        </Button>
      </form>
    </SplitAuthLayout>
  );
};
