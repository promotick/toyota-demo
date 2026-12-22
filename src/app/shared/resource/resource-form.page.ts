import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, resource, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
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
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { AppError, errorMessage } from '../../core/http/app-error';
import { FormSubmit, ResourceFormComponent } from './resource-form.component';
import { ResourceApi } from './resource-api.service';
import { ResourcePanel } from './resource-panel';
import { ResourceDef } from './resource.model';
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
      <div class="mx-auto grid w-full max-w-(--content-narrow) grid-cols-[minmax(0,1fr)] gap-6">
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
        <app-resource-form [def]="def()" [row]="current()" [busy]="busy()" [panel]="!!panel" [submitLabel]="submitLabel()" (save)="save($event)" (cancel)="back()">
          @if (failure(); as f) { <zc-alert tone="danger" [title]="f.title">{{ f.text }}</zc-alert> }
        </app-resource-form>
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
  readonly def = computed(() => applyProgram(this.resourceDef(), this.program));
  readonly base = computed(() => routeOf(moduleById(this.def().module)));
  readonly editing = computed(() => this.id() !== undefined);
  readonly title = computed(() => (this.editing() ? `Editar ${this.def().singular}` : this.def().nuevo ?? ''));
  /** Un solo campo: un panel de toda la altura quedaría vacío. */
  readonly short = computed(() => formFields(this.def()).length === 1);
  readonly submitLabel = computed(() => (this.editing() ? 'Guardar cambios' : `Registrar ${this.def().singular}`));
  readonly subtitle = computed(() => { const r = this.current(); const name = r?.[this.def().card.title]; return typeof name === 'string' ? name : ''; });
  readonly crumbs = computed(() => [{ label: 'Inicio', link: '/' }, { label: this.def().titulo, link: this.base() }, { label: this.title() }]);

  readonly row = resource({
    // Un alta no carga nada: el formulario aparece de inmediato y el foco va al primer campo.
    params: () => { const id = this.id(); return id === undefined ? undefined : { def: this.def(), id }; },
    loader: ({ params }) => (/^\d+$/.test(params.id) ? this.api.get(params.def, Number(params.id)) : Promise.reject(new AppError(404, 'El registro no existe o fue retirado.', ''))),
  });
  readonly current = computed(() => (this.row.hasValue() ? this.row.value() : null) ?? null);
  readonly loadError = computed(() => { const e = this.row.error(); return e instanceof AppError ? e : new AppError(500, errorMessage(e), ''); });

  readonly busy = signal(false);
  readonly failure = signal<{ title: string; text: string } | null>(null);
  readonly form = viewChild(ResourceFormComponent);
  /** Id ya creado cuando los datos se guardaron pero las imágenes fallaron: el reintento no duplica el registro. */
  private createdId: number | null = null;

  hasUnsavedChanges() { return this.session.active() && (this.form()?.dirty ?? false); }
  constructor() { inject(DestroyRef).onDestroy(() => clearTimeout(this.leaving)); }

  /** Vuelve al listado con sus filtros. Con cambios sin guardar, el panel sigue abierto mientras el guard pregunta. */
  back() {
    const go = () => void this.router.navigate([this.base()], { queryParamsHandling: 'preserve', scroll: this.panel ? 'manual' : 'after-transition' });
    clearTimeout(this.leaving);
    if (!this.panel) go();
    else if (this.hasUnsavedChanges()) { this.drawer()?.open.set(true); go(); }
    else { this.drawer()?.open.set(false); this.leaving = setTimeout(go, PANEL_OUT); }
  }

  async save({ body, files }: FormSubmit) {
    const def = this.def(); const form = this.form();
    this.busy.set(true); this.failure.set(null);
    let stored: number | null = null;
    try {
      const known = this.editing() ? Number(this.id()) : this.createdId;
      const { id } = await this.api.save(def, known === null ? body : { ...body, id: known });
      stored = id; this.createdId = id;
      if (Object.keys(files).length) await this.api.uploadImages(def, id, files);
      if (['roles', 'menus', 'usuarios'].includes(def.module)) await this.session.refresh().catch(() => undefined);
      form?.markSaved();
      const name = body[def.card.title];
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
