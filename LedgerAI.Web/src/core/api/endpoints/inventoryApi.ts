import { apiClient, unwrapApiResponse } from '../apiClient';
import type { ApiResponseDto } from '@/types/common.types';
import type {
  CreateStockBatchDto,
  CreateUpdateWarehouseDto,
  RecordStockMovementDto,
  StockAdjustmentDto,
  StockBatchDto,
  StockItemDto,
  StockMovementDto,
  StockTransferDto,
  StockTransferResultDto,
  UpdateStockBatchDto,
  WarehouseDto,
} from '@/types/api.types';
import type { StockMovementType } from '@/types/enums';

export const inventoryApi = {
  // Warehouses
  async listWarehouses(): Promise<WarehouseDto[]> {
    const res = await apiClient.get<ApiResponseDto<WarehouseDto[]>>('/inventory/warehouses');
    return unwrapApiResponse(res);
  },
  async getWarehouseById(id: string): Promise<WarehouseDto> {
    const res = await apiClient.get<ApiResponseDto<WarehouseDto>>(`/inventory/warehouses/${id}`);
    return unwrapApiResponse(res);
  },
  async createWarehouse(payload: CreateUpdateWarehouseDto): Promise<WarehouseDto> {
    const res = await apiClient.post<ApiResponseDto<WarehouseDto>>('/inventory/warehouses', payload);
    return unwrapApiResponse(res);
  },
  async updateWarehouse(id: string, payload: CreateUpdateWarehouseDto): Promise<WarehouseDto> {
    const res = await apiClient.put<ApiResponseDto<WarehouseDto>>(`/inventory/warehouses/${id}`, payload);
    return unwrapApiResponse(res);
  },
  async deactivateWarehouse(id: string): Promise<WarehouseDto> {
    const res = await apiClient.delete<ApiResponseDto<WarehouseDto>>(`/inventory/warehouses/${id}`);
    return unwrapApiResponse(res);
  },

  // Aggregate Stock Items (read-only)
  async listStockItems(warehouseId?: string): Promise<StockItemDto[]> {
    const res = await apiClient.get<ApiResponseDto<StockItemDto[]>>('/inventory/stock', {
      params: warehouseId ? { warehouseId } : undefined,
    });
    return unwrapApiResponse(res);
  },

  // Batches
  async listBatches(productId: string, warehouseId: string): Promise<StockBatchDto[]> {
    const res = await apiClient.get<ApiResponseDto<StockBatchDto[]>>('/inventory/batches', {
      params: { productId, warehouseId },
    });
    return unwrapApiResponse(res);
  },
  async getBatchById(id: string): Promise<StockBatchDto> {
    const res = await apiClient.get<ApiResponseDto<StockBatchDto>>(`/inventory/batches/${id}`);
    return unwrapApiResponse(res);
  },
  async createBatch(payload: CreateStockBatchDto): Promise<StockBatchDto> {
    const res = await apiClient.post<ApiResponseDto<StockBatchDto>>('/inventory/batches', payload);
    return unwrapApiResponse(res);
  },
  async updateBatch(id: string, payload: UpdateStockBatchDto): Promise<StockBatchDto> {
    const res = await apiClient.put<ApiResponseDto<StockBatchDto>>(`/inventory/batches/${id}`, payload);
    return unwrapApiResponse(res);
  },

  // Movements, Adjustments & Transfers
  async listMovements(params?: {
    productId?: string;
    warehouseId?: string;
    movementType?: StockMovementType | number;
    fromDate?: string;
    toDate?: string;
  }): Promise<StockMovementDto[]> {
    const res = await apiClient.get<ApiResponseDto<StockMovementDto[]>>('/inventory/movements', { params });
    return unwrapApiResponse(res);
  },
  async recordMovement(payload: RecordStockMovementDto): Promise<StockMovementDto> {
    const res = await apiClient.post<ApiResponseDto<StockMovementDto>>('/inventory/movements', payload);
    return unwrapApiResponse(res);
  },
  async adjustStock(payload: StockAdjustmentDto): Promise<StockMovementDto> {
    const res = await apiClient.post<ApiResponseDto<StockMovementDto>>('/inventory/adjustments', payload);
    return unwrapApiResponse(res);
  },
  async transferStock(payload: StockTransferDto): Promise<StockTransferResultDto> {
    const res = await apiClient.post<ApiResponseDto<StockTransferResultDto>>('/inventory/transfers', payload);
    return unwrapApiResponse(res);
  },
};
