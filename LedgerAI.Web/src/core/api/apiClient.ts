import axios, { type AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { env } from '../config/env';
import { logger } from '../telemetry/logger';
import { authStore } from '../auth/authStore';
import { tenantStore } from '../tenant/tenantStore';
import type { ApiResponseDto, ProblemDetailsDto } from '@/types/common.types';

interface TimedAxiosRequestConfig extends InternalAxiosRequestConfig {
  _requestStartTime?: number;
  _correlationId?: string;
}

const GUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createCorrelationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `corr-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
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
    // Login tenant codes must not be overridden by the default tenant header.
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
  (error: AxiosError<ApiResponseDto<unknown> | ProblemDetailsDto>) => {
    const config = (error.config || {}) as TimedAxiosRequestConfig;
    const durationMs = performance.now() - (config._requestStartTime || performance.now());
    const status = error.response?.status || 500;
    const correlationId =
      (error.response?.headers?.['x-correlation-id'] as string | undefined) || config._correlationId;

    const requestUrl = config.url || '';
    const isAuthAttempt = requestUrl.includes('/auth/login');

    if (status === 401 && !isAuthAttempt) {
      authStore.clearSession();
      if (
        typeof window !== 'undefined' &&
        window.location.pathname !== '/login' &&
        window.location.pathname !== '/staff-login'
      ) {
        window.location.replace('/login');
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
