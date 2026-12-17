import axios, { type AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { env } from '../config/env';
import { logger } from '../telemetry/logger';
import { authStore } from '../auth/authStore';
import { tenantStore } from '../tenant/tenantStore';
import type { ApiResponseDto, ProblemDetailsDto } from '@/types/common.types';
import type { LoginResponseDto } from '@/types/api.types';

interface TimedAxiosRequestConfig extends InternalAxiosRequestConfig {
  _requestStartTime?: number;
  _correlationId?: string;
  _retried?: boolean;
}

const GUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let refreshPromise: Promise<string | null> | null = null;

function createCorrelationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `corr-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function resolvePortalLoginPath(): string {
  if (typeof window === 'undefined') return '/login';
  const path = window.location.pathname;
  if (path.startsWith('/platform')) return '/platform-login';
  if (path.startsWith('/staff-login')) return '/staff-login';
  return '/login';
}

async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  const currentToken = authStore.getToken();
  if (!currentToken) return null;

  refreshPromise = (async () => {
    try {
      const tenantId = authStore.getTenantId() || tenantStore.getTenantId();
      const headers: Record<string, string> = {
        Authorization: `Bearer ${currentToken}`,
        Accept: 'application/json',
        'X-Correlation-ID': createCorrelationId(),
      };
      if (tenantId && GUID_REGEX.test(tenantId)) {
        headers['X-Tenant-Id'] = tenantId;
      }

      const res = await axios.post<ApiResponseDto<LoginResponseDto>>(
        `${env.apiBaseUrl}/auth/refresh`,
        {},
        { headers, timeout: 10000 }
      );

      if (res.data?.success && res.data.data?.accessToken) {
        authStore.setSession({
          accessToken: res.data.data.accessToken,
          expiresAtUtc: res.data.data.expiresAtUtc,
          user: res.data.data.user,
        });
        return res.data.data.accessToken;
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly errors: string[];
  public readonly correlationId?: string;

  constructor(message: string, status: number, errors: string[] = [], correlationId?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.errors = errors;
    this.correlationId = correlationId;
  }
}

export const apiClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig): InternalAxiosRequestConfig => {
    const timedConfig = config as TimedAxiosRequestConfig;
    timedConfig._requestStartTime = performance.now();

    const correlationId = createCorrelationId();
    timedConfig._correlationId = correlationId;
    timedConfig.headers['X-Correlation-ID'] = correlationId;

    const token = authStore.getToken();
    if (token) {
      timedConfig.headers.Authorization = `Bearer ${token}`;
    }

    const requestPath = (timedConfig.url || '').split('?')[0];
    const isLoginRequest = /(?:^|\/)(?:api\/)?auth\/login\/?$/.test(requestPath);
    if (!isLoginRequest && !timedConfig.headers['X-Tenant-Id']) {
      const tenantId = authStore.getTenantId() || tenantStore.getTenantId();
      if (tenantId && GUID_REGEX.test(tenantId)) {
        timedConfig.headers['X-Tenant-Id'] = tenantId;
      }
    }

    if (import.meta.env.DEV && env.enableHttpLogger) {
      logger.logHttpRequest(
        timedConfig.method || 'GET',
        timedConfig.url || '',
        timedConfig.data || timedConfig.params
      );
    }

    return timedConfig;
  },
  (error: AxiosError) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response: AxiosResponse) => {
    const config = response.config as TimedAxiosRequestConfig;
    const durationMs = performance.now() - (config._requestStartTime || performance.now());

    if (import.meta.env.DEV && env.enableHttpLogger) {
      logger.logHttpResponse({
        method: config.method || 'GET',
        url: config.url || '',
        status: response.status,
        durationMs,
      });
    }

    return response;
  },
  async (error: AxiosError<ApiResponseDto<unknown> | ProblemDetailsDto>) => {
    const config = (error.config || {}) as TimedAxiosRequestConfig;
    const durationMs = performance.now() - (config._requestStartTime || performance.now());
    const status = error.response?.status || 500;
    const correlationId =
      (error.response?.headers?.['x-correlation-id'] as string | undefined) || config._correlationId;

    const requestUrl = config.url || '';
    const isAuthAttempt =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/refresh') ||
      requestUrl.includes('/auth/logout');

    if (status === 401 && !isAuthAttempt && !config._retried) {
      config._retried = true;
      const nextToken = await refreshAccessTokenSingleFlight();
      if (nextToken) {
        config.headers.Authorization = `Bearer ${nextToken}`;
        return apiClient(config);
      }

      authStore.clearSession();
      if (typeof window !== 'undefined') {
        const currentPath = window.location.pathname;
        if (
          currentPath !== '/login' &&
          currentPath !== '/staff-login' &&
          currentPath !== '/platform-login'
        ) {
          window.location.replace(resolvePortalLoginPath());
        }
      }
    }

    if (import.meta.env.DEV && env.enableHttpLogger) {
      logger.logHttpError({
        method: config.method || 'UNKNOWN',
        url: requestUrl,
        status,
        durationMs,
        error: error.response?.data || error.message,
      });
    }

    const payload = error.response?.data;
    if (payload && typeof payload === 'object') {
      if ('success' in payload && payload.success === false) {
        const apiErr = payload as ApiResponseDto<unknown>;
        const defaultMsg =
          status === 403
            ? 'You do not have permission to perform this action.'
            : 'Request failed';
        return Promise.reject(
          new ApiClientError(
            apiErr.message || apiErr.errors?.[0] || defaultMsg,
            status,
            apiErr.errors || [],
            correlationId
          )
        );
      }
      if ('title' in payload || 'detail' in payload) {
        const problem = payload as ProblemDetailsDto;
        return Promise.reject(
          new ApiClientError(
            problem.detail || problem.title || 'An unexpected server error occurred',
            status,
            [],
            correlationId
          )
        );
      }
    }

    const fallbackMessage =
      status === 403
        ? 'You do not have permission to perform this action.'
        : error.message || 'Network error';

    return Promise.reject(new ApiClientError(fallbackMessage, status, [], correlationId));
  }
);

/**
 * Unwraps LedgerAI.Api's standard ApiResponseDto<T> envelope.
 */
export function unwrapApiResponse<T>(response: AxiosResponse<ApiResponseDto<T> | T>): T {
  const body = response.data;
  if (body && typeof body === 'object' && 'success' in body) {
    const envelope = body as ApiResponseDto<T>;
    if (!envelope.success) {
      throw new ApiClientError(
        envelope.message || envelope.errors?.[0] || 'API operation failed',
        response.status,
        envelope.errors || []
      );
    }
    return envelope.data as T;
  }
  return body as T;
}
