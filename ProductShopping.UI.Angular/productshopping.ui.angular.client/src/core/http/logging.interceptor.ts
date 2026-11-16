import { HttpInterceptorFn } from '@angular/common/http';
import { isDevMode } from '@angular/core';
import { finalize, tap } from 'rxjs';

export const loggingInterceptor: HttpInterceptorFn = (request, next) => {
  if (!isDevMode()) {
    return next(request);
  }

  const startedAt = performance.now();

  console.debug(`[HTTP] ${request.method} ${request.urlWithParams}`);

  return next(request).pipe(
    tap({
      error: (error: unknown) => {
        console.error(
          `[HTTP ERROR] ${request.method} ${request.urlWithParams}`,
          error,
        );
      },
    }),
    finalize(() => {
      const elapsedMs = Math.round(performance.now() - startedAt);

      console.debug(
        `[HTTP END] ${request.method} ${request.urlWithParams}: ${elapsedMs} ms`,
      );
    }),
  );
};
