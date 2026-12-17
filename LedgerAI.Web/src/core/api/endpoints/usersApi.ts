import { apiClient, unwrapApiResponse } from '../apiClient';
import type { ApiResponseDto } from '@/types/common.types';
import type { CreateUserDto, PermissionGrantDto, UpdateUserDto, UserDto, UserPermissionsDto } from '@/types/api.types';

export interface GetUsersParams {
  role?: string;
  isActive?: boolean;
}

export const usersApi = {
  async list(params?: GetUsersParams): Promise<UserDto[]> {
    const res = await apiClient.get<ApiResponseDto<UserDto[]>>('/users', { params });
    return unwrapApiResponse(res);
  },

  async getById(id: string): Promise<UserDto> {
    const res = await apiClient.get<ApiResponseDto<UserDto>>(`/users/${id}`);
    return unwrapApiResponse(res);
  },

  async create(payload: CreateUserDto): Promise<UserDto> {
    const res = await apiClient.post<ApiResponseDto<UserDto>>('/users', payload);
    return unwrapApiResponse(res);
  },

  async update(id: string, payload: UpdateUserDto): Promise<UserDto> {
    const res = await apiClient.put<ApiResponseDto<UserDto>>(`/users/${id}`, payload);
    return unwrapApiResponse(res);
  },

  async setPassword(id: string, newPassword: string): Promise<{ passwordUpdated: boolean }> {
    const res = await apiClient.put<ApiResponseDto<{ passwordUpdated: boolean }>>(
      `/users/${id}/password`,
      { newPassword }
    );
    return unwrapApiResponse(res);
  },

  async getPermissions(id: string): Promise<UserPermissionsDto> {
    const res = await apiClient.get<ApiResponseDto<UserPermissionsDto>>(`/users/${id}/permissions`);
    return unwrapApiResponse(res);
  },

  async updatePermissions(id: string, permissions: PermissionGrantDto[]): Promise<UserPermissionsDto> {
    const res = await apiClient.put<ApiResponseDto<UserPermissionsDto>>(`/users/${id}/permissions`, {
      permissions,
    });
    return unwrapApiResponse(res);
  },

  async deactivate(id: string): Promise<UserDto> {
    const res = await apiClient.delete<ApiResponseDto<UserDto>>(`/users/${id}`);
    return unwrapApiResponse(res);
  },
};
