import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, map, Observable, reduce } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { RemoveCartItemCommand, CartPage } from '../../../../features/cart/models/cart-item';
import { AddCartItemCommand, CartItem } from '../models/cart-item';

@Injectable({ providedIn: 'root' })
export class CartApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl.replace(/\/$/, '')}/api/Cart`;

  addItem(command: AddCartItemCommand): Observable<CartItem> {
    return this.http.post<CartItem>(this.url, command);
  }

  removeItem(command: RemoveCartItemCommand): Observable<void> {
    // BaseApiController dla Result.Success zwraca 204 No Content.
    return this.http.delete<void>(this.url, { body: command });
  }

  getItems(pageNumber = 1): Observable<CartPage> {
    return this.http.get<CartPage>(this.url, { params: { pageNumber, pageSize: 10 } }).pipe(
      map(page => {
        if (!Array.isArray(page.data) || !page.metadata || page.metadata.currentPage !== pageNumber ||
          !Number.isSafeInteger(page.metadata.totalPages) || page.metadata.totalPages < 0) {
          throw new Error('Niepoprawny format lub paginacja GET /api/Cart.');
        }
        return page;
      }),
    );
  }

  getAllItems(): Observable<readonly CartItem[]> {
    return this.getItems(1).pipe(
      expand(page => page.metadata.currentPage < page.metadata.totalPages
        ? this.getItems(page.metadata.currentPage + 1)
        : EMPTY),
      reduce((items: CartItem[], page) => [...items, ...page.data], [] as CartItem[]),
    );
  }

  getTotalQuantity(): Observable<number> {
    return this.getAllItems().pipe(
      map(items => items.reduce((sum, item) => {
        if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) {
          throw new Error('Niepoprawna ilość w odpowiedzi koszyka.');
        }
        return sum + item.quantity;
      }, 0)),
    );
  }
}
