import { ChangeDetectionStrategy, Component, computed, inject, input, resource, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent } from '@zonacards/ui/icon';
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
import { ResourceDef } from './resource.model';
import { applyProgram } from './resource.util';

/** Alta y edición de cualquier recurso: {ruta}/registrar y {ruta}/:id. */
@Component({
  selector: 'app-resource-form-page',
  imports: [RouterLink, AlertComponent, ButtonDirective, IconComponent, PageHeaderComponent, ResourceFormComponent, SkeletonComponent, StateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto grid w-full max-w-(--content-narrow) grid-cols-[minmax(0,1fr)] gap-6">
      <zc-page-header [title]="title()" [crumbs]="crumbs()" />
      @if (row.error()) {
        <zc-state kind="error" icon="s:danger-circle" title="No se pudo abrir el registro" [text]="loadError().message" [reference]="loadError().reference">
          @if (loadError().status === 404) { <a zcButton variant="outline" [routerLink]="base()">Volver a {{ def().plural }}</a> }
          @else { <button zcButton variant="outline" (click)="row.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button> }
        </zc-state>
      } @else if (row.isLoading()) {
        <div class="grid gap-4" aria-busy="true"><zc-skeleton variant="block" class="h-64" /><zc-skeleton variant="block" class="h-48" /></div>
      } @else {
        <app-resource-form [def]="def()" [row]="current()" [busy]="busy()" [submitLabel]="editing() ? 'Guardar cambios' : 'Registrar ' + def().singular" (save)="save($event)" (cancel)="back()">
          @if (failure(); as f) { <zc-alert tone="danger" [title]="f.title">{{ f.text }}</zc-alert> }
        </app-resource-form>
      }
    </div>`,
})
export class ResourceFormPage implements HasUnsavedChanges {
  private readonly api = inject(ResourceApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly session = inject(SessionService);
  private readonly program = inject(PROGRAM);
  readonly resourceDef = input.required<ResourceDef>();
  /** Id de la ruta; sin él, es un alta. */
  readonly id = input<string>();
  readonly def = computed(() => applyProgram(this.resourceDef(), this.program));
  readonly base = computed(() => routeOf(moduleById(this.def().module)));
  readonly editing = computed(() => this.id() !== undefined);
  readonly title = computed(() => (this.editing() ? `Editar ${this.def().singular}` : this.def().nuevo ?? ''));
  readonly crumbs = computed(() => [{ label: 'Inicio', link: '/' }, { label: this.def().titulo, link: this.base() }, { label: this.title() }]);

  readonly row = resource({
    params: () => ({ def: this.def(), id: this.id() }),
    loader: ({ params }) => (params.id === undefined ? Promise.resolve(null) : /^\d+$/.test(params.id) ? this.api.get(params.def, Number(params.id)) : Promise.reject(new AppError(404, 'El registro no existe o fue retirado.', ''))),
  });
  readonly current = computed(() => (this.row.hasValue() ? this.row.value() : null) ?? null);
  readonly loadError = computed(() => { const e = this.row.error(); return e instanceof AppError ? e : new AppError(500, errorMessage(e), ''); });

  readonly busy = signal(false);
  readonly failure = signal<{ title: string; text: string } | null>(null);
  private readonly form = viewChild(ResourceFormComponent);
  /** Id ya creado cuando los datos se guardaron pero las imágenes fallaron: el reintento no duplica el registro. */
  private createdId: number | null = null;

  hasUnsavedChanges() { return this.session.active() && (this.form()?.dirty ?? false); }
  back() { void this.router.navigateByUrl(this.base()); }

  async save({ body, files }: FormSubmit) {
    const def = this.def(); const form = this.form();
    this.busy.set(true); this.failure.set(null);
    let stored = false;
    try {
      const known = this.editing() ? Number(this.id()) : this.createdId;
      const { id } = await this.api.save(def, known === null ? body : { ...body, id: known });
      stored = true; this.createdId = id;
      if (Object.keys(files).length) await this.api.uploadImages(def, id, files);
      if (['roles', 'menus', 'usuarios'].includes(def.module)) await this.session.refresh().catch(() => undefined);
      form?.markSaved();
      this.toast.success(this.editing() ? 'Cambios guardados' : 'Registro creado', { text: `${def.titulo}: la información ya está actualizada.` });
      this.back();
    } catch (e) {
      const ref = e instanceof AppError && e.reference ? ` Ref. ${e.reference}` : '';
      const rest = e instanceof AppError && Object.keys(e.fieldErrors).length ? form?.serverErrors(e.fieldErrors) ?? [] : null;
      if (stored) this.failure.set({ title: 'Los datos se guardaron, las imágenes no', text: `${errorMessage(e)} Vuelve a guardar para reintentar.${ref}` });
      else if (!rest || rest.length) this.failure.set({ title: 'No se pudo guardar', text: (rest?.join(' ') || errorMessage(e)) + ref });
    } finally { this.busy.set(false); }
  }
}
