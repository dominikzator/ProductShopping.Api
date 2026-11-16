import { inject, Injectable, signal } from '@angular/core';
import { defer, finalize, Observable, Subject, tap } from 'rxjs';
import { AuthSession } from '../../../core/auth/auth-session';
import { AddCartItemCommand, CartItem, CartItemSavedEvent } from '../models/cart-item';
import { CartApi } from './cart-api';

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
  readonly itemSaved$ = this.savedSubject.asObservable();

  isAdding(productId: number): boolean {
    return this.pending().has(productId);
  }

  addItem(command: AddCartItemCommand): Observable<CartItem> {
    return defer(() => {
      const token = this.session.getToken();
      if (!token) throw new CartActionError('login-required');
      if (!Number.isSafeInteger(command.quantity) || command.quantity < 1) {
        throw new CartActionError('invalid-quantity');
      }
      if (this.isAdding(command.productId)) throw new CartActionError('busy');

      this.pending.update(ids => new Set([...ids, command.productId]));
      return this.api.addItem(command).pipe(
        tap(item => {
          if (this.session.getToken() !== token) throw new CartActionError('session-changed');
          // Zdarzenie sukcesu, nie licznik zawartości całego koszyka.
          this.savedSubject.next({ item, selectedQuantity: command.quantity });
        }),
        finalize(() => this.pending.update(ids => {
          const next = new Set(ids);
          next.delete(command.productId);
          return next;
        })),
      );
    });
  }
}
