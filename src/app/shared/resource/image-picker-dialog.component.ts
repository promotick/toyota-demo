import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ButtonDirective } from '@zonacards/ui/button';
import { FieldComponent, InputDirective } from '@zonacards/ui/field';
import { OverlayComponent } from '@zonacards/ui/overlay';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { errorMessage } from '../../core/http/app-error';
import { RemoteImageComponent } from '../ui/remote-image.component';
import { ResourceApi } from './resource-api.service';
import { FieldDef, ResourceDef, ResourceQuery, Row } from './resource.model';
import { formFields } from './resource.util';

export interface ImageTarget { id: number; campo: string; registro: string; reemplaza: boolean; variante?: string }
/** El dato del registro del que depende la medida de esa imagen. */
export const variantOf = (f: FieldDef, r: Row) => (f.spaces ? String(r[f.spaces.field]) : undefined);
interface Request { nombre: string; url: string | null; answer: (t: ImageTarget | null) => void }

/** Elige a mano a qué registro, y a cuál de sus imágenes, va un archivo. */
@Component({
  selector: 'app-image-picker-dialog',
  imports: [ButtonDirective, FieldComponent, InputDirective, OverlayComponent, RemoteImageComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <zc-modal [title]="'Asignar a ' + article()" [open]="open()" (openChange)="$event ? null : close(null)">
      <div class="grid grid-cols-[minmax(0,1fr)] gap-4">
        <div class="flex min-w-0 items-center gap-3">
          <app-image class="size-16 shrink-0 rounded-md" [src]="request()?.url ?? null" />
          <p class="min-w-0 text-body-sm font-medium [overflow-wrap:anywhere]">{{ request()?.nombre }}</p>
        </div>
        @if (fields().length > 1) {
          <div class="grid gap-2" role="group" aria-label="Qué imagen es">
            <span class="text-body-sm font-medium" aria-hidden="true">Qué imagen es</span>
            <div class="flex flex-wrap gap-2">@for (f of fields(); track f.id) { <button type="button" zcButton size="sm" [variant]="campo() === f.id ? 'primary' : 'outline'" [attr.aria-pressed]="campo() === f.id" (click)="pick(f.id)">{{ f.label }}</button> }</div>
          </div>
        }
        <zc-field [label]="'Buscar ' + def().singular" [reserve]="false"><input zcInput type="search" autocomplete="off" [placeholder]="def().search.placeholder" [value]="text()" (input)="search($any($event.target).value)" /></zc-field>
        @if (main()) {<div class="flex flex-wrap gap-2" role="group" aria-label="Qué registros ver">
          <button type="button" zcButton size="sm" [variant]="missing() ? 'primary' : 'outline'" [attr.aria-pressed]="missing()" (click)="only(true)">Sin imagen</button>
          <button type="button" zcButton size="sm" [variant]="missing() ? 'outline' : 'primary'" [attr.aria-pressed]="!missing()" (click)="only(false)">Todos</button>
        </div>}
        <div aria-live="polite" class="grid grid-cols-[minmax(0,1fr)] gap-2">
          @if (error()) { <p class="text-body-sm text-danger">{{ error() }}</p>
          } @else if (!rows()) { <zc-skeleton variant="block" class="h-40" aria-busy="true" />
          } @else {
            <ul class="m-0 grid max-h-72 list-none grid-cols-[minmax(0,1fr)] gap-1 overflow-y-auto p-0.5">
              @for (r of rows(); track r.id) {
                <li><button type="button" class="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md border border-border bg-surface p-2 text-left text-body-sm hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-focus" (click)="choose(r)">
                  <app-image class="size-10 shrink-0 rounded-sm" [src]="picture(r)" />
                  <span class="min-w-0 flex-1"><span class="block truncate font-medium">{{ name(r) }}</span><span class="num block truncate text-caption text-muted">ID {{ r.id }}{{ taken().has(r.id + '/' + campo()) ? ' · Ya tiene una en esta carga' : r[campo()] ? ' · Se reemplazará su imagen' : '' }}</span></span>
                </button></li>
              }
            </ul>
            @if (!rows()!.length) { <p class="text-body-sm text-muted">{{ missing() ? 'Ninguno sin imagen coincide. Mira en «Todos».' : 'Nada coincide con la búsqueda.' }}</p> }
            @if (total() > rows()!.length) { <p class="num text-caption text-muted">Se muestran {{ rows()!.length }} de {{ total() }}. Busca para encontrar los demás.</p> }
          }
        </div>
      </div>
    </zc-modal>`,
})
export class ImagePickerDialogComponent {
  private readonly api = inject(ResourceApi);
  readonly def = input.required<ResourceDef>();
  /** Destinos («id/campo») que ya usa otra imagen de esta carga. */
  readonly taken = input<ReadonlySet<string>>(new Set());
  readonly fields = computed(() => formFields(this.def()).filter(f => f.type === 'image'));
  readonly article = computed(() => `${/(a|ón)$/.test(this.def().singular) ? 'una' : 'un'} ${this.def().singular}`);
  readonly request = signal<Request | null>(null);
  readonly open = signal(false);
  readonly campo = signal('');
  /** El filtro «Sin imagen» del listado habla solo de la principal. */
  readonly main = computed(() => this.campo() === this.fields()[0].id);
  readonly text = signal('');
  readonly missing = signal(true);
  readonly rows = signal<Row[] | null>(null);
  readonly total = signal(0);
  readonly error = signal('');
  private turn = 0; private timer: ReturnType<typeof setTimeout> | undefined;

  readonly name = (r: Row) => { const c = this.def().card; return [r[c.title], c.titleExtra ? r[c.titleExtra] : ''].filter(Boolean).join(' '); };
  readonly picture = (r: Row) => (typeof r[this.campo()] === 'string' ? (r[this.campo()] as string) : null);

  /** El destino elegido, o `null` si se cierra sin elegir. */
  ask(nombre: string, url: string | null, campo?: string | null): Promise<ImageTarget | null> {
    this.request()?.answer(null); this.campo.set(campo || this.fields()[0].id); this.text.set(''); this.missing.set(this.main());
    void this.load();
    return new Promise(answer => { this.request.set({ nombre, url, answer }); this.open.set(true); });
  }
  pick(campo: string) { this.campo.set(campo); this.missing.set(false); void this.load(); }
  search(v: string) { this.text.set(v); clearTimeout(this.timer); this.timer = setTimeout(() => void this.load(), 250); }
  only(missing: boolean) { this.missing.set(missing); void this.load(); }
  choose(r: Row) { this.close({ id: r.id, campo: this.campo(), registro: this.name(r), reemplaza: !!r[this.campo()], variante: variantOf(this.fields().find(f => f.id === this.campo())!, r) }); }
  close(t: ImageTarget | null) { if (!this.open()) return; clearTimeout(this.timer); this.open.set(false); this.request()?.answer(t); }
  /** Solo cuenta la última búsqueda. */
  private async load() {
    const turn = ++this.turn; const d = this.def(); const m = d.images!.missing; this.error.set(''); this.rows.set(null);
    const q: ResourceQuery = { q: this.text().trim(), filters: this.missing() ? { [m.id]: m.value } : {}, sort: d.sort.id, desc: d.sort.desc, page: 1, size: 20 };
    try { const r = await this.api.listOnce(d, q); if (turn !== this.turn) return; if (!r.recordsFiltered && this.missing() && !q.q) { this.only(false); } else { this.rows.set(r.data); this.total.set(r.recordsFiltered); } } catch (e) { if (turn === this.turn) this.error.set(errorMessage(e)); }
  }
}
