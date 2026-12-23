import { ChangeDetectionStrategy, Component, computed, inject, input, resource, signal } from '@angular/core';
import { IconComponent } from '@zonacards/ui/icon';
import { OverlayComponent } from '@zonacards/ui/overlay';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { SessionService } from '../../core/auth/session.service';
import { ResourceApi } from '../../shared/resource/resource-api.service';
import { FieldContext, Row } from '../../shared/resource/resource.model';
import { RemoteImageComponent } from '../../shared/ui/remote-image.component';

/**
 * Los beneficios como los verá un participante del segmento elegido, con lo que se está cambiando en la configuración.
 * Imita otra aplicación, siempre clara y con el color del programa: por eso no usa los colores del panel ni cambia con el tema oscuro.
 */
@Component({
  selector: 'app-program-preview',
  imports: [IconComponent, OverlayComponent, RemoteImageComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <zc-drawer title="Vista previa" subtitle="Aproximada, con los cambios sin guardar" [open]="open()" (openChange)="$event ? null : close()">
      <div class="grid grid-cols-[minmax(0,1fr)] gap-4">
        @if (data.error()) { <p class="text-body-sm text-danger">No se pudieron cargar los beneficios. Cierra la vista previa y vuelve a abrirla.</p>
        } @else if (!data.hasValue()) { <zc-skeleton variant="block" class="h-96" aria-busy="true" />
        } @else {
          <p class="text-body-sm text-muted">Así lo ve alguien del segmento {{ mine()?.label }}.</p>
          <div class="w-90 max-w-full overflow-hidden rounded-lg border border-border bg-[#fff] text-[#1a1a1a]" data-preview="programa" tabindex="0" role="region" aria-label="Lo que ve el participante">
            <div class="grid gap-0.5 p-4"><p class="text-title-md font-bold">¡Hola, Ana!</p><p class="break-words text-body-sm text-[#5c5c5c]">{{ str('bienvenida') }}</p></div>
            <ul class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-3 px-4 pb-4 pt-0" aria-label="Beneficios">
              @for (b of cards(); track b.row.id) {
                <li class="overflow-hidden rounded-lg border border-[#e5e5e5]">
                  <div class="relative">
                    <app-image class="aspect-[8/5] w-full" [class.grayscale]="b.locked" [class.opacity-60]="b.locked" [src]="pic(b.row)" />
                    @if (b.locked) { <span class="absolute inset-0 grid place-items-center"><span class="grid size-12 place-items-center rounded-full bg-[#000]/75 text-[#fff]"><zc-icon name="s:lock-keyhole-minimalistic" [size]="24" /></span></span> }
                  </div>
                  <div class="grid gap-0.5 p-3">
                    <p class="truncate text-body-sm font-semibold">{{ b.row['titulo'] }}</p>
                    @if (b.locked) { <p class="text-caption text-[#5c5c5c]">Solo para {{ b.row['catalogo'] }}</p> } @else { <p class="text-caption font-semibold" [style.color]="color()">Usar beneficio</p> }
                  </div>
                </li>
              } @empty { <li class="text-body-sm text-[#5c5c5c]">Este segmento todavía no tiene beneficios.</li> }
            </ul>
          </div>
        }
      </div>
    </zc-drawer>`,
})
export class ProgramPreviewComponent {
  private readonly api = inject(ResourceApi);
  private readonly session = inject(SessionService);
  readonly values = input.required<Record<string, unknown>>();
  readonly context = input.required<FieldContext>();
  readonly done = input.required<() => void>();
  readonly open = signal(true);
  close() { this.open.set(false); this.done()(); }

  readonly str = (k: string) => String(this.values()[k] ?? '');
  readonly color = computed(() => this.str('color') || '#172948');
  readonly pic = (r: Row) => (typeof r['imagen'] === 'string' ? r['imagen'] : null);
  readonly data = resource({
    loader: async () => {
      const segments = await this.api.lookupOnce('catalogos'); const read = this.session.can('beneficios');
      const rows = await Promise.all(segments.slice(0, 3).map(s => (read ? this.api.listOnce({ module: 'beneficios' }, { q: '', filters: { catalogoId: String(s.value), estado: '1', conImagen: '1' }, sort: 'id', desc: false, page: 1, size: 2 }).then(r => r.data) : [])));
      return { segments, rows };
    },
  });
  readonly mine = computed(() => this.data.value()?.segments[0]);
  readonly cards = computed(() => { const [own = [], ...others] = this.data.value()?.rows ?? []; return [...own.map(row => ({ row, locked: false })), ...(this.values()['otrosSegmentos'] === 'bloquear' ? others.flat().slice(0, 2).map(row => ({ row, locked: true })) : [])]; });
}
