import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { MIME, downloadBlob, toXlsx } from '@zonacards/ui/core';
import { FileUploadComponent, UploadAdded, UploadItem } from '@zonacards/ui/file-upload';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { DataTableComponent, ZcColumn } from '@zonacards/ui/table';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { errorMessage } from '../../core/http/app-error';

export interface ImageResult { archivo: string; ok: boolean; mensaje: string }

/** Carga masiva de imágenes de beneficios: sueltas o en un comprimido. El nombre del archivo dice a qué beneficio pertenece. */
@Component({
  selector: 'app-image-upload',
  imports: [AlertComponent, ButtonDirective, DataTableComponent, FileUploadComponent, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto grid w-full max-w-(--content-narrow) grid-cols-[minmax(0,1fr)] gap-6">
      <zc-page-header title="Carga de imágenes" subtitle="Actualiza las imágenes de varios beneficios a la vez." [live]="false" />
      <section class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="nombres">
        <h2 id="nombres" class="text-title-sm font-semibold">Nombra cada archivo con el ID del beneficio</h2>
        <ul class="m-0 grid gap-1.5 pl-5 text-body-sm">
          <li><code class="num">125.jpg</code>: imagen del beneficio</li><li><code class="num">125-detalle.jpg</code>: imagen del detalle</li><li><code class="num">125-app.jpg</code>: imagen para la app</li>
        </ul>
      </section>
      @if (canUpload()) {
        <section class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="subir">
          <h2 id="subir" class="text-title-sm font-semibold">Sube los archivos</h2>
          <zc-file-upload label="Subir imágenes o un comprimido" [title]="'Arrastra imágenes o un ' + formats" [accept]="accept" [maxMb]="files.comprimidoMaxMb" [multiple]="true"
            [hint]="'JPG, PNG o WebP de hasta ' + files.imagenMaxMb + ' MB, o ' + formats + ' de hasta ' + files.comprimidoMaxMb + ' MB.'" [(items)]="items" (added)="upload($event)" />
        </section>
      } @else { <zc-alert tone="info" title="Solo lectura">Tu rol puede ver esta página, pero no subir imágenes.</zc-alert> }
      <div class="grid grid-cols-[minmax(0,1fr)] gap-4" aria-live="polite">
        @if (failure()) { <zc-alert tone="danger" title="No se pudo cargar">{{ failure() }}</zc-alert> }
        @if (results().length) {
          <zc-alert [tone]="bad().length ? (good() ? 'warning' : 'danger') : 'success'" [title]="good() + (good() === 1 ? ' imagen actualizada' : ' imágenes actualizadas') + (bad().length ? ', ' + bad().length + ' con errores' : '')">
            {{ bad().length ? 'Corrige el nombre o el formato y vuelve a subir solo esas.' : 'Los beneficios ya muestran las imágenes nuevas.' }}
            @if (bad().length) { <button zcAlertAction zcButton variant="outline" size="sm" (click)="downloadErrors()">Descargar errores</button> }
          </zc-alert>
          @if (bad().length) { <zc-data-table caption="Imágenes con errores" [data]="bad()" [columns]="columns" [rowId]="rowId" [toolbar]="false" /> }
        }
      </div>
    </div>`,
})
export class ImageUploadPage {
  private readonly http = inject(HttpClient);
  private readonly program = inject(PROGRAM);
  private readonly url = this.program.api.base + '/beneficios/carga-imagenes';
  readonly files = this.program.archivos;
  readonly formats = this.files.comprimidos.map(x => x.slice(1).toUpperCase()).join(' o ');
  readonly accept = ['.jpg', '.jpeg', '.png', '.webp', ...this.files.comprimidos].join(',');
  readonly canUpload = computed(() => this.session.can('imagenes', 'importar'));
  private readonly session = inject(SessionService);
  readonly items = signal<UploadItem[]>([]);
  readonly results = signal<ImageResult[]>([]);
  readonly failure = signal('');
  readonly bad = computed(() => this.results().filter(r => !r.ok));
  readonly good = computed(() => this.results().length - this.bad().length);
  readonly columns: ZcColumn<ImageResult>[] = [{ id: 'archivo', header: 'Archivo', value: r => r.archivo }, { id: 'mensaje', header: 'Qué corregir', value: r => r.mensaje, grow: true }];
  readonly rowId = (r: ImageResult) => r.archivo;

  /** Uno por uno: un archivo que falla no detiene a los demás. */
  async upload(added: UploadAdded[]) {
    this.results.set([]); this.failure.set('');
    for (const a of added) {
      const mark = (p: Partial<UploadItem>) => this.items.update(l => l.map(i => (i.id === a.id ? { ...i, ...p } : i)));
      const zipped = /\.(zip|rar)$/i.test(a.file.name);
      if (!zipped && a.file.size > this.files.imagenMaxMb * 1024 * 1024) {
        const mensaje = `Pesa más de ${this.files.imagenMaxMb} MB.`;
        mark({ status: 'error', message: mensaje }); this.results.update(r => [...r, { archivo: a.file.name, ok: false, mensaje }]);
        continue;
      }
      mark({ status: 'uploading', progress: 50 });
      const body = new FormData(); body.set('archivo', a.file, a.file.name);
      try {
        const { resultados } = await firstValueFrom(this.http.post<{ resultados: ImageResult[] }>(`${this.url}/${zipped ? 'cargar-archivo-rar' : 'cargar-archivo-imagen'}`, body));
        this.results.update(r => [...r, ...resultados]);
        const ok = resultados.filter(r => r.ok).length;
        mark({ status: ok ? 'done' : 'error', progress: 100, message: zipped ? `${ok} de ${resultados.length} imágenes` : resultados[0]?.mensaje });
      } catch (e) { this.failure.set(errorMessage(e)); mark({ status: 'error', message: 'No se subió' }); }
    }
  }
  downloadErrors() { downloadBlob(toXlsx([['Archivo', 'Qué corregir'], ...this.bad().map(r => [r.archivo, r.mensaje])], 'Errores'), MIME.xlsx, 'errores-imagenes.xlsx'); }
}
