import { ChangeDetectionStrategy, Component, computed, inject, input, resource, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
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
import { ResourceApi } from './resource-api.service';
import { ImportChange, ImportRowError, ImportSummary, LookupName, ResourceDef } from './resource.model';
import { idColumn } from './import-columns';
import { applyProgram } from './resource.util';
import { warnOnUnload } from './resource-memory';

/** Un solo Excel para crear y actualizar: plantilla o registros actuales, revisión de lo nuevo y de cada dato que cambia, y solo al confirmar se guarda. */
@Component({
  selector: 'app-resource-import',
  imports: [RouterLink, AlertComponent, ButtonDirective, DataTableComponent, FileUploadComponent, IconComponent, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto grid w-full max-w-(--content-narrow) grid-cols-[minmax(0,1fr)] gap-6">
      <zc-page-header [title]="'Importar ' + def().plural" [crumbs]="crumbs()" [subtitle]="(canUpdate() ? 'Crea o actualiza registros con un Excel.' : 'Crea registros con un Excel.') + ' Nada se guarda antes de que confirmes.'" [live]="false" />

      <section class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="paso1">
        <h2 id="paso1" class="text-title-sm font-semibold">1. Prepara el archivo</h2>
        <div class="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-flow-col md:auto-cols-fr">
          <div class="flex flex-col items-start gap-3 rounded-md border border-border p-4">
            <div class="grid gap-1"><h3 class="font-semibold">Crear nuevos</h3><p class="text-body-sm text-muted">Una fila por registro, con la columna ID vacía. Los encabezados con * son obligatorios y la hoja Instrucciones explica cada uno.</p></div>
            <button zcButton variant="outline" class="mt-auto" (click)="template()"><zc-icon name="s:download-minimalistic" [size]="16" />Descargar plantilla</button>
          </div>
          @if (canUpdate()) {
            <div class="flex flex-col items-start gap-3 rounded-md border border-border p-4">
              <div class="grid gap-1"><h3 class="font-semibold">Actualizar existentes</h3><p class="text-body-sm text-muted">Descarga los registros con su ID, corrige lo que necesites y sube el mismo archivo. Una celda vacía conserva el dato que ya tenía.{{ incomplete() ? ' ' + def().complete!.note : '' }}</p></div>
              <div class="mt-auto flex flex-wrap gap-2">
                @if (filtered() && !completing()) { <button zcButton variant="outline" [disabled]="downloading()" (click)="current(fromList)"><zc-icon name="s:download-minimalistic" [size]="16" />Descargar los filtrados</button> }
                @if (incomplete()) { <button zcButton variant="outline" [disabled]="downloading()" (click)="current(completing() ? fromList : onlyIncomplete())"><zc-icon name="s:download-minimalistic" [size]="16" />Descargar incompletos{{ completing() ? '' : ' (' + fmt.number(pending.value() ?? 0) + ')' }}</button> }
                <button zcButton variant="outline" [disabled]="downloading()" (click)="current({})"><zc-icon name="s:download-minimalistic" [size]="16" />Descargar todos</button>
              </div>
            </div>
          }
        </div>
        @if (def().importer?.guides?.length) {
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p class="text-body-sm text-muted">Listas de IDs:</p>
            @for (g of def().importer!.guides!; track g.lookup) { <button zcButton variant="ghost" size="sm" (click)="guideList(g.lookup, g.label)"><zc-icon name="s:document" [size]="16" />{{ g.label }}</button> }
          </div>
        }
      </section>

      <section class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="paso2">
        <h2 id="paso2" class="text-title-sm font-semibold">2. Sube el archivo</h2>
        @if (def().importer?.note; as note) { <p class="text-body-sm text-muted">{{ note }}</p> }
        <zc-file-upload [label]="'Subir Excel de ' + def().plural" accept=".xlsx" [maxMb]="maxMb" [items]="items()" (itemsChange)="onItems($event)" (added)="upload($event)" />
      </section>

      <div class="grid grid-cols-[minmax(0,1fr)] gap-4" aria-live="polite">
        @if (failure()) { <zc-alert tone="danger" [title]="summary() ? 'No se pudo guardar' : 'No se pudo revisar el archivo'">{{ failure() }}</zc-alert> }
        @if (summary(); as s) {
          @if (s.guardado) {
            <zc-alert [tone]="s.conError ? (s.correctos ? 'warning' : 'danger') : 'success'" [title]="headline()">
              {{ s.conError ? 'Corrige las demás en tu archivo y vuelve a subir solo esas.' : 'Todo el archivo se guardó.' }}
              @if (s.conError) { <button zcAlertAction zcButton variant="outline" size="sm" (click)="errors()">Descargar errores</button> }
              @if (s.correctos && canSeeList() && def().importer?.pending; as p) { <a zcAlertAction zcButton variant="outline" size="sm" [routerLink]="listLink()" [queryParams]="p.query">{{ p.label }}</a> }
              @if (canSeeList()) { <a zcAlertAction zcButton variant="outline" size="sm" [routerLink]="listLink()">Ver {{ listName() }}</a> }
            </zc-alert>
          } @else {
            <section class="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="paso3">
              <h2 id="paso3" class="text-title-sm font-semibold">3. Revisa y confirma</h2>
              <zc-alert [tone]="s.conError ? (s.correctos ? 'warning' : 'danger') : s.correctos ? 'info' : 'warning'" [title]="headline()">
                {{ s.correctos ? (s.conError ? 'Aún no se guardó nada. Puedes guardar las correctas o cancelar y corregir el archivo.' : 'Aún no se guardó nada.') : s.conError ? 'No hay filas para guardar. Corrige el archivo y vuelve a subirlo.' : 'El archivo es igual a lo que ya está guardado. Cambia algún dato y vuelve a subirlo.' }}
                @if (s.conError) { <button zcAlertAction zcButton variant="outline" size="sm" (click)="errors()">Descargar errores</button> }
              </zc-alert>
              @if (s.cambios.length) {
                <div class="grid grid-cols-[minmax(0,1fr)] gap-2">
                  <h3 class="font-semibold">Qué cambia</h3>
                  @if (s.cambios.length === 200) { <p class="text-body-sm text-muted">Se muestran los primeros 200 cambios. Se guardarán todos.</p> }
                  <zc-data-table caption="Qué cambia en los registros que ya existen" [data]="s.cambios" [columns]="changeColumns" [rowId]="changeId" [toolbar]="false" />
                </div>
              }
              <div class="flex flex-wrap justify-end gap-2">
                <button zcButton variant="outline" [disabled]="saving()" (click)="cancel()">{{ s.correctos ? 'Cancelar' : 'Quitar archivo' }}</button>
                @if (s.correctos) { <button zcButton [loading]="saving()" (click)="confirm()">Guardar {{ rows(s.correctos) }}</button> }
              </div>
            </section>
          }
          @if (s.errores.length) {
            <section class="grid grid-cols-[minmax(0,1fr)] gap-2" aria-labelledby="errores">
              <h2 id="errores" class="text-title-sm font-semibold">Filas con errores</h2>
              <zc-data-table caption="Filas con errores" [data]="s.errores" [columns]="errorColumns" [rowId]="errorId" [toolbar]="false" />
            </section>
          }
        }
      </div>
    </div>`,
})
export class ResourceImportPage implements HasUnsavedChanges {
  private readonly api = inject(ResourceApi);
  private readonly toast = inject(ToastService);
  private readonly session = inject(SessionService);
  private readonly program = inject(PROGRAM);
  private readonly t = injectTranslate();
  readonly fmt = inject(FormatService);
  readonly maxMb = this.program.archivos.excelMaxMb;
  readonly resourceDef = input.required<ResourceDef>();
  /** La carga es un módulo propio del menú (Carga de participantes): se llega desde otro listado, que la persona podría no ver. */
  readonly listModule = input<string>();
  /** Búsqueda y filtros con los que se llegó desde el listado. */
  private readonly from = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly fromList = Object.fromEntries(this.from.keys.filter(k => k === 'q' || k.startsWith('f.')).map(k => [k === 'q' ? 'busqueda' : k, this.from.get(k) ?? '']).filter(([, v]) => v));
  readonly filtered = signal(Object.keys(this.fromList).length > 0).asReadonly();
  readonly completing = computed(() => { const f = this.def().complete?.filter; return !!f && this.fromList['f.' + f.id] === f.value; });
  /** Actualizar pide el permiso de editar, si el módulo lo tiene. */
  readonly canUpdate = computed(() => this.canSeeList() && (!this.target().acciones.includes('editar') || this.session.can(this.target().id, 'editar')));
  /** Cuántos registros tienen datos por completar: se ofrecen aquí, aunque no se haya llegado con ese filtro. */
  readonly pending = resource({
    params: () => { const f = this.def().complete?.filter; return f && this.canUpdate() && !this.completing() ? { def: this.def(), f } : undefined; },
    loader: ({ params: { def, f } }) => this.api.listOnce(def, { q: '', filters: { [f.id]: f.value }, sort: def.sort.id, desc: def.sort.desc, page: 1, size: 1 }).then(r => r.recordsFiltered, () => 0),
  });
  readonly incomplete = computed(() => this.completing() || (this.pending.value() ?? 0) > 0);
  readonly onlyIncomplete = computed((): Record<string, string> => { const f = this.def().complete?.filter; return f ? { ['f.' + f.id]: f.value } : {}; });
  readonly downloading = signal(false);
  async current(params: Record<string, string>) {
    this.downloading.set(true);
    try { await this.api.currentXlsx(this.def(), params); } catch (e) { this.toast.error('No se pudo descargar', { text: errorMessage(e) }); } finally { this.downloading.set(false); }
  }
  readonly own = computed(() => !!this.listModule());
  readonly def = computed(() => applyProgram(this.resourceDef(), this.program));
  private readonly target = computed(() => moduleById(this.listModule() ?? this.def().module));
  readonly listLink = computed(() => routeOf(this.target()));
  readonly listName = computed(() => this.target().nombre.replace(/^\p{Lu}(?=\p{Ll})/u, c => c.toLowerCase()));
  readonly canSeeList = computed(() => this.session.can(this.target().id));
  readonly crumbs = computed(() => (this.own() && !this.canSeeList() ? [] : [{ label: 'Inicio', link: '/' }, { label: this.own() ? this.target().nombre : this.def().titulo, link: this.listLink() }, { label: 'Importar' }]));

  readonly rows = (n: number) => `${this.fmt.number(n)} ${n === 1 ? 'fila' : 'filas'}`;
  readonly items = signal<UploadItem[]>([]);
  private readonly file = signal<UploadAdded | null>(null);
  readonly saving = signal(false);
  readonly summary = signal<ImportSummary | null>(null);
  readonly failure = signal('');
  readonly headline = computed(() => {
    const s = this.summary(); if (!s) return '';
    const n = (x: number, one: string, many: string) => (x ? `${this.fmt.number(x)} ${x === 1 ? one : many}` : '');
    const parts = s.guardado ? [n(s.creados, 'creado', 'creados'), n(s.actualizados, 'actualizado', 'actualizados')] : [n(s.creados, 'nuevo', 'nuevos'), n(s.actualizados, 'con cambios', 'con cambios')];
    return [...parts, n(s.sinCambios, 'sin cambios', 'sin cambios'), n(s.conError, 'con errores', 'con errores')].filter(Boolean).join(', ');
  });
  readonly errorColumns: ZcColumn<ImportRowError>[] = [
    { id: 'fila', header: 'Fila', value: e => e.fila, align: 'end' }, { id: 'columna', header: 'Columna', value: e => e.columna }, { id: 'mensaje', header: 'Qué corregir', value: e => e.mensaje, grow: true },
  ];
  /** Un texto largo se recorta: basta para reconocer qué cambió. */
  private readonly short = (v: string) => (v.length > 90 ? v.slice(0, 90).trimEnd() + '…' : v) || 'Vacío';
  readonly changeColumns: ZcColumn<ImportChange>[] = [
    { id: 'registro', header: 'Registro', value: c => `${c.registro} (ID ${c.id})`, grow: true }, { id: 'dato', header: 'Dato', value: c => c.dato }, { id: 'antes', header: 'Antes', value: c => this.short(c.antes) }, { id: 'ahora', header: 'Ahora', value: c => this.short(c.ahora) },
  ];
  readonly changeId = (c: ImportChange) => `${c.id}-${c.dato}`;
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
    const sheets = bulkTemplate([...(this.canUpdate() ? [idColumn(this.def())] : []), ...i.columns], { data: l('datos'), instructions: l('instrucciones'), column: l('columna'), required: l('obligatoria'), whatToWrite: l('queEscribir'), example: l('ejemplo'), yes: l('si'), no: l('no') });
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
      const r = await this.api.importXlsx(this.def(), f.file, review);
      if (this.file() !== f) return; // se quitó o se cambió mientras se revisaba
      // Solo un «guardado: false» explícito es una revisión: así nunca se ofrece importar dos veces.
      const s = { ...r, guardado: r.guardado !== false };
      this.summary.set(s);
      mark({ status: s.correctos || !s.conError ? 'done' : 'error', progress: 100, message: `${this.fmt.number(s.correctos)} de ${this.rows(s.total)}` });
    } catch (e) {
      if (this.file() !== f) return;
      this.failure.set(errorMessage(e) + (e instanceof AppError && e.reference ? ` Ref. ${e.reference}` : ''));
      mark({ status: 'error', message: review ? 'No se pudo revisar' : 'No se guardó' });
    }
  }
  async errors() { try { await this.api.importErrors(this.def()); } catch (e) { this.toast.error('No se pudo descargar', { text: errorMessage(e) }); } }
}
