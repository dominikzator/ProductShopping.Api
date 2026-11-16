import { Component, DestroyRef, ElementRef, inject, signal, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { AuthSession } from '../../core/auth/auth-session';
import { CartStore } from '../../features/cart/data-access/cart-store';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink],
  template: `
    <header class="store-header">
      <nav class="header-content" aria-label="Nawigacja główna">
        <a class="brand" routerLink="/products" aria-label="ProductShopping — strona główna">
          <span class="brand-label">STORE</span>
          <span class="brand-name">Product<span class="brand-accent">Shopping</span></span>
        </a>
        <div class="header-actions">
          <div class="navigation-button cart-indicator" [class.cart-highlight]="cartFeedback()" role="group" aria-label="Koszyk" title="Dodawanie działa; widok koszyka zostanie dodany osobno">
            <span #cartVisual class="cart-visual">
            <svg class="cart-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M3 3h2l2.4 11.2a2 2 0 0 0 2 1.6h8.4a2 2 0 0 0 2-1.6L21 7H6" />
              <circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" />
            </svg>
            </span>
            <span>Koszyk</span>
            @if (cartFeedback()) {
              <span class="cart-added" aria-hidden="true">OK</span>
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
      <div class="cart-live-message" role="status" aria-live="polite" aria-atomic="true">{{ cartFeedback() ?? '' }}</div>
      @if (session.message()) {
        <div class="session-notice" role="status">
          <span>{{ session.message() }}</span>
          <a routerLink="/login">Przejdź do logowania</a>
        </div>
      }
    </header>
  `,
  styles: `
    :host { display: block; }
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
    .cart-indicator { position: relative; cursor: default; transition: color 180ms ease, background-color 180ms ease, border-color 180ms ease; }
    .cart-visual { display: inline-flex; align-items: center; justify-content: center; }
    .cart-indicator.cart-highlight { border-color: #67532f; background: #292319; color: #f4d49a; }
    .cart-added { padding: 3px 5px; border: 1px solid #365d47; border-radius: 4px; background: #19281f; color: #a7e0ba; font-size: 9px; font-weight: 700; }
    .cart-live-message { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    @media (prefers-reduced-motion: reduce) { .cart-indicator { transition: none; } }
    @media (max-width: 1000px) { .header-content { padding-inline: 24px; } }
    @media (max-width: 600px) { .header-content { flex-wrap: wrap; gap: 18px; padding: 18px 16px; } .header-actions { justify-content: flex-start; gap: 6px; } .navigation-button { padding-inline: 9px; } .navigation-divider { margin-inline: 4px; } .auth-button { padding-inline: 12px; } .user-email { max-width: 180px; } }
  `,
})
export class Header {
  readonly session = inject(AuthSession);
  readonly cartFeedback = signal<string | null>(null);
  private readonly router = inject(Router);
  private readonly cart = inject(CartStore);
  private readonly destroyRef = inject(DestroyRef);
  private feedbackTimer?: ReturnType<typeof setTimeout>;
  private iconAnimation?: Animation;

  @ViewChild('cartVisual') private cartVisual?: ElementRef<HTMLElement>;

  constructor() {
    this.cart.itemSaved$.pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ item }) => {
      this.cartFeedback.set(`Zapisano w koszyku: ${item.name}.`);
      if (this.feedbackTimer !== undefined) clearTimeout(this.feedbackTimer);
      this.feedbackTimer = setTimeout(() => this.cartFeedback.set(null), 2400);
      this.animateCart();
    });
    this.destroyRef.onDestroy(() => this.clearFeedback());
  }

  logout(): void {
    this.clearFeedback();
    this.session.logout();
    void this.router.navigateByUrl('/products');
  }

  private animateCart(): void {
    this.iconAnimation?.cancel();
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const element = this.cartVisual?.nativeElement;
    if (!element || typeof element.animate !== 'function') return;
    this.iconAnimation = element.animate([
      { transform: 'translateY(0) scale(1) rotate(0deg)' },
      { transform: 'translateY(-5px) scale(1.25) rotate(-12deg)', offset: 0.3 },
      { transform: 'translateY(0) scale(1.12) rotate(10deg)', offset: 0.6 },
      { transform: 'translateY(0) scale(1) rotate(0deg)' },
    ], { duration: 550, easing: 'ease-out' });
  }

  private clearFeedback(): void {
    if (this.feedbackTimer !== undefined) clearTimeout(this.feedbackTimer);
    this.feedbackTimer = undefined;
    this.iconAnimation?.cancel();
    this.cartFeedback.set(null);
  }
}
