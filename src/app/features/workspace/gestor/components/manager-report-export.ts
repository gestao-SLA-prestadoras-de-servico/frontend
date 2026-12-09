import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { LucideDownload } from '@lucide/angular';
import { baixarArquivo, lerErroDeBlob } from '@app/core/api/download';
import { mensagemErro } from '@app/core/api/erros';
import { FiltrosRelatorio } from '@app/core/api/modelos';
import { RelatoriosApi } from '@app/core/api/relatorios.api';
import { ButtonSecondary } from '@app/shared/ui/button';

type Formato = 'PDF' | 'CSV';

/** Exporta o relatório (RF-39) com os filtros atuais; o nome do arquivo vem do servidor. */
@Component({
  selector: 'app-manager-report-export',
  imports: [ButtonSecondary, LucideDownload],
  template: `
    <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Exportar relatório">
      @for (format of formats; track format) {
        <button
          appButtonSecondary
          type="button"
          class="min-h-11 px-4 py-2.5 disabled:cursor-not-allowed disabled:opacity-45"
          [disabled]="disabled() || busy() !== null"
          [attr.aria-busy]="busy() === format"
          (click)="export(format)"
        >
          <svg lucideDownload class="size-4" aria-hidden="true"></svg>
          {{ busy() === format ? 'Preparando ' + format + '…' : 'Exportar ' + format }}
        </button>
      }
    </div>
    @if (error(); as message) {
      <p class="mt-2 max-w-[44ch] text-sm leading-relaxed text-danger" role="alert">
        Não foi possível exportar. {{ message }}
      </p>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class ManagerReportExport {
  readonly disabled = input(false);
  readonly filters = input.required<FiltrosRelatorio>();
  private readonly api = inject(RelatoriosApi);
  private readonly document = inject(DOCUMENT);
  protected readonly formats: readonly Formato[] = ['PDF', 'CSV'];
  protected readonly busy = signal<Formato | null>(null);
  protected readonly error = signal<string | null>(null);

  protected export(format: Formato): void {
    if (this.disabled() || this.busy()) return;
    this.busy.set(format);
    this.error.set(null);
    const request =
      format === 'PDF' ? this.api.slaPdf(this.filters()) : this.api.slaCsv(this.filters());
    request.subscribe({
      next: (response) => {
        try {
          baixarArquivo(response, `relatorio-sla.${format.toLowerCase()}`, this.document);
        } catch (erro) {
          this.error.set(mensagemErro(erro));
        }
        this.busy.set(null);
      },
      error: async (erro: unknown) => {
        this.error.set(mensagemErro(await lerErroDeBlob(erro)));
        this.busy.set(null);
      },
    });
  }
}
