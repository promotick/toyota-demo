import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { IconName } from '@zonacards/ui/icon';
import { FormatService } from '../../core/format/format.service';
import { ChangeAction, ColumnDef, FieldChange, FieldDef, ResourceDef } from './resource.model';
import { phoneLabel } from './field-values';
import { formFields, isEmpty } from './resource.util';

/** Cómo se nombra cada acción: `title` en la ficha del registro y `label` en el listado de todos los cambios. */
export const CHANGE_ACTIONS: Record<ChangeAction, { icon: IconName; title: string; label: string; tone: NonNullable<ColumnDef['states']>[string]['tone'] }> = {
  crear: { icon: 's:add', title: 'Registro creado', label: 'Creado', tone: 'info' }, importar: { icon: 's:upload-minimalistic', title: 'Creado desde un Excel', label: 'Importado', tone: 'info' }, editar: { icon: 's:pen', title: 'Datos editados', label: 'Editado', tone: 'neutral' },
  activar: { icon: 's:check-circle', title: 'Activado', label: 'Activado', tone: 'success' }, desactivar: { icon: 's:close-circle', title: 'Desactivado', label: 'Desactivado', tone: 'neutral' },
  anular: { icon: 's:trash-bin-trash', title: 'Anulado', label: 'Anulado', tone: 'danger' },
  sortear: { icon: 's:star', title: 'Sorteo realizado', label: 'Sorteado', tone: 'info' },
};
/** De estos se dice que cambiaron, pero no su valor: no se leen bien en una línea. */
const NO_VALUE: Partial<Record<FieldDef['type'], string>> = { textarea: 'Texto actualizado', richtext: 'Texto actualizado', steps: 'Pasos actualizados', gallery: 'Fotos actualizadas', image: 'Imagen actualizada', permissions: 'Permisos actualizados', location: 'Punto del mapa actualizado', list: 'Lista actualizada' };

/** Un valor del historial como lo ve quien edita: opción por su nombre, fecha y monto con el formato del país. */
export function changeText(f: FieldDef | undefined, v: unknown, fmt: FormatService): string {
  if (isEmpty(v)) return 'Sin dato';
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (Array.isArray(v)) return v.join(', ');
  switch (f?.type) {
    case 'select': return f.options?.find(o => o.value === v)?.label ?? String(v);
    case 'phone': return phoneLabel(v);
    case 'date': return fmt.date(String(v));
    case 'datetime': return fmt.dateTime(String(v));
    case 'money': return fmt.money(Number(v));
    case 'percent': return `${fmt.number(Number(v))} %`;
    case 'integer': case 'decimal': return fmt.number(Number(v));
    default: return String(v);
  }
}

/** El antes y el después de cada dato que cambió. Sin datos no ocupa espacio. */
@Component({
  selector: 'app-change-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0', '[class.hidden]': '!rows().length' },
  template: `
    @if (rows().length) {
      <dl class="m-0 grid grid-cols-[minmax(0,1fr)] gap-2 p-3 text-body-sm" [class]="plain() ? '' : 'rounded-md bg-surface-2'">
        @for (c of rows(); track c.id) {
          <div class="min-w-0"><dt class="text-caption text-muted">{{ c.label }}</dt>
            <dd class="m-0 break-words">
              @if (c.note) { {{ c.note }} }
              @else { <span class="sr-only">Antes: </span><span class="text-muted">{{ c.before }}</span> <span class="mx-1.5" aria-hidden="true">→</span><span class="sr-only">. Ahora:</span> <span class="font-medium">{{ c.after }}</span> }
            </dd></div>
        }
      </dl>
    }`,
})
export class ChangeListComponent {
  private readonly fmt = inject(FormatService);
  readonly def = input.required<ResourceDef>();
  readonly changes = input.required<readonly FieldChange[]>();
  /** Sin fondo propio: ya va dentro de una tarjeta. */
  readonly plain = input(false);
  /** Un campo que el programa oculta tampoco aparece aquí. */
  readonly rows = computed(() => {
    const fields = formFields(this.def());
    return this.changes().flatMap(c => {
      const f = fields.find(x => x.id === c.campo);
      return f ? [{ id: c.campo, label: f.label, note: NO_VALUE[f.type] ?? '', before: changeText(f, c.antes, this.fmt), after: changeText(f, c.despues, this.fmt) }] : [];
    });
  });
}
