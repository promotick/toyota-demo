import { ChangeDetectionStrategy, Component, computed, forwardRef, inject, input, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { AccordionComponent, AccordionItemComponent } from '@zonacards/ui/accordion';
import { ButtonDirective } from '@zonacards/ui/button';
import { PermissionGroupComponent, ZcPermission } from '@zonacards/ui/permission-group';
import { Action, AppModule, MODULES } from '../../core/access/modules';
import { Permissions } from '../../core/auth/session.models';
import { SessionService } from '../../core/auth/session.service';

const LABELS: Record<Action, string> = { ver: 'Ver', crear: 'Crear', editar: 'Editar y cambiar estado', importar: 'Importar', exportar: 'Descargar', anular: 'Anular' };

type Preset = 'ninguno' | 'ver' | 'todo';

/** Matriz de permisos por módulo, plegada por sección con su resumen. El interruptor da acceso (ver); las casillas suman acciones. Valor: { módulo: acciones }. */
@Component({
  selector: 'app-permissions-field',
  imports: [AccordionComponent, AccordionItemComponent, ButtonDirective, PermissionGroupComponent],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => PermissionsFieldComponent), multi: true }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3', role: 'group', '[attr.id]': 'controlId', tabindex: '-1', '[attr.aria-label]': '"Permisos"' },
  template: `
    @if (error()) { <p class="text-body-sm text-danger" role="alert">{{ error() }}</p> }
    <zc-accordion type="multiple" label="Secciones">
      @for (g of groups(); track g.nombre) {
        <zc-accordion-item [title]="g.nombre" [subtitle]="g.resumen">
          <div class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
            <div class="flex flex-wrap items-center gap-2" role="group" [attr.aria-label]="'Acceso rápido a ' + g.nombre">
              @for (p of presets; track p.id) { <button type="button" zcButton size="sm" [variant]="g.estado === p.id ? 'primary' : 'outline'" [attr.aria-pressed]="g.estado === p.id" (click)="setGroup(g.nombre, p.id)">{{ p.label }}</button> }
            </div>
            <div class="grid grid-cols-[minmax(0,1fr)] items-start gap-3 md:grid-cols-2">
              @for (m of g.modulos; track m.id) {
                <zc-permission-group [title]="m.nombre" [enabled]="m.on" [permissions]="m.permisos" (enabledChange)="setAccess(m.id, $event)" (permissionsChange)="setActions(m.id, $event)" />
              }
            </div>
          </div>
        </zc-accordion-item>
      }
    </zc-accordion>`,
})
export class PermissionsFieldComponent implements ControlValueAccessor {
  private readonly session = inject(SessionService);
  readonly controlId = 'app-permisos';
  readonly error = input<string | null>(null);
  private readonly value = signal<Permissions>({});
  private onChange: (v: Permissions) => void = () => {};
  private onTouched: () => void = () => {};
  private readonly modules = MODULES.filter(m => this.session.moduleEnabled(m.id));

  readonly presets: readonly { id: Preset; label: string }[] = [{ id: 'ninguno', label: 'Sin acceso' }, { id: 'ver', label: 'Solo ver' }, { id: 'todo', label: 'Todo' }];
  private given(id: string) { return this.value()[id]?.length ?? 0; }
  /** Null: una mezcla que no es ninguno de los atajos. */
  private presetOf(list: readonly AppModule[]): Preset | null {
    return list.every(m => !this.given(m.id)) ? 'ninguno' : list.every(m => this.given(m.id) === m.acciones.length) ? 'todo' : list.every(m => this.value()[m.id]?.join() === 'ver') ? 'ver' : null;
  }
  readonly groups = computed(() => {
    const v = this.value();
    return [...new Set(this.modules.map(m => m.grupo))].map(nombre => { const list = this.modules.filter(m => m.grupo === nombre); const estado = this.presetOf(list); const on = list.filter(m => this.given(m.id)).length; return {
      nombre, estado,
      resumen: estado === 'ninguno' ? 'Sin acceso' : `${on} de ${list.length}${estado ? ' · ' + (estado === 'todo' ? 'Acceso completo' : 'Solo ver') : ' con acceso'}`,
      modulos: list.map(m => {
        const on = v[m.id]?.includes('ver') ?? false;
        return { id: m.id, nombre: m.nombre, on, permisos: m.acciones.map<ZcPermission>(a => ({ id: a, label: LABELS[a], on: v[m.id]?.includes(a) ?? false })) };
      }),
    }; });
  });
  setGroup(nombre: string, p: Preset) {
    const next = { ...this.value() };
    for (const m of this.modules.filter(x => x.grupo === nombre)) if (p === 'ninguno') delete next[m.id]; else next[m.id] = p === 'todo' ? [...m.acciones] : ['ver'];
    this.set(next);
  }
  setAccess(id: string, on: boolean) { this.commit(id, on ? ['ver'] : []); }
  /** Sin «Ver» no hay acceso, así que quitarlo quita el resto. */
  setActions(id: string, list: ZcPermission[]) {
    const actions = list.filter(p => p.on).map(p => p.id as Action);
    this.commit(id, actions.includes('ver') ? actions : []);
  }
  private commit(id: string, actions: Action[]) {
    const next = { ...this.value() };
    if (actions.length) next[id] = actions; else delete next[id];
    this.set(next);
  }
  private set(next: Permissions) {
    if (JSON.stringify(next) === JSON.stringify(this.value())) return;
    this.value.set(next); this.onChange(next); this.onTouched();
  }
  writeValue(v: Permissions | null) { this.value.set(v ?? {}); }
  registerOnChange(fn: (v: Permissions) => void) { this.onChange = fn; }
  registerOnTouched(fn: () => void) { this.onTouched = fn; }
}
