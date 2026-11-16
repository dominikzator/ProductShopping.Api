import { HttpErrorResponse } from '@angular/common/http';

export function authErrorMessage(error: unknown, operation: 'login' | 'register'): string {
  if (!(error instanceof HttpErrorResponse)) {
    return error instanceof Error ? error.message : 'Wystąpił nieoczekiwany błąd.';
  }
  if (error.status === 0) return 'Nie można połączyć się z API. Sprawdź połączenie i spróbuj ponownie.';
  if (operation === 'login' && [400, 401, 403].includes(error.status)) {
    return 'Nie udało się zalogować. Sprawdź adres e-mail i hasło.';
  }
  if (error.status === 409) return 'Nie udało się utworzyć konta. Podany adres e-mail może być już zajęty.';
  if (error.status === 429) return 'Zbyt wiele prób. Odczekaj i spróbuj ponownie.';
  if (error.status >= 500) return 'Wystąpił błąd serwera. Spróbuj ponownie później.';

  let body: unknown = error.error;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (body && typeof body === 'object') {
    const problem = body as Record<string, unknown>;
    const errors = problem['errors'];
    if (errors && typeof errors === 'object') {
      const messages = Object.values(errors).flat().filter((value): value is string => typeof value === 'string');
      if (messages.length) return messages.slice(0, 6).join(' ');
    }
    if (typeof problem['detail'] === 'string') return problem['detail'].slice(0, 1000);
  }
  return operation === 'login' ? 'Nie udało się zalogować.' : 'Nie udało się zarejestrować konta.';
}
