import { apiClient, unwrapApiResponse } from '../apiClient';
import type { ApiResponseDto } from '@/types/common.types';
import type {
  AccountDto,
  AllocatePaymentDto,
  CreateAccountDto,
  FifoAllocationResultDto,
  LedgerEntryDto,
  LedgerPostingResultDto,
  PaymentAllocationDto,
  PostLedgerEntryDto,
  ReverseLedgerEntryDto,
  UpdateAccountDto,
} from '@/types/api.types';
import type { AccountType } from '@/types/enums';

export const accountsApi = {
  async list(params?: { accountType?: AccountType | number; isActive?: boolean }): Promise<AccountDto[]> {
    const res = await apiClient.get<ApiResponseDto<AccountDto[]>>('/accounts', { params });
    return unwrapApiResponse(res);
  },

  async getById(id: string): Promise<AccountDto> {
    const res = await apiClient.get<ApiResponseDto<AccountDto>>(`/accounts/${id}`);
    return unwrapApiResponse(res);
  },

  async create(payload: CreateAccountDto): Promise<AccountDto> {
    const res = await apiClient.post<ApiResponseDto<AccountDto>>('/accounts', payload);
    return unwrapApiResponse(res);
  },

  async update(id: string, payload: UpdateAccountDto): Promise<AccountDto> {
    const res = await apiClient.put<ApiResponseDto<AccountDto>>(`/accounts/${id}`, payload);
    return unwrapApiResponse(res);
  },

  async softDelete(id: string): Promise<AccountDto> {
    const res = await apiClient.delete<ApiResponseDto<AccountDto>>(`/accounts/${id}`);
    return unwrapApiResponse(res);
  },

  async getLedger(id: string): Promise<LedgerEntryDto[]> {
    const res = await apiClient.get<ApiResponseDto<LedgerEntryDto[]>>(`/accounts/${id}/ledger`);
    return unwrapApiResponse(res);
  },

  async postLedgerEntry(id: string, payload: PostLedgerEntryDto): Promise<LedgerPostingResultDto> {
    const res = await apiClient.post<ApiResponseDto<LedgerPostingResultDto>>(`/accounts/${id}/ledger`, payload);
    return unwrapApiResponse(res);
  },

  async reverseLedgerEntry(
    id: string,
    entryId: string,
    payload?: ReverseLedgerEntryDto
  ): Promise<LedgerPostingResultDto> {
    const res = await apiClient.post<ApiResponseDto<LedgerPostingResultDto>>(
      `/accounts/${id}/ledger/${entryId}/reverse`,
      payload
    );
    return unwrapApiResponse(res);
  },

  async allocatePaymentFifo(id: string, payload: AllocatePaymentDto): Promise<FifoAllocationResultDto> {
    const res = await apiClient.post<ApiResponseDto<FifoAllocationResultDto>>(
      `/accounts/${id}/ledger/allocate`,
      payload
    );
    return unwrapApiResponse(res);
  },

  async getAllocations(id: string): Promise<PaymentAllocationDto[]> {
    const res = await apiClient.get<ApiResponseDto<PaymentAllocationDto[]>>(`/accounts/${id}/ledger/allocations`);
    return unwrapApiResponse(res);
  },
};
