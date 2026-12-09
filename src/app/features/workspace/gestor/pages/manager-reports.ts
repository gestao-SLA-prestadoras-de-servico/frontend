import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { RouterLink } from '@angular/router';
import { ButtonSecondary } from '@app/shared/ui/button';
import { ManagerMetricCard, ManagerMetricIcon } from '../components/manager-metric-card';
import { ManagerPageHeader } from '../components/manager-page-header';
import { ManagerSlaReportTable } from '../components/manager-sla-report-table';
import { ManagerEmptyState } from '../components/manager-empty-state';
import {
  ManagerLabel,
  ManagerPanel,
  ManagerTextAction,
} from '../components/manager-surface.directive';
import { Select } from '@app/shared/ui/input/select.directive';
import { ManagerSlaSummary } from '../components/manager-sla-summary';
import { ManagerReportExport } from '../components/manager-report-export';
import { CadastroApi } from '@app/core/api/cadastro.api';
import { mensagemErro } from '@app/core/api/erros';
import { FiltrosRelatorio } from '@app/core/api/modelos';
import { RelatoriosApi } from '@app/core/api/relatorios.api';
import { UsuariosApi } from '@app/core/api/usuarios.api';
import { formatReportPercent, toManagerReport } from '../data/manager-report';
import { reportPeriods, reportRange } from '../data/manager-report-period';
import { WorkspaceLoadingState } from '../../components/workspace-loading-state';

interface ReportFilterState {
  readonly period: string;
  /** ID do cliente; vazio = todos. */
  readonly clienteId: string;
  /** `sub` do técnico; vazio = todos. */
  readonly tecnicoSub: string;
}

@Component({
  selector: 'app-manager-reports',
  imports: [
    RouterLink,
    ButtonSecondary,
    ManagerPageHeader,
    ManagerMetricCard,
    ManagerSlaReportTable,
    ManagerEmptyState,
    ManagerLabel,
    ManagerPanel,
    ManagerTextAction,
    Select,
    ManagerSlaSummary,
    ManagerReportExport,
    WorkspaceLoadingState,
  ],
  templateUrl: './manager-reports.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class ManagerReports {
  private readonly document = inject(DOCUMENT);
  private readonly relatorios = inject(RelatoriosApi);
  private readonly cadastro = inject(CadastroApi);
  private readonly usuarios = inject(UsuariosApi);
  protected readonly periods = reportPeriods();
  private readonly defaults: ReportFilterState = {
    period: this.periods[0].key,
    clienteId: '',
    tecnicoSub: '',
  };
  protected readonly filters = signal<ReportFilterState>(this.defaults);
  protected readonly clients = rxResource({ stream: () => this.cadastro.clientes() });
  protected readonly technicians = rxResource({ stream: () => this.usuarios.tecnicos() });
  /** Parâmetros enviados à API (também usados na exportação). */
  protected readonly query = computed<FiltrosRelatorio>(() => {
    const { period, clienteId, tecnicoSub } = this.filters();
    return { ...reportRange(period), clienteId, tecnicoSub };
  });
  protected readonly data = rxResource({
    params: this.query,
    stream: ({ params }) => this.relatorios.sla(params).pipe(map(toManagerReport)),
  });
  protected readonly report = computed(() => this.data.value());
  protected readonly erro = computed(() =>
    this.data.error() ? mensagemErro(this.data.error()) : null,
  );
  protected readonly isEmpty = computed(() => {
    const report = this.report();
    return !!report && !report.total && !report.clients.length && !report.technicians.length;
  });
  protected readonly periodLabel = computed(
    () => this.periods.find((period) => period.key === this.filters().period)?.label ?? '',
  );
  protected readonly hasFilters = computed(() => {
    const { period, clienteId, tecnicoSub } = this.filters();
    return period !== this.defaults.period || !!clienteId || !!tecnicoSub;
  });
  protected readonly filterSummary = computed(() => {
    const { clienteId, tecnicoSub } = this.filters();
    const client = this.clients.value()?.find((c) => c.id === clienteId)?.razaoSocial;
    const technician = this.technicians.value()?.find((t) => t.sub === tecnicoSub)?.nome;
    return [
      this.periodLabel(),
      clienteId ? (client ?? 'Cliente selecionado') : 'Todos os clientes',
      tecnicoSub ? (technician ?? 'Técnico selecionado') : 'Todos os técnicos',
    ].join(' · ');
  });
  protected readonly format = formatReportPercent;
  protected readonly clockIcons: Record<string, ManagerMetricIcon> = {
    response: 'triage',
    field: 'service',
    resolution: 'resolved',
  };
  protected changeFilter(key: keyof ReportFilterState, event: Event): void {
    this.filters.update((current) => ({
      ...current,
      [key]: (event.target as HTMLSelectElement).value,
    }));
  }
  protected clearFilters(): void {
    this.filters.set(this.defaults);
    this.document.getElementById('report-period')?.focus();
  }
}
