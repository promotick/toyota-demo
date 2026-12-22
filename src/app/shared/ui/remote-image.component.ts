import { ChangeDetectionStrategy, Component, input, linkedSignal } from '@angular/core';
import { IconComponent } from '@zonacards/ui/icon';

/** Imagen de un registro con respaldo: sin imagen o si no carga, un ícono en el mismo espacio. */
@Component({
  selector: 'app-image',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid min-w-0 place-items-center overflow-hidden bg-surface-2 text-subtle' },
  template: `
    @if (src() && !failed()) {
      <img [src]="src()" [alt]="alt()" loading="lazy" decoding="async" class="size-full object-cover" (error)="failed.set(true)" />
    } @else { <zc-icon name="s:gallery" /> }`,
})
export class RemoteImageComponent {
  readonly src = input<string | null>(null);
  readonly alt = input('');
  readonly failed = linkedSignal({ source: this.src, computation: () => false });
}
