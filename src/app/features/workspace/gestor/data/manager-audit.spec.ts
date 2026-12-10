import { RegistroAuditoria } from '@app/core/api/modelos';
import {
  AUDIT_ENTITIES,
  AUDIT_OPERATIONS,
  auditPeriodStart,
  formatAuditDate,
  toAuditRow,
} from './manager-audit';

// Espelha `OperacaoAuditada` e `EntidadeAuditada` do backend: operação nova no backend precisa de
// rótulo aqui, e este teste lista o que a tela conhece.
const OPERACOES_DO_BACKEND = [
  'MUDANCA_ESTADO',
  'ALTERACAO_PRIORIDADE',
  'ATRIBUICAO',
  'REATRIBUICAO',
  'TRANSFERENCIA_POR_INATIVACAO',
  'REABERTURA',
  'ALTERACAO_POLITICA',
  'ENVIO_EVIDENCIA',
  'REPROCESSAMENTO',
  'CANCELAMENTO',
  'VALIDACAO_AUTOMATICA',
  'EXPURGO_EVIDENCIA',
  'ALTERACAO_PREFERENCIA_NOTIFICACAO',
  'CADASTRO_USUARIO',
  'INATIVACAO_USUARIO',
  'ABERTURA_CHAMADO',
  'PRIMEIRO_POSICIONAMENTO',
];
const ENTIDADES_DO_BACKEND = [
  'CHAMADO',
  'CONTRATO',
  'USUARIO',
  'POLITICA_SLA',
  'EVIDENCIA',
  'PREFERENCIA_NOTIFICACAO',
];

const base: RegistroAuditoria = {
  id: 'r1',
  ocorridoEm: '2026-11-05T18:31:00Z',
  ator: { tipo: 'USUARIO', sub: 'sub-1', nome: 'Bruno Gestor', perfil: 'GESTOR' },
  operacao: 'MUDANCA_ESTADO',
  entidade: { tipo: 'CHAMADO', id: 'c1c1c1c1-0000', rotulo: '#1042' },
  chamado: { id: 'c1', numero: 1042, titulo: 'Falha na climatização' },
  dados: {},
};

describe('Trilha de auditoria: apresentação', () => {
  it('tem rótulo para toda operação e entidade do backend', () => {
    expect(Object.keys(AUDIT_OPERATIONS).sort()).toEqual([...OPERACOES_DO_BACKEND].sort());
    expect(Object.keys(AUDIT_ENTITIES).sort()).toEqual([...ENTIDADES_DO_BACKEND].sort());
  });

  it('formata data e hora no horário de Brasília', () => {
    expect(formatAuditDate('2026-11-05T18:31:00Z')).toEqual({ date: '05 nov 2026', time: '15h31' });
    // 02:30 UTC ainda é o dia anterior em Brasília
    expect(formatAuditDate('2026-11-06T02:30:00Z')).toEqual({ date: '05 nov 2026', time: '23h30' });
  });

  it('calcula o início do período e não limita em "todo o histórico"', () => {
    const now = new Date('2026-12-09T12:00:00Z');
    expect(auditPeriodStart('last7', now)).toBe('2026-12-02T12:00:00.000Z');
    expect(auditPeriodStart('last30', now)).toBe('2026-11-09T12:00:00.000Z');
    expect(auditPeriodStart('all', now)).toBeUndefined();
  });

  it('monta transição, justificativa e chamado de uma reabertura', () => {
    const row = toAuditRow(
      {
        ...base,
        operacao: 'REABERTURA',
        dados: { justificativa: 'Voltou a falhar', de: 'RESOLVIDO', para: 'ATRIBUIDO' },
      },
      new Map(),
    );
    expect(row.transition).toEqual({ from: 'RESOLVIDO', to: 'ATRIBUIDO' });
    expect(row.reason).toBe('Voltou a falhar');
    expect(row.ticket).toEqual({ id: 'c1', label: '#1042 · Falha na climatização' });
    expect(row.entity.label).toBe('#1042');
    expect(row.actor).toEqual({ name: 'Bruno Gestor', role: 'Gestor', sub: 'sub-1' });
  });

  it('resolve o técnico citado em dados pelo sub e descreve a prioridade', () => {
    const names = new Map([['t1', 'Ana Técnica']]);
    expect(
      toAuditRow({ ...base, operacao: 'ATRIBUICAO', dados: { tecnico: 't1' } }, names).summary,
    ).toBe('Chamado atribuído a Ana Técnica.');
    expect(
      toAuditRow(
        { ...base, operacao: 'ALTERACAO_PRIORIDADE', dados: { anterior: 'NORMAL', nova: 'ALTA' } },
        names,
      ).summary,
    ).toBe('Prioridade alterada de Normal para Alta.');
  });

  it('mostra o sistema e o usuário removido sem inventar nome', () => {
    const sistema = toAuditRow(
      { ...base, ator: { tipo: 'SISTEMA', sub: null, nome: null, perfil: null } },
      new Map(),
    );
    expect(sistema.actor).toEqual({ name: 'Sistema', role: 'Rotina automática', sub: null });
    const removido = toAuditRow(
      { ...base, ator: { tipo: 'USUARIO', sub: 's', nome: null, perfil: 'TECNICO' } },
      new Map(),
    );
    expect(removido.actor.name).toBe('Usuário removido');
    expect(toAuditRow({ ...base, chamado: null }, new Map()).ticket).toBeNull();
  });

  it('cai no tipo e no começo do id quando a entidade não tem rótulo', () => {
    const row = toAuditRow(
      { ...base, entidade: { tipo: 'POLITICA_SLA', id: 'abcdef12-3456', rotulo: null } },
      new Map(),
    );
    expect(row.entity.label).toBe('Política de SLA abcdef12');
  });
});
