import { DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { defer, finalize, Observable, Subject, Subscription, tap } from 'rxjs';
import { CartApi } from './cart-api';
import { AuthSession } from '../../../../core/auth/auth-session';
import { AddCartItemCommand, CartItem, CartItemSavedEvent, RemoveCartItemCommand } from '../../../../features/cart/models/cart-item';

export interface CartItemRemovedEvent {
  productId: number;
  productName: string;
  removedQuantity: number;
  removedAll: boolean;
}

export class CartActionError extends Error {
  constructor(readonly kind: 'login-required' | 'busy' | 'invalid-quantity' | 'session-changed') {
    super(kind);
    this.name = 'CartActionError';
  }
}

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly api = inject(CartApi);
  private readonly session = inject(AuthSession);
  private readonly pending = signal<ReadonlySet<number>>(new Set<number>());
  private readonly savedSubject = new Subject<CartItemSavedEvent>();
  private readonly removedSubject = new Subject<CartItemRemovedEvent>();
  private readonly quantityUpdatedSubject = new Subject<number>();
  private readonly count = signal<number | null>(0);
  private readonly loading = signal(false);
  private readonly error = signal<string | null>(null);
  private activeToken: string | null = null;
  private syncSubscription?: Subscription;
  private syncVersion = 0;

  readonly totalQuantity = this.count.asReadonly();
  readonly countLoading = this.loading.asReadonly();
  readonly countError = this.error.asReadonly();
  readonly itemSaved$ = this.savedSubject.asObservable();
  readonly itemRemoved$ = this.removedSubject.asObservable();
  readonly quantityUpdated$ = this.quantityUpdatedSubject.asObservable();

  constructor() {
    effect(() => {
      const token = this.session.getToken();
      untracked(() => this.handleSession(token));
    });
    inject(DestroyRef).onDestroy(() => this.syncSubscription?.unsubscribe());
  }

  isAdding(productId: number): boolean {
    return this.pending().has(productId);
  }

  addItem(command: AddCartItemCommand): Observable<CartItem> {
    return this.mutate(command.productId, command.quantity, () => this.api.addItem(command), item => {
      this.savedSubject.next({ item, selectedQuantity: command.quantity });
    });
  }

  removeItem(
    command: RemoveCartItemCommand,
    productId: number,
    details: { name: string; removedAll: boolean },
  ): Observable<void> {
    return this.mutate(productId, command.quantity, () => this.api.removeItem(command), () => {
      this.removedSubject.next({
        productId,
        productName: details.name,
        removedQuantity: command.quantity,
        removedAll: details.removedAll,
      });
    });
  }

  refreshQuantity(animateAfterSync = false): void {
    const token = this.session.getToken();
    if (token !== this.activeToken) { this.handleSession(token); return; }
    if (!token) return;
    const version = ++this.syncVersion;
    this.syncSubscription?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.count.set(null);
    this.syncSubscription = this.api.getTotalQuantity().pipe(
      finalize(() => { if (version === this.syncVersion) this.loading.set(false); }),
    ).subscribe({
      next: quantity => {
        if (version !== this.syncVersion || this.session.getToken() !== token) return;
        this.count.set(quantity);
        if (animateAfterSync) this.quantityUpdatedSubject.next(quantity);
      },
      error: () => {
        if (version !== this.syncVersion || this.session.getToken() !== token) return;
        this.count.set(null);
        this.error.set('Nie udało się odczytać liczby sztuk w koszyku.');
      },
    });
  }

  private mutate<T>(
    productId: number,
    quantity: number,
    request: () => Observable<T>,
    onSuccess: (result: T) => void,
  ): Observable<T> {
    return defer(() => {
      const token = this.session.getToken();
      if (!token) throw new CartActionError('login-required');
      if (!Number.isSafeInteger(quantity) || quantity < 1) throw new CartActionError('invalid-quantity');
      if (this.isAdding(productId)) throw new CartActionError('busy');
      this.handleSession(token);
      this.pending.update(ids => new Set([...ids, productId]));
      return request().pipe(
        tap(result => {
          if (this.session.getToken() !== token) throw new CartActionError('session-changed');
          onSuccess(result);
          // Niezależny odczyt: błąd GET nie oznacza błędu udanego POST/DELETE.
          this.refreshQuantity(true);
        }),
        finalize(() => this.pending.update(ids => {
          const next = new Set(ids);
          next.delete(productId);
          return next;
        })),
      );
    });
  }

  private handleSession(token: string | null): void {
    if (token === this.activeToken) return;
    this.activeToken = token;
    ++this.syncVersion;
    this.syncSubscription?.unsubscribe();
    this.loading.set(false);
    this.error.set(null);
    this.count.set(token ? null : 0);
    if (token) this.refreshQuantity();
  }
}
