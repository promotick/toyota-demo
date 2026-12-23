import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AlertComponent } from '@zonacards/ui/alert';
import { BadgeComponent } from '@zonacards/ui/badge';
import { ButtonDirective } from '@zonacards/ui/button';
import { FileUploadComponent, UploadAdded, UploadItem } from '@zonacards/ui/file-upload';
import { IconComponent } from '@zonacards/ui/icon';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { HasUnsavedChanges } from '@zonacards/ui/unsaved';
import { moduleById, routeOf } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { errorMessage } from '../../core/http/app-error';
import { RemoteImageComponent } from '../ui/remote-image.component';
import { ImageSpec, fileFit, px, specText } from './image-fit';
import { imageKind } from './image-kind';
import { ImagePickerDialogComponent, ImageTarget, variantOf } from './image-picker-dialog.component';
import { ResourceApi } from './resource-api.service';
import { FieldDef, ImageSuggestion, ResourceDef, Row } from './resource.model';
import { applyProgram, formFields, spaceOf } from './resource.util';
import { warnOnUnload } from './resource-memory';
import { MAX_IMAGES, zipImages } from './zip-images';

/** Una imagen por guardar y su destino. Las de un RAR no tienen `file`: las abre el servidor, desde `archive`. */
interface Shot { key: number; nombre: string; file: File | null; archive: File | null; url: string | null; target: ImageTarget | null; motivo: string; /** Cómo se reconoció; vacío si se eligió a mano. */ por: 'id' | 'nombre' | ''; ideas: readonly ImageSuggestion[]; /** No se puede usar en ningún registro. */ broken: string; /** No sirve para el espacio elegido. */ unfit: string; note: string }

/** Carga masiva de imágenes de cualquier módulo: subir, asignar cada una a su registro y confirmar. */
@Component({
  selector: 'app-resource-images',
  imports: [NgTemplateOutlet, RouterLink, AlertComponent, BadgeComponent, ButtonDirective, FileUploadComponent, IconComponent, ImagePickerDialogComponent, PageHeaderComponent, RemoteImageComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto grid w-full max-w-(--content-narrow) grid-cols-[minmax(0,1fr)] gap-6">
      <zc-page-header [title]="'Imágenes de ' + def().plural" [crumbs]="crumbs()" subtitle="Elige la de cada registro o sube varias a la vez. Nada se guarda antes de que confirmes." [live]="false" />

      @if (missingFirst()) { <ng-container [ngTemplateOutlet]="pendientes" /> }

      <section class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="subir">
        <h2 id="subir" class="text-title-sm font-semibold">Sube varias a la vez</h2>
        <p class="text-body-sm text-muted">Reconocemos cada archivo por el ID o el nombre de su {{ def().singular }}. Si hay dudas, te sugerimos opciones para que elijas.</p>
        <div class="grid grid-cols-[minmax(0,1fr)] gap-2">
          <p id="nombres" class="text-body-sm font-medium">Ejemplo con el ID 125 o con el nombre</p>
          <div class="overflow-hidden rounded-md border border-border">
            <table class="w-full border-collapse text-left text-body-sm" aria-labelledby="nombres">
              <thead class="bg-surface-2"><tr class="border-b border-border text-muted">
                <th scope="col" class="px-3 py-2.5 font-medium sm:px-4">Archivo</th><th scope="col" class="border-l border-border px-3 py-2.5 font-medium sm:px-4">{{ byPlace() ? 'Dónde se muestra' : 'Para qué es' }}</th>
                <th scope="col" class="border-l border-border px-3 py-2.5 font-medium sm:px-4">Medida ideal</th><th scope="col" class="hidden border-l border-border px-4 py-2.5 font-medium sm:table-cell">Proporción</th>
              </tr></thead>
              <tbody>
                @for (n of names(); track $index) {
                  <tr class="border-b border-border last:border-0">
                    <td class="px-3 py-3 font-medium break-words sm:px-4">{{ n.file }}<span class="block text-caption font-normal text-muted">o {{ n.named }}</span></td><td class="border-l border-border px-3 py-3 sm:px-4">{{ n.label }}</td>
                    @if (n.space; as s) {
                      <td class="num border-l border-border px-3 py-3 sm:px-4"><span class="whitespace-nowrap">{{ size(s) }}</span><span class="block text-caption text-muted sm:hidden">{{ s.proporcion }}</span></td><td class="num hidden border-l border-border px-4 py-3 sm:table-cell">{{ s.proporcion }}</td>
                    } @else { <td class="border-l border-border px-3 py-3 text-muted sm:px-4">Libre</td><td class="hidden border-l border-border px-4 py-3 text-muted sm:table-cell">Libre</td> }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
        @if (byPlace()) { <p class="text-caption text-muted">El archivo se llama igual: la medida depende de dónde se muestra cada {{ def().singular }}.</p> }
        <zc-file-upload [label]="'Subir imágenes de ' + def().plural" [title]="'Arrastra imágenes o un ' + formats" [accept]="accept" [maxMb]="files.comprimidoMaxMb" [multiple]="true"
          [hint]="'JPG, PNG o WebP de hasta ' + files.imagenMaxMb + ' MB, o ' + formats + ' de hasta ' + files.comprimidoMaxMb + ' MB.'" [items]="items()" (itemsChange)="onItems($event)" (added)="upload($event)" />
      </section>

      <div class="grid grid-cols-[minmax(0,1fr)] gap-6">
        <div aria-live="polite" class="grid grid-cols-[minmax(0,1fr)] gap-4 empty:hidden">
          @if (failure()) { <zc-alert tone="danger" title="No se pudo cargar">{{ failure() }}</zc-alert> }
          @if (reading()) { <p class="text-body-sm text-muted">Revisando las imágenes…</p> }
          @if (done(); as d) {
            <zc-alert [tone]="d.bad ? (d.ok ? 'warning' : 'danger') : d.aviso ? 'info' : 'success'" [title]="images(d.ok) + (d.aviso ? ' procesada' : ' guardada') + (d.ok === 1 ? '' : 's') + (d.bad ? ', ' + fmt.number(d.bad) + ' sin guardar' : '')">
              {{ d.aviso || (d.bad ? 'Las que faltan siguen abajo, con su motivo.' : 'Los registros ya muestran las imágenes nuevas.') }}
              <a zcAlertAction zcButton variant="outline" size="sm" [routerLink]="listLink()">Ver {{ def().plural }}</a>
            </zc-alert>
          }
        </div>
        @if (shots().length) {
          <section class="grid grid-cols-[minmax(0,1fr)] gap-5 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="asignar">
            <h2 id="asignar" class="text-title-sm font-semibold">Revisa la asignación</h2>
            @for (g of groups(); track g.id) {
              <div class="grid grid-cols-[minmax(0,1fr)] gap-2" role="group" [attr.aria-labelledby]="'g-' + g.id">
                <h3 [id]="'g-' + g.id" class="flex items-center gap-2 font-semibold"><zc-icon [name]="g.icon" [size]="20" [class]="g.tone" />{{ g.title }} <span class="num font-normal text-muted">{{ fmt.number(g.list.length) }}</span></h3>
                <ul class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-2 p-0">
                  @for (s of g.list.slice(0, shown()); track s.key) {
                    <li class="flex min-w-0 flex-wrap items-center gap-3 rounded-md border border-border p-3">
                      <app-image class="size-14 shrink-0 rounded-md" [src]="s.url" />
                      <div class="min-w-0 flex-1 basis-40">
                        <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm font-medium"><span class="min-w-0 [overflow-wrap:anywhere]">{{ s.target ? s.target.registro : s.nombre }}</span>@if (s.target && s.por) { <zc-badge tone="neutral">{{ s.por === 'id' ? 'Por ID' : 'Por nombre' }}</zc-badge> }</p>
                        @if (s.target; as t) { <p class="num text-caption text-muted [overflow-wrap:anywhere]">ID {{ t.id }}{{ many() ? ' · ' + label(t.campo) : '' }}{{ placeOf(t) ? ' · ' + placeOf(t) : '' }} · {{ s.nombre }}</p> }
                        @if (why(s); as w) { <p class="text-caption" [class]="!s.target && s.ideas.length ? 'text-muted' : 'text-danger'">{{ w }}</p> }
                        @if (s.target?.reemplaza || s.note) { <p class="text-caption text-muted">{{ [s.target?.reemplaza ? 'Reemplaza la imagen actual.' : '', s.note].join(' ').trim() }}</p> }
                      </div>
                      <div class="flex shrink-0 gap-1">
                        @if (!s.broken) { <button type="button" zcButton size="sm" variant="outline" [disabled]="saving()" [attr.aria-label]="(s.target ? 'Cambiar destino de ' : s.ideas.length ? (fem() ? 'Buscar otra para ' : 'Buscar otro para ') : 'Asignar ') + s.nombre" (click)="assign(s)">{{ s.target ? 'Cambiar' : s.ideas.length ? (fem() ? 'Buscar otra' : 'Buscar otro') : 'Asignar' }}</button> }
                        <button type="button" zcButton size="icon-sm" variant="ghost" [disabled]="saving()" [attr.aria-label]="'Quitar ' + s.nombre" (click)="remove(s)"><zc-icon name="s:trash-bin-trash" [size]="16" /></button>
                      </div>
                      @if (!s.target && !s.broken && s.ideas.length) {
                        <div class="grid w-full grid-cols-[minmax(0,1fr)] gap-2 border-t border-border pt-3" role="group" [attr.aria-label]="'Sugerencias para ' + s.nombre">
                          <p class="text-caption text-muted" aria-hidden="true">{{ s.ideas.length === 1 ? (fem() ? '¿Es esta?' : '¿Es este?') : fem() ? '¿Es alguna de estas?' : '¿Es alguno de estos?' }}</p>
                          <ul class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-2 p-0 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]">
                            @for (i of s.ideas; track i.id) {
                              <li><button type="button" class="flex h-full min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-md border border-border-strong bg-surface px-3 py-2 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-focus disabled:cursor-default disabled:opacity-60" [disabled]="saving()" (click)="choose(s, i)">
                                <span class="min-w-0"><span class="block text-body-sm font-medium [overflow-wrap:anywhere]">{{ i.registro }}</span><span class="num block text-caption text-muted">{{ i.detalle ? i.detalle + ' · ' : '' }}ID {{ i.id }}{{ many() ? ' · ' + label(i.campo) : '' }}</span></span>
                                <span class="shrink-0 text-body-sm font-medium underline underline-offset-4">Usar</span></button></li>
                            }
                          </ul>
                        </div>
                      }
                    </li>
                  }
                </ul>
                @if (g.list.length > shown()) { <button type="button" zcButton variant="outline" size="sm" class="justify-self-start" (click)="shown.set(shown() + 50)">Ver más</button> }
              </div>
            }
          </section>
        }
      </div>
      @if (missing() && !missingFirst()) { <ng-container [ngTemplateOutlet]="pendientes" /> }
      @if (shots().length) {
        <div class="sticky bottom-0 z-(--z-sticky) -mx-(--margin-page) flex flex-wrap items-center justify-end gap-x-4 gap-y-3 border-t border-border bg-bg px-(--margin-page) py-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
          @if (pending().length) { <p class="min-w-0 flex-1 basis-48 text-body-sm text-muted">{{ images(pending().length) }} por resolver no se {{ pending().length === 1 ? 'guardará' : 'guardarán' }}.</p> }
          <div class="flex flex-wrap gap-2">
            <button zcButton variant="outline" [disabled]="saving()" (click)="clear()">Cancelar</button>
            <button zcButton [loading]="saving()" [disabled]="!ready().length || !!reading()" (click)="confirm()">{{ saving() ? 'Guardando' : 'Guardar ' + (ready().length ? images(ready().length) : 'imágenes') }}</button>
          </div>
        </div>
      }
      <ng-template #pendientes>
        <section class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="faltan">
          <h2 id="faltan" class="text-title-sm font-semibold">{{ missingTitle() }}</h2>
          @if (missing(); as m) {
            @if (m.rows.length) {
              <p class="text-body-sm text-muted">Elige aquí la imagen de cada uno. No hace falta cambiarle el nombre al archivo.</p>
              <ul class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-2 p-0">
                @for (r of m.rows; track r.id) {
                  <li class="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3">
                    <div class="min-w-0 flex-1 basis-40"><p class="text-body-sm font-medium [overflow-wrap:anywhere]">{{ name(r) }}</p><p class="num text-caption text-muted">ID {{ r.id }}</p></div>
                    @if (assigned().has(r.id)) { <span class="inline-flex items-center gap-1.5 text-body-sm text-success"><zc-icon name="s:check-circle" [size]="16" />Asignada, sin guardar</span>
                    } @else { <button type="button" zcButton size="sm" variant="outline" [disabled]="saving()" [attr.aria-label]="'Elegir imagen para ' + name(r)" (click)="pickFor(r)"><zc-icon name="s:upload-minimalistic" [size]="16" />Elegir imagen</button> }
                  </li>
                }
              </ul>
              <div class="flex flex-wrap gap-2">
                @if (m.total > m.rows.length) { <button type="button" zcButton variant="outline" size="sm" (click)="more()">Ver más</button> }
                @if (canExport()) { <button type="button" zcButton variant="outline" size="sm" [disabled]="downloading()" (click)="download()"><zc-icon name="s:download-minimalistic" [size]="16" />Descargar lista</button> }
              </div>
            }
          } @else { <zc-skeleton variant="block" class="h-24" aria-busy="true" /> }
        </section>
      </ng-template>
      <input #one type="file" class="hidden" accept=".jpg,.jpeg,.png,.webp" aria-hidden="true" tabindex="-1" (change)="picked(one)" />
      <app-image-picker-dialog [def]="def()" [taken]="taken()" />
    </div>`,
})
export class ResourceImagesPage implements HasUnsavedChanges {
  private readonly api = inject(ResourceApi);
  private readonly program = inject(PROGRAM);
  private readonly session = inject(SessionService);
  readonly fmt = inject(FormatService);
  private readonly picker = viewChild.required(ImagePickerDialogComponent);
  private readonly one = viewChild.required<{ nativeElement: HTMLInputElement }>('one');
  readonly resourceDef = input.required<ResourceDef>();
  readonly def = computed(() => applyProgram(this.resourceDef(), this.program));
  readonly files = this.program.archivos;
  readonly formats = this.files.comprimidos.map(x => x.slice(1).toUpperCase()).join(' o ');
  readonly accept = ['.jpg', '.jpeg', '.png', '.webp', ...this.files.comprimidos].join(',');
  private readonly fields = computed(() => formFields(this.def()).filter(f => f.type === 'image'));
  readonly fem = computed(() => /(a|ón)$/.test(this.def().singular));
  readonly many = computed(() => this.fields().length > 1);
  readonly label = (campo: string) => this.fields().find(f => f.id === campo)?.label ?? '';
  /** «Fuera de la webview», para la medida que depende de otro campo. */
  readonly variant = (f: FieldDef, v: unknown) => formFields(this.def()).find(x => x.id === f.spaces?.field)?.options?.find(o => o.value === v)?.label ?? '';
  private readonly spaceFor = (t: ImageTarget) => { const f = this.fields().find(x => x.id === t.campo); return f && spaceOf(f, { [f.spaces?.field ?? '']: t.variante }); };
  readonly placeOf = (t: ImageTarget) => { const f = this.fields().find(x => x.id === t.campo); return f?.spaces ? this.variant(f, t.variante) : ''; };
  /** La medida depende del registro: una fila por lugar. */
  readonly byPlace = computed(() => this.fields().some(f => f.spaces));
  readonly size = (s: ImageSpec) => px(s, s.ideal);
  readonly names = computed(() => this.fields().flatMap(f => {
    const x = this.def().images!.suffixes?.[f.id]; const end = `${x ? '-' + x : ''}.jpg`; const file = '125' + end; const named = 'nombre' + end;
    return f.spaces ? Object.entries(f.spaces.by).map(([k, space]) => ({ file, named, label: this.variant(f, k), space: space as ImageSpec | undefined })) : [{ file, named, label: f.label, space: f.space }];
  }));
  readonly listLink = computed(() => routeOf(moduleById(this.def().module)));
  readonly canExport = computed(() => this.session.can(this.def().module, 'exportar'));
  readonly crumbs = computed(() => [{ label: 'Inicio', link: '/' }, { label: this.def().titulo, link: this.listLink() }, { label: 'Imágenes' }]);
  readonly name = (r: Row) => String(r[this.def().card.title] ?? r.id);
  readonly images = (n: number) => `${this.fmt.number(n)} ${n === 1 ? 'imagen' : 'imágenes'}`;

  readonly items = signal<UploadItem[]>([]);
  readonly shots = signal<Shot[]>([]);
  readonly reading = signal(0);
  readonly saving = signal(false);
  readonly failure = signal('');
  readonly done = signal<{ ok: number; bad: number; aviso: string } | null>(null);
  /** Filas a la vista por grupo: con cientos de imágenes no se dibujan todas. */
  readonly shown = signal(50);
  private seq = 0;

  private readonly place = (t: ImageTarget) => `${t.id}/${t.campo}`;
  /** Destinos con más de una imagen: hay que decidir cuál va. */
  private readonly clashes = computed(() => { const seen = new Set<string>(); const out = new Set<string>(); for (const s of this.shots()) if (s.target && !s.broken) { const p = this.place(s.target); if (seen.has(p)) out.add(p); seen.add(p); } return out; });
  private readonly picking = signal(0);
  readonly taken = computed(() => new Set(this.shots().filter(s => s.target && s.key !== this.picking()).map(s => this.place(s.target!))));
  /** Por qué no se puede guardar todavía. Vacío: está lista. */
  readonly why = (s: Shot) => s.broken || (!s.target ? s.motivo : s.unfit || s.motivo || (this.clashes().has(this.place(s.target)) ? 'Otra imagen va al mismo lugar. Cambia o quita una.' : ''));
  readonly pending = computed(() => this.shots().filter(s => this.why(s)));
  readonly ready = computed(() => this.shots().filter(s => !this.why(s)));
  readonly groups = computed(() => [
    { id: 'pendientes', title: 'Por resolver', icon: 's:danger-triangle' as const, tone: 'text-warning', list: this.pending() },
    { id: 'listas', title: 'Asignadas', icon: 's:check-circle' as const, tone: 'text-success', list: this.ready() },
  ].filter(g => g.list.length));
  readonly assigned = computed(() => new Set(this.ready().filter(s => s.target!.campo === this.fields()[0].id).map(s => s.target!.id)));

  // ---- Los que faltan ----
  readonly missing = signal<{ rows: Row[]; total: number } | null>(null);
  readonly missingTitle = computed(() => { const m = this.missing(); return !m ? 'Sin imagen' : m.total ? `Sin imagen: ${this.fmt.number(m.total)} ${m.total === 1 ? this.def().singular : this.def().plural}` : 'No falta ninguna imagen'; });
  /** Lo más simple va primero; si no falta ninguna, empieza por la carga. */
  readonly missingFirst = computed(() => { const m = this.missing(); return !m || m.total > 0; });
  readonly downloading = signal(false);
  private waiting: Row | null = null;

  constructor() {
    warnOnUnload(() => this.hasUnsavedChanges());
    inject(DestroyRef).onDestroy(() => this.shots().forEach(s => this.release(s)));
    queueMicrotask(() => void this.loadMissing());
  }
  hasUnsavedChanges() { return this.session.active() && !this.saving() && this.shots().length > 0; }
  private query(size: number) { const d = this.def(); const m = d.images!.missing; return { q: '', filters: { [m.id]: m.value }, sort: d.sort.id, desc: d.sort.desc, page: 1, size }; }
  private async loadMissing(size = 5) { try { const r = await this.api.listOnce(this.def(), this.query(size)); this.missing.set({ rows: r.data, total: r.recordsFiltered }); } catch (e) { this.failure.set(errorMessage(e)); } }
  more() { return this.loadMissing(Math.min(100, (this.missing()?.rows.length ?? 0) + 20)); }
  async download() { this.downloading.set(true); try { await this.api.exportXlsx(this.def(), this.query(1)); } catch (e) { this.failure.set(errorMessage(e)); } finally { this.downloading.set(false); } }
  pickFor(r: Row) { this.waiting = r; this.one().nativeElement.click(); }
  async picked(el: HTMLInputElement) {
    const file = el.files?.[0]; const r = this.waiting; el.value = ''; if (!file || !r) return;
    this.done.set(null); this.failure.set('');
    await this.add([this.shot(file.name, file)], () => { const f = this.fields()[0]; return { target: { id: r.id, campo: f.id, registro: this.name(r), reemplaza: false, variante: variantOf(f, r) }, motivo: '' }; });
  }

  // ---- Subir y asignar ----
  /** Las imágenes se ven en la lista de asignación: aquí solo quedan los archivos que el componente rechazó. */
  onItems(list: UploadItem[]) { this.items.set(list.filter(i => i.status === 'error')); }
  private shot(nombre: string, file: File | null, archive: File | null = null, broken = ''): Shot { return { key: ++this.seq, nombre, file, archive, url: null, target: null, motivo: '', por: '', ideas: [], broken, unfit: '', note: '' }; }
  async upload(added: UploadAdded[]) {
    if (this.saving()) return;
    this.done.set(null); this.failure.set(''); this.reading.update(n => n + 1);
    try {
      const max = this.files.imagenMaxMb * 1024 * 1024; const list: Shot[] = [];
      for (const { file } of added) {
        if (/\.zip$/i.test(file.name)) {
          const inside = await zipImages(file, max).catch(() => null);
          if (!inside?.length) this.failure.set(`«${file.name}»: ${inside ? 'no tiene imágenes JPG, PNG o WebP.' : 'no pudimos abrirlo. Vuelve a crearlo e inténtalo de nuevo.'}`);
          else list.push(...inside.map(x => this.shot(x.nombre, x.file, null, x.problem)));
        } else if (/\.rar$/i.test(file.name)) {
          try { list.push(...(await this.api.openArchive(this.def(), file)).archivos.map(n => this.shot(n, null, file))); } catch (e) { this.failure.set(`«${file.name}»: ${errorMessage(e)}`); }
        } else list.push(this.shot(file.name, file));
      }
      const room = MAX_IMAGES - this.shots().length;
      if (list.length > room) this.failure.set(`Se pueden revisar hasta ${MAX_IMAGES} imágenes a la vez. ${this.images(list.length - Math.max(0, room))} no se ${list.length - room === 1 ? 'agregó' : 'agregaron'}.`);
      const some = list.slice(0, Math.max(0, room)); if (!some.length) return;
      const { resultados } = await this.api.matchImages(this.def(), some.map(s => s.nombre));
      await this.add(some, (_, i) => { const m = resultados[i]; return { target: m.id === null || !m.campo ? null : { id: m.id, campo: m.campo, registro: m.registro, reemplaza: m.reemplaza, variante: m.variante }, motivo: m.motivo, por: m.por ?? '', ideas: m.sugerencias }; });
    } catch (e) { this.failure.set(errorMessage(e)); } finally { this.reading.update(n => n - 1); }
  }
  private async add(list: Shot[], to: (s: Shot, i: number) => Pick<Shot, 'target' | 'motivo'> & Partial<Pick<Shot, 'por' | 'ideas'>>) {
    const max = this.files.imagenMaxMb; const out: Shot[] = [];
    for (const [i, s] of list.entries()) {
      let broken = s.broken;
      if (s.file && s.file.size > max * 1024 * 1024) broken = `Pesa más de ${max} MB.`; else if (s.file && !(await imageKind(s.file))) broken = 'No es una imagen JPG, PNG o WebP válida.';
      const next = { ...s, ...to(s, i), broken, url: s.file && !broken ? URL.createObjectURL(s.file) : null }; out.push(broken ? { ...next, target: null } : await this.fit(next));
    }
    this.shots.update(l => [...l, ...out]);
  }
  /** Cada espacio pide su medida: se revisa otra vez al cambiar el destino. */
  private async fit(s: Shot): Promise<Shot> { const f = s.file && s.target ? await fileFit(this.spaceFor(s.target), s.file) : {}; return { ...s, unfit: f.problem ?? '', note: f.note ?? '' }; }
  private put(s: Shot) { this.shots.update(l => l.map(x => (x.key === s.key ? s : x))); }
  async assign(s: Shot) { this.picking.set(s.key); const t = await this.picker().ask(s.nombre, s.url, s.target?.campo); if (t) await this.send(s, t); }
  choose(s: Shot, i: ImageSuggestion) { return this.send(s, { id: i.id, campo: i.campo, registro: i.registro, reemplaza: i.reemplaza, variante: i.variante }); }
  private async send(s: Shot, target: ImageTarget) { this.put(await this.fit({ ...s, target, motivo: '', por: '', ideas: [] })); }
  private release(s: Shot) { if (s.url) URL.revokeObjectURL(s.url); }
  remove(s: Shot) { this.release(s); this.shots.update(l => l.filter(x => x.key !== s.key)); }
  clear() { this.shots().forEach(s => this.release(s)); this.shots.set([]); this.items.set([]); this.failure.set(''); this.done.set(null); }

  // ---- Guardar ----
  /** Una por una, para que la que falle no detenga a las demás. Lo que no se guarda sigue en la lista con su motivo. */
  async confirm() {
    const list = this.ready(); if (!list.length || this.saving() || this.reading()) return;
    this.saving.set(true); this.failure.set(''); this.done.set(null); const failed = new Map<number, string>(); let aviso = '';
    try {
      const queue = list.filter(s => s.file);
      await Promise.all(Array.from({ length: 3 }, async () => { for (let s = queue.shift(); s; s = queue.shift()) try { await this.api.uploadImages(this.def(), s.target!.id, { [s.target!.campo]: s.file! }); } catch (e) { failed.set(s.key, errorMessage(e)); } }));
      for (const archive of new Set(list.flatMap(s => (s.archive ? [s.archive] : [])))) {
        const mine = list.filter(s => s.archive === archive);
        try {
          const r = await this.api.uploadArchive(this.def(), archive, mine.map(s => ({ nombre: s.nombre, id: s.target!.id, campo: s.target!.campo }))); aviso ||= r.aviso ?? '';
          for (const [i, s] of mine.entries()) if (!r.resultados[i]?.ok) failed.set(s.key, r.resultados[i]?.mensaje || 'No se guardó. Vuelve a intentarlo.');
        } catch (e) { for (const s of mine) failed.set(s.key, errorMessage(e)); }
      }
      const saved = new Set(list.filter(s => !failed.has(s.key)).map(s => s.key));
      this.shots().filter(s => saved.has(s.key)).forEach(s => this.release(s));
      this.shots.update(l => l.filter(s => !saved.has(s.key)).map(s => (failed.has(s.key) ? { ...s, motivo: failed.get(s.key)! } : s)));
      this.done.set({ ok: saved.size, bad: this.shots().length, aviso });
      await this.loadMissing(Math.max(5, this.missing()?.rows.length ?? 0));
    } finally { this.saving.set(false); }
  }
}
