import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { FormatService } from '../../core/format/format.service';

export interface FunnelStep { label: string; value: number; note?: string }

/** Pasos de un recorrido. Barras desde cero y no un embudo dibujado: así el largo es la proporción real del primer paso. */
@Component({
  selector: 'app-funnel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="m-0 grid list-none gap-4 p-0">
      @for (s of rows(); track s.label) {
        <li class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1.5 text-body-sm">
          <span><span class="font-medium">{{ s.label }}</span> @if (s.note) { <span class="ml-1.5 text-caption text-muted">{{ s.note }}</span> }</span>
          <strong class="num font-semibold">{{ fmt.number(s.value) }}</strong>
          <span class="col-span-2 h-3 overflow-hidden rounded-full bg-surface-2" aria-hidden="true"><span class="block h-full rounded-full bg-(--chart-1)" [style.width.%]="s.width"></span></span>
        </li>
      }
    </ol>`,
})
export class FunnelComponent {
  readonly fmt = inject(FormatService);
  readonly steps = input.required<readonly FunnelStep[]>();
  readonly rows = computed(() => { const first = this.steps()[0]?.value; return this.steps().map(s => ({ ...s, width: first ? (s.value / first) * 100 : 0 })); });
}
