import { ApplicationConfig } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { loggingInterceptor } from '../core/http/logging.interceptor';
import { authInterceptor } from '../core/http/auth.interceptor';
import { routes } from './app-routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor, loggingInterceptor])),
  ],
};
