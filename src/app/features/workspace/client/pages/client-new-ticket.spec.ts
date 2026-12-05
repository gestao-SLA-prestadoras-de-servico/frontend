import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ClientNewTicket } from './client-new-ticket';

describe('ClientNewTicket', () => {
  it('mostra a validação de formulário antes de enviar a solicitação', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ClientNewTicket);
    const element: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    http
      .expectOne((request) => request.url.endsWith('/me/contratos'))
      .flush({
        content: [
          {
            id: 'c1',
            codigo: 'CT-1',
            politicaId: 'p1',
            inicioVigencia: '2000-01-01',
            fimVigencia: '2099-12-31',
          },
        ],
        page: { number: 0, size: 100, totalPages: 1, totalElements: 1 },
      });
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('#new-title')?.getAttribute('aria-invalid')).toBe('true');
    expect(element.querySelector('#new-title-error')?.textContent).toContain('Informe um título');
    http.expectNone((request) => request.method === 'POST');
    http.verify();
  });
});
