import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, tap } from 'rxjs';
import { LoginUserDto, RegisteredUserDto, RegisterUserDto } from './auth.models';
import { AuthSession } from './auth-session';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);
  private readonly session = inject(AuthSession);
  private readonly url = `${environment.apiBaseUrl.replace(/\/$/, '')}/api/Auth`;

  login(dto: LoginUserDto): Observable<void> {
    // Tekst pozwala obsłużyć zarówno Ok(result), jak i ewentualne Ok(result.Value).
    return this.http.post(`${this.url}/login`, dto, { responseType: 'text' }).pipe(
      map(body => this.extractToken(body)),
      tap(token => this.session.start(token, dto.email)),
      map(() => undefined),
    );
  }

  register(dto: RegisterUserDto): Observable<RegisteredUserDto> {
    // BaseApiController zwraca bezpośrednio result.Value.
    return this.http.post<RegisteredUserDto>(`${this.url}/register`, dto);
  }

  private extractToken(body: string): string {
    let value: unknown = body.trim();
    try { value = JSON.parse(body); } catch { /* API może zwracać tekst. */ }
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      const result = value as Record<string, unknown>;
      if (result['isSuccess'] === false || result['IsSuccess'] === false) {
        throw new Error('Logowanie nie powiodło się.');
      }
      const token = result['value'] ?? result['Value'];
      if (typeof token === 'string' && token.trim()) return token.trim();
    }
    throw new Error('Nieobsługiwana odpowiedź logowania: oczekiwano JWT w polu value lub Value.');
  }
}
