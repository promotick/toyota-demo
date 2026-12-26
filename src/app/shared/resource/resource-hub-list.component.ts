import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, linkedSignal, output, resource, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ButtonDirective } from '@zonacards/ui/button';
import { CheckboxComponent } from '@zonacards/ui/checkbox';
import { DateRangeValue, WIDE_QUERY, injectMedia } from '@zonacards/ui/core';
import { DateRangeComponent } from '@zonacards/ui/date-range';
import { FieldComponent } from '@zonacards/ui/field';
import { IconComponent } from '@zonacards/ui/icon';
import { ZcOption } from '@zonacards/ui/listbox';
import { MenuComponent, ZcMenuItem } from '@zonacards/ui/menu';
import { PaginationComponent } from '@zonacards/ui/pagination';
import { SelectComponent } from '@zonacards/ui/select';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import { BulkActionsDirective, CardsViewDirective, CellDefDirective, DataTableComponent, DataViewComponent, FilterBarComponent, FilterMainDirective, FilterMoreDirective, RowActionsDirective, ZcColumn, ZcFilterChip, ZcSort } from '@zonacards/ui/table';
import { ToastService } from '@zonacards/ui/toast';
import { TooltipDirective } from '@zonacards/ui/tooltip';
import { moduleById, routeOf } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { AppError, errorMessage } from '../../core/http/app-error';
import { CancelDialogComponent } from './cancel-dialog.component';
import { ResourceApi } from './resource-api.service';
import { ColumnDef, FilterDef, HubTab, ListResponse, LookupName, LookupOption, ResourceDef, ResourceQuery, Row } from './resource.model';
import { activeLook, applyProgram, isEmpty, isManaged, parseRange, rangeText, relatedFilters, sortChoices } from './resource.util';
import { RESOURCE_LOOKUP, SheetLinks } from './sheet-links';
import { StateChange } from './state-change.service';
import { StateDialogComponent } from './state-dialog.component';
import { StatusBadgeComponent } from './status-badge.component';
import { ValueComponent, textOf } from './value.component';

const SIZE = 10;
/** Con pocos registros, buscar y filtrar estorban. */
const FEW = 5;
/** En la página de un registro, lo que otro módulo tiene de él, con todo lo del listado: buscar, filtrar, ordenar, descargar y actuar, sin salir. */
@Component({
  selector: 'app-hub-list',
  imports: [
    NgTemplateOutlet, RouterLink, BulkActionsDirective, ButtonDirective, CancelDialogComponent, CardsViewDirective, CellDefDirective, CheckboxComponent, DataTableComponent, DataViewComponent, DateRangeComponent, FieldComponent, FilterBarComponent, FilterMainDirective, FilterMoreDirective,
    IconComponent, MenuComponent, PaginationComponent, RowActionsDirective, SelectComponent, SkeletonComponent, StateComponent, StateDialogComponent, StatusBadgeComponent, TooltipDirective, ValueComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    @if (def(); as d) {
      <section class="grid grid-cols-[minmax(0,1fr)] gap-4" [attr.aria-label]="title()">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div class="min-w-0 flex-1 basis-48"><h2 class="text-title-sm font-semibold">{{ title() }}</h2><p class="min-h-5 text-body-sm text-muted num" aria-live="polite">{{ countText() }}</p></div>
          @if (total() && selectable() && !wide()) { <button type="button" zcButton [variant]="picking() ? 'primary' : 'outline'" size="icon" [attr.aria-label]="'Seleccionar ' + d.plural" [attr.aria-pressed]="picking()" (click)="togglePicking()"><zc-icon name="s:checklist-minimalistic" /></button> }
          @if (total() && canExport()) { <button type="button" zcButton variant="outline" size="icon" [attr.aria-label]="'Descargar Excel de ' + title()" zcTooltip="Descargar Excel" [disabled]="busy()" (click)="download()"><zc-icon name="s:download-minimalistic" /></button> }
          @if (create(); as c) { <a zcButton variant="outline" [routerLink]="c.link" [queryParams]="c.query" [queryParamsHandling]="c.merge ? 'merge' : ''"><zc-icon name="s:add" [size]="16" />{{ d.nuevo }}</a> }
        </div>
        @if (tools()) {
          <zc-filter-bar [searchLabel]="'Buscar ' + d.plural" [searchPlaceholder]="'Buscar ' + d.plural" [query]="search()" (queryChange)="onSearch($event)" [chips]="chips()" [moreCount]="moreActive()" [resultText]="countText()" (removeChip)="setFilter($event.id, null)" (clearAll)="clear()">
            @if (controls().length) { <ng-template zcFilterMain>@for (f of controls().slice(0, 2); track f.id) { <ng-container [ngTemplateOutlet]="filter" [ngTemplateOutletContext]="{ $implicit: f }" ngTemplateOutletInjector="outlet" /> }</ng-template> }
            @if (controls().length > 2) { <ng-template zcFilterMore>@for (f of controls().slice(2); track f.id) { <ng-container [ngTemplateOutlet]="filter" [ngTemplateOutletContext]="{ $implicit: f }" ngTemplateOutletInjector="outlet" /> }</ng-template> }
            <ng-template #filter let-f>
              <zc-field [label]="f.label">
                @if (f.type === 'daterange') { <zc-date-range [timeZone]="timeZone" [value]="rangeOf(f)" (valueChange)="setRange(f, $event)" /> }
                @else { <zc-select [options]="optionsOf(f)" [placeholder]="f.label" [value]="picked()[f.id] ?? null" (valueChange)="setFilter(f.id, $any($event))" /> }
              </zc-field>
            </ng-template>
          </zc-filter-bar>
        }
        @if (error(); as e) {
          <zc-state kind="error" icon="s:danger-circle" [title]="'No se pudo cargar: ' + d.titulo" [text]="e.message" [reference]="e.reference"><button zcButton variant="outline" (click)="res.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button></zc-state>
        } @else if (!data()) { <zc-skeleton variant="block" class="h-64" aria-busy="true" />
        } @else if (!total() && filtering()) { <zc-state icon="s:magnifier" title="Sin resultados" text="Nada coincide con la búsqueda o los filtros. Prueba quitar alguno."><button zcButton variant="outline" (click)="clear()">Limpiar filtros</button></zc-state>
        } @else if (!total()) { <zc-state [icon]="d.icon" [title]="'Aún no hay ' + d.plural" [text]="months() ? 'No hubo en los últimos ' + months() + ' meses.' : 'Lo que registres aparecerá aquí.'" />
        } @else if (wide()) {
          <zc-data-table [showDensity]="false" [caption]="title()" [data]="data()!.data" [columns]="columns()" [rowId]="rowId" [rowLabel]="rowLabel" [toolbar]="false" [manualSort]="true" [sort]="sort()" (sortChange)="onSort($event)" [selectable]="selectable()" [selection]="selection()" (selectionChange)="selection.set($event)" [loading]="res.isLoading() && !data()!.data.length">
            @for (c of shown(); track c.id; let first = $first) {
              <ng-template [zcCell]="c.id" [zcCellOf]="data()!.data" let-r>
                <div class="min-w-0" [class.py-1]="below(c).length">
                  @if (first) { <a class="{{ nameClass }} max-w-[260px]" [href]="links.href({ module: d.module, id: r.id })" [title]="nameOf(c, r)" (click)="links.click($event, { module: d.module, id: r.id })">{{ nameOf(c, r) }}</a> }
                  @else { <app-value [column]="c" [value]="r[c.id]" [row]="r" [clamp]="true" />@for (j of joined(c); track j.id) { {{ c.cell?.separator ?? ' ' }}<app-value [column]="j" [value]="r[j.id]" /> } }
                  @for (b of below(c); track b.id) { @if (!isEmpty(r[b.id])) { <app-value class="block text-body-sm text-muted" [column]="b" [value]="r[b.id]" [clamp]="true" /> } }
                </div>
              </ng-template>
            }
            @if (d.toggle) { <ng-template zcCell="estado" [zcCellOf]="data()!.data" let-r><app-status [active]="!!r['estado']" [as]="lookOf(r)" /></ng-template> }
            <ng-template zcBulkActions><ng-container [ngTemplateOutlet]="bulk" /></ng-template>
            @if (managed()) { <ng-template zcRowActions let-r><zc-menu [label]="'Acciones de ' + rowLabel(r)" [items]="menuFor(r)" [dense]="true" (select)="onMenu($event, r)" /></ng-template> }
            @if (total() > 10) { <zc-pagination zcTableFooter [total]="total()" [page]="page()" [pageSize]="size()" (pageChange)="page.set($event)" (pageSizeChange)="size.set($event); page.set(1)" /> }
          </zc-data-table>
        } @else {
          <zc-data-view view="cards" [selectable]="picking()" [selection]="selection()" (selectionChange)="selection.set($event)" [ids]="ids()">
          <ng-container zcDataViewBar>
            <span class="inline-flex min-w-0 items-center gap-2 text-body-sm text-muted">Ordenar:<zc-menu class="[&_button]:border-border" [label]="'Ordenar por: ' + sortLabel()" [triggerText]="sortLabel()" triggerVariant="outline" [items]="sortItems()" (select)="onSort({ id: $event.id.replace('-', ''), desc: $event.id.startsWith('-') })" /></span>
          </ng-container>
          <ng-template zcBulkActions><ng-container [ngTemplateOutlet]="bulk" /></ng-template>
          <ng-template zcCardsView>
          @if (compact(); as state) {
            <!-- Un nombre y su situación caben en una fila: una tarjeta por cada uno solo alarga la página. -->
            <ul class="m-0 list-none divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface p-0">
              @for (r of data()!.data; track r.id) {
                <li class="flex min-h-14 min-w-0 items-center gap-3 py-2 pr-2 pl-4" [class.bg-surface-2]="picking() && selection().includes(rowId(r))">
                  <div class="grid min-w-0 flex-1">
                    <a class="{{ nameClass }}" [href]="links.href({ module: d.module, id: r.id })" (click)="links.click($event, { module: d.module, id: r.id })">{{ nameOf(shown()[0], r) }}</a>
                    @for (b of below(state); track b.id) { @if (!isEmpty(r[b.id])) { <app-value class="min-w-0 text-body-sm text-muted" [column]="b" [value]="r[b.id]" [clamp]="true" /> } }
                  </div>
                  <app-value class="shrink-0" [column]="state" [value]="r[state.id]" [row]="r" />
                  @if (picking()) { <span class="grid size-10 shrink-0 place-items-center"><zc-checkbox [ariaLabel]="'Seleccionar ' + rowLabel(r)" [checked]="selection().includes(rowId(r))" (checkedChange)="pick(r, $event)" /></span> }
                  @else if (managed()) { <zc-menu class="shrink-0" [label]="'Acciones de ' + rowLabel(r)" [items]="menuFor(r)" [dense]="true" (select)="onMenu($event, r)" /> }
                </li>
              }
            </ul>
          } @else {
          <ul class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-3 p-0">
            @for (r of data()!.data; track r.id) {
              <li class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-border bg-surface p-4">
                <div class="flex min-w-0 items-start justify-between gap-3">
                  <a class="{{ nameClass }}" [href]="links.href({ module: d.module, id: r.id })" (click)="links.click($event, { module: d.module, id: r.id })">{{ nameOf(shown()[0], r) }}</a>
                  <div class="flex shrink-0 items-center gap-1">
                    @if (d.toggle) { <app-status [active]="!!r['estado']" [as]="lookOf(r)" /> }
                    @if (picking()) { <zc-checkbox [ariaLabel]="'Seleccionar ' + rowLabel(r)" [checked]="selection().includes(rowId(r))" (checkedChange)="pick(r, $event)" /> }
                    @else if (managed()) { <zc-menu class="-my-2 -mr-2" [label]="'Acciones de ' + rowLabel(r)" [items]="menuFor(r)" [dense]="true" (select)="onMenu($event, r)" /> }
                  </div>
                </div>
                <dl class="m-0 grid grid-cols-[minmax(0,1fr)] gap-2">
                  @for (c of shown().slice(1); track c.id) { @if (!isEmpty(r[c.id])) { <div class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 text-body-sm"><dt class="text-muted">{{ headerOf(c) }}</dt><dd class="m-0 min-w-0"><app-value [column]="c" [value]="r[c.id]" [row]="r" />@for (j of joined(c); track j.id) { {{ c.cell?.separator ?? ' ' }}<app-value [column]="j" [value]="r[j.id]" /> }</dd></div> } }
                </dl>
              </li>
            }
          </ul>
          }
          @if (total() > 10) { <zc-pagination [total]="total()" [page]="page()" [pageSize]="size()" (pageChange)="page.set($event)" (pageSizeChange)="size.set($event); page.set(1)" /> }
          </ng-template>
          </zc-data-view>
        }
      </section>
      <ng-template #bulk>
        <span class="flex max-md:[&>button]:w-10 max-md:[&>button]:px-0 md:gap-2">
          @if (canToggle()) {
            <button type="button" zcButton variant="ghost" size="sm" [disabled]="busy()" (click)="toggle(chosen(), true)"><zc-icon name="s:check-circle" [size]="16" /><span class="max-md:sr-only">Activar</span></button>
            <button type="button" zcButton variant="ghost" size="sm" [disabled]="busy()" (click)="toggle(chosen(), false)"><zc-icon name="s:close-circle" [size]="16" /><span class="max-md:sr-only">Desactivar</span></button>
          }
          @if (canCancel()) { <button type="button" zcButton variant="ghost" size="sm" [disabled]="busy()" (click)="cancel(chosen())"><zc-icon name="s:trash-bin-trash" [size]="16" /><span class="max-md:sr-only">Anular</span></button> }
          @if (canExport()) { <button type="button" zcButton variant="ghost" size="sm" [disabled]="busy()" (click)="download(chosen())"><zc-icon name="s:download-minimalistic" [size]="16" /><span class="max-md:sr-only">Descargar</span></button> }
        </span>
      </ng-template>
      <app-cancel-dialog />
      <app-state-dialog />
    } @else { <zc-skeleton variant="block" class="h-64" aria-busy="true" /> }`,
})
export class ResourceHubListComponent {
  private readonly api = inject(ResourceApi);
  private readonly fmt = inject(FormatService);
  private readonly program = inject(PROGRAM);
  private readonly session = inject(SessionService);
  private readonly lookup = inject(RESOURCE_LOOKUP);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly change = inject(StateChange);
  readonly timeZone = this.program.region.zonaHoraria;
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
  /** Algo cambió desde aquí: los datos de la página se vuelven a pedir. */
  readonly changed = output<void>();

  private readonly loaded = resource({ params: () => this.list().module, loader: async ({ params }) => { const raw = await this.lookup(params); return raw && applyProgram(raw, this.program); } });
  readonly def = computed(() => (this.loaded.hasValue() ? this.loaded.value() ?? null : null));
  private readonly rel = computed(() => this.owner().related?.find(r => r.module === this.list().module));
  readonly months = computed(() => this.rel()?.months ?? 0);
  private readonly fixed = computed(() => { const rel = this.rel(); return rel ? relatedFilters(rel, this.row(), this.fmt.today()) : {}; });
  /** Los del módulo, menos los que ya fija esta página. Primero, el que más sirve aquí. */
  readonly controls = computed(() => { const first = this.list().filter; return (this.def()?.filters ?? []).filter(f => f.type !== 'record' && !(f.id in this.fixed())).sort((a, b) => Number(b.id === first) - Number(a.id === first)); });
  /** Al guardar llega otra copia del mismo registro: lo elegido solo vuelve al inicio si cambia el listado. */
  private readonly key = computed(() => [this.list().module, this.row().id].join());
  readonly picked = linkedSignal<string, Record<string, string>>({ source: this.key, computation: () => ({}) });
  readonly search = linkedSignal({ source: this.key, computation: () => '' });
  private readonly q = linkedSignal({ source: this.key, computation: () => '' });
  private readonly order = linkedSignal<string, { id: string; desc: boolean } | null>({ source: this.key, computation: () => null });
  readonly sort = computed<ZcSort>(() => this.order() ?? this.def()?.sort ?? null);
  readonly filtering = computed(() => !!this.q() || Object.keys(this.picked()).length > 0);
  private readonly pageKey = computed(() => JSON.stringify([this.key(), this.q(), this.picked(), this.order()]));
  private readonly filters = computed(() => ({ ...this.picked(), ...this.fixed() }), { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
  readonly page = linkedSignal({ source: this.pageKey, computation: () => 1 });
  private readonly query = computed<ResourceQuery | undefined>(() => { const d = this.def(); return d && this.rel() ? { q: this.q(), filters: this.filters(), sort: this.order()?.id ?? d.sort.id, desc: this.order()?.desc ?? d.sort.desc, page: this.page(), size: this.size() } : undefined; });
  readonly res = this.api.list(() => this.def()!, this.query);
  /** Al pasar de página se sigue viendo la anterior. */
  readonly data = linkedSignal<ListResponse | undefined, ListResponse | undefined>({ source: () => (this.res.hasValue() ? this.res.value() : undefined), computation: (v, prev) => v ?? prev?.value });
  readonly error = computed(() => (this.res.error() as AppError | undefined) ?? null);
  readonly total = computed(() => this.data()?.recordsFiltered ?? 0);
  readonly countText = computed(() => { const d = this.def(); const n = this.total(); return d && this.data() ? `${this.fmt.number(n)} ${n === 1 ? d.singular : d.plural}${this.months() ? ` en los últimos ${this.months()} meses` : ''}` : ''; });
  readonly home = computed(() => routeOf(moduleById(this.list().module)));

  // ---- Buscar, filtrar y ordenar ----
  /** Una vez que hicieron falta, se quedan: filtrar hasta dejar tres no las esconde. */
  readonly tools = linkedSignal<{ key: string; on: boolean }, boolean>({ source: () => ({ key: this.key(), on: this.filtering() || this.total() > FEW }), computation: (s, prev) => s.on || (prev?.source.key === s.key && prev.value) });
  private timer: ReturnType<typeof setTimeout> | undefined;
  onSearch(v: string) { this.search.set(v); clearTimeout(this.timer); this.timer = setTimeout(() => this.q.set(v.trim()), 300); }
  setFilter(id: string, v: string | null) { this.picked.update(({ [id]: _, ...rest }) => (v ? { ...rest, [id]: String(v) } : rest)); }
  setRange(f: FilterDef, v: DateRangeValue | null) { this.setFilter(f.id, v ? rangeText(v.from, v.to) : null); }
  rangeOf(f: FilterDef): DateRangeValue | null { return parseRange(this.picked()[f.id]); }
  clear() { clearTimeout(this.timer); this.search.set(''); this.q.set(''); this.picked.set({}); }
  private readonly lookupNames = computed(() => [...new Set(this.controls().flatMap(f => (f.lookup ? [f.lookup] : [])))], { equal: (a, b) => a.join() === b.join() });
  private readonly lookups = resource({
    params: () => (this.tools() ? this.lookupNames() : undefined),
    loader: async ({ params }) => Object.fromEntries(await Promise.all(params.map(async n => [n, await this.api.lookupOnce(n)] as const))) as Partial<Record<LookupName, LookupOption[]>>,
  });
  optionsOf(f: FilterDef): ZcOption<string>[] { return f.lookup ? ((this.lookups.hasValue() && this.lookups.value()[f.lookup]) || []).map(o => ({ value: String(o.value), label: o.label })) : (f.options ?? []).map(o => ({ value: o.value, label: o.label })); }
  readonly chips = computed<ZcFilterChip[]>(() => this.controls().filter(f => this.picked()[f.id]).map(f => { const v = this.picked()[f.id]; const r = this.rangeOf(f); return { id: f.id, label: `${f.label}: ${f.type === 'daterange' && r ? `${this.fmt.date(r.from)} – ${this.fmt.date(r.to)}` : this.optionsOf(f).find(o => o.value === v)?.label ?? v}` }; }));
  readonly moreActive = computed(() => this.controls().slice(2).filter(f => this.picked()[f.id]).length);
  onSort(s: ZcSort) { if (s) this.order.set(s); }
  readonly sortItems = computed<ZcMenuItem[]>(() => { const d = this.def(); const s = this.sort(); return d ? sortChoices(d).map(o => ({ ...o, checked: !!s && o.id === (s.desc ? '-' : '') + s.id })) : []; });
  readonly sortLabel = computed(() => this.sortItems().find(i => i.checked)?.label ?? '');

  // ---- Actuar sobre uno o varios ----
  private can(what: 'editar' | 'anular' | 'exportar') { return this.session.can(this.list().module, what); }
  readonly canExport = computed(() => this.can('exportar'));
  readonly canToggle = computed(() => !!this.def()?.toggle && this.can('editar'));
  readonly canCancel = computed(() => !!this.def()?.cancel && this.can('anular'));
  readonly managed = computed(() => { const d = this.def(); return !!d && isManaged(d); });
  readonly selectable = computed(() => this.managed() && (this.canToggle() || this.canExport() || this.canCancel()));
  readonly selection = linkedSignal<string, string[]>({ source: computed(() => JSON.stringify([this.key(), this.q(), this.picked()])), computation: () => [] });
  /** En tarjetas, las casillas aparecen al pulsar «Seleccionar». */
  private readonly pickMode = linkedSignal({ source: this.key, computation: () => false });
  readonly picking = computed(() => this.selectable() && (this.pickMode() || this.selection().length > 0));
  readonly ids = computed(() => (this.data()?.data ?? []).map(this.rowId));
  readonly chosen = computed(() => this.selection().map(Number));
  togglePicking() { const on = !this.picking(); this.pickMode.set(on); if (!on) this.selection.set([]); }
  pick(r: Row, on: boolean) { const id = this.rowId(r); this.selection.update(s => (on ? [...s, id] : s.filter(x => x !== id))); }
  menuFor(r: Row): ZcMenuItem[] {
    const d = this.def()!; const edit = !!d.form?.page && this.can('editar') && (d.form.when?.(r) ?? true);
    return [
      { id: 'ver', label: 'Ver detalle', icon: 's:eye' },
      ...(edit ? [{ id: 'editar', label: 'Editar ' + d.singular, icon: 's:pen' as const }] : []),
      ...(this.canToggle() ? [{ id: 'estado', label: r['estado'] ? 'Desactivar' : 'Activar', icon: r['estado'] ? ('s:close-circle' as const) : ('s:check-circle' as const), separatorBefore: true }] : []),
      ...(this.canCancel() && d.cancel!.when(r) ? [{ id: 'anular', label: 'Anular ' + d.singular, icon: 's:trash-bin-trash' as const, danger: true, separatorBefore: true }] : []),
      ...(this.canCancel() && d.cancel!.batch && r[d.cancel!.batch.field] ? [{ id: 'anular-lote', label: 'Anular todo el lote', icon: 's:box' as const, danger: true, separatorBefore: !d.cancel!.when(r) }] : []),
    ];
  }
  onMenu(i: ZcMenuItem, r: Row) {
    const d = this.def()!;
    if (i.id === 'ver') this.links.open?.({ module: d.module, id: r.id }); else if (i.id === 'editar') void this.router.navigate([this.home(), r.id], { queryParams: { volver: this.router.url } });
    else if (i.id === 'estado') void this.toggle([r.id], !r['estado'], r); else if (i.id === 'anular') void this.cancel([r.id], r); else if (i.id === 'anular-lote') void this.cancelBatch(r);
  }
  readonly busy = signal(false);
  private readonly stateDialog = viewChild(StateDialogComponent); private readonly cancelDialog = viewChild(CancelDialogComponent);
  private countOf(n: number) { const d = this.def()!; return `${this.fmt.number(n)} ${n === 1 ? d.singular : d.plural}`; }
  async toggle(ids: readonly number[], on: boolean, row?: Row) {
    const d = this.def()!; const what = row ? `«${this.nameOf(this.shown()[0], row)}»` : this.countOf(ids.length); const verb = on ? 'Activar' : 'Desactivar';
    const also = await this.change.ask(this.stateDialog()!, d, `¿${verb} ${what}?`, verb, ids, on); if (!also) return;
    await this.apply(ids, what, on ? 'activ' : 'desactiv', () => this.api.toggleMany(d, ids, on, also.map(x => x.module)), this.change.alsoText(also));
  }
  async cancelBatch(r: Row) { this.busy.set(true); try { if (await this.change.cancelBatch(this.cancelDialog()!, this.def()!, r)) { this.selection.set([]); this.changed.emit(); } } finally { this.busy.set(false); } }
  async cancel(ids: readonly number[], row?: Row) {
    const d = this.def()!; const what = row ? `«${this.nameOf(this.shown()[0], row)}»` : this.countOf(ids.length);
    const reason = await this.cancelDialog()!.ask(`¿Anular ${what}?`, d.cancel!.note, 'Anular'); if (!reason) return;
    await this.apply(ids, what, 'anul', () => this.api.cancel(d, ids, reason));
  }
  /** Lo que no se pudo cambiar queda seleccionado, para revisarlo. */
  private async apply(ids: readonly number[], what: string, stem: string, job: () => Promise<{ actualizados: number[]; errores: { id: number; mensaje: string }[] }>, extra = {}) {
    this.busy.set(true);
    try {
      const { actualizados, errores } = await job(); const n = actualizados.length; const why = [...new Set(errores.map(e => e.mensaje))].join(' '); const done = `Se ${stem}${n === 1 ? 'ó' : 'aron'}`;
      if (ids.length > 1) { this.selection.set(errores.map(e => String(e.id))); if (!errores.length) this.pickMode.set(false); } else this.selection.update(s => s.filter(x => !actualizados.includes(Number(x))));
      if (!errores.length) this.toast.success(`${done} ${what}`, extra); else if (n) this.toast.info(`${done} ${n} de ${this.countOf(ids.length)}`, { text: why }); else this.toast.error(`No se pudo ${stem}ar`, { text: why });
      if (n) this.changed.emit();
    } catch (e) { this.fail(`No se pudo ${stem}ar`, e); } finally { this.busy.set(false); }
  }
  async download(ids?: readonly number[]) {
    const what = ids ? this.countOf(ids.length) : this.title(); this.busy.set(true);
    try { await this.api.exportXlsx(this.def()!, this.query()!, ids); this.toast.success(`Se descargó «${what}»`, { text: 'Revisa la carpeta de descargas.' }); } catch (e) { this.fail('No se pudo descargar', e); } finally { this.busy.set(false); }
  }
  private fail(title: string, e: unknown) { this.toast.error(title, { text: errorMessage(e) + (e instanceof AppError && e.reference ? ` Ref. ${e.reference}` : '') }); }

  /** Las columnas que solo repetirían el registro de la página no van. */
  readonly shown = computed(() => this.list().columns.flatMap(id => this.def()?.columns.find(c => c.id === id) ?? []));
  /** Solo el nombre y una situación: en pantallas angostas van en una fila. */
  readonly compact = computed(() => { const [, state, ...more] = this.shown(); return state?.type === 'state' && !more.length && !this.def()?.toggle ? state : null; });
  readonly title = computed(() => this.list().title ?? this.def()?.titulo ?? '');
  /** Datos que se leen junto a este, como el mes y el año, salvo que ya tengan su columna. */
  joined(c: ColumnDef) { return (c.cell?.join ?? []).flatMap(id => this.def()!.columns.find(x => x.id === id && !this.shown().includes(x)) ?? []); }
  headerOf(c: ColumnDef) { return (this.joined(c).length && c.cell?.header) || c.header; }
  below(c: ColumnDef) { return (c.cell?.below ?? []).flatMap(id => this.def()!.columns.find(x => x.id === id && x.ref?.module !== this.owner().module && (!x.ref || x.ref.id !== this.rel()?.filter) && !this.shown().includes(x)) ?? []); }
  readonly columns = computed<ZcColumn<Row>[]>(() => {
    const cols = this.shown().map((c, i): ZcColumn<Row> => ({ id: c.id, header: i ? this.headerOf(c) : c.header, value: r => textOf(c, r[c.id], this.fmt), sortable: !!c.sortable, hideable: false, grow: !i, align: c.type === 'number' || c.type === 'money' ? 'end' : 'start' }));
    return this.def()?.toggle ? [cols[0], { id: 'estado', header: 'Estado', sortable: false, hideable: false, value: r => (r['estado'] ? 'Activo' : 'Inactivo') }, ...cols.slice(1)] : cols;
  });
  readonly rowId = (r: Row) => String(r.id);
  readonly rowLabel = (r: Row) => `${this.def()!.singular} ${this.nameOf(this.shown()[0], r)}`;
  nameOf(c: ColumnDef, r: Row) { return textOf(c, r[c.id], this.fmt); }
  lookOf(r: Row) { return activeLook(this.def(), r); }
  /** En el panel, sobre esta página; o en la página del otro módulo, que vuelve aquí al terminar. */
  readonly create = computed(() => {
    const { module, create } = this.list(); if (!create || !this.def()?.form || !this.session.can(module, 'crear')) return null;
    const preset = { ['p.' + create.field]: this.row().id };
    return create.form ? { link: [routeOf(moduleById(this.owner().module)), this.row().id, 'detalle', module, 'registrar'], query: preset, merge: true } : { link: [this.home(), 'registrar'], query: { ...preset, volver: this.router.url }, merge: false };
  });

  constructor() { inject(DestroyRef).onDestroy(() => clearTimeout(this.timer)); let first = true; effect(() => { this.version(); if (!first) untracked(() => this.res.reload()); first = false; }); }
}
