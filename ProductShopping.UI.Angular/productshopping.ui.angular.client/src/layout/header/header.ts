import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink],
  template: `
    <header class="store-header">
      <nav class="header-content" aria-label="Nawigacja główna">
        <a
          class="brand"
          routerLink="/products"
          aria-label="ProductShopping — strona główna"
        >
          <span class="brand-label">STORE</span>

          <span class="brand-name">
            Product<span class="brand-accent">Shopping</span>
          </span>
        </a>

        <div class="header-actions">
          <button class="navigation-button cart-button" type="button">
            <svg
              class="cart-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M3 3h2l2.4 11.2a2 2 0 0 0 2 1.6h8.4a2 2 0 0 0 2-1.6L21 7H6" />
              <circle cx="10" cy="20" r="1" />
              <circle cx="18" cy="20" r="1" />
            </svg>

            <span>Cart</span>
          </button>

          <button class="navigation-button" type="button">
            Orders
          </button>

          <span class="navigation-divider" aria-hidden="true"></span>

          <button class="auth-button login-button" type="button">
            Login
          </button>

          <button class="auth-button register-button" type="button">
            Register
          </button>
        </div>
      </nav>
    </header>
  `,
  styles: `
  :host {
    display: block;
  }

  .store-header {
    border-bottom: 1px solid var(--shop-border);
    background: #14161b;
  }

  .header-content {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    min-height: 76px;
    max-width: 1320px;
    margin: 0 auto;
    padding: 14px 32px;
  }

  .brand {
    display: inline-flex;
    flex-direction: column;
    flex-shrink: 0;
    text-decoration: none;
  }

  .brand-label {
    margin-bottom: 5px;
    color: var(--shop-muted);
    font-family: monospace;
    font-size: 9px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: 0.3em;
  }

  .brand-name {
    color: var(--shop-text);
    font-size: 20px;
    font-weight: 750;
    line-height: 1.2;
    letter-spacing: -0.05em;
  }

  .brand-accent {
    color: var(--shop-accent);
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  button {
    font: inherit;
    cursor: pointer;
  }

  .navigation-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 38px;
    padding: 9px 14px;
    border: 1px solid transparent;
    border-radius: 4px;
    background: transparent;
    color: var(--shop-muted);
    font-size: 13px;
    transition:
      background-color 150ms ease,
      color 150ms ease;
  }

  .navigation-button:hover {
    background: var(--shop-surface-raised);
    color: var(--shop-text);
  }

  .cart-icon {
    width: 17px;
    height: 17px;
    flex-shrink: 0;
  }

  .navigation-divider {
    width: 1px;
    height: 26px;
    margin: 0 10px;
    background: var(--shop-border);
  }

  .auth-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 38px;
    padding: 9px 17px;
    border: 1px solid transparent;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.03em;
    transition:
      background-color 150ms ease,
      border-color 150ms ease;
  }

  .login-button {
    border-color: var(--shop-border);
    background: transparent;
    color: var(--shop-text);
  }

  .login-button:hover {
    border-color: var(--shop-border-hover);
    background: var(--shop-surface-raised);
  }

  .register-button {
    border-color: var(--shop-accent);
    background: var(--shop-accent);
    color: #171214;
  }

  .register-button:hover {
    border-color: var(--shop-accent-hover);
    background: var(--shop-accent-hover);
  }

  @media (max-width: 1000px) {
    .header-content {
      padding-inline: 24px;
    }
  }

  @media (max-width: 600px) {
    .header-content {
      flex-wrap: wrap;
      gap: 18px;
      padding: 18px 16px;
    }

    .header-actions {
      flex-wrap: wrap;
      gap: 6px;
    }

    .navigation-button {
      padding-inline: 9px;
    }

    .navigation-divider {
      margin-inline: 4px;
    }

    .auth-button {
      padding-inline: 12px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .navigation-button,
    .auth-button {
      transition: none;
    }
  }
`,
})
export class Header { }
