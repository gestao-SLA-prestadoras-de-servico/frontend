import { RelatorioSla, RelogioRelatorio, TipoRelogio } from '@app/core/api/modelos';

/** Relógio de SLA na tela (RESPOSTA, CAMPO, RESOLUCAO do backend). */
export type ReportClock = 'response' | 'field' | 'resolution';

/** Cumprimento de um relógio; `percentage` é o `percentual` do backend, sem recálculo. */
export interface ReportRate {
  readonly total: number;
  readonly fulfilled: number;
  readonly violated: number;
  readonly percentage: number;
}

/** Linha de um grupo (cliente ou técnico); `response` é nulo quando o relógio não é apurado. */
export interface ReportRow {
  readonly key: string;
  readonly name: string;
  readonly total: number;
  readonly response: ReportRate | null;
  readonly field: ReportRate;
  readonly resolution: ReportRate;
}

/** Taxa de um relógio com chave e rótulo, para resumos e cartões. */
export type ReportClockRate = ReportRate & { readonly key: ReportClock; readonly label: string };

/** View model da tela de relatórios (e do painel). */
export interface ManagerReport {
  readonly total: number;
  readonly clocks: readonly ReportClockRate[];
  readonly clients: readonly ReportRow[];
  readonly technicians: readonly ReportRow[];
  /** Texto do backend quando não há chamados encerrados no período. */
  readonly emptyMessage: string | null;
}

/** Rótulo de cada relógio, na ordem de exibição. */
export const REPORT_CLOCK_LABELS: Readonly<Record<ReportClock, string>> = {
  response: 'Resposta',
  field: 'Atendimento em campo',
  resolution: 'Resolução',
};

const CLOCK_BY_TYPE: Readonly<Record<TipoRelogio, ReportClock>> = {
  RESPOSTA: 'response',
  CAMPO: 'field',
  RESOLUCAO: 'resolution',
};
const CLOCK_ORDER: readonly ReportClock[] = ['response', 'field', 'resolution'];
const NO_DATA: ReportRate = { total: 0, fulfilled: 0, violated: 0, percentage: 0 };

/** Formata o percentual com 2 casas e vírgula: 66.67 vira "66,67". */
export function formatReportPercent(value: number): string {
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Converte a resposta de `GET /api/relatorios/sla` no view model da tela. */
export function toManagerReport(resposta: RelatorioSla): ManagerReport {
  const clocks = clockRates(resposta.geral);
  const clients = resposta.porCliente.map((g) => toRow(g.clienteId, g.razaoSocial, g.relogios));
  const technicians = resposta.porTecnico.map((g) =>
    toRow(g.tecnicoSub ?? 'sem-tecnico', g.nome, g.relogios),
  );
  return {
    total: Math.max(0, ...clocks.map((c) => c.total)),
    clocks,
    clients,
    technicians,
    emptyMessage: resposta.mensagemSemResultados,
  };
}

function toRate(relogio: RelogioRelatorio): ReportRate {
  const { cumpridos, violados, percentual } = relogio.metricas;
  return {
    total: cumpridos + violados,
    fulfilled: cumpridos,
    violated: violados,
    percentage: percentual,
  };
}

function ratesByClock(
  relogios: readonly RelogioRelatorio[],
): Partial<Record<ReportClock, ReportRate>> {
  const rates: Partial<Record<ReportClock, ReportRate>> = {};
  for (const relogio of relogios) rates[CLOCK_BY_TYPE[relogio.tipo]] = toRate(relogio);
  return rates;
}

/** Taxas por relógio na ordem de exibição; relógios sem apuração ficam de fora. */
export function clockRates(relogios: readonly RelogioRelatorio[]): ReportClockRate[] {
  const rates = ratesByClock(relogios);
  return CLOCK_ORDER.flatMap((key) => {
    const rate = rates[key];
    return rate ? [{ key, label: REPORT_CLOCK_LABELS[key], ...rate }] : [];
  });
}

function toRow(key: string, name: string, relogios: readonly RelogioRelatorio[]): ReportRow {
  const { response, field = NO_DATA, resolution = NO_DATA } = ratesByClock(relogios);
  return {
    key,
    name,
    total: Math.max(response?.total ?? 0, field.total, resolution.total),
    response: response ?? null,
    field,
    resolution,
  };
}
