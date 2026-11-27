import { isPlatformBrowser } from '@angular/common';
import { computed, DestroyRef, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { SessionData } from './auth.models';

@Injectable({ providedIn: 'root' })
export class AuthSession {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly storageKey = 'product-shopping:auth-session:v1';
  private readonly state = signal<SessionData | null>(null);
  private timer?: ReturnType<typeof setTimeout>;

  readonly isLoggedIn = computed(() => this.state() !== null);
  readonly email = computed(() => this.state()?.email ?? '');
  readonly expiresAt = computed(() => this.state()?.expiresAt ?? null);
  readonly message = signal<string | null>(null);

  constructor() {
    const destroyRef = inject(DestroyRef);
    if (this.browser) this.restoreSession();

    const recheck = () => { this.getToken(); };
    if (this.browser) {
      window.addEventListener('focus', recheck);
      document.addEventListener('visibilitychange', recheck);
    }
    destroyRef.onDestroy(() => {
      this.clearTimer();
      if (this.browser) {
        window.removeEventListener('focus', recheck);
        document.removeEventListener('visibilitychange', recheck);
      }
    });
  }

  start(token: string, email: string): void {
    const session = this.createSession(token.trim(), email.trim());
    this.clearTimer();
    this.state.set(session);
    this.message.set(null);
    if (this.browser) {
      try {
        window.sessionStorage.setItem(this.storageKey, JSON.stringify({
          version: 1,
          token: session.token,
          email: session.email,
        }));
      } catch {
        this.message.set('Przeglądarka blokuje zapis sesji. Po odświeżeniu może być konieczne ponowne logowanie.');
      }
    }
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
    this.removeStoredSession();
    this.message.set(message);
  }

  private restoreSession(): void {
    let raw: string | null;
    try { raw = window.sessionStorage.getItem(this.storageKey); }
    catch {
      this.message.set('Nie można odczytać zapisanej sesji. Zaloguj się ponownie.');
      return;
    }
    if (!raw) return;
    try {
      const value: unknown = JSON.parse(raw);
      if (!value || typeof value !== 'object' || !('version' in value) || value.version !== 1 ||
        !('token' in value) || typeof value.token !== 'string' ||
        !('email' in value) || typeof value.email !== 'string') {
        throw new Error('Niepoprawny zapis sesji.');
      }
      this.state.set(this.createSession(value.token.trim(), value.email.trim()));
      this.scheduleExpiration();
    } catch {
      this.state.set(null);
      this.removeStoredSession();
      this.message.set('Zapisana sesja wygasła lub jest niepoprawna. Zaloguj się ponownie.');
    }
  }

  private createSession(token: string, email: string): SessionData {
    const payload = this.decodePayload(token);
    const expiration = payload['exp'];
    if (typeof expiration !== 'number' || !Number.isFinite(expiration)) {
      throw new Error('Token z API nie zawiera poprawnego pola exp.');
    }
    const expiresAt = expiration * 1000;
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      throw new Error('Token wygasł. Zaloguj się ponownie.');
    }
    return { token, email, expiresAt };
  }

  private removeStoredSession(): void {
    if (!this.browser) return;
    try { window.sessionStorage.removeItem(this.storageKey); }
    catch { /* Stan w pamięci został już wyczyszczony. */ }
  }

  private scheduleExpiration(): void {
    this.clearTimer();
    if (!this.browser) return;
    const session = this.state();
    if (!session) return;
    const remaining = session.expiresAt - Date.now();
    if (remaining <= 0) {
      this.logout('Sesja wygasła. Zaloguj się ponownie.');
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.scheduleExpiration();
    }, Math.min(remaining, 2_147_000_000));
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
