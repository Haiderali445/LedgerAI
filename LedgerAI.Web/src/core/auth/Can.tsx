import React from 'react';
import { useAuth } from './authStore';

export interface CanProps {
  permission: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export const Can: React.FC<CanProps> = ({ permission, children, fallback = null }) => {
  const { isAuthenticated, hasPermission } = useAuth();
  if (!isAuthenticated || !hasPermission(permission)) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
};
