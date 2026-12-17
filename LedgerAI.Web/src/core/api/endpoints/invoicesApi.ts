import { apiClient, unwrapApiResponse } from '../apiClient';
import type { ApiResponseDto } from '@/types/common.types';
import type {
  CreateInvoiceDto,
  InvoiceDto,
  InvoiceLifecycleResultDto,
  InvoiceReturnResultDto,
  IssueInvoiceFromOrderDto,
  RecordInvoicePaymentDto,
  RecordInvoiceReturnDto,
  UpdateDraftInvoiceDto,
  VoidInvoiceDto,
} from '@/types/api.types';

export const invoicesApi = {
  async list(): Promise<InvoiceDto[]> {
    const res = await apiClient.get<ApiResponseDto<InvoiceDto[]>>('/invoices');
    return unwrapApiResponse(res);
  },

  async getById(id: string): Promise<InvoiceDto> {
    const res = await apiClient.get<ApiResponseDto<InvoiceDto>>(`/invoices/${id}`);
    return unwrapApiResponse(res);
  },

  async create(payload: CreateInvoiceDto): Promise<InvoiceLifecycleResultDto> {
    const res = await apiClient.post<ApiResponseDto<InvoiceLifecycleResultDto>>('/invoices', payload);
    return unwrapApiResponse(res);
  },

  async issueFromOrder(orderId: string, payload?: IssueInvoiceFromOrderDto): Promise<InvoiceLifecycleResultDto> {
    const res = await apiClient.post<ApiResponseDto<InvoiceLifecycleResultDto>>(
      `/invoices/from-order/${orderId}`,
      payload
    );
    return unwrapApiResponse(res);
  },

  async recordPayment(id: string, payload: RecordInvoicePaymentDto): Promise<InvoiceLifecycleResultDto> {
    const res = await apiClient.post<ApiResponseDto<InvoiceLifecycleResultDto>>(
      `/invoices/${id}/payments`,
      payload
    );
    return unwrapApiResponse(res);
  },

  async recordReturn(id: string, payload: RecordInvoiceReturnDto): Promise<InvoiceReturnResultDto> {
    const res = await apiClient.post<ApiResponseDto<InvoiceReturnResultDto>>(`/invoices/${id}/return`, payload);
    return unwrapApiResponse(res);
  },

  async voidInvoice(id: string, payload?: VoidInvoiceDto): Promise<InvoiceLifecycleResultDto> {
    const res = await apiClient.post<ApiResponseDto<InvoiceLifecycleResultDto>>(`/invoices/${id}/void`, payload);
    return unwrapApiResponse(res);
  },

  async updateDraft(id: string, payload: UpdateDraftInvoiceDto): Promise<InvoiceDto> {
    const res = await apiClient.put<ApiResponseDto<InvoiceDto>>(`/invoices/${id}`, payload);
    return unwrapApiResponse(res);
  },

  async deleteDraft(id: string): Promise<{ id: string; deleted: boolean }> {
    const res = await apiClient.delete<ApiResponseDto<{ id: string; deleted: boolean }>>(`/invoices/${id}`);
    return unwrapApiResponse(res);
  },
};
