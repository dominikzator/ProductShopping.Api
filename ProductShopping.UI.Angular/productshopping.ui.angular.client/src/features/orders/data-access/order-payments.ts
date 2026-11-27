import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, defer, map, Observable, of, switchMap, throwError } from 'rxjs';
import { checkoutError } from '../../checkout/data-access/checkout-api';
import { CheckoutReferenceStore } from '../../checkout/data-access/checkout-reference';
import { stripeCheckoutUrl } from '../../checkout/models/checkout';
import { buildPaymentRequest, canPayOrder, isOrderPaid, OrderDto, RetryPaymentResult } from '../models/order';
import { OrdersApi } from './orders-api';

export class OrderPaymentError extends Error {
  constructor(message: string, readonly outcomeUnknown: boolean) {
    super(message);
    this.name = 'OrderPaymentError';
  }
}

@Injectable({ providedIn: 'root' })
export class OrderPayments {
  private readonly api = inject(OrdersApi);
  private readonly references = inject(CheckoutReferenceStore);

  retry(orderId: number, email: string, domain: string): Observable<RetryPaymentResult> {
    return defer(() => this.api.getOrder(orderId)).pipe(
      switchMap(order => {
        if (isOrderPaid(order.orderStatus)) {
          return of<RetryPaymentResult>({ kind: 'already-paid', order });
        }
        if (!canPayOrder(order.orderStatus)) {
          throw new OrderPaymentError('Nie można opłacić zamówienia o statusie: ' + order.orderStatus, false);
        }
        // Pending -> pełny PaymentRequestDto -> istniejący endpoint sesji.
        // Nie odczytujemy starej sesji i nie blokujemy na jej statusie.
        return this.createSession(order, email, domain);
      }),
      catchError((error: unknown) => throwError(() => error instanceof OrderPaymentError
        ? error : new OrderPaymentError(checkoutError(error), false))),
    );
  }

  private createSession(order: OrderDto, email: string, domain: string): Observable<RetryPaymentResult> {
    const request = buildPaymentRequest(order, email, domain);
    return defer(() => this.api.createPaymentSession(request)).pipe(
      map((response): RetryPaymentResult => {
        if (!response || response.id !== order.id) {
          throw new OrderPaymentError('API nie potwierdziło utworzenia sesji dla tego zamówienia. Nie ponawiaj automatycznie żądania.', true);
        }
        const url = stripeCheckoutUrl(response.paymentUrl);
        if (!url) {
          throw new OrderPaymentError('API nie zwróciło poprawnego adresu Stripe. Sesja mogła już powstać — wynik wymaga sprawdzenia.', true);
        }
        const updated: OrderDto = { ...order, ...response, paymentUrl: url };
        this.references.save(updated);
        return { kind: 'redirect', order: updated, url };
      }),
      catchError((error: unknown) => {
        if (error instanceof OrderPaymentError) return throwError(() => error);
        const unknown = !(error instanceof HttpErrorResponse) || error.status === 0 || error.status >= 500;
        return throwError(() => new OrderPaymentError(checkoutError(error), unknown));
      }),
    );
  }
}
