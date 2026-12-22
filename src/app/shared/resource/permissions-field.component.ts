import { ChangeDetectionStrategy, Component, computed, forwardRef, inject, input, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { PermissionGroupComponent, ZcPermission } from '@zonacards/ui/permission-group';
import { Action, MODULES } from '../../core/access/modules';
import { Permissions } from '../../core/auth/session.models';
import { SessionService } from '../../core/auth/session.service';

const LABELS: Record<Action, string> = { ver: 'Ver', crear: 'Crear', editar: 'Editar y cambiar estado', importar: 'Importar', exportar: 'Descargar' };

/** Matriz de permisos por módulo. El interruptor da acceso (ver); las casillas suman acciones. Valor: { módulo: acciones }. */
@Component({
  selector: 'app-permissions-field',
  imports: [PermissionGroupComponent],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => PermissionsFieldComponent), multi: true }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6', role: 'group', '[attr.id]': 'controlId', tabindex: '-1', '[attr.aria-label]': '"Permisos por módulo"' },
  template: `
    @if (error()) { <p class="text-body-sm text-danger" role="alert">{{ error() }}</p> }
    @for (g of groups(); track g.nombre) {
      <section class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
        <h3 class="text-body font-semibold">{{ g.nombre }}</h3>
        <div class="grid grid-cols-[minmax(0,1fr)] items-start gap-3 md:grid-cols-2">
          @for (m of g.modulos; track m.id) {
            <zc-permission-group [title]="m.nombre" [enabled]="m.on" [permissions]="m.permisos" (enabledChange)="setAccess(m.id, $event)" (permissionsChange)="setActions(m.id, $event)" />
          }
        </div>
      </section>
    }`,
})
export class PermissionsFieldComponent implements ControlValueAccessor {
  private readonly session = inject(SessionService);
  readonly controlId = 'app-permisos';
  readonly error = input<string | null>(null);
  private readonly value = signal<Permissions>({});
  private onChange: (v: Permissions) => void = () => {};
  private onTouched: () => void = () => {};
  private readonly modules = MODULES.filter(m => this.session.moduleEnabled(m.id));

  readonly groups = computed(() => {
    const v = this.value();
    return [...new Set(this.modules.map(m => m.grupo))].map(nombre => ({
      nombre,
      modulos: this.modules.filter(m => m.grupo === nombre).map(m => {
        const on = v[m.id]?.includes('ver') ?? false;
        return { id: m.id, nombre: m.nombre, on, permisos: m.acciones.map<ZcPermission>(a => ({ id: a, label: LABELS[a], on: v[m.id]?.includes(a) ?? false })) };
      }),
    }));
  });
  setAccess(id: string, on: boolean) { this.commit(id, on ? ['ver'] : []); }
  /** Sin «Ver» no hay acceso, así que quitarlo quita el resto. */
  setActions(id: string, list: ZcPermission[]) {
    const actions = list.filter(p => p.on).map(p => p.id as Action);
    this.commit(id, actions.includes('ver') ? actions : []);
  }
  private commit(id: string, actions: Action[]) {
    const next = { ...this.value() };
    if (actions.length) next[id] = actions; else delete next[id];
    if (JSON.stringify(next) === JSON.stringify(this.value())) return;
    this.value.set(next); this.onChange(next); this.onTouched();
  }
  writeValue(v: Permissions | null) { this.value.set(v ?? {}); }
  registerOnChange(fn: (v: Permissions) => void) { this.onChange = fn; }
  registerOnTouched(fn: () => void) { this.onTouched = fn; }
}
