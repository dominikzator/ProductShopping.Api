export interface Product {
  readonly id: number;
  readonly imageUrl: string;
  readonly name: string;
  readonly description: string;
  readonly categoryName: string;
  readonly price: number;
  readonly rating: number;
}
