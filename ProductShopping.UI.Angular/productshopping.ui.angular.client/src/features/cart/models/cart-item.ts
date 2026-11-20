export interface AddCartItemCommand { productId: number; quantity: number; }
export interface RemoveCartItemCommand { cartItemId: number; quantity: number; }
export interface CartItem {
  id: number;
  cartId: number;
  productId: number;
  name: string;
  categoryName: string;
  unitPrice: number;
  overallPrice: number;
  rating: number;
  quantity: number;
  imageUrl: string;
}
export interface CartItemSavedEvent { item: CartItem; selectedQuantity: number; }
export interface CartPage {
  data: readonly CartItem[];
  metadata: { currentPage: number; totalPages: number; };
}
