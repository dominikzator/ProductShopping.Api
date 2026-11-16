import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthSession } from '../auth/auth-session';
import { environment } from '../../environments/environment';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const session = inject(AuthSession);
  const base = new URL(environment.apiBaseUrl);
  const target = new URL(request.url, `${base.origin}/`);
  const apiPath = `${base.pathname.replace(/\/$/, '')}/api/`.toLowerCase();
  const path = target.pathname.toLowerCase();
  const isOurApi = target.origin === base.origin && path.startsWith(apiPath);
  const isAuthEndpoint = path === `${apiPath}auth/login` || path === `${apiPath}auth/register`;
  if (!isOurApi || isAuthEndpoint || request.headers.has('Authorization')) return next(request);

  const token = session.getToken();
  if (!token) return next(request);
  const authorized = request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  return next(authorized).pipe(
    catchError((error: unknown) => {
      // Stare żądanie nie może wylogować nowo rozpoczętej sesji.
      if (error instanceof HttpErrorResponse && error.status === 401 && session.getToken() === token) {
        session.logout('Sesja jest nieważna. Zaloguj się ponownie.');
      }
      return throwError(() => error);
    }),
  );
};
