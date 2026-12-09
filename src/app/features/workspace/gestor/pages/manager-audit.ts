import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon, LucideLockKeyhole } from '@lucide/angular';
import { AuditoriaApi } from '@app/core/api/auditoria.api';
import { mensagemErro } from '@app/core/api/erros';
import { EntidadeAuditada, FiltroAuditoria } from '@app/core/api/modelos';
import { UsuariosApi } from '@app/core/api/usuarios.api';
import { ButtonSecondary } from '@app/shared/ui/button';
import { Select } from '@app/shared/ui/input/select.directive';
import { WORKSPACE_ICONS } from '../../data/workspace-icons';
import { WorkspaceLoadingState } from '../../components/workspace-loading-state';
import { ManagerAuditOperationBadge } from '../components/manager-audit-operation-badge';
import { ManagerEmptyState } from '../components/manager-empty-state';
import { ManagerPageHeader } from '../components/manager-page-header';
import {
  ManagerLabel,
  ManagerPanel,
  ManagerSectionHeading,
  ManagerTextAction,
} from '../components/manager-surface.directive';
import {
  ManagerTable,
  ManagerTableBody,
  ManagerTableHead,
} from '../components/manager-table.directive';
import { ManagerTicketBadge } from '../components/manager-ticket-badge';
import {
  AUDIT_ENTITIES,
  AUDIT_OPERATIONS,
  AuditPeriod,
  AuditRow,
  auditPeriodStart,
  toAuditRow,
} from '../data/manager-audit';
import { ROLE_LABEL } from '../data/user-store';

const PAGE_SIZE = 6;

@Component({
  selector: 'app-manager-audit',
  imports: [
    RouterLink,
    LucideDynamicIcon,
    ButtonSecondary,
    Select,
    ManagerPageHeader,
    ManagerPanel,
    ManagerSectionHeading,
    ManagerLabel,
    ManagerTextAction,
    ManagerTable,
    ManagerTableBody,
    ManagerTableHead,
    ManagerAuditOperationBadge,
    ManagerTicketBadge,
    ManagerEmptyState,
    WorkspaceLoadingState,
  ],
  templateUrl: './manager-audit.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class ManagerAudit {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly api = inject(AuditoriaApi);
  private readonly usuarios = inject(UsuariosApi);
  private returnTarget: HTMLElement | null = null;
  protected readonly icons = WORKSPACE_ICONS;
  protected readonly lockIcon = LucideLockKeyhole;
  protected readonly operations = AUDIT_OPERATIONS;
  protected readonly entityOptions = Object.entries(AUDIT_ENTITIES).map(([key, label]) => ({
    key,
    label,
  }));
  /** `all`, `SISTEMA` ou o `sub` de um usuário. */
  protected readonly actor = signal<string>('all');
  protected readonly entity = signal<EntidadeAuditada | 'all'>('all');
  protected readonly period = signal<AuditPeriod>('last30');
  protected readonly pageIndex = signal(0);
  protected readonly selectedId = signal<string | null>(null);

  /** Todos os usuários: alimentam o filtro e o nome dos técnicos citados nos registros. */
  private readonly users = rxResource({ stream: () => this.usuarios.listar({ sort: 'nome,asc' }) });
  protected readonly actorOptions = computed(() =>
    (this.users.value() ?? []).map((u) => ({
      key: u.sub,
      label: `${u.nome} · ${ROLE_LABEL[u.perfil]}`,
    })),
  );
  private readonly names = computed(
    () => new Map((this.users.value() ?? []).map((u) => [u.sub, u.nome] as const)),
  );

  protected readonly data = rxResource({
    params: () => ({
      actor: this.actor(),
      entity: this.entity(),
      period: this.period(),
      page: this.pageIndex(),
    }),
    stream: ({ params }) => {
      const filtro: FiltroAuditoria = {
        de: auditPeriodStart(params.period, new Date()),
        entidade: params.entity === 'all' ? undefined : params.entity,
      };
      if (params.actor === 'SISTEMA') filtro.atorTipo = 'SISTEMA';
      else if (params.actor !== 'all') filtro.ator = params.actor;
      return this.api.consultar(filtro, params.page, PAGE_SIZE);
    },
  });
  protected readonly loading = computed(() => this.data.isLoading());
  protected readonly loadError = computed(() =>
    this.data.error() ? mensagemErro(this.data.error()) : null,
  );
  protected readonly pageRecords = computed<readonly AuditRow[]>(() =>
    this.data.hasValue()
      ? this.data.value().content.map((record) => toAuditRow(record, this.names()))
      : [],
  );
  protected readonly total = computed(() =>
    this.data.hasValue() ? this.data.value().page.totalElements : 0,
  );
  // Guarda o total de páginas enquanto a próxima carrega, para os botões de paginação não piscarem.
  private readonly lastMeta = linkedSignal<number | undefined, number>({
    source: () => (this.data.hasValue() ? this.data.value().page.totalPages : undefined),
    computation: (pages, previous) => pages ?? previous?.value ?? 0,
  });
  protected readonly pageCount = computed(() => this.lastMeta());
  protected readonly selectedRecord = computed<AuditRow | null>(
    () =>
      this.pageRecords().find((record) => record.id === this.selectedId()) ??
      this.pageRecords()[0] ??
      null,
  );
  protected readonly firstResult = computed(() =>
    this.total() ? this.pageIndex() * PAGE_SIZE + 1 : 0,
  );
  protected readonly lastResult = computed(() =>
    Math.min((this.pageIndex() + 1) * PAGE_SIZE, this.total()),
  );
  protected readonly hasFilters = computed(
    () => this.actor() !== 'all' || this.entity() !== 'all' || this.period() !== 'last30',
  );

  protected changeActor(event: Event): void {
    this.actor.set((event.target as HTMLSelectElement).value);
    this.resetPage();
  }
  protected changeEntity(event: Event): void {
    this.entity.set((event.target as HTMLSelectElement).value as EntidadeAuditada | 'all');
    this.resetPage();
  }
  protected changePeriod(event: Event): void {
    this.period.set((event.target as HTMLSelectElement).value as AuditPeriod);
    this.resetPage();
  }
  protected clearFilters(): void {
    this.actor.set('all');
    this.entity.set('all');
    this.period.set('last30');
    this.resetPage();
    this.document.getElementById('audit-actor')?.focus();
  }
  protected changePage(direction: -1 | 1): void {
    const next = this.pageIndex() + direction;
    if (this.loading() || next < 0 || next >= this.pageCount()) return;
    this.pageIndex.set(next);
    this.selectedId.set(null);
    this.returnTarget = null;
    const focusId =
      direction === 1
        ? next + 1 >= this.pageCount()
          ? 'audit-previous'
          : 'audit-next'
        : next === 0
          ? 'audit-next'
          : 'audit-previous';
    afterNextRender(() => this.document.getElementById(focusId)?.focus(), {
      injector: this.injector,
    });
  }
  protected selectRecord(record: AuditRow, trigger: HTMLElement): void {
    this.selectedId.set(record.id);
    this.returnTarget = trigger;
    if (this.document.defaultView?.matchMedia('(max-width: 1279px)').matches) {
      afterNextRender(() => this.document.getElementById('audit-detail-heading')?.focus(), {
        injector: this.injector,
      });
    }
  }
  protected returnToList(): void {
    const prefix = this.document.defaultView?.matchMedia('(min-width: 768px)').matches
      ? 'audit-table-'
      : 'audit-mobile-';
    const fallback = this.document.getElementById(`${prefix}${this.selectedRecord()?.id}`);
    (this.returnTarget?.getClientRects().length ? this.returnTarget : fallback)?.focus();
  }
  protected recordLabel(record: AuditRow): string {
    return `Ver registro: ${AUDIT_OPERATIONS[record.operation].label}, ${record.entity.label}, ${record.date} às ${record.time}`;
  }
  private resetPage(): void {
    this.pageIndex.set(0);
    this.selectedId.set(null);
    this.returnTarget = null;
  }
}
