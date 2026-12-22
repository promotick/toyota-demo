import { ChangeDetectionStrategy, Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { MIME, bulkTemplate, downloadBlob, injectTranslate, toXlsxSheets } from '@zonacards/ui/core';
import { FileUploadComponent, UploadAdded, UploadItem } from '@zonacards/ui/file-upload';
import { IconComponent } from '@zonacards/ui/icon';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { HasUnsavedChanges } from '@zonacards/ui/unsaved';
import { DataTableComponent, ZcColumn } from '@zonacards/ui/table';
import { ToastService } from '@zonacards/ui/toast';
import { moduleById, routeOf } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { AppError, errorMessage } from '../../core/http/app-error';
import { ImportHistoryComponent } from './import-history.component';
import { ResourceApi } from './resource-api.service';
import { ImportRowError, ImportSummary, LookupName, ResourceDef } from './resource.model';
import { applyProgram, formFields } from './resource.util';
import { warnOnUnload } from './resource-memory';

/** Carga por Excel: plantilla con instrucciones, listas de IDs, revisión del archivo y, solo al confirmar, importación. */
@Component({
  selector: 'app-resource-import',
  imports: [RouterLink, AlertComponent, ButtonDirective, DataTableComponent, FileUploadComponent, IconComponent, ImportHistoryComponent, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto grid w-full max-w-(--content-narrow) grid-cols-[minmax(0,1fr)] gap-6">
      <zc-page-header [title]="(completing() ? 'Completar ' : 'Importar ') + def().plural" [crumbs]="crumbs()" [subtitle]="(completing() ? 'Descarga los incompletos, llena lo que falta y sube el mismo Excel.' : 'Sube un Excel, revisa el resultado y confirma.') + ' Nada se guarda antes.'" [live]="false" />

      <section class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="paso1">
        <h2 id="paso1" class="text-title-sm font-semibold">1. Prepara el archivo</h2>
        @if (completing()) {
          <p class="text-body-sm text-muted">Llena {{ fillable() }}. No cambies los encabezados ni el ID. Una celda vacía no borra lo que ya había. {{ def().complete!.note }}</p>
          <div><button zcButton variant="outline" [disabled]="downloading()" (click)="incomplete()"><zc-icon name="s:download-minimalistic" [size]="16" />Descargar incompletos</button></div>
        } @else {
        <p class="text-body-sm text-muted">No cambies los encabezados. Los que llevan * son obligatorios y la hoja Instrucciones explica cada columna.</p>
        <div class="flex flex-wrap gap-2">
          <button zcButton variant="outline" (click)="template()"><zc-icon name="s:download-minimalistic" [size]="16" />Descargar plantilla</button>
          @for (g of def().importer?.guides ?? []; track g.lookup) {
            <button zcButton variant="ghost" (click)="guideList(g.lookup, g.label)"><zc-icon name="s:document" [size]="16" />{{ g.label }}</button>
          }
        </div>
        }
      </section>

      <section class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="paso2">
        <h2 id="paso2" class="text-title-sm font-semibold">2. Sube el archivo</h2>
        @if (!completing() && def().importer?.note; as note) { <p class="text-body-sm text-muted">{{ note }}</p> }
        <zc-file-upload [label]="'Subir Excel de ' + def().plural" accept=".xlsx" [maxMb]="maxMb" [items]="items()" (itemsChange)="onItems($event)" (added)="upload($event)" />
      </section>

      <div class="grid grid-cols-[minmax(0,1fr)] gap-4" aria-live="polite">
        @if (failure()) { <zc-alert tone="danger" [title]="summary() ? (completing() ? 'No se pudo guardar' : 'No se pudo importar') : 'No se pudo revisar el archivo'">{{ failure() }}</zc-alert> }
        @if (summary(); as s) {
          @if (s.guardado) {
            <zc-alert [tone]="s.conError ? (s.correctos ? 'warning' : 'danger') : 'success'" [title]="headline()">
              {{ s.conError ? 'Corrige las demás en tu archivo y vuelve a subir solo esas.' : completing() ? 'Lo que aún falte sigue en la lista de incompletos.' : 'Todo el archivo se guardó.' }}
              @if (s.conError) { <button zcAlertAction zcButton variant="outline" size="sm" (click)="errors()">Descargar errores</button> }
              @if (completing()) { <a zcAlertAction zcButton variant="outline" size="sm" [routerLink]="listLink()" [queryParams]="pendingQuery()">Ver incompletos</a> }
              @else if (s.correctos && canSeeList() && def().importer?.pending; as p) { <a zcAlertAction zcButton variant="outline" size="sm" [routerLink]="listLink()" [queryParams]="p.query">{{ p.label }}</a> }
              @if (canSeeList()) { <a zcAlertAction zcButton variant="outline" size="sm" [routerLink]="listLink()">Ver {{ listName() }}</a> }
            </zc-alert>
          } @else {
            <section class="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="paso3">
              <h2 id="paso3" class="text-title-sm font-semibold">3. Revisa y confirma</h2>
              <zc-alert [tone]="s.conError ? (s.correctos ? 'warning' : 'danger') : s.correctos ? 'info' : 'warning'" [title]="headline()">
                {{ s.correctos ? (s.conError ? 'Aún no se guardó nada. Puedes ' + (completing() ? 'guardar' : 'importar') + ' las correctas o cancelar y corregir el archivo.' : 'Aún no se guardó nada.') : s.conError ? 'No hay filas para ' + (completing() ? 'guardar' : 'importar') + '. Corrige el archivo y vuelve a subirlo.' : 'El archivo no trae datos nuevos. Llena lo que falta y vuelve a subirlo.' }}
                @if (s.conError) { <button zcAlertAction zcButton variant="outline" size="sm" (click)="errors()">Descargar errores</button> }
              </zc-alert>
              <div class="flex flex-wrap justify-end gap-2">
                <button zcButton variant="outline" [disabled]="saving()" (click)="cancel()">{{ s.correctos ? 'Cancelar' : 'Quitar archivo' }}</button>
                @if (s.correctos) { <button zcButton [loading]="saving()" (click)="confirm()">{{ completing() ? 'Guardar' : 'Importar' }} {{ rows(s.correctos) }}</button> }
              </div>
            </section>
          }
          @if (s.errores.length) { <zc-data-table caption="Filas con errores" [data]="s.errores" [columns]="errorColumns" [rowId]="errorId" [toolbar]="false" /> }
        }
      </div>
      @if (!completing()) { <app-import-history [def]="def()" /> }
    </div>`,
})
export class ResourceImportPage implements HasUnsavedChanges {
  private readonly api = inject(ResourceApi);
  private readonly toast = inject(ToastService);
  private readonly session = inject(SessionService);
  private readonly program = inject(PROGRAM);
  private readonly t = injectTranslate();
  private readonly fmt = inject(FormatService);
  private readonly past = viewChild(ImportHistoryComponent);
  readonly maxMb = this.program.archivos.excelMaxMb;
  readonly resourceDef = input.required<ResourceDef>();
  /** La carga es un módulo propio del menú (Carga de participantes): se llega desde otro listado, que la persona podría no ver. */
  readonly listModule = input<string>();
  /** La misma pantalla, para llenar lo que falta en registros que ya existen. */
  readonly completing = input(false);
  readonly fillable = computed(() => new Intl.ListFormat('es').format(formFields(this.def()).filter(f => this.def().complete?.fields.includes(f.id)).map(f => `«${f.label}»`)));
  readonly pendingQuery = computed(() => { const f = this.def().complete?.filter; return f ? { ['f.' + f.id]: f.value } : {}; });
  readonly downloading = signal(false);
  async incomplete() {
    this.downloading.set(true);
    try { await this.api.completeXlsx(this.def()); } catch (e) { this.toast.error('No se pudo descargar', { text: errorMessage(e) }); } finally { this.downloading.set(false); }
  }
  readonly own = computed(() => !!this.listModule());
  readonly def = computed(() => applyProgram(this.resourceDef(), this.program));
  private readonly target = computed(() => moduleById(this.listModule() ?? this.def().module));
  readonly listLink = computed(() => routeOf(this.target()));
  readonly listName = computed(() => this.target().nombre.replace(/^\p{Lu}(?=\p{Ll})/u, c => c.toLowerCase()));
  readonly canSeeList = computed(() => this.session.can(this.target().id));
  readonly crumbs = computed(() => (this.own() && !this.canSeeList() ? [] : [{ label: 'Inicio', link: '/' }, { label: this.own() ? this.target().nombre : this.def().titulo, link: this.listLink() }, { label: this.completing() ? 'Completar' : 'Importar' }]));

  readonly rows = (n: number) => `${this.fmt.number(n)} ${n === 1 ? 'fila' : 'filas'}`;
  readonly items = signal<UploadItem[]>([]);
  private readonly file = signal<UploadAdded | null>(null);
  readonly saving = signal(false);
  readonly summary = signal<ImportSummary | null>(null);
  readonly failure = signal('');
  readonly headline = computed(() => {
    const s = this.summary(); if (!s) return '';
    const one = s.correctos === 1;
    if (this.completing()) return [s.correctos || !s.sinCambios ? `${this.rows(s.correctos)} ${s.guardado ? (one ? 'guardada' : 'guardadas') : (one ? 'lista para guardar' : 'listas para guardar')}` : '', s.sinCambios ? `${s.correctos ? this.fmt.number(s.sinCambios) : this.rows(s.sinCambios)} sin cambios` : '', s.conError ? `${this.fmt.number(s.conError)} con errores` : ''].filter(Boolean).join(', ');
    const ok = `${this.rows(s.correctos)} ${s.guardado ? (one ? 'importada' : 'importadas') : (one ? 'lista para importar' : 'listas para importar')}`;
    return s.conError ? `${ok}, ${this.fmt.number(s.conError)} con errores` : ok;
  });
  readonly errorColumns: ZcColumn<ImportRowError>[] = [
    { id: 'fila', header: 'Fila', value: e => e.fila, align: 'end' }, { id: 'columna', header: 'Columna', value: e => e.columna }, { id: 'mensaje', header: 'Qué corregir', value: e => e.mensaje, grow: true },
  ];
  readonly errorId = (e: ImportRowError) => `${e.fila}-${e.columna}`;

  constructor() { warnOnUnload(() => this.hasUnsavedChanges()); }
  /** Un archivo revisado y sin confirmar se perdería al salir. */
  hasUnsavedChanges() { const s = this.summary(); return this.session.active() && !this.saving() && !!s && !s.guardado && s.correctos > 0; }
  /** Un solo archivo a la vez. Quitarlo descarta su revisión; mientras se importa no se puede cambiar. */
  onItems(list: UploadItem[]) {
    if (this.saving()) { this.items.update(l => [...l]); return; }
    const next = list.slice(-1);
    if (next[0]?.id !== this.file()?.id) this.reset();
    this.items.set(next);
  }
  private reset() { this.file.set(null); this.summary.set(null); this.failure.set(''); }
  cancel() { this.reset(); this.items.set([]); }
  template() {
    const i = this.def().importer; if (!i) return;
    const l = (k: string) => this.t('mol.importar.plantilla.' + k);
    const sheets = bulkTemplate(i.columns, { data: l('datos'), instructions: l('instrucciones'), column: l('columna'), required: l('obligatoria'), whatToWrite: l('queEscribir'), example: l('ejemplo'), yes: l('si'), no: l('no') });
    downloadBlob(toXlsxSheets(sheets), MIME.xlsx, i.template + '.xlsx');
  }
  async guideList(name: LookupName, label: string) {
    try {
      const rows = await this.api.lookupOnce(name);
      downloadBlob(toXlsxSheets([{ name: label, rows: [['ID', 'Nombre'], ...rows.map(r => [r.value, r.label])] }]), MIME.xlsx, `lista-${name}.xlsx`);
    } catch (e) { this.toast.error('No se pudo descargar', { text: errorMessage(e) }); }
  }
  /** Al elegir el archivo solo se revisa. */
  upload(added: UploadAdded[]) {
    const last = added.at(-1); if (!last || this.saving()) return;
    this.reset(); this.file.set(last);
    return this.send(last, true);
  }
  async confirm() {
    const f = this.file(); if (!f || this.saving()) return;
    this.saving.set(true);
    try { await this.send(f, false); } finally { this.saving.set(false); }
  }
  private async send(f: UploadAdded, review: boolean) {
    const mark = (patch: Partial<UploadItem>) => this.items.update(l => l.map(i => (i.id === f.id ? { ...i, ...patch } : i)));
    this.failure.set(''); mark({ status: 'uploading', progress: 50, message: undefined });
    try {
      const r = await this.api.importXlsx(this.def(), f.file, review, this.completing());
      if (this.file() !== f) return; // se quitó o se cambió mientras se revisaba
      // Solo un «guardado: false» explícito es una revisión: así nunca se ofrece importar dos veces.
      const s = { ...r, guardado: r.guardado !== false };
      this.summary.set(s); if (s.guardado) this.past()?.reload();
      mark({ status: s.correctos || !s.conError ? 'done' : 'error', progress: 100, message: `${this.fmt.number(s.correctos)} de ${this.rows(s.total)}` });
    } catch (e) {
      if (this.file() !== f) return;
      this.failure.set(errorMessage(e) + (e instanceof AppError && e.reference ? ` Ref. ${e.reference}` : ''));
      mark({ status: 'error', message: review ? 'No se pudo revisar' : this.completing() ? 'No se guardó' : 'No se importó' });
    }
  }
  async errors() { try { await this.api.importErrors(this.def()); } catch (e) { this.toast.error('No se pudo descargar', { text: errorMessage(e) }); } }
}
