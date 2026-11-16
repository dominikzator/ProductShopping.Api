export interface PaginationMetadata {
  currentPage: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasNext: boolean;
}

export interface PagedResult<T> {
  data: readonly T[];
  metadata: PaginationMetadata;
}
