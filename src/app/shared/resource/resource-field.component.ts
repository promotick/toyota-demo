import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, OnInit, Signal, afterNextRender, computed, effect, inject, input, resource, runInInjectionContext, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, ReactiveFormsModule } from '@angular/forms';
import { PhoneValue, fieldError, isIsoDate } from '@zonacards/ui/core';
import { ButtonDirective } from '@zonacards/ui/button';
import { ColorFieldComponent } from '@zonacards/ui/color';
import { DateFieldComponent } from '@zonacards/ui/date-field';
import { DateTimeFieldComponent } from '@zonacards/ui/datetime-field';
import { FieldComponent, InputDirective } from '@zonacards/ui/field';
import { ZcOption } from '@zonacards/ui/listbox';
import { IconComponent } from '@zonacards/ui/icon';
import { LocationPickerComponent } from '@zonacards/ui/location-picker';
import { MoneyFieldComponent } from '@zonacards/ui/money-field';
import { NumberFieldComponent } from '@zonacards/ui/number-field';
import { PhoneFieldComponent } from '@zonacards/ui/phone-field';
import { RadioComponent, RadioGroupComponent } from '@zonacards/ui/radio';
import { RichTextComponent } from '@zonacards/ui/rich-text';
import { SelectComponent } from '@zonacards/ui/select';
import { SwitchComponent } from '@zonacards/ui/switch';
import { UbigeoSelectComponent, loadUbigeo } from '@zonacards/ui/ubigeo';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { matchPin } from './district-match';
import { LatLng, parsePhone, phoneText } from './field-values';
import { GalleryFieldComponent } from './gallery-field.component';
import { GuestsFieldComponent } from './guests-field.component';
import { ImageFieldComponent } from './image-field.component';
import { PermissionsFieldComponent } from './permissions-field.component';
import { ResourceApi } from './resource-api.service';
import { FieldDef, FieldNote, Guests, LookupOption } from './resource.model';
import { htmlLength } from './rich-text';
import { StepsFieldComponent } from './steps-field.component';

let seq = 0;
/** Un aviso con la acción que lo resuelve. */
interface Follow { text: string; label?: string; act?: () => void }

/** Un campo del formulario: el tipo de su definición elige el control del sistema de diseño. */
@Component({
  selector: 'app-resource-field',
  imports: [ButtonDirective, ColorFieldComponent, ReactiveFormsModule, DateFieldComponent, DateTimeFieldComponent, FieldComponent, IconComponent, InputDirective, LocationPickerComponent, MoneyFieldComponent, NumberFieldComponent, PhoneFieldComponent, RadioComponent, RadioGroupComponent, RichTextComponent, SelectComponent, SwitchComponent, UbigeoSelectComponent, GalleryFieldComponent, GuestsFieldComponent, ImageFieldComponent, PermissionsFieldComponent, StepsFieldComponent],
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
    } @else if (f.type === 'choice') {
      <div [id]="ownId" tabindex="-1" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 outline-none">
        <span class="text-body-sm font-medium leading-5" aria-hidden="true">{{ f.label }}@if (f.required) { <span class="ml-1 text-danger">*</span> }</span>
        <zc-radio-group variant="card" [class.opacity-60]="f.off" class="[&_label>span]:content-start [&>div]:sm:grid-cols-[repeat(auto-fit,minmax(min(15rem,100%),1fr))]" [attr.aria-label]="f.label" [attr.aria-describedby]="error() ? ownId + '-e' : null" [required]="!!f.required" [disabled]="!!f.off" [value]="current()" (valueChange)="put($any($event))">
          @for (o of f.options; track o.value) { <zc-radio [value]="o.value" [description]="o.hint ?? ''">{{ o.label }}</zc-radio> }
        </zc-radio-group>
        @if (hint()) { <p class="text-caption text-muted">{{ hint() }}</p> }
        @if (error()) { <p [id]="ownId + '-e'" class="flex items-start gap-1.5 text-caption leading-5 text-danger" role="alert"><zc-icon name="s:danger-circle" [size]="16" class="mt-0.5 shrink-0" />{{ error() }}</p> }
      </div>
    } @else if (f.type === 'image') {
      <app-image-field #img [label]="f.label" [hint]="f.hint ?? ''" [space]="f.space" [required]="!!f.required" [error]="error()" [formControl]="$any(c)" />
    } @else if (f.type === 'permissions') {
      <app-permissions-field #perm [error]="error()" [formControl]="$any(c)" />
    } @else if (f.type === 'ubigeo') {
      <div [id]="ownId" tabindex="-1" role="group" class="outline-none" [attr.aria-label]="f.label"><zc-ubigeo-select [required]="!!f.required" [error]="error()" [value]="$any(current())" (valueChange)="put($event)" /></div>
    } @else if (f.type === 'location') {
      <div [id]="ownId" tabindex="-1" role="group" (focusout)="leftCoords($event)" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 outline-none" [class]="typing() ? '' : '[&>zc-location-picker>div:not(:has(>button))]:hidden'" [attr.aria-label]="f.label">
        <!-- El mapa solo lee su centro al dibujarse: al elegir otro distrito se dibuja de nuevo. Con el pin puesto no: se perdería lo que la persona está mirando. -->
        @for (k of [mapKey()]; track k) { <zc-location-picker [label]="f.label" [center]="center()" [value]="$any(current())" (valueChange)="pinned($event)" /> }
        @if (hint() && !current()) { <p class="text-body-sm text-muted">{{ hint() }}</p> }
        <div role="status">
          @if (follow(); as n) {
            <div class="flex min-w-0 items-start gap-2 rounded-md bg-surface-2 p-3 text-body-sm"><zc-icon name="s:info-circle" [size]="20" class="shrink-0" />
              <p class="min-w-0">{{ n.text }} @if (n.act; as act) { <button type="button" class="min-h-6 cursor-pointer font-medium underline underline-offset-2" (click)="act()">{{ n.label }}</button> }</p>
            </div>
          }
        </div>
        <!-- El pin ya da el dato: escribirlo queda para pegar un punto exacto o para quien no usa el mapa con el mouse. -->
        @if (!typing()) { <button type="button" class="min-h-6 cursor-pointer justify-self-start text-body-sm font-medium text-fg underline underline-offset-2" (click)="typeCoords()">Escribir coordenadas</button> }
        @if (error()) { <p class="text-caption text-danger" role="alert">{{ error() }}</p> }
      </div>
    } @else if (f.type === 'guests') {
      <app-guests-field [field]="f" [controlId]="ownId" [error]="error()" [record]="record()" [value]="$any(current()) ?? noGuests" (valueChange)="put($event)" />
    } @else if (f.type === 'steps') {
      <app-steps-field [field]="f" [list]="c" [controlId]="ownId" [error]="error()" />
    } @else if (f.type === 'gallery') {
      <app-gallery-field [field]="f" [list]="c" [controlId]="ownId" [error]="error()" />
    } @else {
      <zc-field [label]="f.label" [hint]="hint()" [required]="!!f.required" [error]="error()" [counter]="counter()">
        @switch (f.type) {
          @case ('textarea') { <textarea zcInput rows="4" [formControl]="$any(c)" [attr.maxlength]="f.maxLength ?? null"></textarea> }
          @case ('richtext') { <zc-rich-text [value]="$any(current()) || ''" (valueChange)="put($event)" [maxLength]="f.maxLength ?? 1000" (focusout)="c.markAsTouched()" /> }
          @case ('select') { <zc-select [options]="options()" [placeholder]="loading() ? 'Cargando…' : 'Elige una opción'" [invalid]="!!error()" [formControl]="$any(c)" /> }
          @case ('multiselect') {
            <!-- Dentro de un formulario, zc-select ignora «disabled»: el que depende de otro campo se enlaza a mano. -->
            @if (f.dependsOn) { <zc-select [options]="options()" [multiple]="true" [disabled]="!parent()" [placeholder]="loading() ? 'Cargando…' : parent() ? 'Elige una o más' : 'Primero elige la marca'" [invalid]="!!error()" [value]="$any(current())" (valueChange)="put($any($event))" (focusout)="c.markAsTouched()" /> }
            @else { <zc-select [options]="options()" [multiple]="true" [placeholder]="loading() ? 'Cargando…' : 'Elige una o más'" [invalid]="!!error()" [formControl]="$any(c)" /> }
          }
          @case ('phone') { <zc-phone-field [invalid]="!!error()" [value]="phone()" (valueChange)="putPhone($event)" (focusout)="c.markAsTouched()" /> }
          @case ('color') { <zc-color-field [value]="$any(current()) || '#172948'" (valueChange)="put($event)" (focusout)="c.markAsTouched()" /> }
          @case ('integer') { <zc-number-field [min]="f.min ?? 0" [max]="f.max ?? maxInt" [invalid]="!!error()" [formControl]="$any(c)" /> }
          @case ('decimal') { <zc-number-field [min]="0" [max]="f.max ?? maxInt" [decimals]="2" [invalid]="!!error()" [formControl]="$any(c)" /> }
          @case ('percent') { <zc-number-field [min]="0" [max]="100" [decimals]="2" suffix="%" [invalid]="!!error()" [formControl]="$any(c)" /> }
          @case ('money') { <zc-money-field (focusin)="selectAll($event)" [country]="region.pais" [invalid]="!!error()" [formControl]="$any(c)" /> }
          @case ('date') { <zc-date-field [min]="min()" [max]="max()" [timeZone]="region.zonaHoraria" [invalid]="!!error()" [formControl]="$any(c)" /> }
          @case ('datetime') { <zc-datetime-field #dt class="max-sm:[&>[role=group]]:grid-cols-[minmax(0,1fr)]" [min]="min()" [max]="max()" [timeZone]="region.zonaHoraria" [invalid]="!!error()" [value]="$any(current())" (valueChange)="put($event)" (focusout)="left()" /> }
          @default { <input zcInput [type]="f.type" [formControl]="$any(c)" [attr.maxlength]="f.maxLength ?? null" autocomplete="off" /> }
        }
      </zc-field>
      @if (f.groups) {
        @if (groups().length > 1) {
          <div class="mt-2 flex min-w-0 flex-wrap gap-2" role="group" aria-label="Elegir por departamento">
            @for (g of groups(); track g.name) { <button type="button" zcButton [variant]="g.on ? 'primary' : 'outline'" size="sm" [attr.aria-pressed]="g.on" (click)="pickGroup(g)">{{ g.name }} ({{ g.ids.length }})</button> }
          </div>
        }
        <p role="status" class="mt-2 text-body-sm empty:hidden" [class]="reach()?.warn ? 'text-warning' : 'text-muted'">{{ reach()?.text }}</p>
      }
      <!-- Siempre presente: un lector de pantalla solo anuncia los cambios de una región que ya existía. -->
      @if (f.note) {
        <div role="status" class="flex min-h-7 min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-caption" [class]="note()?.warn ? 'text-warning' : 'text-muted'">
          @if (note(); as n) {
            <span>{{ n.text }}</span>
            @if (n.badge) { <span class="inline-flex min-h-7 items-center rounded-full border border-border bg-surface px-3 font-medium text-fg">{{ n.badge }}</span> }
            @if (n.use; as u) { <button type="button" class="min-h-6 cursor-pointer font-medium text-fg underline underline-offset-2" (click)="use(u.value)">{{ u.label }}</button> }
          }
        </div>
      }
    }`,
})
export class ResourceFieldComponent implements OnInit {
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  /** zc-money-field reescribe su texto al recibir el foco y pierde la selección: sin esto, 39 más «90» quedaba en 3990. */
  selectAll(e: FocusEvent) { const input = e.target as HTMLInputElement; afterNextRender(() => { if (document.activeElement === input) input.select(); }, { injector: this.injector }); }
  readonly ownId = `campo-${++seq}`;
  readonly region = inject(PROGRAM).region;
  readonly maxInt = Number.MAX_SAFE_INTEGER;
  readonly field = input.required<FieldDef>();
  readonly control = input.required<FormControl<unknown>>();
  /** Interruptor en la misma fila que un campo con etiqueta: baja para quedar a la altura del control. */
  readonly beside = input(false);
  readonly note = input<FieldNote | null>(null);
  /** ID del registro que se edita. */
  readonly noGuests: Guests = { segmentos: [], vines: [], participantes: [] };
  readonly record = input<number | null>(null);
  /** El botón desaparece al usarse: el foco pasa al campo que se llenó. */
  use(v: unknown) { const c = this.control(); c.setValue(v); c.markAsDirty(); c.markAsTouched(); document.getElementById(this.controlId)?.focus(); }
  private readonly lookup = inject(ResourceApi).lookup(() => this.field().lookup);
  readonly loading = computed(() => this.lookup.isLoading());
  private readonly found = computed<readonly LookupOption[]>(() => (this.lookup.hasValue() ? this.lookup.value().filter(o => !this.field().dependsOn || o.padre === this.parent()) : []));
  readonly options = computed<ZcOption<unknown>[]>(() => (this.field().lookup ? this.found().map(o => ({ value: o.value, label: o.label, ...(o.inactivo ? { description: 'Inactivo' } : {}) })) : (this.field().options ?? []).map(o => ({ value: o.value, label: o.label }))));
  private readonly picked = computed(() => { const v = this.current(); return Array.isArray(v) ? (v as number[]) : []; });
  /** Las opciones activas por su grupo, para elegirlas de una vez. */
  readonly groups = computed(() => {
    const by = new Map<string, number[]>(); for (const o of this.found()) if (o.grupo && !o.inactivo) by.set(o.grupo, [...(by.get(o.grupo) ?? []), o.value]);
    return [...by].map(([name, ids]) => ({ name, ids, on: ids.every(i => this.picked().includes(i)) }));
  });
  pickGroup(g: { ids: number[]; on: boolean }) { const rest = this.picked().filter(i => !g.ids.includes(i)); this.put(g.on ? rest : [...rest, ...g.ids]); }
  /** A qué grupos se llega con lo elegido; sin elegir nada, con todo. */
  readonly reach = computed<{ text: string; warn?: boolean } | null>(() => {
    if (!this.parent() || !this.lookup.hasValue()) return null;
    if (!this.found().some(o => !o.inactivo)) return { warn: true, text: 'Esta marca no tiene locales activos. Elige «En línea», o registra o activa un local.' };
    const ids = this.picked(); const names = this.groups().filter(g => !ids.length || g.ids.some(i => ids.includes(i))).map(g => g.name);
    return names.length ? { text: `${this.field().groups} ${new Intl.ListFormat('es').format(names)}.` } : { warn: true, text: 'Ninguno de los locales elegidos está activo.' };
  });
  readonly hint = computed(() => (this.lookup.error() ? 'No se pudieron cargar las opciones. Recarga la página.' : this.field().hint ?? ''));

  /** Valor de los controles que no son de formularios reactivos. */
  readonly current = signal<unknown>(null);
  put(v: LatLng | Guests | string | number[] | null) { const c = this.control(); if (JSON.stringify(v) === JSON.stringify(c.value)) return; c.setValue(v); c.markAsDirty(); }
  /** El país elegido se conserva aunque todavía no haya número. */
  readonly phone = signal<PhoneValue>({ country: this.region.pais, number: '' });
  putPhone(v: PhoneValue) { this.phone.set(v); this.put(phoneText(v)); }
  /** Valor del campo del que depende este: la marca de sus locales o el distrito de su mapa. */
  readonly parent = signal<unknown>(null);
  readonly typing = signal(false);
  /** El enlace desaparece al usarse: el foco pasa a la latitud. */
  typeCoords() { this.typing.set(true); afterNextRender(() => document.getElementById(this.ownId)?.querySelector<HTMLElement>('zc-location-picker input')?.focus(), { injector: this.injector }); }
  private readonly tree = resource({ params: () => (this.field().type === 'location' && this.field().centerFrom ? true : undefined), loader: () => loadUbigeo() });
  private readonly geo = computed(() => (this.tree.hasValue() ? this.tree.value() : null));
  readonly center = computed<[number, number]>(() => { const d = this.geo()?.district(String(this.parent() ?? '')); return d?.lat && d.lng ? [d.lat, d.lng] : [-12.0464, -77.0428]; });
  readonly mapKey = signal('');

  // El distrito y el pin dicen lo mismo de dos formas. Manda lo último que se cambió: el otro lo sigue, se avisa y se puede deshacer.
  readonly follow = signal<Follow | null>(null);
  private source: AbstractControl | null = null;
  /** Último distrito elegido y el que puso este campo. */
  private last: string | null = null;
  private own: string | null = null;
  /** Pareja que la persona decidió conservar. */
  private kept = '';
  /** Punto que había antes de escribir coordenadas: a medio escribir no se compara. */
  private before: LatLng | null | undefined;
  /** «Arequipa», y no «Arequipa, Arequipa, Arequipa». */
  private nameOf(code: string) { return [...new Set(this.geo()!.label(code).split(', '))].join(', '); }
  private pair(p: LatLng | null, code: string | null) { return JSON.stringify([p, code]); }
  private setPlace(code: string | null, pin: LatLng | null) {
    this.own = this.last = code; this.kept = this.pair(pin, code); this.put(pin); this.source!.setValue(code); this.source!.markAsDirty();
  }
  private restore(code: string | null, pin: LatLng | null) { this.setPlace(code, pin); this.follow.set(null); this.mapKey.update(k => k + '·'); }
  pinned(p: LatLng | null) {
    const before = this.current() as LatLng | null; this.put(p);
    const now = document.activeElement; if (now instanceof HTMLInputElement && document.getElementById(this.ownId)?.contains(now)) { if (this.before === undefined) this.before = before; return; }
    this.followPin(before);
  }
  /** De Latitud a Longitud todavía se está escribiendo el mismo punto. */
  leftCoords(e: FocusEvent) { const to = e.relatedTarget; if (this.before === undefined || (to instanceof HTMLInputElement && (e.currentTarget as HTMLElement).contains(to))) return; const before = this.before; this.before = undefined; this.followPin(before); }
  private followPin(before: LatLng | null) {
    const p = this.current() as LatLng | null; const geo = this.geo(); this.follow.set(null); if (!p || !geo || !this.source) return;
    const code = (this.source.value as string | null) || null; const { fit, nearest } = matchPin(p, code, geo.file.distritos);
    if (fit === 'nowhere') this.follow.set({ text: 'El pin quedó lejos de cualquier distrito. Revisa el punto.' });
    else if (fit === 'near') this.follow.set({ text: `El pin parece estar en ${nearest!.nombre}, no en ${geo.district(code)?.nombre}.`, label: `Cambiar a ${nearest!.nombre}`, act: () => { this.setPlace(nearest!.codigo, p); this.follow.set(null); } });
    else if (fit === 'away') {
      this.setPlace(nearest!.codigo, p); const name = this.nameOf(nearest!.codigo);
      this.follow.set({ text: code ? `Cambiamos el distrito a ${name}, donde está el pin. Revisa también la dirección.` : `Completamos el distrito con el pin: ${name}. Revísalo.`, label: 'Deshacer', act: () => this.restore(code, before) });
    }
  }
  private followDistrict(code: string | null) {
    const geo = this.geo()!; const p = this.current() as LatLng | null; const last = this.last; if (code) this.last = code;
    if (!this.source?.dirty || code === this.own) return; this.own = null; this.follow.set(null);
    if (!code || !p || this.kept === this.pair(p, code)) return;
    const { fit, nearest } = matchPin(p, code, geo.file.distritos); if (fit !== 'near' && fit !== 'away') return;
    this.put(null);
    this.follow.set({ text: `Quitamos el pin, que estaba en ${this.nameOf(nearest!.codigo)}. Márcalo en ${geo.district(code)?.nombre}.`, ...(fit === 'near' ? { label: 'Conservar el pin', act: () => this.restore(code, p) } : last ? { label: 'Deshacer', act: () => this.restore(last, p) } : {}) });
  }

  constructor() {
    effect(() => {
      const code = (this.parent() as string | null) || null; const center = this.center().join(); if (!this.geo()) return;
      untracked(() => { this.followDistrict(code); if (!this.current()) this.mapKey.set(center); });
    });
    // Otra marca: se quitan los locales que no son suyos.
    effect(() => {
      if (!this.field().dependsOn || !this.lookup.hasValue() || this.lookup.isLoading()) return; const ids = new Set(this.options().map(o => o.value));
      untracked(() => { const v = this.control().value; if (Array.isArray(v) && v.some(x => !ids.has(x))) { this.control().setValue(v.filter(x => ids.has(x))); this.control().markAsDirty(); } });
    });
  }

  /** Días que el calendario deja elegir. */
  private readonly fmt = inject(FormatService);
  private readonly edges = signal<{ after: unknown; before: unknown }>({ after: null, before: null });
  readonly min = computed(() => { const f = this.field(); const days = [f.future ? this.fmt.today() : '', this.dayOf(this.edges().after)].filter(Boolean).sort(); return days.at(-1) ?? null; });
  readonly max = computed(() => this.dayOf(this.edges().before) || null);
  private dayOf(v: unknown) { return typeof v === 'string' && isIsoDate(v.slice(0, 10)) ? v.slice(0, 10) : ''; }
  private readonly dt = viewChild('dt', { read: ElementRef });
  /** Fecha y hora son dos partes: abrir el calendario o pasar de una a otra no es dejar el campo, y todavía no se marca el error. */
  left() {
    setTimeout(() => {
      const el = this.dt()?.nativeElement as HTMLElement | undefined; const now = document.activeElement; if (!el || el.contains(now)) return;
      const panel = now?.closest('zc-panel'); if (panel && !panel.contains(el)) return;
      this.control().markAsTouched();
    });
  }

  private readonly message = signal<Signal<string | null>>(signal(null));
  readonly error = computed(() => this.message()());
  readonly length = signal(0);
  readonly counter = computed(() => (['textarea', 'richtext'].includes(this.field().type) && this.field().maxLength ? `${this.length()}/${this.field().maxLength}` : null));

  private readonly zcField = viewChild(FieldComponent);
  private readonly img = viewChild<ImageFieldComponent>('img');
  private readonly perm = viewChild<PermissionsFieldComponent>('perm');
  /** Id del control para el resumen de errores: el enlace lo enfoca. */
  get controlId(): string { return this.zcField()?.controlId ?? this.img()?.controlId ?? this.perm()?.controlId ?? this.ownId; }

  ngOnInit() {
    runInInjectionContext(this.injector, () => this.message.set(fieldError(this.control())));
    const c = this.control();
    const count = () => this.length.set(typeof c.value !== 'string' ? 0 : this.field().type === 'richtext' ? htmlLength(c.value) : c.value.length);
    count();
    const sync = () => { this.current.set(c.value); if (this.field().type === 'phone' && phoneText(this.phone()) !== (c.value ?? '')) this.phone.set(parsePhone(c.value, this.region.pais) ?? { country: this.region.pais, number: '' }); };
    sync();
    c.valueChanges.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => { count(); sync(); });
    const { after, before } = this.field();
    for (const [side, id] of [['after', after], ['before', before]] as const) {
      const other = id ? c.parent?.get(id) : null; if (!other) continue;
      const read = (v: unknown) => this.edges.update(e => ({ ...e, [side]: v })); read(other.value); other.valueChanges.pipe(takeUntilDestroyed(this.destroy)).subscribe(read);
    }
    const from = c.parent?.get(this.field().dependsOn ?? this.field().centerFrom ?? '');
    if (from) { this.source = from; this.parent.set(from.value); from.valueChanges.pipe(takeUntilDestroyed(this.destroy)).subscribe(v => this.parent.set(v)); }
  }
}
