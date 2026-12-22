import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, forwardRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, TouchedChangeEvent } from '@angular/forms';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent } from '@zonacards/ui/icon';
import { fieldGroup } from './form-builder';
import { ResourceFieldComponent } from './resource-field.component';
import { FieldDef } from './resource.model';
import { isEmpty } from './resource.util';

/** Varios registros dentro de un campo, p. ej. los contactos de un local. Cada uno se dibuja con los campos de `field.fields`. */
@Component({
  selector: 'app-list-field',
  imports: [ButtonDirective, IconComponent, forwardRef(() => ResourceFieldComponent)],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3' },
  template: `
    @for (g of groups(); track g) {
      <div role="group" tabindex="-1" class="item @container grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 rounded-md border border-border p-4 outline-none" [attr.aria-label]="name($index)">
        <div class="flex min-w-0 items-center justify-between gap-2">
          <p class="text-body-sm font-semibold">{{ name($index) }}</p>
          <button type="button" zcButton variant="ghost" size="sm" [attr.aria-label]="'Quitar ' + name($index).toLowerCase()" (click)="remove($index)"><zc-icon name="s:trash-bin-trash" [size]="16" />Quitar</button>
        </div>
        <div class="grid grid-cols-[minmax(0,1fr)] items-start gap-x-5 gap-y-4 @lg:grid-cols-2">
          @for (f of field().fields; track f.id) { <app-resource-field [field]="f" [control]="control(g, f.id)" /> }
        </div>
      </div>
    }
    <div class="flex flex-wrap items-center gap-3">
      <button type="button" zcButton variant="outline" [id]="controlId()" [disabled]="groups().length >= (field().max ?? 20)" (click)="add()"><zc-icon name="s:add" [size]="16" />Agregar {{ field().itemLabel?.toLowerCase() }}</button>
      @if (!groups().length && field().hint) { <p class="text-body-sm text-muted">{{ field().hint }}</p> }
    </div>
    @if (error() && allValid()) { <p class="text-caption text-danger" role="alert">{{ error() }}</p> }`,
})
export class ListFieldComponent implements OnInit {
  private readonly destroy = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly field = input.required<FieldDef>();
  readonly controlId = input.required<string>();
  readonly error = input<string | null>(null);
  readonly list = input.required<FormControl<unknown>>();
  readonly groups = signal<FormGroup<Record<string, FormControl<unknown>>>[]>([]);
  name(i: number) { return `${this.field().itemLabel} ${i + 1}`; }
  control(g: FormGroup<Record<string, FormControl<unknown>>>, id: string) { return g.controls[id]; }
  /** Con un dato por corregir, el aviso ya está en ese dato. */
  allValid() { return this.groups().every(g => g.valid); }

  ngOnInit() {
    const v = this.list().value; this.groups.set((Array.isArray(v) ? v : []).map((x: Record<string, unknown>) => this.group(x)));
    // Al enviar, el formulario marca este campo: sus registros muestran entonces lo que les falta.
    this.list().events.pipe(takeUntilDestroyed(this.destroy)).subscribe(e => { if (e instanceof TouchedChangeEvent && e.touched) for (const g of this.groups()) g.markAllAsTouched(); });
  }
  private group(x: Record<string, unknown>) {
    const g = fieldGroup(this.field().fields ?? [], x);
    g.valueChanges.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => this.push());
    return g;
  }
  private push() { this.list().setValue(this.groups().map(g => Object.fromEntries(Object.entries(g.getRawValue()).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])))); this.list().markAsDirty(); }
  add() { this.groups.update(l => [...l, this.group({})]); this.push(); this.focus(this.groups().length - 1); }
  remove(i: number) { this.groups.update(l => l.filter((_, n) => n !== i)); this.push(); this.focus(Math.min(i, this.groups().length - 1)); }
  /** El foco no se pierde al agregar o quitar: va al registro que queda en ese lugar o al botón. */
  private focus(i: number) {
    setTimeout(() => {
      const item = this.host.nativeElement.querySelectorAll<HTMLElement>('.item')[i];
      (item && isEmpty((this.list().value as Record<string, unknown>[])[i]?.[this.field().fields![0].id]) ? item.querySelector<HTMLElement>('input') : item ?? this.host.nativeElement.querySelector<HTMLElement>(`#${this.controlId()}`))?.focus();
    });
  }
}
