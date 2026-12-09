import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideDynamicIcon, LucideRotateCcw } from '@lucide/angular';
import { OperacaoAuditada } from '@app/core/api/modelos';
import { WORKSPACE_ICONS } from '../../data/workspace-icons';
import { AUDIT_OPERATIONS } from '../data/manager-audit';

const OPERATION_ICONS = {
  ABERTURA_CHAMADO: WORKSPACE_ICONS.tickets,
  PRIMEIRO_POSICIONAMENTO: WORKSPACE_ICONS.service,
  MUDANCA_ESTADO: WORKSPACE_ICONS.service,
  ALTERACAO_PRIORIDADE: WORKSPACE_ICONS.chevron,
  ATRIBUICAO: WORKSPACE_ICONS.users,
  REATRIBUICAO: WORKSPACE_ICONS.users,
  TRANSFERENCIA_POR_INATIVACAO: WORKSPACE_ICONS.users,
  REABERTURA: LucideRotateCcw,
  CANCELAMENTO: WORKSPACE_ICONS.tickets,
  VALIDACAO_AUTOMATICA: WORKSPACE_ICONS.audit,
  ALTERACAO_POLITICA: WORKSPACE_ICONS.sla,
  ENVIO_EVIDENCIA: WORKSPACE_ICONS.image,
  REPROCESSAMENTO: WORKSPACE_ICONS.image,
  EXPURGO_EVIDENCIA: WORKSPACE_ICONS.image,
  ALTERACAO_PREFERENCIA_NOTIFICACAO: WORKSPACE_ICONS.audit,
  CADASTRO_USUARIO: WORKSPACE_ICONS.add,
  INATIVACAO_USUARIO: WORKSPACE_ICONS.users,
} satisfies Record<OperacaoAuditada, object>;

@Component({
  selector: 'app-manager-audit-operation-badge',
  imports: [LucideDynamicIcon],
  template: `<span
    class="inline-flex min-h-7 items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-semibold leading-snug"
    [class]="tones[operation().tone]"
    ><svg class="size-3.5 shrink-0" [lucideIcon]="icons[value()]" aria-hidden="true"></svg
    >{{ operation().label }}</span
  >`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex min-w-0' },
})
export class ManagerAuditOperationBadge {
  readonly value = input.required<OperacaoAuditada>();
  protected readonly operation = computed(() => AUDIT_OPERATIONS[this.value()]);
  protected readonly icons = OPERATION_ICONS;
  protected readonly tones = {
    neutral: 'bg-bg text-ink2',
    blue: 'bg-pri-bg text-pri-d',
    danger: 'bg-danger-bg text-danger',
    green: 'bg-grn-bg text-grn-t',
  };
}
