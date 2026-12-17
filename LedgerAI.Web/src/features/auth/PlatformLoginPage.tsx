import React, { useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { SplitAuthLayout } from '@/components/auth/SplitAuthLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { ROUTES } from '@/constants/routes';
import { usePrimaryFocus } from '@/core/keyboard/usePrimaryFocus';
import { authApi } from '@/core/api/endpoints/authApi';
import { authStore, getPostLoginRoute, useAuth } from '@/core/auth/authStore';
import { ApiClientError } from '@/core/api/apiClient';
import { UserRole } from '@/types/enums';

const GUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PlatformLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user: currentUser } = useAuth();
  const tenantRef = useRef<HTMLInputElement>(null);
  usePrimaryFocus(tenantRef);

  const [tenantRefValue, setTenantRefValue] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const status = (location.state as { status?: string } | null)?.status;
  const isCurrentPlatformOwner = isAuthenticated && currentUser?.isPlatformTenant === true &&
    currentUser.role.toLowerCase() === UserRole.Owner.toLowerCase();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    const tenantRefTrimmed = tenantRefValue.trim();
    const identifierTrimmed = identifier.trim();
    if (!tenantRefTrimmed || !identifierTrimmed || !password) {
      setError('Platform tenant code/ID, email or user code, and password are required.');
      return;
    }

    const isGuid = GUID_REGEX.test(tenantRefTrimmed);
    setIsSubmitting(true);
    try {
      const response = await authApi.login({
        tenantId: isGuid ? tenantRefTrimmed : null,
        tenantCode: isGuid ? null : tenantRefTrimmed,
        identifier: identifierTrimmed,
        password,
      });
      authStore.setSession({
        accessToken: response.accessToken,
        expiresAtUtc: response.expiresAtUtc,
        user: response.user,
      });

      const user = await authApi.me();
      authStore.updateUser(user);
      if (!user.isPlatformTenant || user.role.toLowerCase() !== UserRole.Owner.toLowerCase()) {
        try {
          await authApi.logout();
        } catch {
          // Clear the local session even if the API is unavailable.
        }
        authStore.clearSession();
        setError('This account is not a Platform Master Owner. Use Company Sign In or Staff Sign In instead.');
        return;
      }

      navigate(
        (location.state as { from?: { pathname?: string } })?.from?.pathname || getPostLoginRoute(user),
        { replace: true }
      );
    } catch (submitError) {
      authStore.clearSession();
      setError(submitError instanceof ApiClientError
        ? submitError.message
        : 'Unable to sign in to the platform workspace.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isCurrentPlatformOwner) return <Navigate to={ROUTES.APP.PLATFORM} replace />;

  return (
    <SplitAuthLayout
      eyebrow="PLATFORM MASTER ACCESS"
      title="Sign in to Platform"
      subtitle="Platform access is limited to the designated Master Tenant Owner."
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Link to={ROUTES.AUTH.LOGIN} className="text-ink-secondary hover:text-ink-primary hover:underline">
            Company sign in
          </Link>
          <span aria-hidden="true">·</span>
          <Link to={ROUTES.AUTH.STAFF_LOGIN} className="text-ink-secondary hover:text-ink-primary hover:underline">
            Staff sign in
          </Link>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {status && <div role="status" aria-live="polite" className="rounded-md border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-700">{status}</div>}
        <Input
          ref={tenantRef}
          label="Platform Tenant Code or Tenant ID"
          placeholder="Platform tenant code"
          value={tenantRefValue}
          onChange={(event) => setTenantRefValue(event.target.value)}
          autoComplete="organization"
        />
        <Input
          label="Email or User Code"
          placeholder="Platform owner email or user code"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          autoComplete="username"
        />
        <Input
          label="Password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
        />

        {error && (
          <div role="alert" className="rounded-md border border-status-danger/25 bg-status-dangerBg px-3 py-2 text-xs text-status-danger">
            {error}
          </div>
        )}
        {isSubmitting && <p role="status" aria-live="polite" className="sr-only">Verifying Platform Master access and opening the workspace.</p>}

        <Button type="submit" size="lg" isLoading={isSubmitting} className="w-full">
          Sign In to Platform
        </Button>
      </form>
    </SplitAuthLayout>
  );
};
