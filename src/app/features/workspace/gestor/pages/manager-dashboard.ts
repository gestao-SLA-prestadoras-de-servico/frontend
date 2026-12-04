import {
  ManagerTable,
  ManagerTableHead,
  ManagerTableBody,
} from '../components/manager-table.directive';
import { ManagerPageHeader } from '../components/manager-page-header';
import {
  ManagerPanel,
  ManagerSectionHeading,
  ManagerTextAction,
} from '../components/manager-surface.directive';
import { ButtonPrimary } from '@app/shared/ui/button';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { WORKSPACE_ICONS } from '../../data/workspace-icons';
import { CadastroApi } from '@app/core/api/cadastro.api';
import { ChamadosApi } from '@app/core/api/chamados.api';
import { mensagemErro } from '@app/core/api/erros';
import { UsuariosApi } from '@app/core/api/usuarios.api';
import { PainelApi } from '@app/core/api/painel.api';
import { PainelGestor } from '@app/core/api/modelos';
import {
  ATTENTION_LIMIT,
  nonFinalizedCount,
  toIndicators,
  toActivity,
  toMonthlyClocks,
  toStatusBreakdown,
} from '../data/manager-dashboard';
import { loadAttentionTickets } from '../data/manager-ticket';
import { ManagerActivityChart } from '../components/manager-activity-chart';
import { ManagerMetricCard } from '../components/manager-metric-card';
import { ManagerSlaHealth } from '../components/manager-sla-health';
import { ManagerTeamWorkload } from '../components/manager-team-workload';
import { ManagerTicketBadge } from '../components/manager-ticket-badge';
import { ManagerTicketClocks } from '../components/manager-ticket-clocks';
import { ManagerSlaSummary } from '../components/manager-sla-summary';

/** Só para dar forma aos cartões enquanto o painel carrega. */
const EMPTY_PAINEL: PainelGestor = {
  geradoEm: '',
  violacoes: { chamados: 0, porRelogio: [] },
  porEstado: [],
  aguardandoTriagem: 0,
  cargaPorTecnico: [],
  cumprimento30Dias: { inicio: '', fim: '' },
  atividade: [],
};

@Component({
  selector: 'app-manager-dashboard',
  imports: [
    DatePipe,
    RouterLink,
    LucideDynamicIcon,
    ManagerActivityChart,
    ManagerMetricCard,
    ManagerSlaSummary,
    ManagerSlaHealth,
    ManagerTeamWorkload,
    ManagerTicketBadge,
    ManagerTicketClocks,
    ButtonPrimary,
    ManagerPanel,
    ManagerSectionHeading,
    ManagerTextAction,
    ManagerPageHeader,
    ManagerTable,
    ManagerTableHead,
    ManagerTableBody,
  ],
  templateUrl: './manager-dashboard.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class ManagerDashboard {
  private readonly painelApi = inject(PainelApi);
  private readonly chamados = inject(ChamadosApi);
  private readonly usuarios = inject(UsuariosApi);
  private readonly cadastro = inject(CadastroApi);
  protected readonly icons = WORKSPACE_ICONS;
  protected readonly painel = rxResource({ stream: () => this.painelApi.obter() });
  /** Só as primeiras linhas dos não finalizados; a fila inteira fica na tela de chamados. */
  protected readonly attention = rxResource({
    stream: () =>
      loadAttentionTickets(this.chamados, this.usuarios, this.cadastro, ATTENTION_LIMIT),
  });
  protected readonly loadError = computed(() =>
    this.painel.error() ? mensagemErro(this.painel.error()) : null,
  );
  protected readonly attentionError = computed(() =>
    this.attention.error() ? mensagemErro(this.attention.error()) : null,
  );
  protected readonly attentionTickets = computed(() => this.attention.value() ?? []);

  protected readonly indicators = computed(() => {
    const painel = this.painel.value();
    return painel
      ? toIndicators(painel)
      : toIndicators(EMPTY_PAINEL).map((indicator) => ({ ...indicator, value: '—' }));
  });
  protected readonly statusBreakdown = computed(() => {
    const painel = this.painel.value();
    return painel ? toStatusBreakdown(painel) : [];
  });
  protected readonly nonFinalizedCount = computed(() => {
    const painel = this.painel.value();
    return painel ? nonFinalizedCount(painel) : 0;
  });
  protected readonly violatedCount = computed(() => this.painel.value()?.violacoes.chamados ?? 0);
  protected readonly monthlyClocks = computed(() => {
    const painel = this.painel.value();
    return painel ? toMonthlyClocks(painel) : [];
  });
  protected readonly workload = computed(() => this.painel.value()?.cargaPorTecnico ?? []);
  protected readonly activity = computed(() => {
    const painel = this.painel.value();
    return painel ? toActivity(painel) : [];
  });
}
