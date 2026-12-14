import { apiClient, unwrapApiResponse } from '../apiClient';
import type { ApiResponseDto } from '@/types/common.types';
import type { NormalizedIntentDto } from '@/types/api.types';

export const aiChatApi = {
  async extractIntent(message: string): Promise<NormalizedIntentDto> {
    const res = await apiClient.post<ApiResponseDto<NormalizedIntentDto>>(
      '/aichat/message',
      JSON.stringify(message)
    );
    return unwrapApiResponse(res);
  },
};
