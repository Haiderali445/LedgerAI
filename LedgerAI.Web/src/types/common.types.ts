export interface ApiResponseDto<T> {
  success: boolean;
  message?: string | null;
  data?: T;
  errors?: string[] | null;
  timestamp: string;
}

export interface ProblemDetailsDto {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
}

export interface PagedResultDto<T> {
  items: T[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
}
