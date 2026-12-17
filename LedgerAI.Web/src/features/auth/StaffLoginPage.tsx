import React, { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { SplitAuthLayout } from '@/components/auth/SplitAuthLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { ROUTES } from '@/constants/routes';
import { usePrimaryFocus } from '@/core/keyboard/usePrimaryFocus';
import { authApi } from '@/core/api/endpoints/authApi';
import { authStore } from '@/core/auth/authStore';
import { ApiClientError } from '@/core/api/apiClient';
import { UserRole } from '@/types/enums';

const GUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const StaffLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const workspaceRef = useRef<HTMLInputElement>(null);
  usePrimaryFocus(workspaceRef);

  const [workspaceRefValue, setWorkspaceRefValue] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [roleRejected, setRoleRejected] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRoleRejected(false);

    const trimmedWorkspace = workspaceRefValue.trim();
    const trimmedIdentifier = identifier.trim();

    if (!trimmedWorkspace || !trimmedIdentifier || !password) {
      setError('Workspace code/ID, staff email or user code, and password are required.');
      return;
    }

    const isGuid = GUID_REGEX.test(trimmedWorkspace);
    setIsSubmitting(true);
    try {
      const loginRes = await authApi.login({
        tenantId: isGuid ? trimmedWorkspace : null,
        tenantCode: isGuid ? null : trimmedWorkspace,
        identifier: trimmedIdentifier,
        password,
      });

      authStore.setSession({
        accessToken: loginRes.accessToken,
        expiresAtUtc: loginRes.expiresAtUtc,
        user: loginRes.user,
      });

      // Hydrate latest role & effective permissions via GET /api/auth/me
      const me = await authApi.me();
      authStore.updateUser(me);
      if ([UserRole.Owner, UserRole.Admin].some((role) => me.role.toLowerCase() === role.toLowerCase())) {
        try {
          await authApi.logout();
        } catch {
          // The local session is cleared below even if server logout is unavailable.
        }
        authStore.clearSession();
        setRoleRejected(true);
        setError('Owner and Admin accounts cannot use Staff Sign In.');
        return;
      }

      navigate(
        (location.state as { from?: { pathname?: string } })?.from?.pathname || ROUTES.APP.DASHBOARD,
        { replace: true }
      );
    } catch (err) {
      authStore.clearSession();
      setError(err instanceof ApiClientError ? err.message : 'Unable to sign in to workspace.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SplitAuthLayout
      eyebrow="STAFF ACCESS"
      title="Sign in to Workspace"
      subtitle="Operator, manager, and warehouse staff sign-in with role permissions."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Company owner or admin?</span>
          <Link to={ROUTES.AUTH.LOGIN} className="text-authPine font-medium hover:underline">
            Company sign in →
          </Link>
          <Link to={ROUTES.AUTH.PLATFORM_LOGIN} className="text-authPine font-medium hover:underline">
            Platform sign in →
          </Link>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          ref={workspaceRef}
          label="Workspace Code or Tenant ID"
          placeholder="e.g. MASTER-PKR"
          value={workspaceRefValue}
          onChange={(e) => setWorkspaceRefValue(e.target.value)}
          className="font-mono"
        />
        <Input
          label="Staff Email or User Code"
          placeholder="OPERATOR-001 or staff@company.pk"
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
            {roleRejected && <> Use <Link to={ROUTES.AUTH.LOGIN} className="font-semibold underline">Company Sign In</Link>.</>}
          </div>
        )}
        {isSubmitting && <p role="status" aria-live="polite" className="sr-only">Verifying staff access and opening the workspace.</p>}

        <Button
          type="submit"
          size="lg"
          isLoading={isSubmitting}
          className="w-full bg-[#18382F] text-white hover:bg-[#122B24] disabled:bg-[#18382F] disabled:text-[#B8CEC5] disabled:opacity-100 border-[#18382F]"
        >
          Sign In to Workspace
        </Button>
      </form>
    </SplitAuthLayout>
  );
};
