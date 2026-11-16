export interface ProductsQuery {
  pageNumber: number;
  pageSize: number;
  search?: string;
  categoryName?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  maxRating?: number;
  sortBy: string;
  sortDescending: boolean;
}
