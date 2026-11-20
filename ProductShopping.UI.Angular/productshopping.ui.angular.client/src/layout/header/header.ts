import { Component, DestroyRef, ElementRef, inject, signal, ViewChild } from '@angular/core';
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
          <div class="cart-group">
            <a class="navigation-button cart-indicator" routerLink="/cart" routerLinkActive="active" ariaCurrentWhenActive="page"
              [class.cart-highlight]="highlight()" [attr.aria-busy]="cart.countLoading()"
              [attr.aria-label]="'Przejdź do koszyka, liczba sztuk: ' + (cart.totalQuantity() ?? 'nieznana')">
              <svg class="cart-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 3h2l2.4 11.2a2 2 0 0 0 2 1.6h8.4a2 2 0 0 0 2-1.6L21 7H6" />
                <circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" />
              </svg>
              <span>Koszyk</span>
              <span #quantityBadge class="cart-badge" aria-hidden="true">
                @if (cart.countLoading()) { … } @else { {{ cart.totalQuantity() ?? '?' }} }
              </span>
            </a>
            @if (cart.countError()) {
              <button class="counter-retry" type="button" (click)="cart.refreshQuantity()" [title]="cart.countError() ?? ''" aria-label="Ponów odczyt liczby sztuk w koszyku">Ponów</button>
            }
          </div>
          <button class="navigation-button" type="button" disabled title="Zamówienia nie są jeszcze podłączone">Orders</button>
          <span class="navigation-divider" aria-hidden="true"></span>
          @if (session.isLoggedIn()) {
            <span class="user-email" [title]="session.email()">{{ session.email() }}</span>
            <button class="auth-button login-button" type="button" (click)="logout()">Wyloguj</button>
          } @else {
            <a class="auth-button login-button" routerLink="/login">Zaloguj</a>
            <a class="auth-button register-button" routerLink="/register">Zarejestruj</a>
          }
        </div>
      </nav>
      <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ announcement() }}</div>
      @if (session.message()) {
        <div class="session-notice" role="status"><span>{{ session.message() }}</span><a routerLink="/login">Przejdź do logowania</a></div>
      }
    </header>
  `,
  styles: `
    :host { display: block; position: sticky; top: 0; z-index: 1000; }
    *, *::before, *::after { box-sizing: border-box; }
    .store-header { border-bottom: 1px solid var(--shop-border, #30343e); background: #14161b; box-shadow: 0 5px 20px rgb(0 0 0 / 18%); }
    .header-content { display: flex; align-items: center; justify-content: space-between; gap: 24px; min-height: 76px; max-width: 1320px; margin: 0 auto; padding: 14px 32px; }
    .brand { display: inline-flex; flex-direction: column; flex-shrink: 0; text-decoration: none; }
    .brand-label { margin-bottom: 5px; color: var(--shop-muted, #a4abba); font: 600 9px monospace; line-height: 1; letter-spacing: .3em; }
    .brand-name { color: var(--shop-text, #f0f1f5); font-size: 20px; font-weight: 750; line-height: 1.2; letter-spacing: -.05em; }
    .brand-accent { color: var(--shop-accent, #ff6258); }
    .header-actions { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 8px; min-width: 0; }
    button { font: inherit; cursor: pointer; }
    .navigation-button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 38px; padding: 9px 14px; border: 1px solid transparent; border-radius: 4px; background: transparent; color: var(--shop-muted, #a4abba); font-size: 13px; text-decoration: none; }
    .navigation-button:disabled { opacity: .5; cursor: not-allowed; }
    .cart-group { display: flex; align-items: center; gap: 4px; }
    .cart-indicator { cursor: pointer; transition: background-color 180ms ease, color 180ms ease; }
    .cart-indicator:hover, .cart-indicator.active { color: var(--shop-text, #f0f1f5); background: var(--shop-surface-raised, #242833); }
    .cart-icon { width: 18px; height: 18px; flex-shrink: 0; }
    .cart-badge { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; min-width: 25px; height: 25px; padding: 0 7px; border-radius: 999px; background: var(--shop-accent, #ff6258); color: #171214; font-size: 12px; font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; transform-origin: center; }
    .cart-indicator.cart-highlight { background: #292319; color: #f4d49a; }
    .counter-retry { border: 0; padding: 6px; background: transparent; color: #ff9b93; font-size: 11px; text-decoration: underline; }
    .navigation-divider { width: 1px; height: 26px; margin: 0 10px; background: var(--shop-border, #30343e); }
    .auth-button { display: inline-flex; align-items: center; justify-content: center; min-height: 38px; padding: 9px 17px; border: 1px solid transparent; border-radius: 4px; font: inherit; font-size: 12px; font-weight: 700; letter-spacing: .03em; text-decoration: none; }
    .login-button { border-color: var(--shop-border, #30343e); background: transparent; color: var(--shop-text, #f0f1f5); }
    .login-button:hover { border-color: var(--shop-border-hover, #505766); background: var(--shop-surface-raised, #242833); }
    .register-button { border-color: var(--shop-accent, #ff6258); background: var(--shop-accent, #ff6258); color: #171214; }
    .register-button:hover { border-color: var(--shop-accent-hover, #ff8179); background: var(--shop-accent-hover, #ff8179); }
    .user-email { max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--shop-text, #f0f1f5); font-size: 12px; }
    .session-notice { display: flex; justify-content: center; flex-wrap: wrap; gap: 10px; padding: 12px 16px; border-top: 1px solid #57472d; background: #292319; color: #f4d49a; font-size: 13px; }
    .session-notice a { color: #ff9b93; }
    .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    a:focus-visible, button:focus-visible { outline: 2px solid var(--shop-accent, #ff6258); outline-offset: 3px; }
    @media (max-width: 1000px) { .header-content { padding-inline: 24px; } }
    @media (max-width: 600px) { .header-content { flex-wrap: wrap; gap: 14px; padding: 14px 16px; } .header-actions { justify-content: flex-start; gap: 6px; } .navigation-button { padding-inline: 8px; } .navigation-divider { margin-inline: 4px; } .auth-button { padding-inline: 12px; } .user-email { max-width: 160px; } }
    @media (prefers-reduced-motion: reduce) { .cart-indicator { transition: none; } }
  `,
})
export class Header {
  readonly session = inject(AuthSession);
  readonly cart = inject(CartStore);
  readonly highlight = signal(false);
  readonly announcement = signal('');
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private feedbackTimer?: ReturnType<typeof setTimeout>;
  private badgeAnimation?: Animation;
  @ViewChild('quantityBadge') private quantityBadge?: ElementRef<HTMLElement>;

  constructor() {
    this.cart.itemSaved$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ item }) => {
      this.announcement.set(`Zapisano w koszyku: ${item.name}. Aktualizacja liczby sztuk.`);
    });
    this.cart.quantityUpdated$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(quantity => {
      this.announcement.set(`Koszyk zawiera ${quantity} sztuk.`);
      this.highlight.set(true);
      if (this.feedbackTimer !== undefined) clearTimeout(this.feedbackTimer);
      this.feedbackTimer = setTimeout(() => this.highlight.set(false), 1200);
      this.animateBadge();
    });
    this.destroyRef.onDestroy(() => this.clearFeedback());
  }
  logout(): void {
    this.clearFeedback();
    this.session.logout();
    void this.router.navigateByUrl('/products');
  }
  private animateBadge(): void {
    this.badgeAnimation?.cancel();
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const element = this.quantityBadge?.nativeElement;
    if (!element || typeof element.animate !== 'function') return;
    this.badgeAnimation = element.animate([
      { transform: 'scale(1)' },
      { transform: 'scale(1.5)', offset: 0.35 },
      { transform: 'scale(0.93)', offset: 0.7 },
      { transform: 'scale(1)' },
    ], { duration: 480, easing: 'ease-out' });
  }
  private clearFeedback(): void {
    if (this.feedbackTimer !== undefined) clearTimeout(this.feedbackTimer);
    this.badgeAnimation?.cancel();
    this.highlight.set(false);
    this.announcement.set('');
  }
}
