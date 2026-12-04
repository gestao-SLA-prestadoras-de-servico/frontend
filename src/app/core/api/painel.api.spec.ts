import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { PainelGestor } from './modelos';
import { PainelApi } from './painel.api';

const resposta: PainelGestor = {
  geradoEm: '2026-12-03T22:00:00Z',
  violacoes: { chamados: 0, porRelogio: [] },
  porEstado: [],
  aguardandoTriagem: 0,
  cargaPorTecnico: [],
  cumprimento30Dias: { inicio: '2026-11-03T22:00:00Z', fim: '2026-12-03T22:00:00Z' },
  atividade: [],
};

describe('PainelApi', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('gets /painel without parameters', () => {
    let recebida: PainelGestor | null = null;
    TestBed.inject(PainelApi)
      .obter()
      .subscribe((p) => (recebida = p));
    const req = http.expectOne(`${environment.apiUrl}/painel`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys()).toEqual([]);
    req.flush(resposta);
    expect(recebida).toEqual(resposta);
  });

  it('propagates backend errors', () => {
    let status = 0;
    TestBed.inject(PainelApi)
      .obter()
      .subscribe({ error: (e) => (status = e.status) });
    http
      .expectOne(`${environment.apiUrl}/painel`)
      .flush({}, { status: 403, statusText: 'Forbidden' });
    expect(status).toBe(403);
  });
});
