import { RelatorioSla, RelogioRelatorio } from '@app/core/api/modelos';
import { formatReportPercent, toManagerReport } from './manager-report';

const resposta = (c: number, v: number, p: number): RelogioRelatorio => ({
  tipo: 'RESPOSTA',
  metricas: { cumpridos: c, violados: v, percentual: p },
});
const campo = (c: number, v: number, p: number): RelogioRelatorio => ({
  tipo: 'CAMPO',
  metricas: { cumpridos: c, violados: v, percentual: p },
});
const resolucao = (c: number, v: number, p: number): RelogioRelatorio => ({
  tipo: 'RESOLUCAO',
  metricas: { cumpridos: c, violados: v, percentual: p },
});

const BACKEND: RelatorioSla = {
  geral: [resposta(4, 2, 66.67), campo(4, 2, 66.67), resolucao(3, 3, 50)],
  porCliente: [
    {
      clienteId: 'c-a',
      razaoSocial: 'Cliente A Ltda',
      relogios: [resposta(2, 1, 66.67), campo(2, 1, 66.67), resolucao(2, 1, 66.67)],
    },
    {
      clienteId: 'c-b',
      razaoSocial: 'Cliente B Ltda',
      relogios: [resposta(2, 1, 66.67), campo(2, 1, 66.67), resolucao(1, 2, 33.33)],
    },
  ],
  porTecnico: [
    {
      tecnicoSub: 't-1',
      nome: 'Ana Técnica',
      relogios: [campo(2, 1, 66.67), resolucao(2, 1, 66.67)],
    },
    {
      tecnicoSub: 't-2',
      nome: 'Beto Técnico',
      relogios: [campo(2, 1, 66.67), resolucao(1, 2, 33.33)],
    },
  ],
  mensagemSemResultados: null,
};

describe('toManagerReport', () => {
  const report = toManagerReport(BACKEND);

  it('maps the clocks in display order and keeps the backend percentage', () => {
    expect(report.clocks.map((c) => c.key)).toEqual(['response', 'field', 'resolution']);
    expect(report.clocks.map((c) => c.label)).toEqual([
      'Resposta',
      'Atendimento em campo',
      'Resolução',
    ]);
    expect(report.clocks.map((c) => c.percentage)).toEqual([66.67, 66.67, 50]);
    expect(report.clocks.map((c) => [c.fulfilled, c.violated, c.total])).toEqual([
      [4, 2, 6],
      [4, 2, 6],
      [3, 3, 6],
    ]);
    expect(report.total).toBe(6);
  });

  it('does not recompute percentages from the counts', () => {
    const odd = toManagerReport({
      ...BACKEND,
      geral: [campo(1, 2, 12.34)],
    });
    expect(odd.clocks[0].percentage).toBe(12.34);
    expect(odd.clocks[0].total).toBe(3);
  });

  it('uses the names reported by the backend for clients and technicians', () => {
    expect(report.clients.map((r) => [r.key, r.name, r.total])).toEqual([
      ['c-a', 'Cliente A Ltda', 3],
      ['c-b', 'Cliente B Ltda', 3],
    ]);
    expect(report.technicians.map((r) => [r.key, r.name])).toEqual([
      ['t-1', 'Ana Técnica'],
      ['t-2', 'Beto Técnico'],
    ]);
    expect(report.clients[1].resolution).toEqual({
      total: 3,
      fulfilled: 1,
      violated: 2,
      percentage: 33.33,
    });
  });

  it('gives technician groups no response', () => {
    expect(report.technicians.every((r) => r.response === null)).toBe(true);
    expect(report.technicians[0].field.percentage).toBe(66.67);
    expect(report.clients.every((r) => r.response !== null)).toBe(true);
  });

  it('omits the response clock when the backend filters by technician', () => {
    const filtered = toManagerReport({
      ...BACKEND,
      geral: [campo(2, 1, 66.67), resolucao(2, 1, 66.67)],
    });
    expect(filtered.clocks.map((c) => c.key)).toEqual(['field', 'resolution']);
    expect(filtered.total).toBe(3);
  });

  it('keeps a technician without assignment and the empty message', () => {
    const empty = toManagerReport({
      geral: [],
      porCliente: [],
      porTecnico: [{ tecnicoSub: null, nome: 'Sem técnico', relogios: [campo(1, 0, 100)] }],
      mensagemSemResultados: 'Nenhum chamado encerrado no período.',
    });
    expect(empty.total).toBe(0);
    expect(empty.clocks).toEqual([]);
    expect(empty.technicians[0].key).toBe('sem-tecnico');
    expect(empty.emptyMessage).toBe('Nenhum chamado encerrado no período.');
  });
});

describe('formatReportPercent', () => {
  it('uses two decimals and a comma', () => {
    expect(formatReportPercent(66.67)).toBe('66,67');
    expect(formatReportPercent(100)).toBe('100,00');
    expect(formatReportPercent(0)).toBe('0,00');
    expect(formatReportPercent(50)).toBe('50,00');
  });
});
