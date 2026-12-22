import { ChangeDetectionStrategy, Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent } from '@zonacards/ui/icon';
import { OverlayComponent } from '@zonacards/ui/overlay';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import { ToastService } from '@zonacards/ui/toast';
import { HasUnsavedChanges } from '@zonacards/ui/unsaved';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { AppError, errorMessage } from '../../core/http/app-error';
import { ResourceApi } from '../../shared/resource/resource-api.service';
import { ResourceDetailComponent } from '../../shared/resource/resource-detail.component';
import { FormSubmit, ResourceFormComponent } from '../../shared/resource/resource-form.component';
import { ResourceHistoryComponent } from '../../shared/resource/resource-history.component';
import { warnOnUnload } from '../../shared/resource/resource-memory';
import { ResourceDef } from '../../shared/resource/resource.model';
import { applyProgram } from '../../shared/resource/resource.util';

/** Un solo registro, sin listado: quien puede editar ve el formulario y quien solo consulta, los datos. */
const ID = 1;

@Component({
  selector: 'app-program-settings',
  imports: [AlertComponent, ButtonDirective, IconComponent, OverlayComponent, PageHeaderComponent, ResourceDetailComponent, ResourceFormComponent, ResourceHistoryComponent, SkeletonComponent, StateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto grid w-full max-w-(--content-narrow) grid-cols-[minmax(0,1fr)] gap-6" [class]="canEdit() ? 'xl:max-w-[calc(var(--content-narrow)+14rem)]' : ''">
      <zc-page-header [title]="def().titulo" subtitle="Lo que ven y usan los participantes en la plataforma.">
        @if (canEdit()) { <button type="button" zcButton variant="outline" (click)="history.set(true)"><zc-icon name="s:history" [size]="16" />Historial</button> }
      </zc-page-header>
      @if (row.error()) {
        <zc-state kind="error" icon="s:danger-circle" title="No se pudo abrir la configuración" [text]="loadError().message" [reference]="loadError().reference">
          <button zcButton variant="outline" (click)="row.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button>
        </zc-state>
      } @else if (!row.hasValue()) {
        <div class="grid gap-4" aria-busy="true"><zc-skeleton variant="block" class="h-64" /><zc-skeleton variant="block" class="h-48" /></div>
      } @else if (canEdit()) {
        @for (round of [round()]; track round) {
          <app-resource-form [def]="def()" [row]="row.value()" [busy]="busy()" [index]="true" submitLabel="Guardar cambios" (save)="save($event)" (cancel)="discard()">
            @if (failure(); as f) { <zc-alert tone="danger" [title]="f.title">{{ f.text }}</zc-alert> }
          </app-resource-form>
        }
      } @else { <app-resource-detail [def]="def()" [row]="row.value()" /> }
    </div>
    @if (history()) { <zc-drawer title="Historial" [subtitle]="def().titulo" [open]="true" (closed)="history.set(false)"><app-resource-history [def]="def()" [rowId]="id" /></zc-drawer> }`,
})
export class ProgramSettingsPage implements HasUnsavedChanges {
  private readonly api = inject(ResourceApi);
  private readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  private readonly program = inject(PROGRAM);
  readonly id = ID;
  readonly resourceDef = input.required<ResourceDef>();
  readonly def = computed(() => applyProgram(this.resourceDef(), this.program));
  readonly canEdit = computed(() => this.session.can(this.def().module, 'editar'));
  readonly row = this.api.record(this.def, () => ID);
  readonly loadError = computed(() => { const e = this.row.error(); return e instanceof AppError ? e : new AppError(500, errorMessage(e), ''); });
  readonly history = signal(false);
  readonly busy = signal(false);
  readonly failure = signal<{ title: string; text: string } | null>(null);
  /** Cada vuelta dibuja el formulario de nuevo con lo guardado. */
  readonly round = signal(0);
  private readonly form = viewChild(ResourceFormComponent);

  constructor() { warnOnUnload(() => this.hasUnsavedChanges()); }
  hasUnsavedChanges() { return this.session.active() && (this.form()?.dirty ?? false); }
  discard() {
    if (this.form()?.dirty) this.toast.info('Se descartaron los cambios', { text: 'La configuración sigue como estaba.' });
    this.failure.set(null); this.round.update(n => n + 1);
  }

  async save({ body, files }: FormSubmit) {
    const def = this.def(); const form = this.form(); let stored = false;
    this.busy.set(true); this.failure.set(null);
    try {
      await this.api.save(def, { ...body, id: ID }); stored = true;
      if (Object.keys(files).length) await this.api.uploadImages(def, ID, files);
      form?.markSaved();
      const fresh = await this.api.get(def, ID);
      this.row.set(fresh); this.round.update(n => n + 1);
      // La sesión trae los valores iniciales de los formularios nuevos.
      await this.session.refresh().catch(() => undefined);
      this.toast.success('Se guardó la configuración', { text: 'La plataforma ya usa estos valores.' });
    } catch (e) {
      const ref = e instanceof AppError && e.reference ? ` Ref. ${e.reference}` : '';
      const rest = e instanceof AppError && Object.keys(e.fieldErrors).length ? form?.serverErrors(e.fieldErrors) ?? [] : null;
      if (stored) this.failure.set({ title: 'Los datos se guardaron, el logo no', text: `${errorMessage(e)} Vuelve a guardar para reintentar.${ref}` });
      else if (!rest || rest.length) this.failure.set({ title: 'No se pudo guardar', text: (rest?.join(' ') || errorMessage(e)) + ref });
    } finally { this.busy.set(false); }
  }
}
