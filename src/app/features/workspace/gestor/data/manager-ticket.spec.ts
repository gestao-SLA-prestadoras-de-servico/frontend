import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CadastroApi } from '@app/core/api/cadastro.api';
import { ChamadosApi } from '@app/core/api/chamados.api';
import { ChamadoGestor, EventoView } from '@app/core/api/modelos';
import { UsuariosApi } from '@app/core/api/usuarios.api';
import {
  loadAttentionTickets,
  loadManagerTickets,
  ManagerTicket,
  sortByAttention,
  toManagerEvent,
  toManagerTicket,
} from './manager-ticket';

const names = {
  people: new Map([
    ['s-ana', 'Ana Técnica'],
    ['s-rui', 'Rui Técnico'],
  ]),
  companies: new Map([['c1', 'ACME Ltda']]),
};

const chamado: ChamadoGestor = {
  id: 'u1',
  numero: 9,
  clienteId: 'c1',
  titulo: 'Bomba',
  local: 'Térreo',
  descricao: 'Vibra',
  estado: 'EM_ATENDIMENTO',
  prioridade: 'ALTA',
  prioridadeSugerida: 'NORMAL',
  prioridadeDefinida: null,
  tecnicoSub: 's-ana',
  contratoId: 'ctr1',
  prioridadePadrao: 'NORMAL',
  posicionadoEm: null,
  resolvidoEm: null,
  abertoEm: '2026-11-17T12:00:00Z',
  estadoFinalEm: null,
  proximoVencimento: '2026-11-18T12:00:00Z',
  comViolacao: false,
  posicionamento: null,
  politicaVersaoId: 'v1',
  version: 4,
};

describe('manager-ticket mapping', () => {
  it('resolves client and technician names and hides the deadline of finished tickets', () => {
    const open = toManagerTicket(chamado, names);
    expect(open).toMatchObject({
      client: 'ACME Ltda',
      technician: 'Ana Técnica',
      priority: 'Alta',
      suggestedPriority: 'Normal',
      definedPriority: null,
      nextDeadline: '2026-11-18T12:00:00Z',
      version: 4,
    });

    const closed = toManagerTicket(
      { ...chamado, estado: 'ENCERRADO', estadoFinalEm: '2026-11-18T10:00:00Z', tecnicoSub: 's-x' },
      names,
    );
    expect(closed.nextDeadline).toBeNull();
    expect(closed.technician).toBe('Técnico removido');
  });

  it('describes reassignment and SLA violation with names instead of subs', () => {
    expect(
      toManagerEvent(
        {
          evento: 'REATRIBUICAO',
          atorPapel: 'GESTOR',
          ocorridoEm: 't',
          dados: { anterior: 's-ana', novo: 's-rui' },
        },
        names.people,
      ),
    ).toEqual({
      at: 't',
      title: 'Técnico reatribuído',
      detail: 'Ana Técnica → Rui Técnico',
      tone: 'blue',
    });
    expect(
      toManagerEvent(
        {
          evento: 'VIOLACAO_SLA',
          atorPapel: null,
          ocorridoEm: 't',
          dados: { relogio: 'CAMPO', ciclo: '1' },
        },
        names.people,
      ),
    ).toMatchObject({
      title: 'Prazo violado',
      detail: 'Atendimento em campo · ciclo 1',
      tone: 'red',
    });
    expect(
      toManagerEvent(
        {
          evento: 'MUDANCA_ESTADO',
          atorPapel: 'GESTOR',
          ocorridoEm: 't',
          dados: { de: 'ABERTO', para: 'CANCELADO' },
        },
        names.people,
      ).tone,
    ).toBe('red');
  });
});

describe('attention queue', () => {
  const ticket = (id: string, overdue: boolean, nextDeadline: string | null) =>
    ({ id, overdue, nextDeadline }) as ManagerTicket;

  it('puts violated first, then the nearest deadline, with no deadline last', () => {
    const sorted = sortByAttention([
      ticket('sem-prazo', false, null),
      ticket('longe', false, '2026-12-05T00:00:00Z'),
      ticket('violado-sem-prazo', true, null),
      ticket('perto', false, '2026-12-04T00:00:00Z'),
      ticket('violado', true, '2026-12-03T00:00:00Z'),
    ]);
    expect(sorted.map((t) => t.id)).toEqual([
      'violado',
      'violado-sem-prazo',
      'perto',
      'longe',
      'sem-prazo',
    ]);
  });
});

describe('Histórico de chamados do gestor', () => {
  const events: {
    evento: EventoView['evento'];
    dados: EventoView['dados'];
    expected: Partial<ReturnType<typeof toManagerEvent>>;
  }[] = [
    {
      evento: 'ABERTURA',
      dados: { numero: '9' },
      expected: { title: 'Chamado aberto', detail: 'Chamado #9 · Sistema', tone: 'neutral' },
    },
    {
      evento: 'POSICIONAMENTO',
      dados: {},
      expected: { title: 'Primeiro posicionamento enviado', detail: 'Sistema' },
    },
    { evento: 'ALTERACAO_PRIORIDADE', dados: { nova: 'ALTA' }, expected: { detail: '— → Alta' } },
    {
      evento: 'ATRIBUICAO',
      dados: { tecnico: 'sub-inativo' },
      expected: { title: 'Técnico atribuído', detail: 'técnico removido' },
    },
    {
      evento: 'TRANSFERENCIA_POR_INATIVACAO',
      dados: { novo: 's-rui' },
      expected: { title: 'Transferido por inativação', detail: '— → Rui Técnico' },
    },
    {
      evento: 'REABERTURA',
      dados: { justificativa: 'A bomba parou de novo' },
      expected: { detail: 'A bomba parou de novo', tone: 'red' },
    },
    { evento: 'REABERTURA', dados: {}, expected: { detail: '' } },
    {
      evento: 'MUDANCA_ESTADO',
      dados: { de: 'EM_ATENDIMENTO', para: 'RESOLVIDO' },
      expected: { title: 'Resolvido', tone: 'green' },
    },
    {
      evento: 'MUDANCA_ESTADO',
      dados: { de: 'ABERTO', para: 'ATRIBUIDO' },
      expected: { title: 'Atribuído', tone: 'blue' },
    },
  ];

  it.each(events)('apresenta o evento $evento', ({ evento, dados, expected }) => {
    const event = toManagerEvent(
      { evento, dados, atorPapel: null, ocorridoEm: chamado.abertoEm },
      names.people,
    );
    expect(event).toMatchObject({ at: chamado.abertoEm, ...expected });
  });

  it('mantém os estados de evidência de cada atendimento e trata nomes ausentes', () => {
    const ticket = toManagerTicket(
      { ...chamado, clienteId: 'ausente', tecnicoSub: null, notificarConclusao: true },
      names,
      [
        {
          evento: 'ABERTURA',
          atorPapel: 'CLIENTE',
          ocorridoEm: chamado.abertoEm,
          dados: { numero: 9 },
        },
      ],
      [
        { atendimentoId: 'a1', evidencias: [] },
        {
          atendimentoId: 'a2',
          evidencias: [
            {
              id: 'ev2',
              nome: 'bomba.jpg',
              tipoConteudo: 'image/jpeg',
              tamanho: 1024,
              hashSha256: 'hash-da-imagem',
              estado: 'EXPURGADA',
              enviadaEm: chamado.abertoEm,
              expurgadaEm: '2026-11-30T12:00:00Z',
            },
          ],
        },
      ],
    );
    expect(ticket.client).toBe('Empresa indisponível');
    expect(ticket.technician).toBeNull();
    expect(ticket.notifyOnCompletion).toBe(true);
    expect(ticket.timeline[0]).toMatchObject({
      title: 'Chamado aberto',
      detail: 'Chamado #9 · Cliente',
    });
    expect(ticket.evidences).toEqual([
      { id: 'ev2', fileName: 'bomba.jpg', uploadedAt: chamado.abertoEm, status: 'EXPURGADA' },
    ]);
  });
});

describe('Carregamento da fila do gestor', () => {
  let http: HttpTestingController;

  const page = <T>(content: T[]) => ({
    content,
    page: { number: 0, size: 100, totalElements: content.length, totalPages: 1 },
  });

  function respondWithNames() {
    http
      .expectOne((req) => req.url.endsWith('/usuarios'))
      .flush(page([{ sub: 's-ana', nome: 'Ana Técnica', ativo: false }]));
    http
      .expectOne((req) => req.url.endsWith('/clientes'))
      .flush(page([{ id: 'c1', razaoSocial: 'ACME Ltda' }]));
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('carrega a fila completa com os nomes de clientes e técnicos, inclusive inativos', async () => {
    const result = firstValueFrom(
      loadManagerTickets(
        TestBed.inject(ChamadosApi),
        TestBed.inject(UsuariosApi),
        TestBed.inject(CadastroApi),
      ),
    );

    const request = http.expectOne((req) => req.url.endsWith('/chamados'));
    expect(request.request.params.get('sort')).toBe('numero,desc');
    request.flush(page([chamado]));
    respondWithNames();
    expect(await result).toEqual([
      expect.objectContaining({ id: chamado.id, client: 'ACME Ltda', technician: 'Ana Técnica' }),
    ]);
  });

  it('cruza consultas de prazo e violação, remove duplicatas e aplica o limite depois de ordenar', async () => {
    const result = firstValueFrom(
      loadAttentionTickets(
        TestBed.inject(ChamadosApi),
        TestBed.inject(UsuariosApi),
        TestBed.inject(CadastroApi),
        2,
      ),
    );
    const late = {
      ...chamado,
      id: 'violado',
      estado: 'ABERTO',
      comViolacao: true,
      proximoVencimento: null,
    };
    const early = {
      ...chamado,
      id: 'perto',
      estado: 'ABERTO',
      proximoVencimento: '2026-11-18T11:00:00Z',
    };
    const distant = {
      ...chamado,
      id: 'longe',
      estado: 'ATRIBUIDO',
      proximoVencimento: '2026-11-20T12:00:00Z',
    };
    const porEstado = {
      ABERTO: [late, early],
      ATRIBUIDO: [distant],
      EM_ATENDIMENTO: [],
      RESOLVIDO: [],
    };

    for (const [estado, content] of Object.entries(porEstado)) {
      const requests = http.match(
        (req) => req.url.endsWith('/chamados') && req.params.get('estado') === estado,
      );
      expect(requests.map(({ request }) => request.params.get('comViolacao'))).toEqual([
        null,
        'true',
      ]);
      for (const request of requests) {
        expect(request.request.params.get('size')).toBe('2');
        expect(request.request.params.get('sort')).toBe('proximoVencimento,asc');
        request.flush(
          page(
            request.request.params.has('comViolacao')
              ? content.filter((item) => item.comViolacao)
              : content,
          ),
        );
      }
    }
    respondWithNames();

    const queue = await result;
    expect(queue.map((item) => item.id)).toEqual(['violado', 'perto']);
    expect(queue[0]).toMatchObject({
      overdue: true,
      client: 'ACME Ltda',
      technician: 'Ana Técnica',
    });
  });
});
