import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ChamadosApi } from './chamados.api';
import { NovoChamado, Pagina } from './modelos';
import { TAMANHO_MAXIMO } from './paginacao';

const base = `${environment.apiUrl}/chamados`;
const chamado = '/chamados/c1';
const dados: NovoChamado = {
  contratoId: 'ctr1',
  titulo: 'Bomba com ruído',
  descricao: 'Ruído durante a partida',
  local: 'Térreo',
  prioridadeSugerida: 'ALTA',
};

describe('ChamadosApi', () => {
  let api: ChamadosApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ChamadosApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('preserva os filtros ao carregar todas as páginas de chamados', async () => {
    const result = firstValueFrom(api.listarTodos({ estado: 'ABERTO', comViolacao: false }));

    for (const number of [0, 1]) {
      const request = http.expectOne((req) => req.url === base);
      expect(request.request.method).toBe('GET');
      expect(request.request.params.get('estado')).toBe('ABERTO');
      expect(request.request.params.get('comViolacao')).toBe('false');
      expect(request.request.params.get('page')).toBe(String(number));
      expect(request.request.params.get('size')).toBe(String(TAMANHO_MAXIMO));
      request.flush({
        content: [{ id: `c${number}` }],
        page: { number, size: TAMANHO_MAXIMO, totalElements: 2, totalPages: 2 },
      } satisfies Pagina<{ id: string }>);
    }

    expect(await result).toEqual([{ id: 'c0' }, { id: 'c1' }]);
  });

  it('busca uma página sem filtros e mantém a paginação na resposta', async () => {
    const result = firstValueFrom(api.listar());
    const page = { content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 } };
    http.expectOne({ method: 'GET', url: base }).flush(page);
    expect(await result).toEqual(page);
  });

  it('busca os contratos vigentes da empresa do cliente logado', async () => {
    const result = firstValueFrom(api.meusContratos());
    const request = http.expectOne((req) => req.url === `${environment.apiUrl}/me/contratos`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('page')).toBe('0');
    expect(request.request.params.get('size')).toBe(String(TAMANHO_MAXIMO));
    request.flush({
      content: [{ id: 'ctr1', codigo: 'CTR-1' }],
      page: { size: TAMANHO_MAXIMO, number: 0, totalElements: 1, totalPages: 1 },
    });
    expect(await result).toEqual([{ id: 'ctr1', codigo: 'CTR-1' }]);
  });

  const consultas = [
    {
      path: '/chamados/contagem',
      run: (api: ChamadosApi) => api.contagem(),
      response: { ABERTO: 2 },
    },
    { path: chamado, run: (api: ChamadosApi) => api.detalhe('c1'), response: { id: 'c1' } },
    {
      path: `${chamado}/sla`,
      run: (api: ChamadosApi) => api.sla('c1'),
      response: { apurado: false },
    },
    {
      path: `${chamado}/historico`,
      run: (api: ChamadosApi) => api.historico('c1'),
      response: [{ evento: 'ABERTURA' }],
    },
    {
      path: `${chamado}/evidencias`,
      run: (api: ChamadosApi) => api.evidencias('c1'),
      response: [{ atendimentoId: 'a1', evidencias: [] }],
    },
  ] satisfies { path: string; run: (api: ChamadosApi) => Observable<unknown>; response: object }[];

  it.each(consultas)('consulta GET $path', async ({ path, run, response }) => {
    const result = firstValueFrom<unknown>(run(api));
    http.expectOne({ method: 'GET', url: environment.apiUrl + path }).flush(response);
    expect(await result).toEqual(response);
  });

  const acoes = [
    { path: '/chamados', method: 'POST', run: (api: ChamadosApi) => api.abrir(dados), body: dados },
    {
      path: `${chamado}/validacao`,
      method: 'POST',
      run: (api: ChamadosApi) => api.validar('c1', 3),
      body: { version: 3 },
    },
    {
      path: `${chamado}/reabertura`,
      method: 'POST',
      run: (api: ChamadosApi) => api.reabrir('c1', 'Ruído voltou', 4),
      body: { justificativa: 'Ruído voltou', version: 4 },
    },
    {
      path: `${chamado}/atendimento/inicio`,
      method: 'POST',
      run: (api: ChamadosApi) => api.iniciarAtendimento('c1'),
      body: null,
    },
    {
      path: `${chamado}/atendimento/descricao`,
      method: 'PUT',
      run: (api: ChamadosApi) => api.salvarDescricao('c1', 'Filtro trocado'),
      body: { descricao: 'Filtro trocado' },
    },
    {
      path: `${chamado}/atendimento/conclusao`,
      method: 'POST',
      run: (api: ChamadosApi) => api.concluirAtendimento('c1'),
      body: null,
    },
    {
      path: `${chamado}/prioridade`,
      method: 'PUT',
      run: (api: ChamadosApi) => api.definirPrioridade('c1', 'ALTA'),
      body: { prioridade: 'ALTA' },
    },
    {
      path: `${chamado}/posicionamento`,
      method: 'POST',
      run: (api: ChamadosApi) => api.posicionar('c1', 'Visita agendada'),
      body: { texto: 'Visita agendada' },
    },
    {
      path: `${chamado}/atribuicao`,
      method: 'POST',
      run: (api: ChamadosApi) => api.atribuir('c1', 'sub-tecnico', 5),
      body: { tecnicoSub: 'sub-tecnico', version: 5 },
    },
    {
      path: `${chamado}/cancelamento`,
      method: 'POST',
      run: (api: ChamadosApi) => api.cancelar('c1', 'Duplicado'),
      body: { motivo: 'Duplicado' },
    },
  ] satisfies {
    path: string;
    method: string;
    run: (api: ChamadosApi) => Observable<unknown>;
    body: object | null;
  }[];

  it.each(acoes)('envia os dados de $method $path', ({ path, method, run, body }) => {
    const action: Observable<unknown> = run(api);
    action.subscribe();
    const request = http.expectOne({ method, url: environment.apiUrl + path });
    expect(request.request.body).toEqual(body);
    request.flush({ id: 'c1' });
  });

  it.each([
    [true, 'PUT'],
    [false, 'DELETE'],
  ] as const)('configura a preferência %s com %s', (ligar, method) => {
    api.preferenciaNotificacao('c1', ligar).subscribe();
    const request = http.expectOne({ method, url: `${base}/c1/preferencia-notificacao` });
    expect(request.request.body).toBeNull();
    request.flush(null);
  });

  it('envia o arquivo como multipart e recebe o estado inicial', async () => {
    const arquivo = new File(['imagem'], 'bomba.png', { type: 'image/png' });
    const result = firstValueFrom(api.enviarEvidencia('c1', arquivo));
    const request = http.expectOne({ method: 'POST', url: `${base}/c1/evidencias` });
    expect(request.request.body).toBeInstanceOf(FormData);
    expect(request.request.body.getAll('arquivo')).toEqual([arquivo]);
    expect(request.request.headers.has('Content-Type')).toBe(false);
    const response = { id: 'ev1', estado: 'RECEBIDA' };
    request.flush(response, { status: 202, statusText: 'Accepted' });
    expect(await result).toEqual(response);
  });

  it('solicita o reprocessamento pelo ID da evidência', async () => {
    const result = firstValueFrom(api.reprocessarEvidencia('ev1'));
    const request = http.expectOne({
      method: 'POST',
      url: `${environment.apiUrl}/evidencias/ev1/reprocessamento`,
    });
    expect(request.request.body).toBeNull();
    request.flush({ id: 'ev1', estado: 'RECEBIDA' }, { status: 202, statusText: 'Accepted' });
    expect(await result).toEqual({ id: 'ev1', estado: 'RECEBIDA' });
  });

  it.each(['visualizacao', 'miniatura', 'original'] as const)(
    'recebe a variante %s como blob',
    async (variant) => {
      const result = firstValueFrom(api.conteudoEvidencia('ev1', variant));
      const request = http.expectOne({
        method: 'GET',
        url: `${environment.apiUrl}/evidencias/ev1/conteudo?variante=${variant}`,
      });
      expect(request.request.responseType).toBe('blob');
      const image = new Blob(['imagem'], { type: 'image/png' });
      request.flush(image);
      expect(await result).toBe(image);
    },
  );
});
