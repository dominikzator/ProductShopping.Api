import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AddCartItemCommand, CartItem } from '../models/cart-item';

@Injectable({ providedIn: 'root' })
export class CartApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl.replace(/\/$/, '')}/api/Cart`;

  addItem(command: AddCartItemCommand): Observable<CartItem> {
    return this.http.post<CartItem>(this.url, command);
  }
}
