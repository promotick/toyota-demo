import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { MIME, downloadBlob, toXlsx } from '@zonacards/ui/core';
import { FileUploadComponent, UploadAdded, UploadItem } from '@zonacards/ui/file-upload';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { HasUnsavedChanges } from '@zonacards/ui/unsaved';
import { DataTableComponent, ZcColumn } from '@zonacards/ui/table';
import { firstValueFrom } from 'rxjs';
import { moduleById, routeOf } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { errorMessage } from '../../core/http/app-error';
import { specText } from '../../shared/resource/image-fit';
import { applyProgram, formFields } from '../../shared/resource/resource.util';
import { BENEFICIOS } from './beneficios.def';
import { warnOnUnload } from '../../shared/resource/resource-memory';

export interface ImageResult { archivo: string; ok: boolean; mensaje: string }
/** Un archivo elegido y lo que el servidor dijo de él: primero al revisarlo y, si se confirma, al guardarlo. */
interface Entry { id: string; file: File; zipped: boolean; results: ImageResult[]; saved: boolean }

/** Carga masiva de imágenes de beneficios: sueltas o en un comprimido. El nombre del archivo dice a qué beneficio pertenece. Primero se revisan; se guardan al confirmar. */
@Component({
  selector: 'app-image-upload',
  imports: [AlertComponent, ButtonDirective, DataTableComponent, FileUploadComponent, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto grid w-full max-w-(--content-narrow) grid-cols-[minmax(0,1fr)] gap-6">
      <zc-page-header title="Carga de imágenes" [crumbs]="crumbs" subtitle="Actualiza las imágenes de varios beneficios a la vez. Nada se guarda hasta que confirmes." [live]="false" />
      <section class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="nombres">
        <h2 id="nombres" class="text-title-sm font-semibold">Nombra cada archivo con el ID del beneficio</h2>
        <ul class="m-0 grid gap-1.5 pl-5 text-body-sm">
          <li><code class="num">125.jpg</code>: imagen del beneficio. {{ sizes.imagen }}</li><li><code class="num">125-detalle.jpg</code>: imagen del detalle. {{ sizes.imagenDetalle }}</li><li><code class="num">125-app.jpg</code>: imagen para la app</li>
        </ul>
      </section>
      @if (canUpload()) {
        <section class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="subir">
          <h2 id="subir" class="text-title-sm font-semibold">Sube los archivos</h2>
          <zc-file-upload label="Subir imágenes o un comprimido" [title]="'Arrastra imágenes o un ' + formats" [accept]="accept" [maxMb]="files.comprimidoMaxMb" [multiple]="true"
            [hint]="'JPG, PNG o WebP de hasta ' + files.imagenMaxMb + ' MB, o ' + formats + ' de hasta ' + files.comprimidoMaxMb + ' MB.'" [items]="items()" (itemsChange)="onItems($event)" (added)="upload($event)" />
        </section>
      } @else { <zc-alert tone="info" title="Solo lectura">Tu rol puede ver esta página, pero no subir imágenes.</zc-alert> }
      <div class="grid grid-cols-[minmax(0,1fr)] gap-4" aria-live="polite">
        @if (failure()) { <zc-alert tone="danger" title="No se pudo cargar">{{ failure() }}</zc-alert> }
        @if (results().length) {
          @if (saved()) {
            <zc-alert [tone]="tone()" [title]="headline()">
              {{ bad().length ? 'Corrige las demás y vuelve a subir solo esas.' : 'Los beneficios ya muestran las imágenes nuevas.' }}
              @if (bad().length) { <button zcAlertAction zcButton variant="outline" size="sm" (click)="downloadErrors()">Descargar errores</button> }
            </zc-alert>
          } @else {
            <section class="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="revisar">
              <h2 id="revisar" class="text-title-sm font-semibold">Revisa y confirma</h2>
              <zc-alert [tone]="tone()" [title]="headline()">
                {{ good() ? 'Aún no se guardó nada. Al confirmar, reemplazan las imágenes actuales de esos beneficios.' : 'No hay imágenes para guardar. Corrige el nombre o el formato y vuelve a subirlas.' }}
                @if (bad().length) { <button zcAlertAction zcButton variant="outline" size="sm" (click)="downloadErrors()">Descargar errores</button> }
              </zc-alert>
              <div class="flex flex-wrap justify-end gap-2">
                <button zcButton variant="outline" [disabled]="saving()" (click)="cancel()">{{ good() ? 'Cancelar' : 'Quitar archivos' }}</button>
                @if (good()) { <button zcButton [loading]="saving()" [disabled]="reviewing()" (click)="confirm()">Actualizar {{ images(good()) }}</button> }
              </div>
            </section>
          }
          @if (bad().length) { <zc-data-table caption="Imágenes con errores" [data]="bad()" [columns]="columns" [rowId]="rowId" [toolbar]="false" /> }
        }
      </div>
    </div>`,
})
export class ImageUploadPage implements HasUnsavedChanges {
  private readonly http = inject(HttpClient);
  private readonly program = inject(PROGRAM);
  private readonly url = this.program.api.base + '/beneficios/carga-imagenes';
  readonly files = this.program.archivos;
  private size(id: string) { const s = formFields(applyProgram(BENEFICIOS, this.program)).find(f => f.id === id)?.space; return s ? specText(s) : ''; }
  /** Las mismas medidas que pide el formulario. */
  readonly sizes = { imagen: this.size('imagen'), imagenDetalle: this.size('imagenDetalle') };
  readonly formats = this.files.comprimidos.map(x => x.slice(1).toUpperCase()).join(' o ');
  readonly accept = ['.jpg', '.jpeg', '.png', '.webp', ...this.files.comprimidos].join(',');
  private readonly session = inject(SessionService);
  readonly crumbs = this.session.can('beneficios') ? [{ label: 'Inicio', link: '/' }, { label: moduleById('beneficios').nombre, link: routeOf(moduleById('beneficios')) }, { label: 'Carga de imágenes' }] : [];
  readonly canUpload = computed(() => this.session.can('imagenes', 'importar'));
  private readonly fmt = inject(FormatService);
  readonly items = signal<UploadItem[]>([]);
  private readonly entries = signal<Entry[]>([]);
  readonly saving = signal(false);
  readonly reviewing = signal(0);
  readonly results = computed(() => this.entries().flatMap(e => e.results.map((r, i) => ({ ...r, id: `${e.id}-${i}` }))));
  /** Ya se confirmó: lo que se ve es el resultado y no una revisión. */
  readonly saved = computed(() => !this.saving() && this.entries().some(e => e.saved));
  readonly images = (n: number) => `${this.fmt.number(n)} ${n === 1 ? 'imagen' : 'imágenes'}`;
  readonly headline = computed(() => {
    const one = this.good() === 1;
    const ok = `${this.images(this.good())} ${this.saved() ? (one ? 'actualizada' : 'actualizadas') : (one ? 'lista' : 'listas')}`;
    return this.bad().length ? `${ok}, ${this.fmt.number(this.bad().length)} con errores` : ok;
  });
  readonly tone = computed(() => (this.bad().length ? (this.good() ? 'warning' : 'danger') : this.saved() ? 'success' : 'info'));
  readonly failure = signal('');
  readonly bad = computed(() => this.results().filter(r => !r.ok));
  readonly good = computed(() => this.results().length - this.bad().length);
  readonly columns: ZcColumn<ImageResult & { id: string }>[] = [{ id: 'archivo', header: 'Archivo', value: r => r.archivo }, { id: 'mensaje', header: 'Qué corregir', value: r => r.mensaje, grow: true }];
  readonly rowId = (r: { id: string }) => r.id;

  constructor() { warnOnUnload(() => this.hasUnsavedChanges()); }
  hasUnsavedChanges() { return this.session.active() && !this.saving() && !this.saved() && this.good() > 0; }
  /** Quitar un archivo de la lista también lo saca de lo que se va a guardar. */
  onItems(list: UploadItem[]) {
    if (this.saving()) { this.items.update(l => [...l]); return; }
    const ids = new Set(list.map(i => i.id));
    this.entries.update(l => l.filter(e => ids.has(e.id)));
    this.items.set(list);
  }
  cancel() { this.entries.set([]); this.items.set([]); this.failure.set(''); }
  private mark(id: string, p: Partial<UploadItem>) { this.items.update(l => l.map(i => (i.id === id ? { ...i, ...p } : i))); }

  /** Al elegir los archivos solo se revisan, uno por uno: el que falla no detiene a los demás. */
  async upload(added: UploadAdded[]) {
    if (this.saving()) return;
    this.failure.set('');
    if (this.saved()) { // empieza otra carga: la anterior ya terminó
      const old = new Set(this.entries().map(e => e.id));
      this.entries.set([]); this.items.update(l => l.filter(i => !old.has(i.id)));
    }
    this.reviewing.update(n => n + 1);
    try {
      for (const a of added) {
        const entry: Entry = { id: a.id, file: a.file, zipped: /\.(zip|rar)$/i.test(a.file.name), results: [], saved: false };
        const mensaje = !entry.zipped && a.file.size > this.files.imagenMaxMb * 1024 * 1024 ? `Pesa más de ${this.files.imagenMaxMb} MB.` : '';
        if (mensaje) { this.mark(a.id, { status: 'error', message: mensaje }); this.keep({ ...entry, results: [{ archivo: a.file.name, ok: false, mensaje }] }); }
        else await this.send(entry, true);
      }
    } finally { this.reviewing.update(n => n - 1); }
  }
  /** Guarda solo los archivos con algo correcto. */
  async confirm() {
    if (this.saving() || this.reviewing()) return;
    this.saving.set(true); this.failure.set('');
    try { for (const e of this.entries()) if (!e.saved && e.results.some(r => r.ok)) await this.send(e, false); } finally { this.saving.set(false); }
  }
  /** Agrega o reemplaza el resultado de un archivo, si no se quitó de la lista mientras tanto. */
  private keep(e: Entry) { if (this.items().some(i => i.id === e.id)) this.entries.update(l => (l.some(x => x.id === e.id) ? l.map(x => (x.id === e.id ? e : x)) : [...l, e])); }
  private async send(e: Entry, review: boolean) {
    this.mark(e.id, { status: 'uploading', progress: 50, message: undefined });
    const body = new FormData(); body.set('archivo', e.file, e.file.name);
    if (review) body.set('validar', '1');
    try {
      const { resultados, guardado } = await firstValueFrom(this.http.post<{ resultados: ImageResult[]; guardado: boolean }>(`${this.url}/${e.zipped ? 'cargar-archivo-rar' : 'cargar-archivo-imagen'}`, body));
      const ok = resultados.filter(r => r.ok).length;
      // Solo un «guardado: false» explícito es una revisión.
      this.keep({ ...e, results: resultados, saved: guardado !== false });
      this.mark(e.id, { status: ok ? 'done' : 'error', progress: 100, message: e.zipped ? `${ok} de ${this.images(resultados.length)}` : resultados[0]?.mensaje });
    } catch (err) {
      this.failure.set(errorMessage(err)); this.mark(e.id, { status: 'error', message: review ? 'No se pudo revisar' : 'No se guardó' });
      // Lo que no se guardó cuenta como error, no como imagen actualizada.
      if (!review) this.keep({ ...e, results: e.results.map(r => (r.ok ? { ...r, ok: false, mensaje: 'No se guardó. Vuelve a subirla.' } : r)) });
    }
  }
  downloadErrors() { downloadBlob(toXlsx([['Archivo', 'Qué corregir'], ...this.bad().map(r => [r.archivo, r.mensaje])], 'Errores'), MIME.xlsx, 'errores-imagenes.xlsx'); }
}
