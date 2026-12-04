import { PainelGestor } from '@app/core/api/modelos';
import {
  nonFinalizedCount,
  toIndicators,
  toActivity,
  toMonthlyClocks,
  toStatusBreakdown,
  toTechnicianLoads,
} from './manager-dashboard';

const painel: PainelGestor = {
  geradoEm: '2026-12-03T22:00:00Z',
  violacoes: {
    chamados: 3,
    porRelogio: [
      { tipo: 'RESPOSTA', quantidade: 1 },
      { tipo: 'CAMPO', quantidade: 2 },
      { tipo: 'RESOLUCAO', quantidade: 1 },
    ],
  },
  porEstado: [
    { estado: 'ABERTO', quantidade: 2 },
    { estado: 'ATRIBUIDO', quantidade: 5 },
    { estado: 'EM_ATENDIMENTO', quantidade: 3 },
    { estado: 'RESOLVIDO', quantidade: 2 },
  ],
  aguardandoTriagem: 2,
  cargaPorTecnico: [
    { tecnicoSub: 's-rui', nome: 'rui', chamadosNaoFinalizados: 2 },
    { tecnicoSub: 's-ana', nome: 'Ana Técnica Souza', chamadosNaoFinalizados: 4 },
  ],
  cumprimento30Dias: {
    inicio: '2026-11-03T22:00:00Z',
    fim: '2026-12-03T22:00:00Z',
    relogios: [
      { tipo: 'CAMPO', metricas: { cumpridos: 10, violados: 2, percentual: 83.33 } },
      { tipo: 'RESPOSTA', metricas: { cumpridos: 1, violados: 0, percentual: 100 } },
    ],
  },
  atividade: [
    { data: '2026-11-30', recebidos: 3, resolvidos: 1 },
    { data: '2026-12-01', recebidos: 0, resolvidos: 2 },
  ],
};

const vazio: PainelGestor = {
  ...painel,
  violacoes: { chamados: 0, porRelogio: [] },
  porEstado: painel.porEstado.map((item) => ({ ...item, quantidade: 0 })),
  aguardandoTriagem: 0,
  cargaPorTecnico: [],
  cumprimento30Dias: { inicio: '', fim: '' },
  atividade: [],
};

describe('manager-dashboard mapping', () => {
  it('builds the four indicators from the panel response', () => {
    expect(toIndicators(painel).map((i) => [i.label, i.value])).toEqual([
      ['Violados', 3],
      ['Aguardando triagem', 2],
      ['Em atendimento', 3],
      ['Aguardando validação', 2],
    ]);
  });

  it('builds the status breakdown with shares that add up to 100', () => {
    const breakdown = toStatusBreakdown(painel);
    expect(nonFinalizedCount(painel)).toBe(12);
    expect(breakdown.map((s) => [s.status, s.label, s.count])).toEqual([
      ['ABERTO', 'Aguardando triagem', 2],
      ['ATRIBUIDO', 'Atribuído', 5],
      ['EM_ATENDIMENTO', 'Em atendimento', 3],
      ['RESOLVIDO', 'Aguardando validação', 2],
    ]);
    expect(breakdown[1].share).toBeCloseTo((5 / 12) * 100);
    expect(breakdown.reduce((sum, s) => sum + s.share, 0)).toBeCloseTo(100);
  });

  it('gives zero shares, not NaN, when there are no open tickets', () => {
    expect(nonFinalizedCount(vazio)).toBe(0);
    expect(toStatusBreakdown(vazio).map((s) => s.share)).toEqual([0, 0, 0, 0]);
    expect(toIndicators(vazio).every((i) => i.value === 0)).toBe(true);
  });

  it('converts the 30-day clocks with the report mapping and backend percentage', () => {
    const clocks = toMonthlyClocks(painel);
    expect(clocks.map((c) => c.key)).toEqual(['response', 'field']);
    expect(clocks[1]).toMatchObject({
      label: 'Atendimento em campo',
      total: 12,
      fulfilled: 10,
      violated: 2,
      percentage: 83.33,
    });
  });

  it('handles missing or empty 30-day clocks', () => {
    expect(toMonthlyClocks(vazio)).toEqual([]);
    expect(
      toMonthlyClocks({ ...vazio, cumprimento30Dias: { inicio: '', fim: '', relogios: [] } }),
    ).toEqual([]);
  });

  it('maps the daily activity with short pt-BR labels and no timezone shift', () => {
    expect(toActivity(painel)).toEqual([
      { iso: '2026-11-30', label: '30 nov', received: 3, resolved: 1 },
      { iso: '2026-12-01', label: '01 dez', received: 0, resolved: 2 },
    ]);
    expect(toActivity(vazio)).toEqual([]);
  });

  it('sorts technicians by load and scales the bar to the busiest', () => {
    const loads = toTechnicianLoads(painel.cargaPorTecnico);
    expect(loads.map((l) => [l.id, l.open, l.share, l.initials])).toEqual([
      ['s-ana', 4, 100, 'AT'],
      ['s-rui', 2, 50, 'R'],
    ]);
    expect(toTechnicianLoads([])).toEqual([]);
    expect(
      toTechnicianLoads([{ tecnicoSub: 'x', nome: 'Zé', chamadosNaoFinalizados: 0 }])[0].share,
    ).toBe(0);
  });
});
