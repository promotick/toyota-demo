import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent } from '@zonacards/ui/icon';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import { TimelineComponent, ZcTimelineItem } from '@zonacards/ui/timeline';
import { FormatService } from '../../core/format/format.service';
import { AppError } from '../../core/http/app-error';
import { GroupCardComponent } from '../ui/group-card.component';
import { ResourceApi } from './resource-api.service';
import { ResourceDef } from './resource.model';

/** Visitas y canjes de un beneficio o de un participante: las cifras del periodo y lo más reciente. */
@Component({
  selector: 'app-resource-activity',
  imports: [ButtonDirective, GroupCardComponent, IconComponent, SkeletonComponent, StateComponent, TimelineComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    @if (error(); as e) {
      <zc-state kind="error" icon="s:danger-circle" title="No se pudo cargar la actividad" [text]="e.message" [reference]="e.reference">
        <button zcButton variant="outline" (click)="res.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button>
      </zc-state>
    } @else if (!res.hasValue()) {
      <div class="grid gap-4" aria-busy="true"><zc-skeleton variant="block" class="h-20" /><zc-skeleton variant="block" class="h-40" /></div>
    } @else if (!items().length) {
      <zc-state icon="s:history" title="Aún sin actividad" [text]="'No hay visitas ni canjes desde el ' + since() + '.'" />
    } @else {
      <div class="grid grid-cols-[minmax(0,1fr)] gap-4">
        <app-group-card heading="Resumen" icon="s:chart-2">
          <span groupAside class="pr-2 text-caption text-muted">Desde el {{ since() }}</span>
          <dl class="m-0 grid grid-cols-3 gap-3 p-3" aria-label="Actividad del periodo">
            @for (t of totals(); track t.label) { <div class="min-w-0"><dt class="text-caption text-muted">{{ t.label }}</dt><dd class="num m-0 break-words text-title-sm font-semibold">{{ t.value }}</dd></div> }
          </dl>
        </app-group-card>
        <app-group-card heading="Lo más reciente" icon="s:history"><zc-timeline class="block p-3" [items]="items()" label="Actividad más reciente" /></app-group-card>
      </div>
    }`,
})
export class ResourceActivityComponent {
  private readonly fmt = inject(FormatService);
  readonly def = input.required<ResourceDef>();
  readonly rowId = input.required<number>();
  readonly res = inject(ResourceApi).activity(this.def, this.rowId);
  readonly error = computed(() => (this.res.error() as AppError | undefined) ?? null);
  private readonly data = computed(() => (this.res.hasValue() ? this.res.value() : null));
  readonly since = computed(() => this.fmt.date(this.data()?.desde ?? ''));
  readonly totals = computed(() => { const d = this.data(); return d ? [{ label: 'Visitas', value: this.fmt.number(d.visitas) }, { label: 'Canjes', value: this.fmt.number(d.canjes) }, { label: 'Descuento', value: this.fmt.money(d.descuento) }] : []; });
  readonly items = computed<ZcTimelineItem[]>(() => (this.data()?.recientes ?? []).map(x => ({
    icon: x.tipo === 'canje' ? 's:ticket-sale' : 's:eye', title: x.tipo === 'canje' ? 'Canje' : 'Visita', meta: [x.detalle, this.fmt.dateTime(x.fecha)].filter(Boolean).join(' · '),
  })));
}
