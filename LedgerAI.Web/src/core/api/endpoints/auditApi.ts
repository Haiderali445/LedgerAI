import { apiClient, unwrapApiResponse } from '../apiClient';
import type { ApiResponseDto } from '@/types/common.types';
import type { AuditLogDto } from '@/types/api.types';

export const auditApi = {
  async list(params?: {
    search?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<AuditLogDto[]> {
    const response = await apiClient.get<ApiResponseDto<AuditLogDto[]>>('/audit', { params });
    return unwrapApiResponse(response);
  },
};
