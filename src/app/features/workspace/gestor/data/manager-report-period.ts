/** Mês do filtro; `key` é `AAAA-MM`. */
export interface ReportPeriod {
  readonly key: string;
  readonly label: string;
}

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
const FORTALEZA_OFFSET_MS = -3 * 60 * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, '0');

/** Mês atual (America/Fortaleza, -03:00 fixo) e os 11 anteriores, do mais novo ao mais antigo. */
export function reportPeriods(now: Date = new Date()): ReportPeriod[] {
  const local = new Date(now.getTime() + FORTALEZA_OFFSET_MS);
  const base = local.getUTCFullYear() * 12 + local.getUTCMonth();
  return Array.from({ length: 12 }, (_, i) => {
    const index = base - i;
    const year = Math.floor(index / 12);
    const month = index % 12;
    return { key: `${year}-${pad(month + 1)}`, label: `${MESES[month]} de ${year}` };
  });
}

/** `inicio` no dia 1 às 00:00:00 e `fim` no último dia às 23:59:59, ambos em -03:00. */
export function reportRange(key: string): { inicio: string; fim: string } {
  const [year, month] = key.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = `${year}-${pad(month)}`;
  return { inicio: `${prefix}-01T00:00:00-03:00`, fim: `${prefix}-${pad(lastDay)}T23:59:59-03:00` };
}
