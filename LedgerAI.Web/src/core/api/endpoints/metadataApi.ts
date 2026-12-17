import { apiClient, unwrapApiResponse } from '../apiClient';
import type { ApiResponseDto } from '@/types/common.types';
import type { SystemMetadataDto } from '@/types/api.types';

export const metadataApi = {
  async getMetadata(): Promise<SystemMetadataDto> {
    const res = await apiClient.get<ApiResponseDto<SystemMetadataDto>>('/metadata');
    return unwrapApiResponse(res);
  },
};
