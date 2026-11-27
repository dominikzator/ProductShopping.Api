import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { finalize, map, Observable, Subscription } from 'rxjs';
import { AuthSession } from '../../../../core/auth/auth-session';
import { CartApi } from '../../data-access/cart-api';
import { CartActionError, CartStore } from '../../data-access/cart-store';
import { CartItem } from '../../models/cart-item';

type Operation = 'increase' | 'decrease' | 'remove';

@Component({
  selector: 'app-cart-page',
  standalone: true,
  imports: [CurrencyPipe, DecimalPipe, RouterLink],
  templateUrl: './cart-page.html',
  styleUrl: './cart-page.css',
})
export class CartPage {
  private readonly router = inject(Router);
  readonly session = inject(AuthSession);
  readonly cart = inject(CartStore);
  private readonly api = inject(CartApi);
  private readRequest?: Subscription;
  private actionRequest?: Subscription;
  readonly items = signal<readonly CartItem[]>([]);
  readonly isLoading = signal(false);
  readonly isRefreshing = signal(false);
  readonly isStale = signal(false);
  readonly readError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly busyItemId = signal<number | null>(null);
  readonly busyOperation = signal<Operation | null>(null);
  readonly controlsDisabled = computed(() => this.busyItemId() !== null || this.isRefreshing() || this.isStale() || this.isLoading());
  readonly totalQuantity = computed(() => this.items().reduce((sum, item) => sum + item.quantity, 0));
  readonly productsTotal = computed(() => this.items().reduce((sum, item) => sum + item.overallPrice, 0));

  constructor() {
    effect(() => {
      const token = this.session.getToken();
      untracked(() => {
        this.actionRequest?.unsubscribe();
        this.readRequest?.unsubscribe();
        this.items.set([]);
        this.actionError.set(null);
        this.successMessage.set(null);
        this.load(token, true);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.actionRequest?.unsubscribe();
      this.readRequest?.unsubscribe();
    });
  }

  goToCheckout(): void {
    if (!this.session.isLoggedIn() || this.controlsDisabled() || this.items().length === 0 ||
        this.items().some(item => this.cart.isAdding(item.productId))) return;
    void this.router.navigate(['/checkout']);
  }

  reload(): void {
    if (this.busyItemId() !== null) return;
    this.load(this.session.getToken(), this.items().length === 0);
    this.cart.refreshQuantity();
  }

  increase(item: CartItem): void { this.change(item, 'increase'); }
  decrease(item: CartItem): void {
    if (item.quantity > 1) this.change(item, 'decrease');
  }
  remove(item: CartItem): void { this.change(item, 'remove'); }

  private change(item: CartItem, operation: Operation): void {
    if (this.controlsDisabled() || this.cart.isAdding(item.productId)) return;
    const token = this.session.getToken();
    if (!token) {
      this.actionError.set('Zaloguj się ponownie, aby zmienić koszyk.');
      return;
    }
    this.busyItemId.set(item.id);
    this.busyOperation.set(operation);
    this.actionError.set(null);
    this.successMessage.set(null);
    const request: Observable<void> = operation === 'increase'
      ? this.cart.addItem({ productId: item.productId, quantity: 1 }).pipe(map(() => undefined))
      : this.cart.removeItem({ cartItemId: item.id, quantity: operation === 'remove' ? item.quantity : 1 }, item.productId);

    this.actionRequest = request.pipe(finalize(() => {
      this.busyItemId.set(null);
      this.busyOperation.set(null);
    })).subscribe({
      next: () => {
        if (this.session.getToken() !== token) return;
        this.successMessage.set(operation === 'remove' ? `Usunięto całą pozycję: ${item.name}.` : `Zmieniono ilość: ${item.name}.`);
        this.isStale.set(true);
        this.load(token, false);
      },
      error: (error: unknown) => {
        if (this.session.getToken() !== token) return;
        this.actionError.set(this.describeError(error));
        // Odczyt, a nie powtórzenie mutacji. Przy utracie odpowiedzi zapis mógł się udać.
        if (error instanceof HttpErrorResponse && error.status !== 401 && error.status !== 403) {
          this.isStale.set(true);
          this.load(token, false);
          this.cart.refreshQuantity();
        }
      },
    });
  }

  private load(token: string | null, initial: boolean): void {
    this.readRequest?.unsubscribe();
    this.readError.set(null);
    this.isLoading.set(false);
    this.isRefreshing.set(false);
    if (!token) {
      this.items.set([]);
      this.isStale.set(false);
      return;
    }
    this.isLoading.set(initial);
    this.isRefreshing.set(!initial);
    this.readRequest = this.api.getAllItems().pipe(finalize(() => {
      this.isLoading.set(false);
      this.isRefreshing.set(false);
    })).subscribe({
      next: items => {
        if (this.session.getToken() !== token) return;
        this.items.set(items);
        this.isStale.set(false);
      },
      error: (error: unknown) => {
        if (this.session.getToken() !== token) return;
        this.isStale.set(true);
        this.readError.set(`Nie udało się odświeżyć koszyka. ${this.describeError(error)}`);
      },
    });
  }

  private describeError(error: unknown): string {
    if (error instanceof CartActionError) {
      if (error.kind === 'login-required' || error.kind === 'session-changed') return 'Sesja zmieniła się. Zaloguj się ponownie i sprawdź koszyk.';
      if (error.kind === 'busy') return 'Trwa już operacja dla tego produktu.';
      return 'Ilość musi być dodatnią liczbą całkowitą.';
    }
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return 'Nie można potwierdzić wyniku operacji. Sprawdź połączenie i aktualny stan koszyka.';
      if (error.status === 401) return 'Sesja wygasła. Zaloguj się ponownie.';
      if (error.status === 403) return 'Twoje konto nie ma uprawnień do tej operacji.';
      if (error.status === 404) return 'Nie znaleziono pozycji. Mogła zostać usunięta w innym oknie.';
      if (error.status === 429) return 'Zbyt wiele żądań. Odczekaj chwilę.';
      if (error.status >= 500) return 'Błąd serwera. Przed ponowieniem sprawdź aktualny stan koszyka.';
      const problem: unknown = error.error;
      if (problem && typeof problem === 'object' && 'detail' in problem && typeof problem.detail === 'string') return problem.detail.slice(0, 600);
    }
    return 'Operacja nie powiodła się. Spróbuj ponownie.';
  }
}
