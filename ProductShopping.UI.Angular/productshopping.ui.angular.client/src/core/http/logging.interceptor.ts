import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { isDevMode } from '@angular/core';
import { finalize, tap } from 'rxjs';

export const loggingInterceptor: HttpInterceptorFn = (request, next) => {
  if (!isDevMode()) return next(request);
  const started = performance.now();
  const path = request.url.split(/[?#]/)[0];
  console.debug(`[HTTP] ${request.method} ${path}`);
  return next(request).pipe(
    tap({
      error: (error: unknown) => {
        const status = error instanceof HttpErrorResponse ? error.status : 'unknown';
        console.warn(`[HTTP] ${request.method} ${path}; status=${status}`);
      }
    }),
    finalize(() => console.debug(`[HTTP] ${request.method} ${path}; ${Math.round(performance.now() - started)} ms`)),
  );
};
