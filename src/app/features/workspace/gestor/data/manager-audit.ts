import {
  EntidadeAuditada,
  EstadoChamado,
  OperacaoAuditada,
  Papel,
  RegistroAuditoria,
} from '@app/core/api/modelos';

export type AuditTone = 'neutral' | 'blue' | 'green' | 'danger';
export type AuditPeriod = 'last7' | 'last30' | 'all';

export const AUDIT_OPERATIONS: Record<OperacaoAuditada, { label: string; tone: AuditTone }> = {
  ABERTURA_CHAMADO: { label: 'Abertura de chamado', tone: 'neutral' },
  PRIMEIRO_POSICIONAMENTO: { label: 'Primeiro posicionamento', tone: 'neutral' },
  MUDANCA_ESTADO: { label: 'Mudança de estado', tone: 'neutral' },
  ALTERACAO_PRIORIDADE: { label: 'Alteração de prioridade', tone: 'neutral' },
  ATRIBUICAO: { label: 'Atribuição de técnico', tone: 'blue' },
  REATRIBUICAO: { label: 'Reatribuição de técnico', tone: 'blue' },
  TRANSFERENCIA_POR_INATIVACAO: { label: 'Transferência por inativação', tone: 'blue' },
  REABERTURA: { label: 'Reabertura', tone: 'blue' },
  CANCELAMENTO: { label: 'Cancelamento', tone: 'danger' },
  VALIDACAO_AUTOMATICA: { label: 'Validação automática', tone: 'green' },
  ALTERACAO_POLITICA: { label: 'Alteração de política', tone: 'neutral' },
  ENVIO_EVIDENCIA: { label: 'Envio de evidência', tone: 'neutral' },
  REPROCESSAMENTO: { label: 'Reprocessamento de evidência', tone: 'neutral' },
  EXPURGO_EVIDENCIA: { label: 'Expurgo de evidência', tone: 'neutral' },
  ALTERACAO_PREFERENCIA_NOTIFICACAO: { label: 'Preferência de notificação', tone: 'neutral' },
  CADASTRO_USUARIO: { label: 'Cadastro de usuário', tone: 'neutral' },
  INATIVACAO_USUARIO: { label: 'Inativação de usuário', tone: 'neutral' },
};

/** Plural, para o filtro. */
export const AUDIT_ENTITIES: Record<EntidadeAuditada, string> = {
  CHAMADO: 'Chamados',
  CONTRATO: 'Contratos',
  USUARIO: 'Usuários',
  POLITICA_SLA: 'Políticas de SLA',
  EVIDENCIA: 'Evidências',
  PREFERENCIA_NOTIFICACAO: 'Preferências de notificação',
};

const ENTITY_SINGULAR: Record<EntidadeAuditada, string> = {
  CHAMADO: 'Chamado',
  CONTRATO: 'Contrato',
  USUARIO: 'Usuário',
  POLITICA_SLA: 'Política de SLA',
  EVIDENCIA: 'Evidência',
  PREFERENCIA_NOTIFICACAO: 'Preferência de notificação',
};

const ROLE_LABEL: Record<Papel, string> = {
  GESTOR: 'Gestor',
  TECNICO: 'Técnico',
  CLIENTE: 'Cliente',
};

const PRIORITY_LABEL: Record<string, string> = { ALTA: 'Alta', NORMAL: 'Normal' };
const STATES: readonly string[] = [
  'ABERTO',
  'ATRIBUIDO',
  'EM_ATENDIMENTO',
  'RESOLVIDO',
  'ENCERRADO',
  'CANCELADO',
];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DAY = 24 * 60 * 60 * 1000;

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "05 nov 2026" e "15h31", sempre no horário de Brasília, como o resto do sistema. */
export function formatAuditDate(iso: string): { date: string; time: string } {
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts['day']} ${MONTHS[Number(parts['month']) - 1]} ${parts['year']}`,
    time: `${parts['hour']}h${parts['minute']}`,
  };
}

/** Início da janela do filtro de período; "all" não limita. */
export function auditPeriodStart(period: AuditPeriod, now: Date): string | undefined {
  if (period === 'all') return undefined;
  return new Date(now.getTime() - (period === 'last7' ? 7 : 30) * DAY).toISOString();
}

export interface AuditRow {
  readonly id: string;
  readonly occurredAt: string;
  readonly date: string;
  readonly time: string;
  readonly operation: OperacaoAuditada;
  readonly actor: { readonly name: string; readonly role: string; readonly sub: string | null };
  readonly entity: { readonly kind: EntidadeAuditada; readonly id: string; readonly label: string };
  readonly ticket: { readonly id: string; readonly label: string } | null;
  readonly summary: string;
  readonly reason: string | null;
  readonly transition: { readonly from: EstadoChamado; readonly to: EstadoChamado } | null;
}

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value : null;

function state(value: unknown): EstadoChamado | null {
  return typeof value === 'string' && STATES.includes(value) ? (value as EstadoChamado) : null;
}

/** `names`: nome de cada usuário pelo `sub`, para os técnicos citados dentro de `dados`. */
export function toAuditRow(
  record: RegistroAuditoria,
  names: ReadonlyMap<string, string>,
): AuditRow {
  const { date, time } = formatAuditDate(record.ocorridoEm);
  const dados = record.dados;
  const person = (sub: unknown) =>
    typeof sub === 'string' ? (names.get(sub) ?? 'técnico não identificado') : '—';
  const from = state(dados['de']);
  const to = state(dados['para']);
  const entityLabel =
    record.entidade.rotulo ??
    `${ENTITY_SINGULAR[record.entidade.tipo]} ${record.entidade.id.slice(0, 8)}`;
  let summary = AUDIT_OPERATIONS[record.operacao].label + '.';
  switch (record.operacao) {
    case 'MUDANCA_ESTADO':
      summary = 'Mudança do estado do chamado.';
      break;
    case 'REABERTURA':
      summary = 'Chamado reaberto pelo cliente após a resolução.';
      break;
    case 'ALTERACAO_PRIORIDADE':
      summary = `Prioridade alterada de ${PRIORITY_LABEL[String(dados['anterior'])] ?? '—'} para ${PRIORITY_LABEL[String(dados['nova'])] ?? '—'}.`;
      break;
    case 'ATRIBUICAO':
      summary = `Chamado atribuído a ${person(dados['tecnico'])}.`;
      break;
    case 'REATRIBUICAO':
    case 'TRANSFERENCIA_POR_INATIVACAO':
      summary = `Chamado passou de ${person(dados['anterior'])} para ${person(dados['novo'])}.`;
      break;
    case 'CANCELAMENTO':
      summary = 'Chamado cancelado pelo gestor.';
      break;
    case 'ABERTURA_CHAMADO':
      summary = 'Chamado aberto pelo cliente.';
      break;
    case 'VALIDACAO_AUTOMATICA':
      summary = 'Chamado encerrado pela rotina de validação automática.';
      break;
    case 'EXPURGO_EVIDENCIA':
      summary = 'Arquivo da evidência removido ao fim da retenção; os metadados permanecem.';
      break;
    case 'REPROCESSAMENTO':
      summary = 'Evidência com falha enviada para novo processamento.';
      break;
    case 'ENVIO_EVIDENCIA':
      summary = 'Evidência enviada ao atendimento.';
      break;
    case 'ALTERACAO_PREFERENCIA_NOTIFICACAO':
      summary = `Notificações deste chamado ${dados['ativa'] === false ? 'desativadas' : 'ativadas'}.`;
      break;
    case 'CADASTRO_USUARIO':
      summary = `Usuário cadastrado com o perfil ${ROLE_LABEL[dados['perfil'] as Papel] ?? '—'}.`;
      break;
    case 'INATIVACAO_USUARIO':
      summary = 'Usuário inativado; o registro foi preservado.';
      break;
    case 'ALTERACAO_POLITICA':
      summary = 'Política de SLA do contrato alterada.';
      break;
    case 'PRIMEIRO_POSICIONAMENTO':
      summary = 'Primeiro posicionamento do gestor registrado.';
      break;
  }
  return {
    id: record.id,
    occurredAt: record.ocorridoEm,
    date,
    time,
    operation: record.operacao,
    actor:
      record.ator.tipo === 'SISTEMA'
        ? { name: 'Sistema', role: 'Rotina automática', sub: null }
        : {
            name: record.ator.nome ?? 'Usuário removido',
            role: record.ator.perfil ? ROLE_LABEL[record.ator.perfil] : '—',
            sub: record.ator.sub,
          },
    entity: { kind: record.entidade.tipo, id: record.entidade.id, label: entityLabel },
    ticket: record.chamado
      ? { id: record.chamado.id, label: `#${record.chamado.numero} · ${record.chamado.titulo}` }
      : null,
    summary,
    reason: text(dados['justificativa']) ?? text(dados['motivo']),
    transition: from && to ? { from, to } : null,
  };
}
