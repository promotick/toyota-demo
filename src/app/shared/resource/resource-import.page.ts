import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { MIME, bulkTemplate, downloadBlob, injectTranslate, toXlsxSheets } from '@zonacards/ui/core';
import { FileUploadComponent, UploadAdded, UploadItem } from '@zonacards/ui/file-upload';
import { IconComponent } from '@zonacards/ui/icon';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { DataTableComponent, ZcColumn } from '@zonacards/ui/table';
import { ToastService } from '@zonacards/ui/toast';
import { moduleById, routeOf } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { AppError, errorMessage } from '../../core/http/app-error';
import { ResourceApi } from './resource-api.service';
import { ImportRowError, ImportSummary, LookupName, ResourceDef } from './resource.model';
import { applyProgram } from './resource.util';

/** Carga por Excel: plantilla con instrucciones, listas de IDs, subida y resumen con los errores por fila. */
@Component({
  selector: 'app-resource-import',
  imports: [RouterLink, AlertComponent, ButtonDirective, DataTableComponent, FileUploadComponent, IconComponent, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto grid w-full max-w-(--content-narrow) grid-cols-[minmax(0,1fr)] gap-6">
      <zc-page-header [title]="own() ? def().titulo : 'Importar ' + def().plural" [crumbs]="crumbs()" subtitle="Sube un Excel. Las filas correctas se guardan y las demás se explican una por una." [live]="false" />

      <section class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="paso1">
        <h2 id="paso1" class="text-title-sm font-semibold">1. Prepara el archivo</h2>
        <p class="text-body-sm text-muted">No cambies los encabezados. Los que llevan * son obligatorios y la hoja Instrucciones explica cada columna.</p>
        <div class="flex flex-wrap gap-2">
          <button zcButton variant="outline" (click)="template()"><zc-icon name="s:download-minimalistic" [size]="16" />Descargar plantilla</button>
          @for (g of def().importer?.guides ?? []; track g.lookup) {
            <button zcButton variant="ghost" (click)="guideList(g.lookup, g.label)"><zc-icon name="s:document" [size]="16" />{{ g.label }}</button>
          }
        </div>
      </section>

      <section class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="paso2">
        <h2 id="paso2" class="text-title-sm font-semibold">2. Sube el archivo</h2>
        <zc-file-upload [label]="'Subir Excel de ' + def().plural" accept=".xlsx" [maxMb]="maxMb" [items]="items()" (itemsChange)="onItems($event)" (added)="upload($event)" />
      </section>

      <div class="grid grid-cols-[minmax(0,1fr)] gap-4" aria-live="polite">
        @if (failure()) { <zc-alert tone="danger" title="No se pudo importar">{{ failure() }}</zc-alert> }
        @if (summary(); as s) {
          <zc-alert [tone]="s.conError ? (s.correctos ? 'warning' : 'danger') : 'success'" [title]="headline()">
            {{ s.conError ? 'Corrige esas filas en tu archivo y vuelve a subir solo las que faltan.' : 'Todo el archivo se guardó.' }}
            @if (s.conError) { <button zcAlertAction zcButton variant="outline" size="sm" (click)="errors()">Descargar errores</button> }
            @if (canSeeList()) { <a zcAlertAction zcButton variant="outline" size="sm" [routerLink]="listLink()">Ver {{ listName() }}</a> }
          </zc-alert>
          @if (s.errores.length) { <zc-data-table caption="Filas con errores" [data]="s.errores" [columns]="errorColumns" [rowId]="errorId" [toolbar]="false" /> }
        }
      </div>
    </div>`,
})
export class ResourceImportPage {
  private readonly api = inject(ResourceApi);
  private readonly toast = inject(ToastService);
  private readonly session = inject(SessionService);
  private readonly program = inject(PROGRAM);
  private readonly t = injectTranslate();
  readonly maxMb = this.program.archivos.excelMaxMb;
  readonly resourceDef = input.required<ResourceDef>();
  /** La carga es un módulo propio del menú (Carga de participantes): no cuelga de un listado con su mismo permiso. */
  readonly listModule = input<string>();
  readonly own = computed(() => !!this.listModule());
  readonly def = computed(() => applyProgram(this.resourceDef(), this.program));
  private readonly target = computed(() => moduleById(this.listModule() ?? this.def().module));
  readonly listLink = computed(() => routeOf(this.target()));
  readonly listName = computed(() => this.target().nombre.replace(/^\p{Lu}(?=\p{Ll})/u, c => c.toLowerCase()));
  readonly canSeeList = computed(() => this.session.can(this.target().id));
  readonly crumbs = computed(() => (this.own() ? [] : [{ label: 'Inicio', link: '/' }, { label: this.def().titulo, link: this.listLink() }, { label: 'Importar' }]));

  readonly items = signal<UploadItem[]>([]);
  readonly summary = signal<ImportSummary | null>(null);
  readonly failure = signal('');
  readonly headline = computed(() => {
    const s = this.summary(); if (!s) return '';
    const ok = `${s.correctos} ${s.correctos === 1 ? 'fila importada' : 'filas importadas'}`;
    return s.conError ? `${ok}, ${s.conError} con errores` : ok;
  });
  readonly errorColumns: ZcColumn<ImportRowError>[] = [
    { id: 'fila', header: 'Fila', value: e => e.fila, align: 'end' }, { id: 'columna', header: 'Columna', value: e => e.columna }, { id: 'mensaje', header: 'Qué corregir', value: e => e.mensaje, grow: true },
  ];
  readonly errorId = (e: ImportRowError) => `${e.fila}-${e.columna}`;

  onItems(list: UploadItem[]) { this.items.set(list.slice(-1)); }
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
  async upload(added: UploadAdded[]) {
    const last = added.at(-1); if (!last) return;
    this.summary.set(null); this.failure.set('');
    const mark = (patch: Partial<UploadItem>) => this.items.update(l => l.map(i => (i.id === last.id ? { ...i, ...patch } : i)));
    mark({ status: 'uploading', progress: 50 });
    try {
      const s = await this.api.importXlsx(this.def(), last.file);
      this.summary.set(s);
      mark({ status: s.correctos ? 'done' : 'error', progress: 100, message: `${s.correctos} de ${s.total} filas` });
    } catch (e) {
      this.failure.set(errorMessage(e) + (e instanceof AppError && e.reference ? ` Ref. ${e.reference}` : ''));
      mark({ status: 'error', message: 'No se importó' });
    }
  }
  async errors() { try { await this.api.importErrors(this.def()); } catch (e) { this.toast.error('No se pudo descargar', { text: errorMessage(e) }); } }
}
