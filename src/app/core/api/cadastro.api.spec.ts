import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CadastroApi } from './cadastro.api';
import { DadosCliente, DadosContrato, PrazosPorPrioridade } from './modelos';
import { TAMANHO_MAXIMO } from './paginacao';

const cliente: DadosCliente = {
  razaoSocial: 'Oficina Central',
  emailContato: 'contato@example.test',
  endereco: {
    logradouro: 'Rua das Flores',
    numero: '15',
    bairro: 'Centro',
    cidade: 'Fortaleza',
    uf: 'CE',
    cep: '60000000',
  },
};
const contrato: DadosContrato = {
  clienteId: 'c1',
  codigo: 'CTR-1',
  inicioVigencia: '2026-12-01',
  fimVigencia: '2027-12-01',
};
const prazos: PrazosPorPrioridade = {
  alta: { resposta: 15, campo: 30, resolucao: 60 },
  normal: { resposta: 30, campo: 60, resolucao: 120 },
};
const clienteAtivo = { ...cliente, id: 'c1', ativo: true, version: 0 };
const contratoCriado = { ...contrato, id: 'ctr1', politicaId: null };
const versao = {
  id: 'v1',
  numero: 1,
  prioridadePadrao: 'NORMAL',
  prazos,
  criadaEm: '2026-12-01T12:00:00Z',
  criadaPor: 'gestor',
};

describe('CadastroApi', () => {
  let api: CadastroApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(CadastroApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const listagens = [
    {
      path: '/clientes',
      run: (api: CadastroApi) => api.clientes({ ativo: false }),
      filters: { ativo: 'false' },
    },
    {
      path: '/contratos',
      run: (api: CadastroApi) => api.contratos({ clienteId: 'c1', sort: 'codigo,asc' }),
      filters: { clienteId: 'c1', sort: 'codigo,asc' },
    },
    { path: '/politicas', run: (api: CadastroApi) => api.politicas(), filters: {} },
    { path: '/politicas/p1/versoes', run: (api: CadastroApi) => api.versoes('p1'), filters: {} },
  ] satisfies {
    path: string;
    run: (api: CadastroApi) => Observable<unknown[]>;
    filters: Record<string, string>;
  }[];

  it.each(listagens)(
    'pagina GET $path preservando seus filtros',
    async ({ path, run, filters }) => {
      const result = firstValueFrom<unknown[]>(run(api));

      for (const number of [0, 1]) {
        const request = http.expectOne((req) => req.url === environment.apiUrl + path);
        expect(request.request.method).toBe('GET');
        const params = request.request.params;
        expect(Object.fromEntries(params.keys().map((key) => [key, params.get(key)]))).toEqual({
          ...filters,
          page: String(number),
          size: String(TAMANHO_MAXIMO),
        });
        request.flush({
          content: [{ id: `item-${number}` }],
          page: { number, size: TAMANHO_MAXIMO, totalElements: 2, totalPages: 2 },
        });
      }

      expect(await result).toEqual([{ id: 'item-0' }, { id: 'item-1' }]);
    },
  );

  it('encerra a paginação quando o cadastro de clientes ou contratos está vazio', async () => {
    const clientes = firstValueFrom(api.clientes());
    const contratos = firstValueFrom(api.contratos());
    for (const path of ['/clientes', '/contratos']) {
      const request = http.expectOne((req) => req.url === environment.apiUrl + path);
      expect(request.request.params.keys().sort()).toEqual(['page', 'size']);
      request.flush({
        content: [],
        page: { number: 0, size: TAMANHO_MAXIMO, totalElements: 0, totalPages: 0 },
      });
    }
    expect(await Promise.all([clientes, contratos])).toEqual([[], []]);
  });

  const alteracoes = [
    {
      path: '/clientes',
      method: 'POST',
      run: (api: CadastroApi) => api.criarCliente(cliente),
      body: cliente,
      response: clienteAtivo,
    },
    {
      path: '/clientes/c1',
      method: 'PUT',
      run: (api: CadastroApi) => api.editarCliente('c1', 7, cliente),
      body: { ...cliente, version: 7 },
      response: { ...clienteAtivo, version: 8 },
    },
    {
      path: '/clientes/c1/inativacao',
      method: 'POST',
      run: (api: CadastroApi) => api.inativarCliente('c1'),
      body: null,
      response: null,
    },
    {
      path: '/contratos',
      method: 'POST',
      run: (api: CadastroApi) => api.criarContrato(contrato),
      body: contrato,
      response: contratoCriado,
    },
    {
      path: '/contratos/ctr1/politica',
      method: 'PUT',
      run: (api: CadastroApi) => api.vincularPolitica('ctr1', 'p1'),
      body: { politicaId: 'p1' },
      response: { ...contratoCriado, politicaId: 'p1' },
    },
    {
      path: '/politicas',
      method: 'POST',
      run: (api: CadastroApi) => api.criarPolitica('Regional', 'NORMAL', prazos),
      body: { nome: 'Regional', prioridadePadrao: 'NORMAL', prazos },
      response: { id: 'p1', nome: 'Regional', versaoAtual: versao },
    },
    {
      path: '/politicas/p1/versoes',
      method: 'POST',
      run: (api: CadastroApi) => api.novaVersao('p1', 'ALTA', prazos),
      body: { prioridadePadrao: 'ALTA', prazos },
      response: { ...versao, id: 'v2', numero: 2, prioridadePadrao: 'ALTA' },
    },
  ] satisfies {
    path: string;
    method: string;
    run: (api: CadastroApi) => Observable<unknown>;
    body: object | null;
    response: object | null;
  }[];

  it.each(alteracoes)(
    'envia os dados de $method $path e repassa a resposta',
    async ({ path, method, run, body, response }) => {
      const result = firstValueFrom<unknown>(run(api));
      const request = http.expectOne({ method, url: environment.apiUrl + path });
      expect(request.request.body).toEqual(body);
      if (response === null) request.flush(null, { status: 204, statusText: 'No Content' });
      else if (method === 'POST') request.flush(response, { status: 201, statusText: 'Created' });
      else request.flush(response);
      expect(await result).toEqual(response);
    },
  );
});
