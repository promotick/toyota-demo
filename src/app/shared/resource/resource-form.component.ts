import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, OnInit, Type, afterNextRender, computed, inject, input, output, signal, viewChild, viewChildren } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent } from '@zonacards/ui/icon';
import { ToastService } from '@zonacards/ui/toast';
import { applyServerErrors } from '@zonacards/ui/core';
import { FormSummaryComponent, StepperComponent, ZcFormError } from '@zonacards/ui/stepper';
import { TocComponent } from '@zonacards/ui/toc';
import { SessionService } from '../../core/auth/session.service';
import { FormatService } from '../../core/format/format.service';
import { ResourceForm, buildForm, resolved, summaryLine } from './form-builder';
import { ResourceFieldComponent } from './resource-field.component';
import { Draft } from './resource-memory';
import { FieldContext, FieldDef, FormSection, ResourceDef, Row } from './resource.model';
import { formFields, isFile } from './resource.util';
import { Photo } from './rich-text';

/** `files`: imágenes nuevas y galerías que cambiaron. `kept`: campos de imagen que siguen con lo que ya tenían. */
export interface FormSubmit { body: Record<string, unknown>; files: Record<string, File | readonly Photo[]>; kept: string[] }

let seq = 0;
const print = (x: unknown) => JSON.stringify(x, (_k, v: unknown) => (v instanceof File ? `file:${v.name}:${v.size}` : v));

/** Formulario dibujado desde la definición: secciones, campos condicionales, reglas entre campos, pasos (solo al registrar) y resumen de errores. */
@Component({
  selector: 'app-resource-form',
  imports: [IconComponent, NgComponentOutlet, ReactiveFormsModule, ButtonDirective, FormSummaryComponent, ResourceFieldComponent, StepperComponent, TocComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <div [class]="index() ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_12rem] xl:gap-8' : ''">
    <form [id]="formId" [formGroup]="form" novalidate class="grid grid-cols-[minmax(0,1fr)] gap-6" (ngSubmit)="submit()">
      @if (steps().length) { <zc-stepper [steps]="steps()" [current]="step()" [label]="'Pasos para registrar ' + def().singular" /> }
      <zc-form-summary [errors]="errors()" />
      <ng-content />
      <div #body class="grid grid-cols-[minmax(0,1fr)] gap-6">
      @for (s of sections(); track s.title) {
        <section class="@container grid grid-cols-[minmax(0,1fr)] gap-4" [class]="panel() ? '' : 'rounded-lg border border-border bg-surface p-4 md:p-6'" [attr.aria-label]="s.title" [hidden]="!inStep(s)">
          @if (!panel() || (sections().length > 1 && !alone())) { <div class="grid gap-0.5"><h2 class="text-title-sm font-semibold outline-none" tabindex="-1">{{ s.title }}</h2>@if (s.description) { <p class="text-body-sm text-muted">{{ s.description }}</p> }</div> }
          @else if (s.description) { <p class="text-body-sm text-muted">{{ s.description }}</p> }
          <div class="grid grid-cols-[minmax(0,1fr)] items-start gap-x-5 gap-y-5 @lg:grid-cols-2">
            @for (f of s.fields; track f.id) { <app-resource-field [field]="f" [control]="control(f.id)" [note]="f.off ? (f.note ? { text: f.idle! } : null) : f.note?.(values(), context()) ?? null" [beside]="besideField(s, f)" [record]="row()?.id ?? null" /> }
          </div>
        </section>
      }
      </div>
      @if (!panel()) { <div class="sticky bottom-0 z-(--z-sticky) -mx-(--margin-page) flex flex-wrap items-center justify-end gap-3 border-t border-border bg-bg px-(--margin-page) py-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        @if (def().form?.preview) { <button type="button" zcButton variant="outline" class="mr-auto max-sm:w-full" (click)="showPreview()"><zc-icon name="s:eye" [size]="16" />Vista previa</button> }
        @if (step() > 0) { <button type="button" zcButton variant="outline" [disabled]="busy()" (click)="goTo(step() - 1)">Atrás</button> }
        @else { <button type="button" zcButton variant="outline" [disabled]="busy()" (click)="cancel.emit()">Cancelar</button> }
        <button type="submit" zcButton [disabled]="busy()" [attr.aria-busy]="busy() || null">{{ busy() ? 'Guardando…' : lastStep() ? submitLabel() : 'Siguiente' }}</button>
      </div> }
    </form>
    @if (index()) { <zc-toc class="sticky top-[calc(var(--topbar-h)+1.5rem)] self-start max-xl:hidden" label="Secciones" [for]="body" [offset]="96" [scrollTop]="false" /> }
    </div>
    @if (preview(); as p) { <ng-container *ngComponentOutlet="p; inputs: { values: values(), context: context(), done: closePreview }" /> }`,
})
export class ResourceFormComponent implements OnInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly def = input.required<ResourceDef>();
  readonly row = input<Row | null>(null);
  /** Registro del que se copia un alta. Va en una sola página: casi todo está lleno. */
  readonly from = input<Row | null>(null);
  readonly busy = input(false);
  readonly submitLabel = input.required<string>();
  /** En el panel lateral: sin tarjetas, y los botones van en el pie del panel (`form` + `formId`). */
  readonly panel = input(false);
  /** `id` de la única sección que se muestra, al editar una tarjeta de la página del registro. Lo demás se envía como estaba. */
  readonly only = input<string | null>(null);
  /** Con índice de secciones al costado (pantallas anchas). */
  readonly index = input(false);
  /** Lo que se había escrito antes de recargar; al cambiar algo se avisa con `draftChange`. */
  readonly draft = input<Draft | null>(null);
  readonly draftChange = output<Draft>();
  readonly formId = `form-${++seq}`;
  readonly save = output<FormSubmit>();
  readonly cancel = output<void>();

  form!: ResourceForm;
  readonly sections = signal<FormSection[]>([]);
  /** Lo escrito hasta ahora, para las notas de los campos. */
  readonly values = signal<Record<string, unknown>>({});
  private readonly session = inject(SessionService);
  private readonly fmt = inject(FormatService);
  readonly context = computed<FieldContext>(() => ({ row: this.row(), iniciales: this.session.session()?.iniciales ?? {}, money: n => this.fmt.money(n) }));
  /** Los pasos ocultos siguen dibujados: conservan archivos elegidos y se validan al final. */
  readonly steps = computed(() => (this.row() || this.from() || this.panel() ? [] : [...new Set(this.sections().flatMap(s => (s.step ? [s.step] : [])))]));
  readonly step = signal(0);
  readonly lastStep = computed(() => this.step() >= this.steps().length - 1);
  readonly errors = signal<ZcFormError[]>([]);
  /** Si lo que impide guardar está en otra sección, se muestran todas. */
  private readonly showAll = signal(false);
  readonly alone = computed(() => !!this.only() && !this.showAll());
  private readonly summary = viewChild.required(FormSummaryComponent, { read: ElementRef });
  private readonly fields = viewChildren(ResourceFieldComponent);
  private saved = '';

  constructor() {
    // Al editar, el panel abre antes de tener los datos y el foco cae en «Cerrar». Cuando llegan, pasa al primer campo, como al registrar,
    // salvo que la persona ya se haya movido a otro lugar.
    afterNextRender(() => {
      if (!this.panel() || !this.row()) return;
      const el = this.host.nativeElement; const now = document.activeElement; const dialog = el.closest('[role="dialog"]');
      const idle = !now || now === document.body || now === dialog || (dialog?.contains(now) && !!now.closest('button')?.getAttribute('aria-label')?.startsWith('Cerrar'));
      if (idle) el.querySelector<HTMLElement>('section:not([hidden]) :is(input, textarea, [role="combobox"]):not([disabled])')?.focus({ preventScroll: true });
    });
  }
  ngOnInit() {
    this.form = buildForm(this.def(), this.row() ?? this.from(), !!this.row(), () => this.fmt.now());
    this.refresh();
    this.saved = this.snapshot();
    const d = this.draft();
    if (d) {
      this.form.patchValue(Object.fromEntries(formFields(this.def()).filter(f => !isFile(f) && f.id in d.values).map(f => [f.id, d.values[f.id]])), { emitEvent: false });
      this.refresh(); this.step.set(Math.max(0, Math.min(d.step, this.steps().length - 1)));
    }
    this.form.valueChanges.subscribe(() => { this.refresh(); this.keep(); });
  }
  private keep() { this.draftChange.emit({ step: this.step(), values: Object.fromEntries(formFields(this.def()).filter(f => !isFile(f)).map(f => [f.id, this.form.controls[f.id].value])) }); }
  /** Dos columnas: cada campo ancho ocupa su propia fila y los demás van de a dos. */
  besideField(s: FormSection, f: FieldDef): boolean {
    let row: FieldDef[] = [];
    for (const x of s.fields) {
      if (x.wide || row.length === 2) { if (row.includes(f)) break; row = []; }
      if (!x.wide) row.push(x);
    }
    return row.includes(f) && row.some(x => x.type !== 'switch');
  }
  control(id: string) { return this.form.controls[id] as FormControl<unknown>; }

  /** Muestra los campos que corresponden al valor actual. Uno oculto se deshabilita: no valida ni se envía. */
  private refresh() {
    const v = this.form.getRawValue(); this.values.set(v);
    const editing = !!this.row();
    const next = (this.def().form?.sections ?? []).map(s => ({ ...s, fields: s.fields.flatMap(f => (!f.showIf || f.showIf(v) ? [resolved(f, v)] : f.idle ? [{ ...f, off: true, required: false, ...(f.note ? {} : { hint: f.idle }) }] : [])) })).filter(s => s.fields.length);
    const visible = new Set(next.flatMap(s => s.fields.filter(f => !f.off).map(f => f.id)));
    for (const f of formFields(this.def())) {
      const c = this.form.controls[f.id]; const on = visible.has(f.id) && !(editing && f.lockedOnEdit);
      if (on && c.disabled) c.enable({ emitEvent: false }); else if (!on && c.enabled) c.disable({ emitEvent: false });
    }
    for (const id of new Set([...(this.def().form?.rules ?? []).map(r => r.field), ...formFields(this.def()).filter(f => f.requiredIf).map(f => f.id)])) this.form.controls[id]?.updateValueAndValidity({ emitEvent: false });
    const key = (l: readonly FormSection[]) => l.map(s => s.title + s.fields.map(f => f.id + (f.required ? '*' : '') + (f.off ? '-' : '') + (f.spaces ? f.space?.proporcion : ''))).join('|');
    if (key(next) !== key(this.sections())) this.sections.set(next);
  }
  readonly preview = signal<Type<unknown> | null>(null);
  private readonly toast = inject(ToastService);
  readonly closePreview = () => this.preview.set(null);
  async showPreview() { try { this.preview.set(await this.def().form!.preview!()); } catch { this.toast.error('No se pudo abrir la vista previa', { text: 'Revisa tu conexión y vuelve a intentarlo.' }); } }
  private get start(): Record<string, unknown> { return this.row() ?? this.from() ?? {}; }
  private snapshot() { return print(this.form.getRawValue()); }
  get dirty() { return this.snapshot() !== this.saved; }
  /** Lo guardado pasa a ser el punto de partida: salir ya no pide confirmación. */
  markSaved() { this.saved = this.snapshot(); }

  inStep(s: FormSection) { return this.alone() ? s.id === this.only() : !this.steps().length || s.step === this.steps()[this.step()]; }
  private invalidIn(sections: readonly FormSection[]) { return sections.flatMap(s => s.fields).filter(f => this.form.controls[f.id].invalid); }
  goTo(i: number) {
    this.step.set(i); this.errors.set([]); this.keep();
    setTimeout(() => { const h = this.host.nativeElement.querySelector<HTMLElement>('section:not([hidden]) h2'); h?.focus({ preventScroll: true }); scrollTo({ top: 0 }); });
  }

  /** El botón principal y la tecla Enter: avanza de paso y, en el último, guarda. */
  submit() {
    if (this.busy()) return;
    if (!this.lastStep()) {
      const now = this.sections().filter(s => this.inStep(s));
      for (const f of now.flatMap(s => s.fields)) this.form.controls[f.id].markAsTouched();
      if (this.invalidIn(now).length) this.showErrors(); else this.goTo(this.step() + 1);
      return;
    }
    this.form.markAllAsTouched();
    if (this.form.invalid) { this.showErrors(); return; }
    this.errors.set([]);
    const body: Record<string, unknown> = {}; const files: FormSubmit['files'] = {}; const kept: string[] = [];
    const v = this.form.getRawValue();
    for (const f of this.sections().flatMap(s => s.fields).filter(f => !f.off)) {
      const x = v[f.id];
      if (f.type === 'gallery') { const l = (x ?? []) as Photo[]; if (print(l) !== print(this.start[f.id] ?? [])) files[f.id] = l.map(p => ({ ...p, alt: p.alt.trim() })); if (l.some(p => typeof p.src === 'string')) kept.push(f.id); }
      else if (f.type === 'image') { if (x instanceof File) files[f.id] = x; else if (x) kept.push(f.id); } else body[f.id] = typeof x === 'string' ? x.trim() : x;
    }
    this.save.emit({ body, files, kept });
  }
  /** Errores del servidor en su campo; devuelve los que no pertenecen a ninguno. */
  serverErrors(fields: Record<string, string>): string[] {
    const left = applyServerErrors(this.form, fields);
    this.showErrors();
    return left.map(k => fields[k]);
  }
  /** Con pasos, muestra los errores del paso actual o abre el primero que los tenga: un enlace a un campo oculto no llevaría a nada. */
  private showErrors() {
    if (this.alone() && !this.invalidIn(this.sections().filter(s => this.inStep(s))).length && this.invalidIn(this.sections()).length) this.showAll.set(true);
    const at = (i: number) => this.invalidIn(this.sections().filter(s => s.step === this.steps()[i]));
    if (this.steps().length && !at(this.step()).length) { const i = this.steps().findIndex((_, n) => at(n).length); if (i >= 0) this.step.set(i); }
    this.errors.set(this.invalidIn(this.sections().filter(s => this.inStep(s))).map(f => ({
      id: this.fields().find(x => x.field().id === f.id)?.controlId ?? '', message: summaryLine(f, this.messageOf(f.id)),
    })));
    if (!this.errors().length) return;
    setTimeout(() => {
      const el = this.summary().nativeElement as HTMLElement;
      el.scrollIntoView({ block: 'center' });
      (el.querySelector<HTMLElement>('[tabindex="-1"]') ?? this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]'))?.focus({ preventScroll: true });
    });
  }
  private messageOf(id: string) { const e = this.form.controls[id].errors ?? {}; return typeof e['server'] === 'string' ? e['server'] : 'Revisa este dato.'; }
}
