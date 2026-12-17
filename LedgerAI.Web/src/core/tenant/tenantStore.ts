import { useSyncExternalStore } from 'react';
import { env } from '../config/env';

export interface TenantState {
  tenantId: string;
  tenantCode: string;
  companyName: string;
}

const TENANT_ID_KEY = 'ledgerai_tenant_id';
const TENANT_META_KEY = 'ledgerai_tenant_meta';

type Listener = () => void;

class TenantStore {
  private listeners = new Set<Listener>();
  private state: TenantState;

  constructor() {
    this.state = this.loadInitialState();
  }

  private loadInitialState(): TenantState {
    if (typeof window === 'undefined') {
      return {
        tenantId: env.defaultTenantId,
        tenantCode: 'MASTER-PKR',
        companyName: 'LedgerAI Workspace',
      };
    }

    const storedId = localStorage.getItem(TENANT_ID_KEY) || env.defaultTenantId;
    let meta: Partial<TenantState> = {};
    try {
      const raw = localStorage.getItem(TENANT_META_KEY);
      meta = raw ? (JSON.parse(raw) as Partial<TenantState>) : {};
    } catch {
      meta = {};
    }

    return {
      tenantId: storedId,
      tenantCode: meta.tenantCode || 'MASTER-PKR',
      companyName: meta.companyName || 'LedgerAI Workspace',
    };
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): TenantState => this.state;

  getTenantId(): string {
    return this.state.tenantId;
  }

  setTenant(next: TenantState): void {
    if (typeof window !== 'undefined') {
      localStorage.setItem(TENANT_ID_KEY, next.tenantId);
      localStorage.setItem(TENANT_META_KEY, JSON.stringify(next));
    }
    this.state = next;
    this.emit();
  }
}

export const tenantStore = new TenantStore();

export function useTenant(): TenantState {
  return useSyncExternalStore(tenantStore.subscribe, tenantStore.getSnapshot, tenantStore.getSnapshot);
}
