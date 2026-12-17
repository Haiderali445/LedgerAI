export type DataSourceMode = 'mock' | 'api' | 'supabase';

export interface AppEnvConfig {
  dataSource: DataSourceMode;
  fallbackToMock: boolean;
  apiBaseUrl: string;
  signalRHubUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  enableHttpLogger: boolean;
  defaultTenantId: string;
  appName: string;
  isDev: boolean;
  /** Real auth enforced by default; only set VITE_DEV_AUTH_BYPASS=true explicitly for offline shell previews. */
  devAuthBypass: boolean;
}

const DEFAULT_GUID_TENANT_ID = '11111111-1111-4111-8111-111111111111';

export const env: AppEnvConfig = {
  dataSource: (import.meta.env.VITE_DATA_SOURCE as DataSourceMode) || 'api',
  fallbackToMock: import.meta.env.VITE_FALLBACK_TO_MOCK === 'true',
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5284/api').replace(/\/+$/, ''),
  signalRHubUrl: (import.meta.env.VITE_SIGNALR_HUB_URL || 'http://localhost:5284/hubs/ledger').replace(/\/+$/, ''),
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || '',
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
  enableHttpLogger:
    import.meta.env.DEV &&
    (import.meta.env.VITE_ENABLE_HTTP_LOGGER === 'true' || import.meta.env.VITE_ENABLE_HTTP_LOGGER === undefined),
  defaultTenantId: import.meta.env.VITE_DEFAULT_TENANT_ID || DEFAULT_GUID_TENANT_ID,
  appName: import.meta.env.VITE_APP_NAME || 'LedgerAI Enterprise ERP',
  isDev: import.meta.env.DEV,
  devAuthBypass: import.meta.env.VITE_DEV_AUTH_BYPASS === 'true',
};
