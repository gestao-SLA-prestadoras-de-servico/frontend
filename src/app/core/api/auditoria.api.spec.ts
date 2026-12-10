import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuditoriaApi } from './auditoria.api';

describe('AuditoriaApi', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('envia só os filtros preenchidos, com página e tamanho', () => {
    TestBed.inject(AuditoriaApi)
      .consultar(
        { ator: 'sub-1', entidade: 'CHAMADO', de: '2026-11-09T12:00:00.000Z', operacao: undefined },
        2,
        6,
      )
      .subscribe();
    const req = http.expectOne((r) => r.url === `${environment.apiUrl}/auditoria`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys().sort()).toEqual(
      ['de', 'entidade', 'ator', 'page', 'size'].sort(),
    );
    expect(req.request.params.get('ator')).toBe('sub-1');
    expect(req.request.params.get('entidade')).toBe('CHAMADO');
    expect(req.request.params.get('de')).toBe('2026-11-09T12:00:00.000Z');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('size')).toBe('6');
    req.flush({ content: [], page: { size: 6, number: 2, totalElements: 0, totalPages: 0 } });
  });

  it('pede as rotinas automáticas com atorTipo=SISTEMA e sem ator', () => {
    TestBed.inject(AuditoriaApi).consultar({ atorTipo: 'SISTEMA' }, 0, 20).subscribe();
    const req = http.expectOne((r) => r.url === `${environment.apiUrl}/auditoria`);
    expect(req.request.params.get('atorTipo')).toBe('SISTEMA');
    expect(req.request.params.has('ator')).toBe(false);
    req.flush({ content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 } });
  });
});
