import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, linkedSignal, resource, signal, untracked, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent } from '@zonacards/ui/icon';
import { OverlayComponent } from '@zonacards/ui/overlay';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import { ToastService } from '@zonacards/ui/toast';
import { HasUnsavedChanges } from '@zonacards/ui/unsaved';
import { moduleById, routeOf } from '../../core/access/modules';
import { safeReturnUrl } from '../../core/auth/guards';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { AppError, errorMessage } from '../../core/http/app-error';
import { FormSubmit, ResourceFormComponent } from './resource-form.component';
import { ResourceApi } from './resource-api.service';
import { Draft, ResourceMemory, warnOnUnload } from './resource-memory';
import { ResourcePanel } from './resource-panel';
import { FieldDef, ResourceDef } from './resource.model';
import { applyProgram, formFields } from './resource.util';

/** Tiempo de la salida animada del panel antes de cambiar la URL. */
const PANEL_OUT = 240;

/** Alta y edición de cualquier recurso: {ruta}/registrar y {ruta}/:id. Un solo campo, en un modal; varios, en el panel lateral; con `form.page`, en su página. */
@Component({
  selector: 'app-resource-form-page',
  imports: [NgTemplateOutlet, RouterLink, AlertComponent, ButtonDirective, IconComponent, OverlayComponent, PageHeaderComponent, ResourceFormComponent, SkeletonComponent, StateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (panel && short()) {
      <zc-modal [title]="title()" [subtitle]="subtitle()" [busy]="busy()" [open]="open()" (closed)="back()">
        <ng-container *ngTemplateOutlet="content" />
        <div zcOverlayFooter><ng-container *ngTemplateOutlet="actions" /></div>
      </zc-modal>
    } @else if (panel) {
      <zc-drawer [title]="title()" [subtitle]="subtitle()" [busy]="busy()" [open]="open()" (closed)="back()">
        <ng-container *ngTemplateOutlet="content" />
        <div zcOverlayFooter><ng-container *ngTemplateOutlet="actions" /></div>
      </zc-drawer>
    } @else {
      <div class="mx-auto grid w-full max-w-(--content-narrow) grid-cols-[minmax(0,1fr)] gap-6" [class]="index() ? 'xl:max-w-[calc(var(--content-narrow)+14rem)]' : ''">
        <zc-page-header [title]="title()" [crumbs]="crumbs()" />
        <ng-container *ngTemplateOutlet="content" />
      </div>
    }
    <ng-template #actions>
      <button type="button" zcButton variant="outline" [disabled]="busy()" (click)="back()">Cancelar</button>
      @if (form(); as f) { <button type="submit" zcButton [attr.form]="f.formId" [disabled]="busy()" [attr.aria-busy]="busy() || null">{{ busy() ? 'Guardando…' : submitLabel() }}</button> }
    </ng-template>
    <ng-template #content>
      @if (row.error()) {
        <zc-state kind="error" icon="s:danger-circle" title="No se pudo abrir el registro" [text]="loadError().message" [reference]="loadError().reference">
          @if (loadError().status === 404) { <a zcButton variant="outline" [routerLink]="base()" queryParamsHandling="preserve">Volver a {{ def().plural }}</a> }
          @else { <button zcButton variant="outline" (click)="row.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button> }
        </zc-state>
      } @else if (row.isLoading()) {
        <div class="grid gap-4" aria-busy="true"><zc-skeleton variant="block" [class]="short() ? 'h-22' : 'h-64'" />@if (!short()) { <zc-skeleton variant="block" class="h-48" /> }</div>
      } @else {
        @for (round of [round()]; track round) {
        <app-resource-form [def]="def()" [row]="editing() ? current() : null" [from]="copy()" [busy]="busy()" [panel]="!!panel" [index]="index()" [only]="section()?.id ?? null" [submitLabel]="submitLabel()" [draft]="draft()" (draftChange)="keep($event)" (save)="save($event)" (cancel)="back()">
          @if (copy()) { <zc-alert tone="info" [title]="'Copia de «' + subtitle() + '»'">{{ def().form!.duplicate!.note }}</zc-alert> }
          @if (draft()) {
            <zc-alert tone="info" title="Recuperamos lo que habías escrito">
              @if (hasImages() && !copy()) { Las imágenes no se guardan: vuelve a elegirlas. }
              <button type="button" class="block min-h-6 cursor-pointer font-medium underline underline-offset-2" (click)="discard()">{{ copy() ? 'Descartar y volver a la copia' : 'Descartar y empezar de nuevo' }}</button>
            </zc-alert>
          }
          @if (failure(); as f) { <zc-alert tone="danger" [title]="f.title">{{ f.text }}</zc-alert> }
        </app-resource-form>
        }
      }
    </ng-template>`,
})
export class ResourceFormPage implements HasUnsavedChanges {
  private readonly api = inject(ResourceApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly session = inject(SessionService);
  private readonly program = inject(PROGRAM);
  readonly panel = inject(ResourcePanel, { optional: true });
  private readonly drawer = viewChild(OverlayComponent);
  readonly open = signal(true);
  private leaving?: ReturnType<typeof setTimeout>;
  readonly resourceDef = input.required<ResourceDef>();
  /** Id de la ruta; sin él, es un alta. */
  readonly id = input<string>();
  /** Id del registro que se duplica (`registrar?desde=5`). */
  readonly desde = input<string>();
  /** En la página del registro: la única sección que se edita. */
  readonly seccion = input<string>();
  /** Pantalla del panel desde la que se llegó: ahí se vuelve en lugar del listado. */
  readonly volver = input<string>();
  /** Listas de referencia que llegan elegidas (`p.marcaId=1`). */
  private readonly preset = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly section = computed(() => (this.panel ? this.def().form?.sections.find(s => s.id && s.id === this.seccion()) : undefined));
  readonly def = computed(() => {
    let def = applyProgram(this.resourceDef(), this.program); const given = (f: FieldDef) => (f.lookup && f.type === 'select' && /^\d+$/.test(this.preset.get('p.' + f.id) ?? '') ? Number(this.preset.get('p.' + f.id)) : null);
    if (def.form && this.id() === undefined && formFields(def).some(f => given(f))) def = { ...def, form: { ...def.form, sections: def.form.sections.map(s => ({ ...s, fields: s.fields.map(f => (given(f) ? { ...f, initial: given(f) } : f)) })) } };
    const v = this.session.session()?.iniciales;
    return !v || !def.form || !formFields(def).some(f => f.initialFrom) ? def : { ...def, form: { ...def.form, sections: def.form.sections.map(s => ({ ...s, fields: s.fields.map(f => (f.initialFrom && v[f.initialFrom] ? { ...f, initial: v[f.initialFrom] } : f)) })) } };
  });
  readonly base = computed(() => routeOf(moduleById(this.def().module)));
  readonly editing = computed(() => this.id() !== undefined);
  /** Al registrar guían los pasos; al editar o duplicar todo va en una página y, si es larga, lleva índice. */
  readonly index = computed(() => !this.panel && (this.editing() || !!this.copy()) && (this.def().form?.sections.length ?? 0) > 3);
  private readonly source = computed(() => (!this.editing() && this.def().form?.duplicate ? this.desde() : undefined));
  readonly title = computed(() => (this.section() ? `Editar ${this.section()!.title.toLowerCase()}` : this.editing() ? `Editar ${this.def().singular}` : this.source() ? `Duplicar ${this.def().singular}` : this.def().nuevo ?? ''));
  /** Un solo campo: un panel de toda la altura quedaría vacío. */
  readonly short = computed(() => formFields(this.def()).length === 1);
  readonly submitLabel = computed(() => (this.editing() ? 'Guardar cambios' : `Registrar ${this.def().singular}`));
  readonly subtitle = computed(() => { const r = this.current(); const name = r?.[this.def().card.title]; return typeof name === 'string' ? name : ''; });
  readonly crumbs = computed(() => [{ label: 'Inicio', link: '/' }, { label: this.def().titulo, link: this.base() }, { label: this.title() }]);

  readonly row = resource({
    // Un alta no carga nada: el formulario aparece de inmediato y el foco va al primer campo.
    params: () => { const id = this.id() ?? this.source(); return id === undefined ? undefined : { def: this.def(), id }; },
    loader: ({ params }) => (/^\d+$/.test(params.id) ? this.api.get(params.def, Number(params.id)) : Promise.reject(new AppError(404, 'El registro no existe o fue retirado.', ''))),
  });
  readonly current = computed(() => (this.row.hasValue() ? this.row.value() : null) ?? null);
  readonly copy = computed(() => { const r = this.current(); const d = this.def().form?.duplicate; return r && d && this.source() ? { ...r, ...Object.fromEntries(d.clear.map(k => [k, null])) } : null; });
  readonly loadError = computed(() => { const e = this.row.error(); return e instanceof AppError ? e : new AppError(500, errorMessage(e), ''); });

  readonly busy = signal(false);
  readonly failure = signal<{ title: string; text: string } | null>(null);
  readonly form = viewChild(ResourceFormComponent);
  /** Id ya creado cuando los datos se guardaron pero las imágenes fallaron: el reintento no duplica el registro. */
  private createdId: number | null = null;

  hasUnsavedChanges() { return this.session.active() && (this.form()?.dirty ?? false); }
  /** Borrador de un alta en página propia: sobrevive a recargar la página o a que venza la sesión. */
  private readonly memory = inject(ResourceMemory);
  readonly round = signal(0);
  private readonly drafts = computed(() => !this.panel && !this.editing());
  readonly draft = linkedSignal<Draft | null>(() => (this.drafts() ? untracked(() => this.memory.draft(this.draftKey())) : null));
  readonly hasImages = computed(() => formFields(this.def()).some(f => f.type === 'image'));
  private readonly draftKey = computed(() => this.def().module + (this.source() ? ':' + this.source() : ''));
  keep(d: Draft) { if (this.drafts()) this.memory.setDraft(this.draftKey(), this.form()?.dirty ? d : null); }
  discard() { this.memory.setDraft(this.draftKey(), null); this.draft.set(null); this.failure.set(null); this.round.update(n => n + 1); }

  constructor() {
    warnOnUnload(() => this.hasUnsavedChanges());
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.leaving);
      // Salir sin guardar descarta el borrador; si la sesión venció, se conserva para cuando vuelva a entrar.
      if (this.drafts() && this.session.active()) this.memory.setDraft(this.draftKey(), null);
      const id = this.editing() ? Number(this.id()) : this.createdId ?? (Number(this.source()) || null);
      if (!this.panel && id && this.router.getCurrentNavigation()?.finalUrl?.toString().split('?')[0] === this.base()) this.memory.leaveRecord(this.def().module, id);
    });
  }

  /** Vuelve al listado con sus filtros. Con cambios sin guardar, el panel sigue abierto mientras el guard pregunta. */
  back() {
    const to = safeReturnUrl(this.volver()); const keys = this.preset.keys.filter(k => k.startsWith('p.'));
    const go = () => void (to !== '/' ? this.router.navigateByUrl(to) : this.router.navigate([this.panel?.home() ?? this.base()], { queryParams: { desde: null, ...Object.fromEntries(keys.map(k => [k, null])) }, queryParamsHandling: 'merge', scroll: this.panel ? 'manual' : 'after-transition' }));
    clearTimeout(this.leaving);
    if (!this.panel) go();
    else if (this.hasUnsavedChanges()) { this.drawer()?.open.set(true); go(); }
    else { this.drawer()?.open.set(false); this.leaving = setTimeout(go, PANEL_OUT); }
  }

  async save({ body, files, kept }: FormSubmit) {
    const def = this.def(); const form = this.form();
    this.busy.set(true); this.failure.set(null);
    let stored: number | null = null;
    try {
      const known = this.editing() ? Number(this.id()) : this.createdId;
      const { id } = await this.api.save(def, known === null ? (this.source() && kept.length ? { ...body, copiaDe: { id: Number(this.source()), imagenes: kept } } : body) : { ...body, id: known });
      stored = id; this.createdId = id;
      if (Object.keys(files).length) await this.api.uploadImages(def, id, files);
      if (['roles', 'menus', 'usuarios'].includes(def.module)) await this.session.refresh().catch(() => undefined);
      form?.markSaved();
      const name = body[def.card.title] ?? (this.editing() ? this.current()?.[def.card.title] : null);
      const shown = typeof name === 'string' && name ? `«${name}»` : `el registro`;
      this.toast.success(this.editing() ? `Se guardó ${shown}` : `Se creó ${shown}`, { text: this.editing() ? `Los cambios ya están en ${def.titulo}.` : `Ya está en ${def.titulo}.` });
      this.back();
    } catch (e) {
      const ref = e instanceof AppError && e.reference ? ` Ref. ${e.reference}` : '';
      const rest = e instanceof AppError && Object.keys(e.fieldErrors).length ? form?.serverErrors(e.fieldErrors) ?? [] : null;
      if (stored !== null) this.failure.set({ title: 'Los datos se guardaron, las imágenes no', text: `${errorMessage(e)} Vuelve a guardar para reintentar.${ref}` });
      else if (!rest || rest.length) this.failure.set({ title: 'No se pudo guardar', text: (rest?.join(' ') || errorMessage(e)) + ref });
    } finally {
      this.busy.set(false);
      if (stored !== null) this.panel?.saved.next({ id: stored, created: !this.editing() });
    }
  }
}
