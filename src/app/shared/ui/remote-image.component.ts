import { ChangeDetectionStrategy, Component, input, linkedSignal } from '@angular/core';
import { initials } from '@zonacards/ui/avatar';
import { IconComponent } from '@zonacards/ui/icon';

/** Imagen de un registro con respaldo: sin imagen o si no carga, un ícono o sus iniciales en el mismo espacio. */
@Component({
  selector: 'app-image',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid min-w-0 place-items-center overflow-hidden bg-surface-2 text-subtle' },
  template: `
    @if (src() && !failed()) {
      <img [src]="src()" [alt]="alt()" loading="lazy" decoding="async" class="size-full object-cover" (error)="failed.set(true)" />
    } @else if (name()) { <span class="font-semibold text-fg" aria-hidden="true">{{ letters(name()) }}</span>
    } @else { <zc-icon name="s:gallery" /> }`,
})
export class RemoteImageComponent {
  readonly src = input<string | null>(null);
  readonly alt = input('');
  /** Con nombre, sin imagen se ven sus iniciales en lugar del ícono (logos). */
  readonly name = input('');
  readonly letters = initials;
  readonly failed = linkedSignal({ source: this.src, computation: () => false });
}
