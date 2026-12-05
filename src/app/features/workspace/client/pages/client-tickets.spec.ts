import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ClientTickets } from './client-tickets';

const calls = 'http://localhost:8080/api/chamados';
const ticket = {
  id: 't1',
  numero: 10,
  estado: 'ABERTO',
  prioridade: 'NORMAL',
  descricao: 'Não liga desde a abertura da empresa',
  local: 'Sala 12',
  contratoId: 'c1',
  abertoEm: '2026-11-18T12:00:00Z',
  version: 0,
};

describe('ClientTickets', () => {
  it('recupera a lista após erro e filtra por estado', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const listing = () => http.expectOne((request) => request.url === calls);
    const totals = () => http.expectOne(calls + '/contagem');
    const fixture = TestBed.createComponent(ClientTickets);
    const element: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    const initialTotals = totals();
    listing().flush({}, { status: 503, statusText: 'Service Unavailable' });
    expect(initialTotals.cancelled).toBe(true);
    await fixture.whenStable();
    expect(element.textContent).toContain('Não foi possível carregar os chamados');

    const retry = [...element.querySelectorAll('button')].find((button) =>
      button.textContent.includes('Tentar novamente'),
    )!;
    retry.click();
    fixture.detectChanges();
    listing().flush({
      content: [
        { ...ticket, titulo: 'Falha na impressora' },
        { ...ticket, id: 't2', numero: 11, estado: 'RESOLVIDO', titulo: 'Falha no monitor' },
      ],
      page: { number: 0, size: 100, totalPages: 1, totalElements: 2 },
    });
    totals().flush({ ABERTO: 1, ATRIBUIDO: 0, EM_ATENDIMENTO: 0, RESOLVIDO: 1, ENCERRADO: 0, CANCELADO: 0 });
    await fixture.whenStable();
    expect(element.querySelector('table')?.textContent).toContain('Falha na impressora');
    const status = [...element.querySelectorAll('select')].find((select) =>
      [...select.options].some((option) => option.value === 'RESOLVIDO'),
    )!;
    status.value = 'RESOLVIDO';
    status.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(element.querySelector('table')?.textContent).toContain('Falha no monitor');
    expect(element.querySelector('table')?.textContent).not.toContain('Falha na impressora');
    http.verify();
  });
});
