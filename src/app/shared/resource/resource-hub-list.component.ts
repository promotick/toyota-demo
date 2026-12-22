import { ChangeDetectionStrategy, Component, computed, effect, inject, input, linkedSignal, resource, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ButtonDirective } from '@zonacards/ui/button';
import { WIDE_QUERY, injectMedia } from '@zonacards/ui/core';
import { IconComponent } from '@zonacards/ui/icon';
import { PaginationComponent } from '@zonacards/ui/pagination';
import { SelectComponent } from '@zonacards/ui/select';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import { CellDefDirective, DataTableComponent, ZcColumn } from '@zonacards/ui/table';
import { moduleById, routeOf } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { AppError } from '../../core/http/app-error';
import { ResourceApi } from './resource-api.service';
import { ColumnDef, HubTab, ListResponse, ResourceDef, ResourceQuery, Row } from './resource.model';
import { applyProgram, isEmpty, relatedFilters } from './resource.util';
import { RESOURCE_LOOKUP, SheetLinks } from './sheet-links';
import { StatusBadgeComponent } from './status-badge.component';
import { ValueComponent, textOf } from './value.component';

const SIZE = 10;
/** En la página de un registro, lo que otro módulo tiene de él: por páginas, con el paso a su listado completo y su alta. */
@Component({
  selector: 'app-hub-list',
  imports: [RouterLink, ButtonDirective, CellDefDirective, DataTableComponent, IconComponent, PaginationComponent, SelectComponent, SkeletonComponent, StateComponent, StatusBadgeComponent, ValueComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    @if (def(); as d) {
      <section class="grid grid-cols-[minmax(0,1fr)] gap-4" [attr.aria-label]="title()">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div class="min-w-0 flex-1 basis-48"><h2 class="text-title-sm font-semibold">{{ title() }}</h2><p class="min-h-5 text-body-sm text-muted num" aria-live="polite">{{ countText() }}</p></div>
          @if (filterDef(); as f) { @if (total() || status()) { <zc-select class="w-52 max-sm:order-last max-sm:w-full" [ariaLabel]="f.label" [options]="options()" [placeholder]="f.label" [value]="status()" (valueChange)="status.set($any($event) || null)" /> } }
          @if (total()) { <a zcButton variant="ghost" [routerLink]="home()" [queryParams]="allParams()" [attr.aria-label]="'Ver todo en ' + d.titulo">Ver todo</a> }
          @if (create(); as c) { <a zcButton variant="outline" [routerLink]="c.link" [queryParams]="c.query" [queryParamsHandling]="c.merge ? 'merge' : ''"><zc-icon name="s:add" [size]="16" />{{ d.nuevo }}</a> }
        </div>
        @if (error(); as e) {
          <zc-state kind="error" icon="s:danger-circle" [title]="'No se pudo cargar: ' + d.titulo" [text]="e.message" [reference]="e.reference"><button zcButton variant="outline" (click)="res.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button></zc-state>
        } @else if (!data()) { <zc-skeleton variant="block" class="h-64" aria-busy="true" />
        } @else if (!total() && status()) { <zc-state icon="s:magnifier" title="Sin resultados" text="No hay registros en esa situación."><button zcButton variant="outline" (click)="status.set(null)">Ver todos</button></zc-state>
        } @else if (!total()) { <zc-state [icon]="d.icon" [title]="'Aún no hay ' + d.plural" [text]="months() ? 'No hubo en los últimos ' + months() + ' meses.' : 'Lo que registres aparecerá aquí.'" />
        } @else if (wide()) {
          <zc-data-table [caption]="title()" [data]="data()!.data" [columns]="columns()" [rowId]="rowId" [toolbar]="false" [loading]="res.isLoading() && !data()!.data.length">
            @for (c of shown(); track c.id; let first = $first) {
              <ng-template [zcCell]="c.id" [zcCellOf]="data()!.data" let-r>
                <div class="min-w-0" [class.py-1]="below(c).length">
                  @if (first) { <a class="{{ nameClass }} max-w-[260px]" [href]="links.href({ module: d.module, id: r.id })" [title]="nameOf(c, r)" (click)="links.click($event, { module: d.module, id: r.id })">{{ nameOf(c, r) }}</a> }
                  @else { <app-value [column]="c" [value]="r[c.id]" [row]="r" [clamp]="true" />@for (j of joined(c); track j.id) { {{ c.cell?.separator ?? ' ' }}<app-value [column]="j" [value]="r[j.id]" /> } }
                  @for (b of below(c); track b.id) { @if (!isEmpty(r[b.id])) { <app-value class="block text-body-sm text-muted" [column]="b" [value]="r[b.id]" [clamp]="true" /> } }
                </div>
              </ng-template>
            }
            @if (d.toggle) { <ng-template zcCell="estado" [zcCellOf]="data()!.data" let-r><app-status [active]="!!r['estado']" [hidden]="isHidden(r)" /></ng-template> }
            @if (total() > 10) { <zc-pagination zcTableFooter [total]="total()" [page]="page()" [pageSize]="size()" (pageChange)="page.set($event)" (pageSizeChange)="size.set($event); page.set(1)" /> }
          </zc-data-table>
        } @else {
          <ul class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-3 p-0">
            @for (r of data()!.data; track r.id) {
              <li class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4">
                <div class="flex min-w-0 items-start justify-between gap-3">
                  <a class="{{ nameClass }}" [href]="links.href({ module: d.module, id: r.id })" (click)="links.click($event, { module: d.module, id: r.id })">{{ nameOf(shown()[0], r) }}</a>
                  @if (d.toggle) { <app-status class="shrink-0" [active]="!!r['estado']" [hidden]="isHidden(r)" /> }
                </div>
                <dl class="m-0 grid grid-cols-[minmax(0,1fr)] gap-2">
                  @for (c of shown().slice(1); track c.id) { @if (!isEmpty(r[c.id])) { <div class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 text-body-sm"><dt class="text-muted">{{ headerOf(c) }}</dt><dd class="m-0 min-w-0"><app-value [column]="c" [value]="r[c.id]" [row]="r" />@for (j of joined(c); track j.id) { {{ c.cell?.separator ?? ' ' }}<app-value [column]="j" [value]="r[j.id]" /> }</dd></div> } }
                </dl>
              </li>
            }
          </ul>
          @if (total() > 10) { <zc-pagination [total]="total()" [page]="page()" [pageSize]="size()" (pageChange)="page.set($event)" (pageSizeChange)="size.set($event); page.set(1)" /> }
        }
      </section>
    } @else { <zc-skeleton variant="block" class="h-64" aria-busy="true" /> }`,
})
export class ResourceHubListComponent {
  private readonly api = inject(ResourceApi);
  private readonly fmt = inject(FormatService);
  private readonly program = inject(PROGRAM);
  private readonly session = inject(SessionService);
  private readonly lookup = inject(RESOURCE_LOOKUP);
  private readonly router = inject(Router);
  readonly links = inject(SheetLinks);
  readonly wide = injectMedia(WIDE_QUERY);
  readonly size = signal(SIZE);
  readonly isEmpty = isEmpty;
  readonly nameClass = 'inline-block min-h-6 max-w-full truncate align-bottom font-medium leading-6 text-fg no-underline hover:underline';
  /** El módulo y el registro dueños de la página. */
  readonly owner = input.required<ResourceDef>();
  readonly row = input.required<Row>();
  readonly list = input.required<NonNullable<HubTab['list']>>();
  /** Cambia cuando se guardó algo: se vuelve a pedir la lista. */
  readonly version = input(0);

  private readonly loaded = resource({ params: () => this.list().module, loader: async ({ params }) => { const raw = await this.lookup(params); return raw && applyProgram(raw, this.program); } });
  readonly def = computed(() => (this.loaded.hasValue() ? this.loaded.value() ?? null : null));
  private readonly rel = computed(() => this.owner().related?.find(r => r.module === this.list().module));
  readonly months = computed(() => this.rel()?.months ?? 0);
  readonly filterDef = computed(() => this.def()?.filters?.find(f => f.id === this.list().filter && f.options) ?? null);
  readonly options = computed(() => [...(this.filterDef()?.options ?? [])]);
  /** Al guardar llega otra copia del mismo registro: el filtro y la página solo vuelven al inicio si cambia el listado. */
  private readonly key = computed(() => [this.list().module, this.row().id].join());
  readonly status = linkedSignal<string, string | null>({ source: this.key, computation: () => null });
  private readonly pageKey = computed(() => [this.key(), this.status()].join());
  private readonly filters = computed(() => { const rel = this.rel(); const s = this.status(); const f = this.filterDef(); return rel ? { ...relatedFilters(rel, this.row(), this.fmt.today()), ...(s && f ? { [f.id]: s } : {}) } : {}; }, { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
  readonly page = linkedSignal({ source: this.pageKey, computation: () => 1 });
  private readonly query = computed<ResourceQuery | undefined>(() => { const d = this.def(); return d && this.rel() ? { q: '', filters: this.filters(), sort: d.sort.id, desc: d.sort.desc, page: this.page(), size: this.size() } : undefined; });
  readonly res = this.api.list(() => this.def()!, this.query);
  /** Al pasar de página se sigue viendo la anterior. */
  readonly data = linkedSignal<ListResponse | undefined, ListResponse | undefined>({ source: () => (this.res.hasValue() ? this.res.value() : undefined), computation: (v, prev) => v ?? prev?.value });
  readonly error = computed(() => (this.res.error() as AppError | undefined) ?? null);
  readonly total = computed(() => this.data()?.recordsFiltered ?? 0);
  readonly countText = computed(() => { const d = this.def(); const n = this.total(); return d && this.data() ? `${this.fmt.number(n)} ${n === 1 ? d.singular : d.plural}${this.months() ? ` en los últimos ${this.months()} meses` : ''}` : ''; });
  readonly home = computed(() => routeOf(moduleById(this.list().module)));
  readonly allParams = computed(() => Object.fromEntries(Object.entries(this.filters()).map(([k, v]) => ['f.' + k, v])));
  /** Las columnas que solo repetirían el registro de la página no van. */
  readonly shown = computed(() => this.list().columns.flatMap(id => this.def()?.columns.find(c => c.id === id) ?? []));
  readonly title = computed(() => this.list().title ?? this.def()?.titulo ?? '');
  /** Datos que se leen junto a este, como el mes y el año, salvo que ya tengan su columna. */
  joined(c: ColumnDef) { return (c.cell?.join ?? []).flatMap(id => this.def()!.columns.find(x => x.id === id && !this.shown().includes(x)) ?? []); }
  headerOf(c: ColumnDef) { return (this.joined(c).length && c.cell?.header) || c.header; }
  below(c: ColumnDef) { return (c.cell?.below ?? []).flatMap(id => this.def()!.columns.find(x => x.id === id && x.ref?.module !== this.owner().module && !this.shown().includes(x)) ?? []); }
  readonly columns = computed<ZcColumn<Row>[]>(() => {
    const cols = this.shown().map((c, i): ZcColumn<Row> => ({ id: c.id, header: i ? this.headerOf(c) : c.header, value: r => textOf(c, r[c.id], this.fmt), sortable: false, hideable: false, grow: !i, align: c.type === 'number' || c.type === 'money' ? 'end' : 'start' }));
    return this.def()?.toggle ? [cols[0], { id: 'estado', header: 'Estado', sortable: false, hideable: false, value: r => (r['estado'] ? 'Activo' : 'Inactivo') }, ...cols.slice(1)] : cols;
  });
  readonly rowId = (r: Row) => String(r.id);
  nameOf(c: ColumnDef, r: Row) { return textOf(c, r[c.id], this.fmt); }
  isHidden(r: Row) { const k = this.def()?.hiddenBy; return !!k && !!r[k]; }
  /** En el panel, sobre esta página; o en la página del otro módulo, que vuelve aquí al terminar. */
  readonly create = computed(() => {
    const { module, create } = this.list(); if (!create || !this.def()?.form || !this.session.can(module, 'crear')) return null;
    const preset = { ['p.' + create.field]: this.row().id };
    return create.form ? { link: [routeOf(moduleById(this.owner().module)), this.row().id, 'detalle', module, 'registrar'], query: preset, merge: true } : { link: [this.home(), 'registrar'], query: { ...preset, volver: this.router.url }, merge: false };
  });

  constructor() { let first = true; effect(() => { this.version(); if (!first) untracked(() => this.res.reload()); first = false; }); }
}
