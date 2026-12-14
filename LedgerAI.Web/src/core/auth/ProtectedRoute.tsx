import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './authStore';
import { ROUTES } from '@/constants/routes';
import { env } from '@/core/config/env';

export interface ProtectedRouteProps {
  children: React.ReactNode;
  /** Optional permission key (e.g. 'company.manage') required to render this route. */
  requiredPermission?: string;
  requiredEntitlement?: string;
  requiredEntitlements?: string[];
  /** Explicit override for dev preview; defaults to env.devAuthBypass (false by default). */
  allowDevPreview?: boolean;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requiredPermission,
  requiredEntitlement,
  requiredEntitlements,
  allowDevPreview = env.devAuthBypass,
}) => {
  const { isAuthenticated, hasPermission, hasEntitlement } = useAuth();
  const location = useLocation();

  if (!isAuthenticated && !allowDevPreview) {
    return <Navigate to={ROUTES.AUTH.SIGN_IN} state={{ from: location }} replace />;
  }

  if (requiredPermission && isAuthenticated && !hasPermission(requiredPermission)) {
    return (
      <div className="p-6 max-w-lg mx-auto">
        <div className="bg-surface border border-status-danger/30 rounded-lg p-6 text-center space-y-2 shadow-card">
          <p className="text-xs font-mono uppercase tracking-wider text-status-danger">403 Forbidden</p>
          <h2 className="text-base font-bold text-ink-primary">Access restricted</h2>
          <p className="text-xs text-ink-muted">
            Your account does not have the <code className="font-mono text-ink-primary">{requiredPermission}</code>{' '}
            permission required to view this page.
          </p>
        </div>
      </div>
    );
  }

  if (requiredEntitlement && isAuthenticated && !hasEntitlement(requiredEntitlement)) {
    return (
      <div className="p-6 max-w-lg mx-auto">
        <div className="bg-surface border border-status-danger/30 rounded-lg p-6 text-center space-y-2 shadow-card">
          <p className="text-xs font-mono uppercase tracking-wider text-status-danger">403 Forbidden</p>
          <h2 className="text-base font-bold text-ink-primary">Feature unavailable</h2>
        </div>
      </div>
    );
  }

  if (
    requiredEntitlements &&
    isAuthenticated &&
    !requiredEntitlements.some(hasEntitlement)
  ) {
    return (
      <div className="p-6 max-w-lg mx-auto">
        <div className="bg-surface border border-status-danger/30 rounded-lg p-6 text-center space-y-2 shadow-card">
          <p className="text-xs font-mono uppercase tracking-wider text-status-danger">403 Forbidden</p>
          <h2 className="text-base font-bold text-ink-primary">Feature unavailable</h2>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
