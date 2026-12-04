import { provideHttpClient, withInterceptors, HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SessionExpired } from '@app/features/access/pages/session-expired/session-expired';
import { AuthService } from '../services/auth.service';
import { erroInterceptor } from './erro.interceptor';

describe('sessão expirada', () => {
  it('descarta a sessão em um 401 e oferece novo login', async () => {
    const perfil = signal<string | null>('tecnico');
    const descartarSessao = vi.fn(() => perfil.set(null));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'sessao-expirada', component: SessionExpired }]),
        provideHttpClient(withInterceptors([erroInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { perfil, descartarSessao } },
      ],
    });
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const http = TestBed.inject(HttpTestingController);
    const error = vi.fn();
    TestBed.inject(HttpClient).get('/api/chamados').subscribe({ error });
    http.expectOne('/api/chamados').flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(error).toHaveBeenCalledOnce();
    expect(descartarSessao).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/sessao-expirada');
    const fixture = TestBed.createComponent(SessionExpired);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('h1')?.textContent).toContain('Sessão expirada');
    expect(element.querySelector('a[href^="/login"]')?.getAttribute('href')).toBe('/login?estado=expirou');
    http.verify();
  });
});
