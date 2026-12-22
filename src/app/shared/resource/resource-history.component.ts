import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent, IconName } from '@zonacards/ui/icon';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import { FormatService } from '../../core/format/format.service';
import { AppError } from '../../core/http/app-error';
import { ResourceApi } from './resource-api.service';
import { ChangeAction, ChangeEntry, FieldChange, FieldDef, ResourceDef } from './resource.model';
import { formFields, isEmpty } from './resource.util';

const ACTIONS: Record<ChangeAction, { icon: IconName; text: string }> = {
  crear: { icon: 's:add', text: 'Registro creado' }, importar: { icon: 's:upload-minimalistic', text: 'Creado desde un Excel' }, editar: { icon: 's:pen', text: 'Datos editados' },
  activar: { icon: 's:check-circle', text: 'Activado' }, desactivar: { icon: 's:close-circle', text: 'Desactivado' },
};
/** De estos se dice que cambiaron, pero no su valor: no se leen bien en una línea. */
const NO_VALUE: Partial<Record<FieldDef['type'], string>> = { textarea: 'Texto actualizado', image: 'Imagen actualizada', permissions: 'Permisos actualizados' };

/** Un valor del historial como lo ve quien edita: opción por su nombre, fecha y monto con el formato del país. */
export function changeText(f: FieldDef | undefined, v: unknown, fmt: FormatService): string {
  if (isEmpty(v)) return 'Sin dato';
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (Array.isArray(v)) return v.join(', ');
  switch (f?.type) {
    case 'select': return f.options?.find(o => o.value === v)?.label ?? String(v);
    case 'date': return fmt.date(String(v));
    case 'datetime': return fmt.dateTime(String(v));
    case 'money': return fmt.money(Number(v));
    case 'percent': return `${fmt.number(Number(v))} %`;
    case 'integer': case 'decimal': return fmt.number(Number(v));
    default: return String(v);
  }
}

/** Quién cambió qué y cuándo, del cambio más reciente al más antiguo. */
@Component({
  selector: 'app-resource-history',
  imports: [ButtonDirective, IconComponent, SkeletonComponent, StateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    @if (error(); as e) {
      <zc-state kind="error" icon="s:danger-circle" title="No se pudo cargar el historial" [text]="e.message" [reference]="e.reference">
        <button zcButton variant="outline" (click)="res.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button>
      </zc-state>
    } @else if (!res.hasValue()) {
      <div class="grid gap-4" aria-busy="true"><zc-skeleton variant="block" class="h-14" /><zc-skeleton variant="block" class="h-14" /></div>
    } @else if (!items().length) {
      <zc-state icon="s:history" title="Sin cambios registrados" text="Aquí verás quién edita este registro y qué cambia." />
    } @else {
      <ol class="m-0 grid list-none grid-cols-[minmax(0,1fr)] p-0" aria-label="Historial de cambios">
        @for (it of items(); track it.id; let last = $last) {
          <li class="relative grid grid-cols-[36px_minmax(0,1fr)] gap-3 pb-5">
            @if (!last) { <span class="absolute top-10 bottom-1 left-[17px] w-0.5 bg-border" aria-hidden="true"></span> }
            <span class="grid size-9 place-items-center rounded-full bg-surface-2" aria-hidden="true"><zc-icon [name]="it.icon" [size]="16" /></span>
            <div class="grid min-w-0 gap-0.5 pt-1.5">
              <span class="font-medium">{{ it.title }}</span>
              <span class="break-words text-caption text-muted">{{ it.who }} · <time [attr.datetime]="it.iso">{{ it.when }}</time></span>
              @if (it.changes.length) {
                <dl class="m-0 mt-2 grid grid-cols-[minmax(0,1fr)] gap-2 rounded-md bg-surface-2 p-3 text-body-sm">
                  @for (c of it.changes; track c.id) {
                    <div class="min-w-0"><dt class="text-caption text-muted">{{ c.label }}</dt>
                      <dd class="m-0 break-words">
                        @if (c.note) { {{ c.note }} }
                        @else { <span class="sr-only">Antes: </span><span class="text-muted">{{ c.before }}</span> <span class="mx-1.5" aria-hidden="true">→</span><span class="sr-only">. Ahora:</span> <span class="font-medium">{{ c.after }}</span> }
                      </dd></div>
                  }
                </dl>
              }
            </div>
          </li>
        }
      </ol>
    }`,
})
export class ResourceHistoryComponent {
  private readonly fmt = inject(FormatService);
  readonly def = input.required<ResourceDef>();
  readonly rowId = input.required<number>();
  readonly res = inject(ResourceApi).history(this.def, this.rowId);
  readonly error = computed(() => (this.res.error() as AppError | undefined) ?? null);
  readonly items = computed(() => (this.res.hasValue() ? this.res.value() : []).map((e: ChangeEntry) => ({
    id: e.id, icon: ACTIONS[e.accion]?.icon ?? 's:pen', title: ACTIONS[e.accion]?.text ?? 'Datos editados', who: e.usuario, iso: e.fecha, when: this.fmt.dateTime(e.fecha), changes: this.changes(e.cambios),
  })));
  /** Un campo que el programa oculta tampoco aparece aquí. */
  private changes(list: readonly FieldChange[]) {
    const fields = formFields(this.def());
    return list.flatMap(c => {
      const f = fields.find(x => x.id === c.campo);
      return f ? [{ id: c.campo, label: f.label, note: NO_VALUE[f.type] ?? '', before: changeText(f, c.antes, this.fmt), after: changeText(f, c.despues, this.fmt) }] : [];
    });
  }
}
