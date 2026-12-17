import { apiClient, unwrapApiResponse } from '../apiClient';
import type { ApiResponseDto } from '@/types/common.types';
import type {
  ApproveOrderDto,
  CancelOrderDto,
  CreateOrderDto,
  OrderDto,
  OrderLifecycleResultDto,
  RejectOrderDto,
  StockReservationDto,
  UpdatePendingOrderDto,
} from '@/types/api.types';
import type { OrderStatus } from '@/types/enums';

export const ordersApi = {
  async list(params?: {
    status?: OrderStatus | number;
    accountId?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<OrderDto[]> {
    const res = await apiClient.get<ApiResponseDto<OrderDto[]>>('/orders', { params });
    return unwrapApiResponse(res);
  },

  async getById(id: string): Promise<OrderDto> {
    const res = await apiClient.get<ApiResponseDto<OrderDto>>(`/orders/${id}`);
    return unwrapApiResponse(res);
  },

  async getReservations(id: string): Promise<StockReservationDto[]> {
    const res = await apiClient.get<ApiResponseDto<StockReservationDto[]>>(`/orders/${id}/reservations`);
    return unwrapApiResponse(res);
  },

  async create(payload: CreateOrderDto): Promise<OrderLifecycleResultDto> {
    const res = await apiClient.post<ApiResponseDto<OrderLifecycleResultDto>>('/orders', payload);
    return unwrapApiResponse(res);
  },

  async updatePending(id: string, payload: UpdatePendingOrderDto): Promise<OrderLifecycleResultDto> {
    const res = await apiClient.put<ApiResponseDto<OrderLifecycleResultDto>>(`/orders/${id}`, payload);
    return unwrapApiResponse(res);
  },

  async approve(id: string, payload?: ApproveOrderDto): Promise<OrderLifecycleResultDto> {
    const res = await apiClient.post<ApiResponseDto<OrderLifecycleResultDto>>(`/orders/${id}/approve`, payload);
    return unwrapApiResponse(res);
  },

  async reject(id: string, payload?: RejectOrderDto): Promise<OrderLifecycleResultDto> {
    const res = await apiClient.post<ApiResponseDto<OrderLifecycleResultDto>>(`/orders/${id}/reject`, payload);
    return unwrapApiResponse(res);
  },

  async cancel(id: string, payload?: CancelOrderDto): Promise<OrderLifecycleResultDto> {
    const res = await apiClient.post<ApiResponseDto<OrderLifecycleResultDto>>(`/orders/${id}/cancel`, payload);
    return unwrapApiResponse(res);
  },

  async remove(id: string): Promise<{ id: string; deleted: boolean }> {
    const res = await apiClient.delete<ApiResponseDto<{ id: string; deleted: boolean }>>(`/orders/${id}`);
    return unwrapApiResponse(res);
  },
};
