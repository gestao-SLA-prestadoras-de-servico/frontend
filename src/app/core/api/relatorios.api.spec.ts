import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { RelatoriosApi } from './relatorios.api';

const periodo = { inicio: '2026-12-01T00:00:00-03:00', fim: '2026-12-31T23:59:59-03:00' };

describe('RelatoriosApi', () => {
  let api: RelatoriosApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(RelatoriosApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('sends only the period when no filter is chosen', () => {
    api.sla(periodo).subscribe();
    const req = http.expectOne((r) => r.url === `${environment.apiUrl}/relatorios/sla`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys().sort()).toEqual(['fim', 'inicio']);
    expect(req.request.params.get('inicio')).toBe(periodo.inicio);
    expect(req.request.params.get('fim')).toBe(periodo.fim);
    req.flush({ geral: [], porCliente: [], porTecnico: [], mensagemSemResultados: null });
  });

  it('drops empty, blank and null parameters', () => {
    api.sla({ ...periodo, clienteId: '', tecnicoSub: null }).subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/relatorios/sla'));
    expect(req.request.params.keys().sort()).toEqual(['fim', 'inicio']);
    req.flush({});
  });

  it('includes client and technician when chosen', () => {
    api.sla({ ...periodo, clienteId: 'c-1', tecnicoSub: 't-1' }).subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/relatorios/sla'));
    expect(req.request.params.get('clienteId')).toBe('c-1');
    expect(req.request.params.get('tecnicoSub')).toBe('t-1');
    req.flush({});
  });

  it.each([
    ['csv', '.csv'],
    ['pdf', '.pdf'],
  ] as const)('requests the %s as a blob with the full response', (formato, sufixo) => {
    const chamada =
      formato === 'csv' ? api.slaCsv({ ...periodo, clienteId: 'c-1' }) : api.slaPdf(periodo);
    let nome: string | null = null;
    chamada.subscribe((resposta) => (nome = resposta.headers.get('Content-Disposition')));
    const req = http.expectOne((r) => r.url === `${environment.apiUrl}/relatorios/sla${sufixo}`);
    expect(req.request.responseType).toBe('blob');
    expect(req.request.params.get('inicio')).toBe(periodo.inicio);
    expect(req.request.params.has('tecnicoSub')).toBe(false);
    req.flush(new Blob(['x']), {
      headers: { 'Content-Disposition': `attachment; filename="relatorio-sla${sufixo}"` },
    });
    expect(nome).toBe(`attachment; filename="relatorio-sla${sufixo}"`);
  });
});
