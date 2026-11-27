export type OrderStatus = 'Pending' | 'Payed' | 'Shipped' | 'Delivered' | 'Cancelled';
export interface OrderItemDto {
  id: number; orderId: number; customerId: string; createdAt: string; updatedAt: string;
  productId: number; quantity: number; unitPrice: number; totalPrice: number;
  productName: string | null; imageUrl: string | null; orderStatus: string;
}
export interface OrderDto {
  id: number; orderNumber: string; ownerId: string; orderItems: OrderItemDto[];
  createdAt: string; updatedAt: string; street: string; buildingNumber: string | null;
  apartmentNumber: string | null; city: string; postalCode: string; country: string;
  phoneNumber: string | null; orderStatus: OrderStatus; paymentUrl: string | null;
}
export interface OrdersPageResult {
  data: OrderDto[];
  metadata: { currentPage: number; pageSize: number; totalCount: number; totalPages: number; };
}
export interface PaymentRequestDto {
  orderId: number; orderNumber: string; domain: string; items: OrderItemDto[];
  totalPrice: number; userEmail: string;
}
export interface StripeSessionStatus {
  success: boolean; sessionId: string; status: string; paymentStatus: string;
  amount: number | null; currency: string; orderId: string | number | null;
}
export type RetryPaymentResult =
  | { kind: 'redirect'; order: OrderDto; url: string }
  | { kind: 'already-paid'; order: OrderDto };

export function isOrderPaid(status: string): boolean {
  return status === 'Payed' || status === 'Shipped' || status === 'Delivered';
}
export function canPayOrder(status: string): boolean { return status === 'Pending'; }
export function orderTotal(order: OrderDto): number {
  return Math.round(order.orderItems.reduce((sum, item) => sum + item.totalPrice, 0) * 100) / 100;
}
export function orderQuantity(order: OrderDto): number {
  return order.orderItems.reduce((sum, item) => sum + item.quantity, 0);
}
export function fulfilmentLabel(status: string): string {
  switch (status) {
    case 'Pending': return 'Oczekuje na płatność';
    case 'Payed': return 'Przyjęte do realizacji';
    case 'Shipped': return 'Wysłane';
    case 'Delivered': return 'Dostarczone';
    case 'Cancelled': return 'Anulowane';
    default: return status;
  }
}

export function buildPaymentRequest(order: OrderDto, email: string, domain: string): PaymentRequestDto {
  if (!email.trim()) throw new Error('Brak adresu e-mail w sesji użytkownika. Zaloguj się ponownie.');
  if (!canPayOrder(order.orderStatus)) throw new Error('Zamówienie nie oczekuje na płatność.');
  if (!order.orderItems.length) throw new Error('Brak produktów do opłacenia.');
  const total = orderTotal(order);
  if (!Number.isFinite(total) || total <= 0) throw new Error('Niepoprawna kwota zamówienia.');
  return {
    orderId: order.id, orderNumber: order.orderNumber, domain,
    items: order.orderItems.map(item => ({ ...item, productName: item.productName?.trim() || `Produkt #${item.productId}` })),
    totalPrice: total, userEmail: email.trim(),
  };
}
