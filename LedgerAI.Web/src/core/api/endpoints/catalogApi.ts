import { apiClient, unwrapApiResponse } from '../apiClient';
import type { ApiResponseDto } from '@/types/common.types';
import type {
  CategoryDto,
  CreateUpdateCategoryDto,
  CreateUpdateProductDto,
  CreateUpdateUnitOfMeasureDto,
  ProductDto,
  UnitOfMeasureDto,
} from '@/types/api.types';

export const catalogApi = {
  // Products
  async listProducts(): Promise<ProductDto[]> {
    const res = await apiClient.get<ApiResponseDto<ProductDto[]>>('/catalog/products');
    return unwrapApiResponse(res);
  },
  async getProductById(id: string): Promise<ProductDto> {
    const res = await apiClient.get<ApiResponseDto<ProductDto>>(`/catalog/products/${id}`);
    return unwrapApiResponse(res);
  },
  async createProduct(payload: CreateUpdateProductDto): Promise<ProductDto> {
    const res = await apiClient.post<ApiResponseDto<ProductDto>>('/catalog/products', payload);
    return unwrapApiResponse(res);
  },
  async updateProduct(id: string, payload: CreateUpdateProductDto): Promise<ProductDto> {
    const res = await apiClient.put<ApiResponseDto<ProductDto>>(`/catalog/products/${id}`, payload);
    return unwrapApiResponse(res);
  },
  async softDeleteProduct(id: string): Promise<ProductDto> {
    const res = await apiClient.delete<ApiResponseDto<ProductDto>>(`/catalog/products/${id}`);
    return unwrapApiResponse(res);
  },

  // Categories
  async listCategories(): Promise<CategoryDto[]> {
    const res = await apiClient.get<ApiResponseDto<CategoryDto[]>>('/catalog/categories');
    return unwrapApiResponse(res);
  },
  async getCategoryById(id: string): Promise<CategoryDto> {
    const res = await apiClient.get<ApiResponseDto<CategoryDto>>(`/catalog/categories/${id}`);
    return unwrapApiResponse(res);
  },
  async createCategory(payload: CreateUpdateCategoryDto): Promise<CategoryDto> {
    const res = await apiClient.post<ApiResponseDto<CategoryDto>>('/catalog/categories', payload);
    return unwrapApiResponse(res);
  },
  async updateCategory(id: string, payload: CreateUpdateCategoryDto): Promise<CategoryDto> {
    const res = await apiClient.put<ApiResponseDto<CategoryDto>>(`/catalog/categories/${id}`, payload);
    return unwrapApiResponse(res);
  },
  async deactivateCategory(id: string): Promise<CategoryDto> {
    const res = await apiClient.delete<ApiResponseDto<CategoryDto>>(`/catalog/categories/${id}`);
    return unwrapApiResponse(res);
  },

  // Units of Measure
  async listUoms(): Promise<UnitOfMeasureDto[]> {
    const res = await apiClient.get<ApiResponseDto<UnitOfMeasureDto[]>>('/catalog/uom');
    return unwrapApiResponse(res);
  },
  async getUomById(id: string): Promise<UnitOfMeasureDto> {
    const res = await apiClient.get<ApiResponseDto<UnitOfMeasureDto>>(`/catalog/uom/${id}`);
    return unwrapApiResponse(res);
  },
  async createUom(payload: CreateUpdateUnitOfMeasureDto): Promise<UnitOfMeasureDto> {
    const res = await apiClient.post<ApiResponseDto<UnitOfMeasureDto>>('/catalog/uom', payload);
    return unwrapApiResponse(res);
  },
  async updateUom(id: string, payload: CreateUpdateUnitOfMeasureDto): Promise<UnitOfMeasureDto> {
    const res = await apiClient.put<ApiResponseDto<UnitOfMeasureDto>>(`/catalog/uom/${id}`, payload);
    return unwrapApiResponse(res);
  },
  async deactivateUom(id: string): Promise<UnitOfMeasureDto> {
    const res = await apiClient.delete<ApiResponseDto<UnitOfMeasureDto>>(`/catalog/uom/${id}`);
    return unwrapApiResponse(res);
  },
};
