import { apiClient, unwrapApiResponse } from '../apiClient';
import type { ApiResponseDto } from '@/types/common.types';
import type {
  CompanyProfileDto,
  CreateUserDto,
  PermissionMatrixDto,
  RegisterCompanyRequestDto,
  RolePermissionsDto,
  UpdateCompanyProfileDto,
  UpdatePermissionsDto,
  UserDto,
} from '@/types/api.types';

export const companyApi = {
  async register(payload: RegisterCompanyRequestDto, provisioningKey: string): Promise<CompanyProfileDto> {
    const res = await apiClient.post<ApiResponseDto<CompanyProfileDto>>('/company/register', payload, {
      headers: { 'X-Provisioning-Key': provisioningKey },
    });
    return unwrapApiResponse(res);
  },

  async listPlatformCompanies(): Promise<CompanyProfileDto[]> {
    const res = await apiClient.get<ApiResponseDto<CompanyProfileDto[]>>('/company/platform/companies');
    return unwrapApiResponse(res);
  },

  async updateCompanyEntitlements(
    id: string,
    allowedFeatures: Record<string, boolean>
  ): Promise<CompanyProfileDto> {
    const res = await apiClient.put<ApiResponseDto<CompanyProfileDto>>(
      `/company/platform/companies/${id}/entitlements`,
      { allowedFeatures }
    );
    return unwrapApiResponse(res);
  },

  async updateCompanyStatus(id: string, isActive: boolean): Promise<CompanyProfileDto> {
    const res = await apiClient.put<ApiResponseDto<CompanyProfileDto>>(
      `/company/platform/companies/${id}/status`,
      { isActive }
    );
    return unwrapApiResponse(res);
  },

  async updatePlatformCompanyProfile(id: string, payload: UpdateCompanyProfileDto): Promise<CompanyProfileDto> {
    const res = await apiClient.put<ApiResponseDto<CompanyProfileDto>>(
      `/company/platform/companies/${id}`,
      payload
    );
    return unwrapApiResponse(res);
  },

  async listPlatformCompanyUsers(id: string): Promise<UserDto[]> {
    const res = await apiClient.get<ApiResponseDto<UserDto[]>>(`/company/platform/companies/${id}/users`);
    return unwrapApiResponse(res);
  },

  async createPlatformCompanyUser(id: string, payload: CreateUserDto): Promise<UserDto> {
    const res = await apiClient.post<ApiResponseDto<UserDto>>(`/company/platform/companies/${id}/users`, payload);
    return unwrapApiResponse(res);
  },

  async resetPlatformCompanyUserPassword(
    id: string,
    userId: string,
    newPassword: string
  ): Promise<{ passwordUpdated: boolean }> {
    const res = await apiClient.post<ApiResponseDto<{ passwordUpdated: boolean }>>(
      `/company/platform/companies/${id}/users/${userId}/reset-password`,
      { newPassword }
    );
    return unwrapApiResponse(res);
  },

  async getProfile(): Promise<CompanyProfileDto> {
    const res = await apiClient.get<ApiResponseDto<CompanyProfileDto>>('/company');
    return unwrapApiResponse(res);
  },

  async updateProfile(payload: UpdateCompanyProfileDto): Promise<CompanyProfileDto> {
    const res = await apiClient.put<ApiResponseDto<CompanyProfileDto>>('/company', payload);
    return unwrapApiResponse(res);
  },

  async getPermissionsMatrix(): Promise<PermissionMatrixDto> {
    const res = await apiClient.get<ApiResponseDto<PermissionMatrixDto>>('/company/permissions');
    return unwrapApiResponse(res);
  },

  async updateRolePermissions(role: string, payload: UpdatePermissionsDto): Promise<RolePermissionsDto> {
    const res = await apiClient.put<ApiResponseDto<RolePermissionsDto>>(
      `/company/permissions/roles/${encodeURIComponent(role)}`,
      payload
    );
    return unwrapApiResponse(res);
  },
};
