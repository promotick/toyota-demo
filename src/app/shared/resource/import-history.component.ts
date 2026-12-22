import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent } from '@zonacards/ui/icon';
import { ToastService } from '@zonacards/ui/toast';
import { FormatService } from '../../core/format/format.service';
import { errorMessage } from '../../core/http/app-error';
import { ResourceApi } from './resource-api.service';
import { ResourceDef } from './resource.model';

/** Las últimas importaciones de este módulo, de cualquier persona. Es una ayuda: si no hay o no cargan, no ocupa espacio. */
@Component({
  selector: 'app-import-history',
  imports: [ButtonDirective, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0', '[class.hidden]': '!items().length' },
  template: `
    @if (items().length) {
      <section class="grid grid-cols-[minmax(0,1fr)] gap-2 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="anteriores">
        <h2 id="anteriores" class="text-title-sm font-semibold">Últimas importaciones</h2>
        <ul class="m-0 list-none p-0">
          @for (i of items(); track i.id) {
            <li class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-3 last:border-0 last:pb-0">
              <span class="grid size-10 shrink-0 place-items-center rounded-md bg-surface-2" aria-hidden="true"><zc-icon name="s:document" /></span>
              <span class="min-w-0 flex-1 basis-3/5"><span class="block break-words text-body-sm font-medium">{{ i.archivo }}</span><span class="block break-words text-caption text-muted">{{ i.who }}</span><span class="num block text-caption text-muted">{{ i.result }}</span></span>
              @if (i.conError) { <button zcButton variant="outline" size="sm" class="max-md:ml-13" [attr.aria-label]="'Descargar errores de ' + i.archivo" (click)="errors(i.id)">Descargar errores</button> }
            </li>
          }
        </ul>
      </section>
    }`,
})
export class ImportHistoryComponent {
  private readonly api = inject(ResourceApi);
  private readonly fmt = inject(FormatService);
  private readonly toast = inject(ToastService);
  readonly def = input.required<ResourceDef>();
  readonly res = this.api.imports(this.def);
  private readonly rows = (n: number, one: string, many: string) => `${this.fmt.number(n)} ${n === 1 ? one : many}`;
  readonly items = computed(() => (this.res.hasValue() ? this.res.value() : []).map(i => ({
    ...i, who: `${i.usuario} · ${this.fmt.dateTime(i.fecha)}`, result: [this.rows(i.correctos, 'fila guardada', 'filas guardadas'), i.conError ? `${this.fmt.number(i.conError)} con errores` : ''].filter(Boolean).join(', '),
  })));
  reload() { this.res.reload(); }
  async errors(id: number) { try { await this.api.importErrorsOf(this.def(), id); } catch (e) { this.toast.error('No se pudo descargar', { text: errorMessage(e) }); } }
}
