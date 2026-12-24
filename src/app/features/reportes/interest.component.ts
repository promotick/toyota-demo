import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FormatService } from '../../core/format/format.service';
import { Interest } from './reporte-mensual.model';

/** Lo que se mira frente a lo que se canjea. Las dos barras usan la misma escala: se comparan entre sí y entre filas. */
@Component({
  selector: 'app-interest',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted" aria-hidden="true">
      <span class="flex items-center gap-1.5"><span class="size-2.5 rounded-full bg-(--chart-1)"></span>Visitas</span>
      <span class="flex items-center gap-1.5"><span class="size-2.5 rounded-full bg-(--chart-2)"></span>Canjes</span>
    </p>
    <ul class="m-0 grid list-none gap-4 p-0">
      @for (r of rows(); track r.nombre) {
        <li class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1.5 text-body-sm">
          <span class="min-w-0 font-medium">{{ r.nombre }}</span>
          <span class="num text-right text-muted">{{ fmt.number(r.visitas) }} {{ r.visitas === 1 ? 'visita' : 'visitas' }} · <strong class="font-semibold text-fg">{{ fmt.number(r.canjes) }} {{ r.canjes === 1 ? 'canje' : 'canjes' }}</strong></span>
          <span class="col-span-2 grid gap-1" aria-hidden="true">
            <span class="block h-2 rounded-full bg-(--chart-1)" [style.width.%]="r.v"></span>
            <span class="block h-2 rounded-full bg-(--chart-2)" [style.width.%]="r.c"></span>
          </span>
        </li>
      } @empty { <li class="py-3 text-body-sm text-muted">Aún no hay visitas en este periodo.</li> }
    </ul>`,
})
export class InterestComponent {
  readonly fmt = inject(FormatService);
  readonly items = input.required<readonly Interest[]>();
  readonly rows = computed(() => { const max = Math.max(1, ...this.items().flatMap(x => [x.visitas, x.canjes])); return this.items().map(x => ({ ...x, v: (x.visitas / max) * 100, c: (x.canjes / max) * 100 })); });
}
