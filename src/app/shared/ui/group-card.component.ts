import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent, IconName } from '@zonacards/ui/icon';

/** Un grupo dentro de una ficha: encabezado con ícono y cantidad, y su contenido. Lo de la derecha del encabezado va con `groupAside`. */
@Component({
  selector: 'app-group-card',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <section class="min-w-0 overflow-hidden rounded-lg border border-border bg-surface" [attr.aria-label]="heading() || label()">
      @if (heading()) {
        <div class="flex min-h-14 items-center gap-3 border-b border-border bg-surface-2 py-2 pr-2 pl-3">
          @if (icon(); as i) { <span class="grid size-9 shrink-0 place-items-center rounded-md bg-surface" aria-hidden="true"><zc-icon [name]="i" /></span> }
          <h3 class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 text-body-sm font-semibold">{{ heading() }} @if (count()) { <span class="num font-normal text-muted">{{ count() }}</span> }</h3>
          <ng-content select="[groupAside]" />
        </div>
      }
      <ng-content />
    </section>`,
})
export class GroupCardComponent {
  readonly heading = input('');
  /** Nombre del grupo cuando va sin encabezado. */
  readonly label = input('Datos');
  readonly icon = input<IconName>();
  readonly count = input('');
}
