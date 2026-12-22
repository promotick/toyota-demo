import { ChangeDetectionStrategy, Component, ElementRef, OnInit, inject, input, output, signal, viewChild, viewChildren } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ButtonDirective } from '@zonacards/ui/button';
import { applyServerErrors } from '@zonacards/ui/core';
import { FormSummaryComponent, ZcFormError } from '@zonacards/ui/stepper';
import { ResourceForm, buildForm } from './form-builder';
import { ResourceFieldComponent } from './resource-field.component';
import { FieldDef, FormSection, ResourceDef, Row } from './resource.model';
import { formFields } from './resource.util';

export interface FormSubmit { body: Record<string, unknown>; files: Record<string, File> }

let seq = 0;

/** Formulario dibujado desde la definición: secciones, campos condicionales, reglas entre campos y resumen de errores. */
@Component({
  selector: 'app-resource-form',
  imports: [ReactiveFormsModule, ButtonDirective, FormSummaryComponent, ResourceFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    <form [id]="formId" [formGroup]="form" novalidate class="grid grid-cols-[minmax(0,1fr)] gap-6" (ngSubmit)="submit()">
      <zc-form-summary [errors]="errors()" />
      <ng-content />
      @for (s of sections(); track s.title) {
        <section class="@container grid grid-cols-[minmax(0,1fr)] gap-4" [class]="panel() ? '' : 'rounded-lg border border-border bg-surface p-4 md:p-6'" [attr.aria-label]="s.title">
          @if (!panel() || sections().length > 1) { <div class="grid gap-0.5"><h2 class="text-title-sm font-semibold">{{ s.title }}</h2>@if (s.description) { <p class="text-body-sm text-muted">{{ s.description }}</p> }</div> }
          @else if (s.description) { <p class="text-body-sm text-muted">{{ s.description }}</p> }
          <div class="grid grid-cols-[minmax(0,1fr)] items-start gap-x-5 gap-y-5 @lg:grid-cols-2">
            @for (f of s.fields; track f.id) { <app-resource-field [field]="f" [control]="control(f.id)" [beside]="besideField(s, f)" /> }
          </div>
        </section>
      }
      @if (!panel()) { <div class="sticky bottom-0 z-(--z-sticky) -mx-(--margin-page) flex flex-wrap items-center justify-end gap-3 border-t border-border bg-bg px-(--margin-page) py-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        <button type="button" zcButton variant="outline" [disabled]="busy()" (click)="cancel.emit()">Cancelar</button>
        <button type="submit" zcButton [disabled]="busy()" [attr.aria-busy]="busy() || null">{{ busy() ? 'Guardando…' : submitLabel() }}</button>
      </div> }
    </form>`,
})
export class ResourceFormComponent implements OnInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly def = input.required<ResourceDef>();
  readonly row = input<Row | null>(null);
  readonly busy = input(false);
  readonly submitLabel = input.required<string>();
  /** En el panel lateral: sin tarjetas, y los botones van en el pie del panel (`form` + `formId`). */
  readonly panel = input(false);
  readonly formId = `form-${++seq}`;
  readonly save = output<FormSubmit>();
  readonly cancel = output<void>();

  form!: ResourceForm;
  readonly sections = signal<FormSection[]>([]);
  readonly errors = signal<ZcFormError[]>([]);
  private readonly summary = viewChild.required(FormSummaryComponent, { read: ElementRef });
  private readonly fields = viewChildren(ResourceFieldComponent);
  private saved = '';

  ngOnInit() {
    this.form = buildForm(this.def(), this.row());
    this.refresh();
    this.saved = this.snapshot();
    this.form.valueChanges.subscribe(() => this.refresh());
  }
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
    const v = this.form.getRawValue();
    const editing = !!this.row();
    const next = (this.def().form?.sections ?? []).map(s => ({ ...s, fields: s.fields.filter(f => !f.showIf || f.showIf(v)) })).filter(s => s.fields.length);
    const visible = new Set(next.flatMap(s => s.fields.map(f => f.id)));
    for (const f of formFields(this.def())) {
      const c = this.form.controls[f.id]; const on = visible.has(f.id) && !(editing && f.lockedOnEdit);
      if (on && c.disabled) c.enable({ emitEvent: false }); else if (!on && c.enabled) c.disable({ emitEvent: false });
    }
    for (const r of this.def().form?.rules ?? []) this.form.controls[r.field]?.updateValueAndValidity({ emitEvent: false });
    const key = (l: readonly FormSection[]) => l.map(s => s.title + s.fields.map(f => f.id)).join('|');
    if (key(next) !== key(this.sections())) this.sections.set(next);
  }
  private snapshot() { return JSON.stringify(this.form.getRawValue(), (_k, v: unknown) => (v instanceof File ? `file:${v.name}:${v.size}` : v)); }
  get dirty() { return this.snapshot() !== this.saved; }
  /** Lo guardado pasa a ser el punto de partida: salir ya no pide confirmación. */
  markSaved() { this.saved = this.snapshot(); }

  submit() {
    if (this.busy()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) { this.showErrors(); return; }
    this.errors.set([]);
    const body: Record<string, unknown> = {}; const files: Record<string, File> = {};
    const v = this.form.getRawValue();
    for (const f of this.sections().flatMap(s => s.fields)) {
      const x = v[f.id];
      if (f.type === 'image') { if (x instanceof File) files[f.id] = x; } else body[f.id] = typeof x === 'string' ? x.trim() : x;
    }
    this.save.emit({ body, files });
  }
  /** Errores del servidor en su campo; devuelve los que no pertenecen a ninguno. */
  serverErrors(fields: Record<string, string>): string[] {
    const left = applyServerErrors(this.form, fields);
    this.showErrors();
    return left.map(k => fields[k]);
  }
  private showErrors() {
    this.errors.set(this.sections().flatMap(s => s.fields).filter(f => this.form.controls[f.id].invalid).map(f => ({
      id: this.fields().find(x => x.field().id === f.id)?.controlId ?? '', message: `${f.label}: ${this.messageOf(f.id)}`,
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
