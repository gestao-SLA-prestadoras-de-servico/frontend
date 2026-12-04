import { CargaTecnico, EstadoChamado, PainelGestor } from '@app/core/api/modelos';
import { clockRates, ReportClockRate } from './manager-report';
import { ManagerMetricIcon, ManagerMetricTone } from '../components/manager-metric-card';

/** Quantos chamados a tabela "precisam de atenção" mostra. */
export const ATTENTION_LIMIT = 8;

const STATE_LABEL: Readonly<Partial<Record<EstadoChamado, string>>> = {
  ABERTO: 'Aguardando triagem',
  ATRIBUIDO: 'Atribuído',
  EM_ATENDIMENTO: 'Em atendimento',
  RESOLVIDO: 'Aguardando validação',
};

export interface DashboardIndicator {
  label: string;
  value: number;
  note: string;
  icon: ManagerMetricIcon;
  tone: ManagerMetricTone;
}

export interface StatusShare {
  status: EstadoChamado;
  label: string;
  count: number;
  /** Percentual da soma dos estados não finais (0 quando não há chamados). */
  share: number;
}

export interface TechnicianLoad {
  id: string;
  name: string;
  open: number;
  /** Percentual em relação ao técnico mais carregado. */
  share: number;
  initials: string;
}

function countOf(painel: PainelGestor, estado: EstadoChamado): number {
  return painel.porEstado.find((item) => item.estado === estado)?.quantidade ?? 0;
}

export function nonFinalizedCount(painel: PainelGestor): number {
  return painel.porEstado.reduce((sum, item) => sum + item.quantidade, 0);
}

export function toIndicators(painel: PainelGestor): DashboardIndicator[] {
  return [
    {
      label: 'Violados',
      value: painel.violacoes.chamados,
      note: 'Prazos já vencidos',
      icon: 'violated',
      tone: 'danger',
    },
    {
      label: 'Aguardando triagem',
      value: painel.aguardandoTriagem,
      note: 'Chamados abertos',
      icon: 'triage',
      tone: 'blue',
    },
    {
      label: 'Em atendimento',
      value: countOf(painel, 'EM_ATENDIMENTO'),
      note: 'Execução em andamento',
      icon: 'service',
      tone: 'blue',
    },
    {
      label: 'Aguardando validação',
      value: countOf(painel, 'RESOLVIDO'),
      note: 'Resolvidos pelo técnico',
      icon: 'validation',
      tone: 'green',
    },
  ];
}

/** Os 4 estados não finais, na ordem da tela, com a fatia de cada um. */
export function toStatusBreakdown(painel: PainelGestor): StatusShare[] {
  const total = nonFinalizedCount(painel);
  return (Object.keys(STATE_LABEL) as EstadoChamado[]).map((status) => {
    const count = countOf(painel, status);
    return {
      status,
      label: STATE_LABEL[status] ?? status,
      count,
      share: total ? (count / total) * 100 : 0,
    };
  });
}

/** Cumprimento dos últimos 30 dias; ausente ou vazio vira lista vazia. */
export function toMonthlyClocks(painel: PainelGestor): ReportClockRate[] {
  return clockRates(painel.cumprimento30Dias.relogios ?? []);
}

export interface ActivityDay {
  /** `AAAA-MM-DD`. */
  iso: string;
  /** Rótulo curto, ex.: `27 nov`. */
  label: string;
  received: number;
  resolved: number;
}

const MESES_CURTOS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

/** Dias do gráfico de atividade; a data vem como texto para não passar por fuso do navegador. */
export function toActivity(painel: PainelGestor): ActivityDay[] {
  return (painel.atividade ?? []).map(({ data, recebidos, resolvidos }) => {
    const [, mes, dia] = data.split('-');
    return {
      iso: data,
      label: `${dia} ${MESES_CURTOS[Number(mes) - 1]}`,
      received: recebidos,
      resolved: resolvidos,
    };
  });
}

export function toTechnicianLoads(carga: readonly CargaTecnico[]): TechnicianLoad[] {
  const max = Math.max(1, ...carga.map((t) => t.chamadosNaoFinalizados));
  return carga
    .map((t) => ({
      id: t.tecnicoSub,
      name: t.nome,
      open: t.chamadosNaoFinalizados,
      share: (t.chamadosNaoFinalizados / max) * 100,
      initials: t.nome
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase(),
    }))
    .sort((left, right) => right.open - left.open);
}
