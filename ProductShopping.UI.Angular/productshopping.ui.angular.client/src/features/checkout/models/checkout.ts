export type OrderStatus = 'Pending' | 'Payed' | 'Shipped' | 'Delivered' | 'Cancelled';
export interface CheckoutAddress {
  street: string;
  buildingNumber: string | null;
  apartmentNumber: string | null;
  city: string;
  postalCode: string;
  country: string;
  phoneNumber: string | null;
}
export interface CheckoutOrder {
  id: number;
  ownerId: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  paymentUrl: string | null;
}
// Dokładnie pola zwracane przez istniejący PaymentsController.Success.
export interface StripePaymentResponse {
  success: boolean;
  sessionId: string;
  status: string;
  paymentStatus: string;
  amount: number | null;
  currency: string;
  orderId: string | number | null;
}
export interface PaymentView {
  order: CheckoutOrder;
  payment: StripePaymentResponse | null;
}
export interface CheckoutReference {
  orderId: number;
  ownerId: string;
  paymentUrl: string | null;
  sessionId: string | null;
}
export function orderIsPaid(status: string): boolean {
  return status === 'Payed' || status === 'Shipped' || status === 'Delivered';
}
export function validSessionId(value: string | null): value is string {
  return !!value && /^cs_[A-Za-z0-9_]{5,240}$/.test(value);
}
export function stripeCheckoutUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'checkout.stripe.com' &&
      !url.port && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}
