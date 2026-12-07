import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideDynamicIcon } from '@lucide/angular';
import { Brand } from '@app/shared/ui/brand/brand';

@Component({
  selector: 'app-access-layout',
  imports: [Brand, RouterLink, LucideDynamicIcon],
  templateUrl: './access-layout.html',
  styles: `
    :host {
      --access-photo: url('/images/acesso-manutencao.webp');
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class AccessLayout {
  protected readonly arrowLeft = LucideArrowLeft;
}
