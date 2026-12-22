import { ChangeDetectionStrategy, Component, Injector, OnInit, Signal, computed, inject, input, runInInjectionContext, signal, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { fieldError } from '@zonacards/ui/core';
import { DateFieldComponent } from '@zonacards/ui/date-field';
import { DateTimeFieldComponent } from '@zonacards/ui/datetime-field';
import { FieldComponent, InputDirective } from '@zonacards/ui/field';
import { ZcOption } from '@zonacards/ui/listbox';
import { MoneyFieldComponent } from '@zonacards/ui/money-field';
import { NumberFieldComponent } from '@zonacards/ui/number-field';
import { SelectComponent } from '@zonacards/ui/select';
import { SwitchComponent } from '@zonacards/ui/switch';
import { PROGRAM } from '../../core/config/program-config';
import { ImageFieldComponent } from './image-field.component';
import { PermissionsFieldComponent } from './permissions-field.component';
import { ResourceApi } from './resource-api.service';
import { FieldDef } from './resource.model';

/** Un campo del formulario: el tipo de su definición elige el control del sistema de diseño. */
@Component({
  selector: 'app-resource-field',
  imports: [ReactiveFormsModule, DateFieldComponent, DateTimeFieldComponent, FieldComponent, InputDirective, MoneyFieldComponent, NumberFieldComponent, SelectComponent, SwitchComponent, ImageFieldComponent, PermissionsFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0', '[class.@lg:col-span-2]': 'field().wide' },
  template: `
    @let f = field();
    @let c = control();
    @if (f.type === 'switch') {
      <div class="grid min-w-0 gap-1" [class.@lg:pt-6]="beside()">
        <zc-switch [formControl]="$any(c)" [description]="f.hint ?? ''">{{ f.label }}</zc-switch>
        @if (error()) { <p class="text-caption text-danger" role="alert">{{ error() }}</p> }
      </div>
    } @else if (f.type === 'image') {
      <app-image-field #img [label]="f.label" [hint]="f.hint ?? ''" [required]="!!f.required" [error]="error()" [formControl]="$any(c)" />
    } @else if (f.type === 'permissions') {
      <app-permissions-field #perm [error]="error()" [formControl]="$any(c)" />
    } @else {
      <zc-field [class]="hint() || error() || counter() ? '' : '[&>p]:-mt-2 [&>p]:min-h-0'" [label]="f.label" [hint]="hint()" [required]="!!f.required" [error]="error()" [counter]="counter()">
        @switch (f.type) {
          @case ('textarea') { <textarea zcInput rows="4" [formControl]="$any(c)" [attr.maxlength]="f.maxLength ?? null"></textarea> }
          @case ('select') { <zc-select [options]="options()" [placeholder]="loading() ? 'Cargando…' : 'Elige una opción'" [invalid]="!!error()" [formControl]="$any(c)" /> }
          @case ('multiselect') { <zc-select [options]="options()" [multiple]="true" [placeholder]="loading() ? 'Cargando…' : 'Elige una o más'" [invalid]="!!error()" [formControl]="$any(c)" /> }
          @case ('integer') { <zc-number-field [min]="f.min ?? 0" [max]="f.max ?? maxInt" [invalid]="!!error()" [formControl]="$any(c)" /> }
          @case ('decimal') { <zc-number-field [min]="0" [max]="f.max ?? maxInt" [decimals]="2" [invalid]="!!error()" [formControl]="$any(c)" /> }
          @case ('percent') { <zc-number-field [min]="0" [max]="100" [decimals]="2" suffix="%" [invalid]="!!error()" [formControl]="$any(c)" /> }
          @case ('money') { <zc-money-field [country]="region.pais" [invalid]="!!error()" [formControl]="$any(c)" /> }
          @case ('date') { <zc-date-field [timeZone]="region.zonaHoraria" [invalid]="!!error()" [formControl]="$any(c)" /> }
          @case ('datetime') { <zc-datetime-field class="max-sm:[&>[role=group]]:grid-cols-[minmax(0,1fr)]" [timeZone]="region.zonaHoraria" [invalid]="!!error()" [formControl]="$any(c)" /> }
          @default { <input zcInput [type]="f.type" [formControl]="$any(c)" [attr.maxlength]="f.maxLength ?? null" autocomplete="off" /> }
        }
      </zc-field>
    }`,
})
export class ResourceFieldComponent implements OnInit {
  private readonly injector = inject(Injector);
  readonly region = inject(PROGRAM).region;
  readonly maxInt = Number.MAX_SAFE_INTEGER;
  readonly field = input.required<FieldDef>();
  readonly control = input.required<FormControl<unknown>>();
  /** Interruptor en la misma fila que un campo con etiqueta: baja para quedar a la altura del control. */
  readonly beside = input(false);
  private readonly lookup = inject(ResourceApi).lookup(() => this.field().lookup);
  readonly loading = computed(() => this.lookup.isLoading());
  readonly options = computed<ZcOption<unknown>[]>(() => (this.field().lookup ? (this.lookup.hasValue() ? this.lookup.value() : []) : this.field().options ?? []).map(o => ({ value: o.value, label: o.label })));
  readonly hint = computed(() => (this.lookup.error() ? 'No se pudieron cargar las opciones. Recarga la página.' : this.field().hint ?? ''));

  private readonly message = signal<Signal<string | null>>(signal(null));
  readonly error = computed(() => this.message()());
  // zc-field reserva una línea para su mensaje; sin mensaje, esa línea se cierra para no dejar huecos.
  readonly length = signal(0);
  readonly counter = computed(() => (this.field().type === 'textarea' && this.field().maxLength ? `${this.length()}/${this.field().maxLength}` : null));

  private readonly zcField = viewChild(FieldComponent);
  private readonly img = viewChild<ImageFieldComponent>('img');
  private readonly perm = viewChild<PermissionsFieldComponent>('perm');
  /** Id del control para el resumen de errores: el enlace lo enfoca. */
  get controlId(): string { return this.zcField()?.controlId ?? this.img()?.controlId ?? this.perm()?.controlId ?? ''; }

  ngOnInit() {
    runInInjectionContext(this.injector, () => this.message.set(fieldError(this.control())));
    const c = this.control();
    const count = () => this.length.set(typeof c.value === 'string' ? c.value.length : 0);
    count();
    c.valueChanges.subscribe(count);
  }
}
