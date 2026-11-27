import { CurrencyPipe, DatePipe, DOCUMENT } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { AuthSession } from '../../../../core/auth/auth-session';
import { checkoutError } from '../../../checkout/data-access/checkout-api';
import { OrdersApi } from '../../data-access/orders-api';
import { OrderPaymentError, OrderPayments } from '../../data-access/order-payments';
import { canPayOrder, fulfilmentLabel, isOrderPaid, OrderDto, OrdersPageResult, orderQuantity, orderTotal } from '../../models/order';

@Component({
  selector: 'app-orders-page', standalone: true,
  imports: [CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './orders-page.html', styleUrl: './orders-page.css',
})
export class OrdersPage {
  readonly session = inject(AuthSession);
  private readonly api = inject(OrdersApi);
  private readonly payments = inject(OrderPayments);
  private readonly document = inject(DOCUMENT);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readRequest?: Subscription;
  private actionRequest?: Subscription;
  private activeToken: string | null = null;
  readonly orders = signal<readonly OrderDto[]>([]);
  readonly metadata = signal<OrdersPageResult['metadata'] | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly busyId = signal<number | null>(null);
  readonly busyAction = signal<'pay' | 'check' | null>(null);
  readonly notices = signal<Readonly<Record<number, string>>>({});
  readonly unresolved = signal<ReadonlySet<number>>(new Set());
  readonly readyUrls = signal<Readonly<Record<number, string>>>({});
  readonly currentPage = computed(() => {
    const value = Number(this.params().get('pageNumber'));
    return Number.isSafeInteger(value) && value > 0 ? value : 1;
  });
  readonly isPaid = isOrderPaid;
  readonly isPayable = canPayOrder;
  readonly total = orderTotal;
  readonly quantity = orderQuantity;
  readonly statusLabel = fulfilmentLabel;
  readonly firstResult = computed(() => {
    const meta = this.metadata();
    return meta && this.orders().length ? (meta.currentPage - 1) * meta.pageSize + 1 : 0;
  });
  readonly lastResult = computed(() => this.firstResult() ? this.firstResult() + this.orders().length - 1 : 0);

  constructor() {
    effect(() => {
      const token = this.session.getToken();
      const page = this.currentPage();
      untracked(() => {
        if (token !== this.activeToken) {
          this.actionRequest?.unsubscribe();
          this.activeToken = token;
          this.notices.set({}); this.unresolved.set(new Set()); this.readyUrls.set({});
        }
        this.load(token, page);
      });
    });
    inject(DestroyRef).onDestroy(() => { this.readRequest?.unsubscribe(); this.actionRequest?.unsubscribe(); });
  }
  reload(): void { if (this.busyId() === null) this.load(this.session.getToken(), this.currentPage()); }
  goToPage(page: number): void {
    const meta = this.metadata();
    if (!meta || this.loading() || this.busyId() !== null || page < 1 || page > meta.totalPages || page === meta.currentPage) return;
    void this.router.navigate([], { relativeTo: this.route, queryParams: { pageNumber: page }, queryParamsHandling: 'merge' });
  }
  retryPayment(order: OrderDto): void {
    const token = this.session.getToken();
    if (!token || this.loading() || this.busyId() !== null || !canPayOrder(order.orderStatus) ||
      this.unresolved().has(order.id)) return;
    const origin = this.document.defaultView?.location.origin;
    if (!origin || origin === 'null') { this.notice(order.id, 'Nie udało się ustalić adresu powrotu do sklepu.'); return; }
    this.notice(order.id, 'Sprawdzanie zamówienia i przygotowywanie płatności...');
    this.busyId.set(order.id); this.busyAction.set('pay');
    this.actionRequest = this.payments.retry(order.id, this.session.email() ?? '', origin).pipe(finalize(() => {
      this.busyId.set(null); this.busyAction.set(null);
    })).subscribe({
      next: result => {
        if (this.session.getToken() !== token) return;
        this.replaceOrder(result.order);
        if (result.kind === 'already-paid') {
          this.notice(order.id, 'Zamówienie jest już opłacone. Nie rozpoczynamy kolejnej płatności.');
        } else if (result.kind === 'redirect') {
          this.readyUrls.update(values => ({ ...values, [order.id]: result.url }));
          this.notice(order.id, 'Przekierowanie do Stripe...');
          try {
            const browser = this.document.defaultView;
            if (!browser) throw new Error('Brak przeglądarki');
            browser.location.assign(result.url);
          } catch { this.notice(order.id, 'Nie udało się otworzyć Stripe. Adres sesji został zapisany. Nie uruchamiaj kolejnej próby, jeśli płatność została już wykonana.'); }
        }
      },
      error: (error: unknown) => {
        if (this.session.getToken() !== token) return;
        this.notice(order.id, checkoutError(error));
        const unknownResult = error instanceof OrderPaymentError && error.outcomeUnknown;
        if (unknownResult) this.unresolved.update(ids => new Set([...ids, order.id]));
      },
    });
  }
  openReadyPayment(order: OrderDto): void {
    const url = this.readyUrls()[order.id];
    if (!url || !canPayOrder(order.orderStatus) || this.busyId() !== null) return;
    try { this.document.defaultView?.location.assign(url); }
    catch { this.notice(order.id, 'Przeglądarka nie mogła otworzyć zapisanego linku Stripe.'); }
  }

  checkOrder(order: OrderDto): void {
    const token = this.session.getToken();
    if (!token || this.busyId() !== null || this.loading()) return;
    this.busyId.set(order.id); this.busyAction.set('check');
    this.actionRequest = this.api.getOrder(order.id).pipe(finalize(() => {
      this.busyId.set(null); this.busyAction.set(null);
    })).subscribe({
      next: updated => {
        if (this.session.getToken() !== token) return;
        this.replaceOrder(updated);
        this.notice(order.id, isOrderPaid(updated.orderStatus) ? 'Zamówienie jest opłacone.'
          : 'Aktualny status: ' + fulfilmentLabel(updated.orderStatus) + '. Ten przycisk wykonał tylko odczyt, bez nowej płatności.');
      },
      error: (error: unknown) => { if (this.session.getToken() === token) this.notice(order.id, checkoutError(error)); },
    });
  }
  private notice(id: number, message: string): void { this.notices.update(values => ({ ...values, [id]: message })); }
  private replaceOrder(order: OrderDto): void { this.orders.update(orders => orders.map(item => item.id === order.id ? order : item)); }
  private load(token: string | null, page: number): void {
    this.readRequest?.unsubscribe();
    this.orders.set([]); this.metadata.set(null); this.error.set(null); this.loading.set(false);
    if (!token) return;
    this.loading.set(true);
    this.readRequest = this.api.getOrders(page, 10).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: response => {
        if (this.session.getToken() !== token) return;
        if (response.metadata.totalPages > 0 && page > response.metadata.totalPages) {
          void this.router.navigate([], { relativeTo: this.route, queryParams: { pageNumber: response.metadata.totalPages }, queryParamsHandling: 'merge', replaceUrl: true });
          return;
        }
        this.orders.set(response.data); this.metadata.set(response.metadata);
      },
      error: (error: unknown) => { if (this.session.getToken() === token) this.error.set(checkoutError(error)); },
    });
  }
}
