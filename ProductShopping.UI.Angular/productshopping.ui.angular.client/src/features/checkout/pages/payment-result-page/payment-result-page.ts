import { CurrencyPipe, DOCUMENT } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { exhaustMap, finalize, map, Observable, Subscription, take, takeWhile, timer } from 'rxjs';
import { AuthSession } from '../../../../core/auth/auth-session';
import { CartStore } from '../../../cart/data-access/cart-store';
import { CheckoutApi, checkoutError } from '../../data-access/checkout-api';
import { CheckoutReferenceStore } from '../../data-access/checkout-reference';
import { orderIsPaid, PaymentView, validSessionId } from '../../models/checkout';

@Component({
  selector: 'app-payment-result-page', standalone: true,
  imports: [CurrencyPipe, RouterLink], templateUrl: './payment-result-page.html', styleUrl: '../../checkout.css',
})
export class PaymentResultPage {
  readonly session = inject(AuthSession);
  private readonly api = inject(CheckoutApi);
  private readonly references = inject(CheckoutReferenceStore);
  private readonly cart = inject(CartStore);
  private readonly document = inject(DOCUMENT);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readonly data = toSignal(this.route.data, { initialValue: this.route.snapshot.data });
  private request?: Subscription;
  readonly view = computed(() => String(this.data()['paymentView'] ?? 'success'));
  readonly model = signal<PaymentView | null>(null);
  readonly checking = signal(false);
  readonly error = signal<string | null>(null);
  readonly usingSavedReference = signal(false);
  readonly paid = computed(() => {
    const model = this.model();
    return !!model && orderIsPaid(model.order.orderStatus);
  });
  readonly stripePaid = computed(() => this.model()?.payment?.paymentStatus === 'paid');
  readonly expired = computed(() => this.model()?.payment?.status === 'expired');
  readonly cancelled = computed(() => this.model()?.order.orderStatus === 'Cancelled');
  readonly resumeUrl = computed(() => {
    const model = this.model();
    if (!model || this.paid() || this.stripePaid() || this.expired() || this.cancelled() ||
        (model.payment && model.payment.status !== 'open')) return null;
    return this.references.urlFor(model.order);
  });
  readonly heading = computed(() => {
    if (this.paid()) return 'Dziękujemy! Zamówienie jest opłacone';
    if (this.cancelled()) return 'Zamówienie jest anulowane';
    if (this.stripePaid()) return 'Stripe potwierdził płatność';
    if (this.expired()) return 'Sesja płatności wygasła';
    if (this.error()) return 'Nie udało się sprawdzić płatności';
    if (!this.model()) return 'Sprawdzanie płatności';
    return this.view() === 'cancel' ? 'Powrót bez potwierdzenia płatności' : 'Płatność nie została potwierdzona';
  });
  constructor() {
    effect(() => {
      const token = this.session.getToken();
      const sessionId = this.params().get('session_id');
      const view = this.view();
      untracked(() => this.start(token, sessionId, view));
    });
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
  }
  reload(): void { this.start(this.session.getToken(), this.params().get('session_id'), this.view()); }
  resume(): void {
    const url = this.resumeUrl();
    if (!url) return;
    try { this.document.defaultView?.location.assign(url); }
    catch { this.error.set('Przeglądarka nie mogła otworzyć Stripe. Spróbuj ponownie.'); }
  }
  private start(token: string | null, rawSessionId: string | null, view: string): void {
    this.request?.unsubscribe(); this.model.set(null); this.error.set(null); this.checking.set(false); this.usingSavedReference.set(false);
    if (!token) return;
    const reference = this.references.read();
    let sessionId = validSessionId(rawSessionId) ? rawSessionId : null;
    // Zachowujemy istniejący CancelUrl. Jeżeli nie dostarczył ID,
    // możemy sprawdzić ostatnie zamówienie zapisane w tej samej karcie.
    if (!sessionId && view === 'cancel' && reference) {
      sessionId = validSessionId(reference.sessionId) ? reference.sessionId : null;
      this.usingSavedReference.set(true);
    }
    let probe: () => Observable<PaymentView>;
    if (sessionId) probe = () => this.api.getPayment(sessionId!);
    else if (view === 'cancel' && reference) probe = () => this.api.getOrder(reference.orderId).pipe(map(order => ({ order, payment: null })));
    else {
      this.error.set(view === 'cancel'
        ? 'Brak identyfikatora sesji i zapisanego zamówienia w tej karcie. Powrót ze Stripe nie potwierdza ani nie wyklucza płatności.'
        : 'Brak poprawnego session_id w adresie. Nie można potwierdzić wyniku płatności.');
      return;
    }
    this.cart.refreshQuantity(); this.checking.set(true);
    this.request = timer(0, 2500).pipe(
      exhaustMap(() => probe()),
      take(view === 'success' ? 12 : 1),
      takeWhile(result => !orderIsPaid(result.order.orderStatus) && result.order.orderStatus !== 'Cancelled' && result.payment?.status !== 'expired', true),
      finalize(() => this.checking.set(false)),
    ).subscribe({
      next: result => {
        if (this.session.getToken() !== token) return;
        this.model.set(result);
        if (orderIsPaid(result.order.orderStatus) && this.references.read()?.orderId === result.order.id) this.references.clear();
        if (result.payment?.status === 'expired' && view !== 'failure' && sessionId) {
          void this.router.navigate(['/OrderPayment/failure'], { queryParams: { session_id: sessionId }, replaceUrl: true });
        }
      },
      error: (error: unknown) => { if (this.session.getToken() === token) this.error.set(checkoutError(error)); },
    });
  }
}
