import { isPlatformBrowser } from '@angular/common';
import { computed, DestroyRef, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { SessionData } from './auth.models';

@Injectable({ providedIn: 'root' })
export class AuthSession {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly state = signal<SessionData | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  readonly isLoggedIn = computed(() => this.state() !== null);
  readonly email = computed(() => this.state()?.email ?? '');
  readonly expiresAt = computed(() => this.state()?.expiresAt ?? null);
  readonly message = signal<string | null>(null);

  constructor() {
    const recheck = () => { this.getToken(); };
    if (this.browser) {
      window.addEventListener('focus', recheck);
      document.addEventListener('visibilitychange', recheck);
    }
    inject(DestroyRef).onDestroy(() => {
      this.clearTimer();
      if (this.browser) {
        window.removeEventListener('focus', recheck);
        document.removeEventListener('visibilitychange', recheck);
      }
    });
  }

  start(token: string, email: string): void {
    const payload = this.decodePayload(token);
    const expiration = payload['exp'];
    if (typeof expiration !== 'number' || !Number.isFinite(expiration)) {
      throw new Error('Token z API nie zawiera poprawnego pola exp.');
    }
    const expiresAt = expiration * 1000;
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      throw new Error('API zwróciło token, który już wygasł.');
    }
    this.clearTimer();
    this.state.set({ token, email, expiresAt });
    this.message.set(null);
    this.scheduleExpiration();
  }

  getToken(): string | null {
    const session = this.state();
    if (!session) return null;
    if (Date.now() >= session.expiresAt) {
      this.logout('Sesja wygasła. Zaloguj się ponownie.');
      return null;
    }
    return session.token;
  }

  logout(message: string | null = null): void {
    this.clearTimer();
    this.state.set(null);
    this.message.set(message);
  }

  private scheduleExpiration(): void {
    if (!this.browser) return;
    const session = this.state();
    if (!session) return;
    const remaining = session.expiresAt - Date.now();
    if (remaining <= 0) {
      this.logout('Sesja wygasła. Zaloguj się ponownie.');
      return;
    }
    this.timer = setTimeout(() => this.scheduleExpiration(), Math.min(remaining, 2_147_000_000));
  }

  private clearTimer(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }

  private decodePayload(token: string): Record<string, unknown> {
    try {
      const parts = token.split('.');
      if (parts.length !== 3 || parts.some(part => !part)) throw new Error();
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
      const bytes = Uint8Array.from(atob(padded), char => char.charCodeAt(0));
      const payload: unknown = JSON.parse(new TextDecoder().decode(bytes));
      if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) throw new Error();
      return payload as Record<string, unknown>;
    } catch {
      throw new Error('API zwróciło niepoprawny format JWT.');
    }
  }
}
