import {
  ManagerPanel,
  ManagerSectionHeading,
  ManagerTextAction,
} from './manager-surface.directive';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CargaTecnico } from '@app/core/api/modelos';
import { toTechnicianLoads } from '../data/manager-dashboard';

/** Chamados não finalizados por técnico ativo (`cargaPorTecnico` de `GET /api/painel`). */
@Component({
  selector: 'app-manager-team-workload',
  imports: [RouterLink, ManagerPanel, ManagerSectionHeading, ManagerTextAction],
  template: `
    <section appManagerPanel aria-labelledby="workload-heading">
      <h2 appManagerSectionHeading id="workload-heading">Carga da equipe</h2>
      <p class="mt-1 text-[13px] leading-5 text-ink3">Chamados não finalizados por técnico ativo</p>
      @if (loading() && !technicians().length) {
        <p class="mt-5 text-sm text-ink2" role="status">Carregando equipe…</p>
      } @else {
        <ul class="mt-5 divide-y divide-line">
          @for (technician of technicians(); track technician.id) {
            <li class="flex items-start gap-3 py-4 first:pt-0">
              <span
                class="grid size-9 shrink-0 place-items-center rounded-full bg-pri-bg text-xs font-semibold text-pri-d"
                aria-hidden="true"
                >{{ technician.initials }}</span
              >
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span class="text-sm font-semibold">{{ technician.name }}</span>
                  <span class="text-xs tabular-nums text-ink2">
                    {{ technician.open }} {{ technician.open === 1 ? 'chamado' : 'chamados' }}
                  </span>
                </div>
                <div class="mt-2 h-2 overflow-hidden rounded-full bg-bg" aria-hidden="true">
                  <span
                    class="block h-full rounded-full bg-pri"
                    [style.width.%]="technician.share"
                  ></span>
                </div>
              </div>
            </li>
          } @empty {
            <li class="py-4 text-sm text-ink2">Nenhum técnico ativo.</li>
          }
        </ul>
        <p class="mt-1 text-xs leading-5 text-ink3">
          A barra compara com o técnico mais carregado da equipe.
        </p>
      }
      <a appManagerTextAction routerLink="/app/gestor/usuarios" class="mt-3 text-xs">Ver equipe</a>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
})
export class ManagerTeamWorkload {
  readonly load = input.required<readonly CargaTecnico[]>();
  readonly loading = input(false);
  protected readonly technicians = computed(() => toTechnicianLoads(this.load()));
}
