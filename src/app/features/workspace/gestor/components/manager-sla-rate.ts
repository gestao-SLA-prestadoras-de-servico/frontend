import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatReportPercent, ReportRate } from '../data/manager-report';

@Component({
  selector: 'app-manager-sla-rate',
  template: `
    @if (current(); as rate) {
      <div class="flex items-center gap-2.5">
        <span class="h-1.5 min-w-10 flex-1 overflow-hidden rounded-full bg-bg" aria-hidden="true">
          <span
            class="block h-full rounded-full"
            [class]="rate.percentage >= 90 ? 'bg-grn' : 'bg-ora'"
            [style.width.%]="rate.percentage"
          ></span>
        </span>
        <span class="min-w-16 text-right text-[13px] font-semibold tabular-nums">
          <span class="sr-only">{{ rate.fulfilled }} de {{ rate.total }} chamados no prazo, </span>
          {{ format(rate.percentage) }}%
        </span>
      </div>
    } @else {
      <span class="text-sm text-ink3">
        <span aria-hidden="true">—</span>
        <span class="sr-only">Não apurado neste agrupamento.</span>
      </span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
})
export class ManagerSlaRate {
  readonly rate = input.required<ReportRate | null>();
  /** Sem chamados apurados não há percentual a mostrar. */
  protected readonly current = computed(() => {
    const rate = this.rate();
    return rate && rate.total > 0 ? rate : null;
  });
  protected readonly format = formatReportPercent;
}
