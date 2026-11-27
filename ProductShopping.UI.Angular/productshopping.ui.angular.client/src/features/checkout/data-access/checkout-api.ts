import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CheckoutAddress, CheckoutOrder, PaymentView, StripePaymentResponse } from '../models/checkout';

@Injectable({ providedIn: 'root' })
export class CheckoutApi {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl.replace(/\/$/, '');

  createOrder(address: CheckoutAddress, domainName: string): Observable<CheckoutOrder> {
    return this.http.post<CheckoutOrder>(`${this.base}/api/Orders`, { address, domainName });
  }
  getOrder(id: number): Observable<CheckoutOrder> {
    return this.http.get<CheckoutOrder>(`${this.base}/api/Orders/${id}`);
  }
  getPayment(sessionId: string): Observable<PaymentView> {
    return this.http.get<StripePaymentResponse>(`${this.base}/api/Payments/success`, {
      params: { session_id: sessionId },
    }).pipe(switchMap(payment => {
      const raw = payment.orderId;
      const id = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw;
      if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1)
        throw new Error('API nie zwróciło poprawnego identyfikatora zamówienia dla tej sesji.');
      // Oryginalny success=true jest bezwarunkowy. Nie traktujemy go jako dowodu zapłaty.
      // Szczegóły pokazujemy dopiero po autoryzowanym odczycie zamówienia.
      return this.getOrder(id).pipe(map(order => ({ order, payment })));
    }));
  }
}

export function checkoutError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'Nie można połączyć się z API. Sprawdź połączenie; wynik poprzedniego zapisu może być nieznany.';
    if (error.status === 401) return 'Sesja wygasła. Zaloguj się ponownie i wróć na tę stronę.';
    if (error.status === 403) return 'Brak uprawnień do tej operacji lub zamówienia.';
    if (error.status === 404) return 'Nie znaleziono zamówienia lub sesji.';
    if (error.status === 429) return 'Zbyt wiele żądań. Odczekaj chwilę.';
    if (error.status >= 500) return 'API nie mogło przygotować lub sprawdzić płatności. Błąd odczytu nie oznacza nieudanej płatności.';
    const body: unknown = error.error;
    if (body && typeof body === 'object' && 'detail' in body && typeof body.detail === 'string') return body.detail.slice(0, 600);
    if (body && typeof body === 'object' && 'errors' in body && body.errors && typeof body.errors === 'object') {
      const errors = Object.values(body.errors).flatMap((value: unknown) => Array.isArray(value)
        ? value.filter((message): message is string => typeof message === 'string') : []);
      if (errors.length) return errors.join(' ').slice(0, 900);
    }
  }
  return error instanceof Error ? error.message : 'Operacja nie powiodła się.';
}
