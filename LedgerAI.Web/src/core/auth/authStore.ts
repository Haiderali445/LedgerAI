import { useSyncExternalStore } from 'react';
import type { AuthUserDto } from '@/types/api.types';
import { tenantStore } from '@/core/tenant/tenantStore';
import { ROUTES } from '@/constants/routes';
import { UserRole } from '@/types/enums';

export interface AuthState {
  accessToken: string | null;
  expiresAtUtc: string | null;
  tenantId: string | null;
  tenantCode: string | null;
  user: AuthUserDto | null;
  isAuthenticated: boolean;
}

const STORAGE_KEYS = {
  ACCESS_TOKEN: 'ledgerai_token',
  EXPIRES_AT: 'ledgerai_token_expires_at',
  TENANT_ID: 'ledgerai_tenant_id',
  TENANT_CODE: 'ledgerai_tenant_code',
  USER: 'ledgerai_user',
} as const;

type Listener = () => void;

function isTokenExpired(expiresAtUtc: string | null): boolean {
  if (!expiresAtUtc) return false;
  const expiryMs = Date.parse(expiresAtUtc);
  if (Number.isNaN(expiryMs)) return false;
  return Date.now() >= expiryMs;
}

class AuthStore {
  private listeners = new Set<Listener>();
  private state: AuthState;

  constructor() {
    this.state = this.loadInitialState();
  }

  private loadInitialState(): AuthState {
    if (typeof window === 'undefined') {
      return {
        accessToken: null,
        expiresAtUtc: null,
        tenantId: null,
        tenantCode: null,
        user: null,
        isAuthenticated: false,
      };
    }

    const accessToken = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
    const expiresAtUtc = localStorage.getItem(STORAGE_KEYS.EXPIRES_AT);
    if (!accessToken || isTokenExpired(expiresAtUtc)) {
      this.removeStorage();
      return {
        accessToken: null,
        expiresAtUtc: null,
        tenantId: null,
        tenantCode: null,
        user: null,
        isAuthenticated: false,
      };
    }

    let user: AuthUserDto | null = null;
    try {
      const rawUser = localStorage.getItem(STORAGE_KEYS.USER);
      user = rawUser ? (JSON.parse(rawUser) as AuthUserDto) : null;
    } catch {
      user = null;
    }

    const tenantId = localStorage.getItem(STORAGE_KEYS.TENANT_ID) || user?.tenantId || null;
    const tenantCode = localStorage.getItem(STORAGE_KEYS.TENANT_CODE) || user?.tenantCode || null;

    return {
      accessToken,
      expiresAtUtc,
      tenantId,
      tenantCode,
      user,
      isAuthenticated: Boolean(accessToken),
    };
  }

  private removeStorage(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.EXPIRES_AT);
    localStorage.removeItem(STORAGE_KEYS.TENANT_ID);
    localStorage.removeItem(STORAGE_KEYS.TENANT_CODE);
    localStorage.removeItem(STORAGE_KEYS.USER);
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): AuthState => this.state;

  getToken(): string | null {
    if (!this.state.accessToken) return null;
    if (isTokenExpired(this.state.expiresAtUtc)) {
      this.clearSession();
      return null;
    }
    return this.state.accessToken;
  }

  getTenantId(): string | null {
    return this.state.tenantId || this.state.user?.tenantId || null;
  }

  setSession(payload: { accessToken: string; expiresAtUtc: string; user: AuthUserDto }): void {
    const { accessToken, expiresAtUtc, user } = payload;
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
      localStorage.setItem(STORAGE_KEYS.EXPIRES_AT, expiresAtUtc);
      localStorage.setItem(STORAGE_KEYS.TENANT_ID, user.tenantId);
      localStorage.setItem(STORAGE_KEYS.TENANT_CODE, user.tenantCode);
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
    }

    tenantStore.setTenant({
      tenantId: user.tenantId,
      tenantCode: user.tenantCode,
      companyName: user.businessName,
    });

    this.state = {
      accessToken,
      expiresAtUtc,
      tenantId: user.tenantId,
      tenantCode: user.tenantCode,
      user,
      isAuthenticated: true,
    };
    this.emit();
  }

  updateUser(user: AuthUserDto): void {
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
      localStorage.setItem(STORAGE_KEYS.TENANT_ID, user.tenantId);
      localStorage.setItem(STORAGE_KEYS.TENANT_CODE, user.tenantCode);
    }

    tenantStore.setTenant({
      tenantId: user.tenantId,
      tenantCode: user.tenantCode,
      companyName: user.businessName,
    });

    this.state = {
      ...this.state,
      tenantId: user.tenantId,
      tenantCode: user.tenantCode,
      user,
    };
    this.emit();
  }

  hasPermission(permissionKey: string): boolean {
    const perms = this.state.user?.permissions;
    if (!perms || perms.length === 0) return false;
    const normalized = permissionKey.toLowerCase();
    return perms.some((p) => p.toLowerCase() === normalized);
  }

  hasEntitlement(entitlementKey: string): boolean {
    const user = this.state.user;
    if (!user) return false;
    if (user.isPlatformTenant === true) return true;
    return user.allowedFeatures?.[entitlementKey] !== false;
  }

  clearSession(): void {
    this.removeStorage();
    this.state = {
      accessToken: null,
      expiresAtUtc: null,
      tenantId: null,
      tenantCode: null,
      user: null,
      isAuthenticated: false,
    };
    this.emit();
  }
}

export const authStore = new AuthStore();

export function hasPermission(permissionKey: string): boolean {
  return authStore.hasPermission(permissionKey);
}

export function getPostLoginRoute(user: AuthUserDto): string {
  if (user.isPlatformTenant && user.role.toLowerCase() === UserRole.Owner.toLowerCase()) {
    return ROUTES.APP.PLATFORM;
  }
  if ([UserRole.Owner, UserRole.Admin].some((role) => user.role.toLowerCase() === role.toLowerCase())) {
    return ROUTES.APP.COMPANY_DASHBOARD;
  }
  return ROUTES.APP.DASHBOARD;
}

export function useAuth(): AuthState & {
  hasPermission: (permissionKey: string) => boolean;
  hasEntitlement: (entitlementKey: string) => boolean;
} {
  const state = useSyncExternalStore(authStore.subscribe, authStore.getSnapshot, authStore.getSnapshot);
  return {
    ...state,
    hasPermission: (key: string) => authStore.hasPermission(key),
    hasEntitlement: (key: string) => authStore.hasEntitlement(key),
  };
}
