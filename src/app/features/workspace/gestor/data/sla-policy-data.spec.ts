import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CadastroApi } from '@app/core/api/cadastro.api';
import { Pagina, Politica, PrazosPorPrioridade, VersaoPolitica } from '@app/core/api/modelos';
import {
  currentPolicyVersion,
  inconsistentPriorities,
  loadSlaPolicies,
  matrixFromPrazos,
  prazosFromMatrix,
  previousPolicyVersion,
  windowExample,
} from './sla-policy-data';

const prazos: PrazosPorPrioridade = {
  alta: { resposta: 15, campo: 45, resolucao: 120 },
  normal: { resposta: 60, campo: 90, resolucao: 240 },
};

const previous: VersaoPolitica = {
  id: 'v1',
  numero: 1,
  prioridadePadrao: 'NORMAL',
  prazos,
  criadaEm: '2026-10-01T12:00:00Z',
  criadaPor: null,
};
const current: VersaoPolitica = { ...previous, id: 'v2', numero: 2, prioridadePadrao: 'ALTA' };
const page = <T>(content: T[]): Pagina<T> => ({
  content,
  page: { size: 100, number: 0, totalElements: content.length, totalPages: 1 },
});

describe('Políticas de SLA', () => {
  let api: CadastroApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(CadastroApi);
  });

  afterEach(() => http.verify());

  it('ordena versões da mais recente à mais antiga e mantém a atual se faltar histórico', async () => {
    const policies: Politica[] = [
      { id: 'p1', nome: 'Regional', versaoAtual: current },
      { id: 'p2', nome: 'Plantão', versaoAtual: previous },
    ];
    const result = firstValueFrom(loadSlaPolicies(api));
    http.expectOne((req) => req.url.endsWith('/politicas')).flush(page(policies));
    http
      .expectOne((req) => req.url.endsWith('/politicas/p1/versoes'))
      .flush(page([previous, current]));
    http.expectOne((req) => req.url.endsWith('/politicas/p2/versoes')).flush(page([]));

    const [regional, plantao] = await result;
    expect(regional.versions.map((version) => version.id)).toEqual(['v2', 'v1']);
    expect(currentPolicyVersion(regional)).toMatchObject({
      defaultPriority: 'ALTA',
      summary: 'Prioridade padrão Alta.',
    });
    expect(previousPolicyVersion(regional, 'v2')?.id).toBe('v1');
    expect(currentPolicyVersion(plantao).id).toBe('v1');
    expect(previousPolicyVersion(plantao, 'v1')).toBeUndefined();
  });

  it('retorna uma lista vazia quando não há políticas', async () => {
    const result = firstValueFrom(loadSlaPolicies(api));
    http.expectOne((req) => req.url.endsWith('/politicas')).flush(page([]));
    expect(await result).toEqual([]);
  });

  it('preserva as prioridades na conversão e exige prazos estritamente crescentes', () => {
    const matrix = matrixFromPrazos(prazos);
    expect(matrix.alta).toEqual({ response: 15, field: 45, resolution: 120 });
    expect(prazosFromMatrix(matrix)).toEqual(prazos);
    expect(inconsistentPriorities(matrix)).toEqual([]);
    expect(
      inconsistentPriorities({
        alta: { ...matrix.alta, field: 15 },
        normal: { ...matrix.normal, resolution: 80 },
      }),
    ).toEqual(['alta', 'normal']);
  });

  it.each([
    [45, '45 min de janela'],
    [60, '1 h de janela'],
    [90, '1 h 30 min de janela'],
    [540, '1 dia útil'],
    [1155, '2 dias úteis e 1 h 15 min'],
  ])('formata a janela útil de %s minutos', (minutes, label) => {
    expect(windowExample(minutes)).toBe(label);
  });
});
