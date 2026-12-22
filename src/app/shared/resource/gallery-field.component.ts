import { LiveAnnouncer } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormControl } from '@angular/forms';
import { InputDirective } from '@zonacards/ui/field';
import { FileUploadComponent, UploadAdded, UploadItem } from '@zonacards/ui/file-upload';
import { PROGRAM } from '../../core/config/program-config';
import { RemoteImageComponent } from '../ui/remote-image.component';
import { fileFit, ratioOf, specText } from './image-fit';
import { imageKind } from './image-kind';
import { OrderButtonsComponent, focusMove, swap } from './order-buttons.component';
import { FieldDef } from './resource.model';
import { Photo } from './rich-text';

interface Item extends Photo { id: number; url: string; note?: string }

/** Fotos adicionales con su descripción y su orden. Valor: lista de `Photo`; los archivos nuevos se suben al guardar. */
@Component({
  selector: 'app-gallery-field',
  imports: [FileUploadComponent, InputDirective, OrderButtonsComponent, RemoteImageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2' },
  template: `
    <div class="flex items-baseline justify-between gap-3"><span class="text-body-sm font-medium" [id]="controlId() + '-l'">{{ field().label }}</span><span class="num text-caption text-muted">{{ items().length }}/{{ max() }}</span></div>
    <div [id]="controlId()" tabindex="-1" role="group" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 outline-none" [attr.aria-labelledby]="controlId() + '-l'">
      @if (items().length) {
        <ol class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-2 p-0" [attr.aria-label]="field().label">
          @for (p of items(); track p.id) {
            <li class="photo flex min-w-0 flex-wrap items-center gap-3 rounded-md border border-border p-3">
              <app-image class="h-20 shrink-0 rounded-sm" [style.aspect-ratio]="ratio()" [src]="p.url" [alt]="p.alt" />
              <label class="grid min-w-0 flex-1 basis-40 gap-1 text-caption text-muted">Qué se ve en la foto {{ $index + 1 }}
                <input zcInput autocomplete="off" [attr.maxlength]="field().maxLength ?? null" [value]="p.alt" [attr.aria-invalid]="error() && !p.alt.trim() ? true : null" (input)="describe(p, $any($event.target).value)" (blur)="list().markAsTouched()" />
                @if (p.note) { <span class="text-warning">{{ p.note }}</span> }
              </label>
              <app-order-buttons class="max-sm:ml-auto" [name]="'foto ' + ($index + 1)" [index]="$index" [count]="items().length" (move)="move($index, $event)" (remove)="remove($index)" />
            </li>
          }
        </ol>
      }
      @if (items().length < max()) { <zc-file-upload [label]="'Subir ' + field().label.toLowerCase()" accept=".jpg,.jpeg,.png,.webp" [multiple]="true" [maxMb]="maxMb" [items]="uploads()" (itemsChange)="uploads.set($event)" (added)="pick($event)" /> }
    </div>
    @if (rejected()) { <p class="text-caption text-danger" role="alert">{{ rejected() }}</p> }
    @if (error()) { <p class="text-caption text-danger" role="alert">{{ error() }}</p> } @else if (help()) { <p class="text-caption text-muted">{{ help() }}</p> }`,
})
export class GalleryFieldComponent implements OnInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly live = inject(LiveAnnouncer);
  private seq = 0;
  readonly field = input.required<FieldDef>();
  readonly controlId = input.required<string>();
  readonly error = input<string | null>(null);
  readonly list = input.required<FormControl<unknown>>();
  readonly ratio = computed(() => { const s = this.field().space; return s ? ratioOf(s) : 4 / 3; });
  readonly help = computed(() => { const { space, hint } = this.field(); return [space ? specText(space) : '', hint].filter(Boolean).join(' '); });
  readonly max = computed(() => this.field().max ?? 8);
  readonly maxMb = inject(PROGRAM).archivos.imagenMaxMb;
  readonly items = signal<Item[]>([]);
  readonly uploads = signal<UploadItem[]>([]);
  readonly rejected = signal<string | null>(null);

  constructor() { inject(DestroyRef).onDestroy(() => this.items().forEach(p => this.release(p))); }
  ngOnInit() { this.items.set(((this.list().value as Photo[] | null) ?? []).map(p => this.item(p))); }
  private item(p: Photo): Item { return { ...p, id: ++this.seq, url: p.src instanceof File ? URL.createObjectURL(p.src) : p.src }; }
  private release(p: Item) { if (p.src instanceof File) URL.revokeObjectURL(p.url); }
  private push(next: Item[]) { this.items.set(next); this.list().setValue(next.map(({ src, alt }) => ({ src, alt }))); this.list().markAsDirty(); }

  async pick(added: UploadAdded[]) {
    const ids = new Set(added.map(a => a.id)); const kinds = await Promise.all(added.map(a => imageKind(a.file)));
    // Los que no pasan por tipo o peso siguen en la lista de carga, con su motivo.
    this.uploads.update(l => l.filter(x => !ids.has(x.id)));
    const fits = await Promise.all(added.map((a, i) => (kinds[i] ? fileFit(this.field().space, a.file) : {}))) as { problem?: string; note?: string }[];
    const good = added.map((a, i) => ({ file: a.file, note: fits[i].note, ok: kinds[i] && !fits[i].problem })).filter(x => x.ok); const room = this.max() - this.items().length; const start = this.items().length;
    this.rejected.set([
      kinds.some(k => !k) ? `No son imágenes válidas: ${added.filter((_, i) => !kinds[i]).map(a => a.file.name).join(', ')}.` : '',
      ...added.flatMap((a, i) => (fits[i].problem ? [`${a.file.name}: ${fits[i].problem}`] : [])),
      good.length > room ? `Se agregaron ${room}: el máximo es ${this.max()} fotos.` : '',
    ].filter(Boolean).join(' ') || null);
    if (!good.length) return;
    this.push([...this.items(), ...good.slice(0, room).map(a => ({ ...this.item({ src: a.file, alt: '' }), note: a.note }))]); this.focus(start);
  }
  describe(p: Item, alt: string) { this.push(this.items().map(x => (x.id === p.id ? { ...x, alt } : x))); }
  move(i: number, d: -1 | 1) { this.push(swap(this.items(), i, d)); void this.live.announce(`Ahora es la foto ${i + d + 1}`); setTimeout(() => focusMove(this.rows()[i + d], d)); }
  remove(i: number) {
    this.release(this.items()[i]); this.push(this.items().filter((_, n) => n !== i)); this.rejected.set(null);
    if (this.items().length) this.focus(Math.min(i, this.items().length - 1)); else setTimeout(() => document.getElementById(this.controlId())?.focus());
  }
  private rows() { return this.host.nativeElement.querySelectorAll<HTMLElement>('.photo'); }
  private focus(i: number) { setTimeout(() => this.rows()[i]?.querySelector('input')?.focus()); }
}
