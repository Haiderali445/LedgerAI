import { apiClient, unwrapApiResponse } from '../apiClient';
import type { ApiResponseDto } from '@/types/common.types';
import type { AuthUserDto, LoginRequestDto, LoginResponseDto } from '@/types/api.types';

export const authApi = {
  async login(payload: LoginRequestDto): Promise<LoginResponseDto> {
    const res = await apiClient.post<ApiResponseDto<LoginResponseDto>>('/auth/login', payload, {
      headers: payload.tenantId ? { 'X-Tenant-Id': payload.tenantId } : undefined,
    });
    return unwrapApiResponse(res);
  },

  async me(): Promise<AuthUserDto> {
    const res = await apiClient.get<ApiResponseDto<AuthUserDto>>('/auth/me');
    return unwrapApiResponse(res);
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<{ passwordChanged: boolean }> {
    const res = await apiClient.post<ApiResponseDto<{ passwordChanged: boolean }>>('/auth/change-password', {
      currentPassword,
      newPassword,
    });
    return unwrapApiResponse(res);
  },

  async refresh(): Promise<LoginResponseDto> {
    const res = await apiClient.post<ApiResponseDto<LoginResponseDto>>('/auth/refresh');
    return unwrapApiResponse(res);
  },

  async logout(): Promise<{ loggedOut: boolean }> {
    const res = await apiClient.post<ApiResponseDto<{ loggedOut: boolean }>>('/auth/logout');
    return unwrapApiResponse(res);
  },
};
