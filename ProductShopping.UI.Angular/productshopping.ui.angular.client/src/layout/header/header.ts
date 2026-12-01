import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthSession } from '../../core/auth/auth-session';
import { CartStore } from '../../features/cart/data-access/cart-store';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header class="store-header">
      <nav class="header-content" aria-label="Nawigacja główna">
        <a class="brand" routerLink="/products" aria-label="ProductShopping — strona główna">
          <span class="brand-label">STORE</span>
          <span class="brand-name">Product<span class="brand-accent">Shopping</span></span>
        </a>
        <div class="header-actions">
          <a class="navigation-button" routerLink="/products" routerLinkActive="is-active" ariaCurrentWhenActive="page">Produkty</a>
          <a class="navigation-button cart-button" routerLink="/cart" routerLinkActive="is-active" ariaCurrentWhenActive="page" [attr.aria-label]="cartLabel()" [title]="cartLabel()">
            <svg class="cart-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M3 3h2l2.4 11.2a2 2 0 0 0 2 1.6h8.4a2 2 0 0 0 2-1.6L21 7H6" />
              <circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" />
            </svg>
            <span>Koszyk</span>
            @if (session.isLoggedIn()) {
              <span class="cart-badge" aria-hidden="true"
                [class.is-loading]="cart.countLoading()"
                [class.is-error]="!cart.countLoading() && cart.totalQuantity() === null"
                [class.badge-pulse-a]="pulseKey() > 0 && pulseKey() % 2 === 1"
                [class.badge-pulse-b]="pulseKey() > 0 && pulseKey() % 2 === 0">
                @if (cart.countLoading()) { … }
                @else if (cart.totalQuantity() === null) { ? }
                @else { {{ cart.totalQuantity() }} }
              </span>
            }
          </a>
          <a class="navigation-button" routerLink="/orders" routerLinkActive="is-active" ariaCurrentWhenActive="page">Zamówienia</a>
          <span class="navigation-divider" aria-hidden="true"></span>
          @if (session.isLoggedIn()) {
            <span class="user-email" [title]="session.email() || ''">{{ session.email() }}</span>
            <button class="auth-button login-button" type="button" (click)="logout()">Wyloguj</button>
          } @else {
            <a class="auth-button login-button" routerLink="/login">Zaloguj</a>
            <a class="auth-button register-button" routerLink="/register">Zarejestruj</a>
          }
        </div>
      </nav>
      @if (session.message(); as message) {
        <div class="session-notice" role="status"><span>{{ message }}</span><a routerLink="/login">Przejdź do logowania</a></div>
      }
      @if (session.isLoggedIn() && cart.countError()) {
        <div class="cart-notice count-notice" role="status"><span>{{ cart.countError() }}</span><button class="retry-count" type="button" (click)="refreshCartCount()" [disabled]="cart.countLoading()">Odśwież licznik</button></div>
      }
      @if (cartNotice(); as notice) {
        <div class="cart-notice" role="status"><span>{{ notice }}</span><a routerLink="/cart">Przejdź do koszyka</a><button class="dismiss-notice" type="button" (click)="dismissCartNotice()" aria-label="Zamknij komunikat">×</button></div>
      }
    </header>
  `,
  styles: `
:host { display: block; position: sticky; top: 0; z-index: 1000; }
    *, *::before, *::after { box-sizing: border-box; }
    .store-header { border-bottom: 1px solid var(--shop-border, #30343e); background: #14161b; }
    .header-content { display: flex; align-items: center; justify-content: space-between; gap: 24px; min-height: 76px; max-width: 1320px; margin: 0 auto; padding: 14px 32px; }
    .brand { display: inline-flex; flex-direction: column; flex-shrink: 0; text-decoration: none; }
    .brand-label { margin-bottom: 5px; color: var(--shop-muted, #a4abba); font-family: monospace; font-size: 9px; font-weight: 600; line-height: 1; letter-spacing: .3em; }
    .brand-name { color: var(--shop-text, #f0f1f5); font-size: 20px; font-weight: 750; line-height: 1.2; letter-spacing: -.05em; }
    .brand-accent { color: var(--shop-accent, #ff6258); }
    .header-actions { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; min-width: 0; }
    button { font: inherit; cursor: pointer; }
    .navigation-button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 38px; padding: 9px 14px; border: 1px solid transparent; border-radius: 4px; background: transparent; color: var(--shop-muted, #a4abba); font-size: 13px; }
    .navigation-button:disabled { opacity: .5; cursor: not-allowed; }
    .cart-icon { width: 17px; height: 17px; flex-shrink: 0; }
    .navigation-divider { width: 1px; height: 26px; margin: 0 10px; background: var(--shop-border, #30343e); }
    .auth-button { display: inline-flex; align-items: center; justify-content: center; min-height: 38px; padding: 9px 17px; border: 1px solid transparent; border-radius: 4px; font: inherit; font-size: 12px; font-weight: 700; letter-spacing: .03em; text-decoration: none; }
    .login-button { border-color: var(--shop-border, #30343e); background: transparent; color: var(--shop-text, #f0f1f5); }
    .login-button:hover { border-color: var(--shop-border-hover, #505766); background: var(--shop-surface-raised, #242833); }
    .register-button { border-color: var(--shop-accent, #ff6258); background: var(--shop-accent, #ff6258); color: #171214; }
    .register-button:hover { border-color: var(--shop-accent-hover, #ff8179); background: var(--shop-accent-hover, #ff8179); }
    .user-email { max-width: 230px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--shop-text, #f0f1f5); font-size: 12px; }
    .session-notice { display: flex; justify-content: center; flex-wrap: wrap; gap: 10px; padding: 12px 16px; border-top: 1px solid #57472d; background: #292319; color: #f4d49a; font-size: 13px; }
    .session-notice a { color: #ff9b93; }
    a:focus-visible, button:focus-visible { outline: 2px solid var(--shop-accent, #ff6258); outline-offset: 3px; }
    @media (max-width: 1000px) { .header-content { padding-inline: 24px; } }
    @media (max-width: 600px) { .header-content { flex-wrap: wrap; gap: 18px; padding: 18px 16px; } .header-actions { justify-content: flex-start; gap: 6px; } .navigation-button { padding-inline: 9px; } .navigation-divider { margin-inline: 4px; } .auth-button { padding-inline: 12px; } .user-email { max-width: 180px; } }
    a.navigation-button { text-decoration: none; cursor: pointer; }
    .navigation-button:hover { background: var(--shop-surface-raised, #242833); color: var(--shop-text, #f0f1f5); }
    .navigation-button.is-active { background: #2b2023; color: #ff9b93; border-color: #573333; }
    .cart-badge { display: inline-flex; align-items: center; justify-content: center; min-width: 23px; height: 23px; padding: 0 6px; border-radius: 999px; background: var(--shop-accent, #ff6258); color: #171214; font-size: 11px; font-weight: 800; font-variant-numeric: tabular-nums; transform-origin: center; }
    .cart-badge.is-loading { background: #39404b; color: #e4e7ed; }
    .cart-badge.is-error { background: #665431; color: #f4d49a; }
    .cart-badge.badge-pulse-a { animation: cart-pulse-a 420ms ease-out; }
    .cart-badge.badge-pulse-b { animation: cart-pulse-b 420ms ease-out; }
    @keyframes cart-pulse-a { 0%,100% { transform: scale(1); } 45% { transform: scale(1.3); } }
    @keyframes cart-pulse-b { 0%,100% { transform: scale(1); } 45% { transform: scale(1.3); } }
    .cart-notice { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 10px; padding: 9px 16px; border-top: 1px solid #365d47; background: #19281f; color: #a7e0ba; font-size: 12px; line-height: 1.6; }
    .cart-notice a { color: inherit; text-underline-offset: 3px; }
    .dismiss-notice { display: inline-flex; align-items: center; justify-content: center; min-width: 30px; min-height: 30px; border: 0; border-radius: 4px; background: transparent; color: inherit; font-size: 20px; line-height: 1; }
    .dismiss-notice:hover { background: #ffffff10; }
    .count-notice { background: #292319; color: #f4d49a; border-top-color: #57472d; }
    .retry-count { min-height: 30px; border: 1px solid #79613b; border-radius: 4px; background: transparent; color: inherit; padding: 4px 9px; font-size: 12px; }
    .retry-count:disabled { opacity: .5; cursor: not-allowed; }
    @media (max-width: 600px) { .header-actions { width: 100%; } .navigation-button { min-height: 42px; } .cart-badge { min-width: 21px; height: 21px; } }
    @media (prefers-reduced-motion: reduce) { .cart-badge.badge-pulse-a, .cart-badge.badge-pulse-b { animation: none; } }

  `,
})
export class Header {
  readonly session = inject(AuthSession);
  readonly cart = inject(CartStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private noticeTimer?: ReturnType<typeof setTimeout>;
  readonly pulseKey = signal(0);
  readonly cartNotice = signal<string | null>(null);
  readonly cartLabel = computed(() => {
    if (!this.session.isLoggedIn()) return 'Przejdź do koszyka';
    if (this.cart.countLoading()) return 'Koszyk — odczytywanie liczby sztuk';
    const count = this.cart.totalQuantity();
    return count === null ? 'Koszyk — liczba sztuk jest chwilowo niedostępna' : `Koszyk — liczba sztuk: ${count}`;
  });

  constructor() {
    this.cart.quantityUpdated$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.session.isLoggedIn()) this.pulseKey.update(value => value + 1);
    });
    this.cart.itemSaved$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ item, selectedQuantity }) => {
      this.showCartNotice(`Dodano do koszyka: ${item.name} (${selectedQuantity} szt.).`);
    });
    this.cart.itemRemoved$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ productName, removedQuantity, removedAll }) => {
      this.showCartNotice(
        removedAll
          ? `Usunięto z koszyka: ${productName}.`
          : `Zmniejszono ilość: ${productName} (−${removedQuantity} szt.).`,
      );
    });
    effect(() => {
      this.session.getToken();
      untracked(() => { this.dismissCartNotice(); this.pulseKey.set(0); });
    });
    this.destroyRef.onDestroy(() => { if (this.noticeTimer !== undefined) clearTimeout(this.noticeTimer); });
  }
  refreshCartCount(): void { this.cart.refreshQuantity(); }
  private showCartNotice(text: string): void {
    if (!this.session.isLoggedIn()) return;
    this.dismissCartNotice();
    this.cartNotice.set(text);
    this.noticeTimer = setTimeout(() => this.cartNotice.set(null), 3500);
  }
  dismissCartNotice(): void {
    if (this.noticeTimer !== undefined) { clearTimeout(this.noticeTimer); this.noticeTimer = undefined; }
    this.cartNotice.set(null);
  }
  logout(): void {
    this.dismissCartNotice();
    this.session.logout();
    void this.router.navigateByUrl('/products');
  }
}
