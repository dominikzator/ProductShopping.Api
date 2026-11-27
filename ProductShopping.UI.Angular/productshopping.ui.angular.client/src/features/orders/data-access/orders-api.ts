import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { OrderDto, OrdersPageResult, PaymentRequestDto, StripeSessionStatus } from '../models/order';

@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl.replace(/\/$/, '');
  getOrders(pageNumber: number, pageSize = 10): Observable<OrdersPageResult> {
    return this.http.get<OrdersPageResult>(`${this.base}/api/Orders`, { params: { pageNumber, pageSize } }).pipe(map(response => {
      if (!response || !Array.isArray(response.data) || !response.metadata ||
          !Number.isSafeInteger(response.metadata.currentPage) || response.metadata.currentPage < 1 ||
          !Number.isSafeInteger(response.metadata.pageSize) || response.metadata.pageSize < 1 ||
          !Number.isSafeInteger(response.metadata.totalPages) || response.metadata.totalPages < 0 ||
          !Number.isSafeInteger(response.metadata.totalCount) || response.metadata.totalCount < 0) {
        throw new Error('Niepoprawny format stronicowanej odpowiedzi GET /api/Orders.');
      }
      response.data.forEach(order => this.validateOrder(order));
      return response;
    }));
  }
  getOrder(id: number): Observable<OrderDto> {
    return this.http.get<OrderDto>(`${this.base}/api/Orders/${id}`).pipe(map(order => this.validateOrder(order)));
  }
  createPaymentSession(request: PaymentRequestDto): Observable<OrderDto> {
    return this.http.post<OrderDto>(`${this.base}/api/Payments/session`, request);
  }
  getStripeSession(sessionId: string): Observable<StripeSessionStatus> {
    return this.http.get<StripeSessionStatus>(`${this.base}/api/Payments/success`, { params: { session_id: sessionId } });
  }
  private validateOrder(order: OrderDto): OrderDto {
    if (!order || !Number.isSafeInteger(order.id) || order.id < 1 || typeof order.ownerId !== 'string' ||
        typeof order.orderNumber !== 'string' || typeof order.orderStatus !== 'string' || !Array.isArray(order.orderItems))
      throw new Error('Niepoprawny format zamówienia zwróconego przez API.');
    if (order.orderItems.some(item => !item || !Number.isSafeInteger(item.quantity) || item.quantity <= 0 ||
        !Number.isFinite(item.unitPrice) || item.unitPrice < 0 || !Number.isFinite(item.totalPrice) || item.totalPrice < 0))
      throw new Error('API zwróciło niepoprawną ilość lub cenę w zamówieniu.');
    return order;
  }
}
