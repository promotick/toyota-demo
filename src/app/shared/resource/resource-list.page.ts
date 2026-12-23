import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, Type, afterNextRender, computed, effect, inject, input, linkedSignal, resource, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, RouterOutlet } from '@angular/router';
import { BadgeComponent } from '@zonacards/ui/badge';
import { ButtonDirective } from '@zonacards/ui/button';
import { CheckboxComponent } from '@zonacards/ui/checkbox';
import { CARD } from '@zonacards/ui/card';
import { DateRangeValue, NARROW_QUERY, ScrollAreaDirective, WIDE_QUERY, injectMedia } from '@zonacards/ui/core';
import { DateRangeComponent } from '@zonacards/ui/date-range';
import { FieldComponent } from '@zonacards/ui/field';
import { IconComponent } from '@zonacards/ui/icon';
import { ZcOption } from '@zonacards/ui/listbox';
import { MenuComponent, ZcMenuItem } from '@zonacards/ui/menu';
import { Crumb } from '@zonacards/ui/breadcrumbs';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { PaginationComponent } from '@zonacards/ui/pagination';
import { SelectComponent } from '@zonacards/ui/select';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import {
  BulkActionsDirective, CardsViewDirective, CellDefDirective, DataTableComponent, DataViewComponent, DataViewMode, FilterBarComponent, FilterMainDirective, FilterMoreDirective, RowActionsDirective, TableViewDirective,
  ZcColumn, ZcFilterChip, ZcSort,
} from '@zonacards/ui/table';
import { ToastService } from '@zonacards/ui/toast';
import { TooltipDirective } from '@zonacards/ui/tooltip';
import { ColumnMenuComponent } from './column-menu.component';
import { moduleById, routeOf } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { AppError, errorMessage } from '../../core/http/app-error';
import { RemoteImageComponent } from '../ui/remote-image.component';
import { ResourceApi } from './resource-api.service';
import { ColumnDef, FilterDef, ListResponse, LookupName, LookupOption, ResourceDef, ResourceQuery, Row } from './resource.model';
import { ResourceMemory } from './resource-memory';
import { ResourcePanel } from './resource-panel';
import { CancelDialogComponent } from './cancel-dialog.component';
import { DependentLine, StateDialogComponent } from './state-dialog.component';
import { PAGE_SIZES, activeLook, applyProgram, defaultFilters, isEmpty, isManaged, parseQuery, parseRange, previousQuery, rangeText, sortChoices, toQueryParams, variation } from './resource.util';
import { SheetLinks } from './sheet-links';
import { SheetPanelComponent } from './sheet-panel.component';
import { SheetStack } from './sheet-stack';
import { StateChange } from './state-change.service';
import { StatusBadgeComponent } from './status-badge.component';
import { ValueComponent, textOf } from './value.component';

/**
 * Listado de cualquier recurso: búsqueda, filtros, orden y página en la URL; paginación en el servidor; tarjetas (siempre en móvil)
 * o tabla; detalle, edición, estado y descargas según los permisos. Estados: cargando, vacío, sin resultados y error con reintento.
 */
@Component({
  selector: 'app-resource-list',
  imports: [
    ...CARD, BadgeComponent, BulkActionsDirective, CheckboxComponent, NgComponentOutlet, NgTemplateOutlet, RouterLink, RouterOutlet, ButtonDirective, DateRangeComponent, FieldComponent, IconComponent, MenuComponent, PageHeaderComponent, PaginationComponent,
    SelectComponent, SkeletonComponent, StateComponent, CardsViewDirective, CellDefDirective, DataTableComponent, DataViewComponent, FilterBarComponent, FilterMainDirective, FilterMoreDirective,
    RowActionsDirective, TableViewDirective, TooltipDirective, ScrollAreaDirective, ColumnMenuComponent, RemoteImageComponent, SheetPanelComponent, CancelDialogComponent, StateDialogComponent, StatusBadgeComponent, ValueComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ResourcePanel, SheetLinks, SheetStack],
  templateUrl: './resource-list.page.html',
})
export class ResourceListPage {
  private readonly api = inject(ResourceApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly program = inject(PROGRAM);
  private readonly toast = inject(ToastService);
  private readonly change = inject(StateChange);
  private readonly memory = inject(ResourceMemory);
  readonly fmt = inject(FormatService);
  readonly narrow = injectMedia(NARROW_QUERY);
  private readonly wide = injectMedia(WIDE_QUERY);
  readonly pageSizes = PAGE_SIZES;
  readonly timeZone = this.program.region.zonaHoraria;

  /** Definición del recurso, desde `data` de la ruta. */
  readonly resourceDef = input.required<ResourceDef>();
  readonly def = computed(() => applyProgram(this.resourceDef(), this.program));
  readonly base = computed(() => routeOf(moduleById(this.def().module)));

  readonly canCreate = computed(() => !!this.def().form && !!this.def().nuevo && this.session.can(this.def().module, 'crear'));
  readonly canEdit = computed(() => this.session.can(this.def().module, 'editar'));
  readonly editable = computed(() => !!this.def().form && this.canEdit());
  editableRow(r: Row) { return this.editable() && (this.def().form!.when?.(r) ?? true); }
  readonly canImport = computed(() => !!this.def().importer && this.session.can(this.def().module, 'importar'));
  readonly canCancel = computed(() => !!this.def().cancel && this.session.can(this.def().module, 'anular'));
  readonly canComplete = computed(() => !!this.def().complete && this.canEdit() && this.canImport());
  /** Viendo los incompletos, se ofrece completarlos juntos. */
  readonly completing = computed(() => { const c = this.def().complete; return !!c && this.canComplete() && this.query().filters[c.filter.id] === c.filter.value && this.total() > 0; });
  /** Viendo los que no tienen imagen, se ofrece subirlas juntas. */
  readonly missingImages = computed(() => { const m = this.def().images?.missing; return !!m && this.canEdit() && this.query().filters[m.id] === m.value && this.total() > 0; });
  readonly canExport = computed(() => this.session.can(this.def().module, 'exportar'));

  /** Columnas y vista que la persona dejó la última vez en este listado. Lo que diga la URL manda. */
  readonly prefs = computed(() => this.memory.prefs(this.def().module));

  // Estado en la URL
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readonly today = this.fmt.today();
  readonly query = computed(() => parseQuery(this.def(), k => this.params().get(k), this.today), { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
  readonly view = computed<DataViewMode>(() => {
    const v = this.params().get('vista');
    return v === 'tabla' ? 'table' : v === 'tarjetas' ? 'cards' : this.prefs().view ?? this.def().view;
  });
  /** La tabla solo existe desde 1024 px. */
  /** Un título que es una frase usa dos líneas en la tabla. */
  readonly wideTitle = computed(() => this.def().columns.some(c => c.id === this.def().card.title && c.wide));
  readonly tableMode = computed(() => this.view() === 'table' && this.wide());
  readonly search = linkedSignal(() => this.query().q);
  private searchTimer?: ReturnType<typeof setTimeout>;

  // En móvil «Cargar más» acumula páginas en vez de paginar.
  private readonly filterKey = computed(() => JSON.stringify({ ...this.query(), page: 1 }));
  readonly morePage = linkedSignal({ source: this.filterKey, computation: () => 1 });
  private readonly apiQuery = computed<ResourceQuery>(() => (this.narrow() ? { ...this.query(), page: this.morePage() } : this.query()));
  readonly res = this.api.list(this.def, this.apiQuery);
  /** Al cambiar filtros se sigue viendo el resultado anterior, atenuado, en vez de parpadear. */
  readonly data = linkedSignal<ListResponse | undefined, ListResponse | undefined>({
    source: () => (this.res.hasValue() ? this.res.value() : undefined),
    computation: (v, prev) => v ?? prev?.value,
  });
  private readonly accumulated = signal<Row[]>([]);
  readonly items = computed(() => (this.narrow() ? this.accumulated() : this.data()?.data ?? []));
  readonly total = computed(() => this.data()?.recordsFiltered ?? 0);
  readonly error = computed(() => (this.res.error() as AppError | undefined) ?? null);
  readonly firstLoad = computed(() => this.res.isLoading() && !this.data());
  readonly filtered = computed(() => !!this.query().q || this.chips().length > 0);
  readonly countText = computed(() => {
    const d = this.data(); if (!d) return '';
    const { singular, plural } = this.def();
    const n = this.fmt.number(d.recordsFiltered);
    return d.recordsFiltered !== d.recordsTotal ? `${n} de ${this.fmt.number(d.recordsTotal)} ${plural}` : `${n} ${d.recordsFiltered === 1 ? singular : plural}`;
  });

  // «Comparar con el periodo anterior»: vive en la URL como los filtros y no cambia el listado.
  readonly comparing = computed(() => this.params().get('comparar') === 'si');
  private readonly previous = computed(() => (this.comparing() ? previousQuery(this.def(), JSON.parse(this.filterKey()) as ResourceQuery) : null), { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
  readonly before = this.api.list(this.def, () => this.previous()?.query);
  readonly comparison = computed(() => {
    const p = this.previous(); if (!p) return '';
    const range = `${this.fmt.date(p.from)} – ${this.fmt.date(p.to)}`;
    if (this.before.error()) return `No se pudo comparar con el periodo anterior (${range}).`;
    if (!this.before.hasValue() || this.res.isLoading() || !this.res.hasValue()) return 'Comparando con el periodo anterior…';
    // Con totales, cada cifra ya trae su variación: aquí basta decir con qué se compara.
    if (this.totals().length) return `Comparado con el periodo anterior (${range}).`;
    const n = this.before.value().recordsFiltered; const v = variation(this.total(), n);
    const { singular, plural } = this.def();
    const change = v === null ? '' : v === 0 ? ' Sin variación.' : ` Ahora hay ${this.fmt.number(Math.abs(v))} % ${v > 0 ? 'más' : 'menos'}.`;
    return `Periodo anterior (${range}): ${this.fmt.number(n)} ${n === 1 ? singular : plural}.${change}`;
  });

  /** Totales del resultado y, si se compara, su variación. */
  readonly totals = computed(() => {
    const now = this.data()?.totales; if (!now || !this.total()) return [];
    const before = this.previous() && !this.res.isLoading() && this.before.hasValue() ? this.before.value().totales : undefined;
    const text = (n: number, money: boolean) => (money ? this.fmt.money(n) : this.fmt.number(n));
    return (this.def().totals ?? []).filter(t => typeof now[t.id] === 'number').map(t => {
      const money = t.format === 'money'; const b = before?.[t.id]; const v = b === undefined ? null : variation(now[t.id], b);
      return { id: t.id, label: t.label, value: text(now[t.id], money), before: b === undefined ? '' : `${v === null ? '' : `${v > 0 ? '+' : ''}${this.fmt.number(v)} % `}vs. ${text(b, money)}` };
    });
  });

  constructor() {
    effect(() => {
      if (!this.res.hasValue()) return;
      const rows = this.res.value().data;
      untracked(() => { const first = this.apiQuery().page === 1; this.accumulated.update(a => (first ? rows : [...a, ...rows])); });
    });
    // Una página que ya no existe (se borró o cambió el total) vuelve a la última con datos.
    effect(() => {
      if (!this.res.hasValue() || this.narrow()) return;
      const last = Math.max(1, Math.ceil(this.res.value().recordsFiltered / this.query().size));
      if (this.query().page > last) untracked(() => this.update({ page: last }, true));
    });
    this.stack.connect(this.resourceDef);
    effect(() => { if (this.stack.changes()) untracked(() => { if (this.narrow() && this.morePage() > 1) this.morePage.set(1); else this.res.reload(); }); });
    effect(() => { const items = this.items(); if (items.length && !this.res.isLoading()) untracked(() => this.comeBack(items)); });
    inject(DestroyRef).onDestroy(() => this.memory.leaveList(this.def().module, this.filterKey(), this.morePage()));
    inject(ResourcePanel).saved.pipe(takeUntilDestroyed()).subscribe(e => { void this.onSaved(e); if (e.created) void this.afterCreate(e.id); });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.searchTimer));
  }

  /** Al volver de editar en su propia página, el listado regresa a ese registro; en móvil carga antes las páginas que ya se habían visto. */
  private returning: { id: number; page: number } | null | undefined;
  private comeBack(items: readonly Row[]) {
    if (this.returning === undefined) this.returning = this.memory.takeReturn(this.def().module, this.filterKey());
    const to = this.returning; if (!to) return;
    if (this.narrow() && !items.some(r => r.id === to.id) && this.morePage() < to.page) { this.morePage.update(n => n + 1); return; }
    this.returning = null;
    afterNextRender(() => {
      const el = document.querySelector<HTMLElement>(`[data-record="${to.id}"]`); if (!el) return;
      const { top, bottom } = el.getBoundingClientRect();
      if (top < 80 || bottom > innerHeight - 80) el.scrollIntoView({ block: 'center' });
      el.focus({ preventScroll: true });
    }, { injector: this.injector });
  }

  /** En móvil, editar cambia solo su tarjeta: recargar perdería lo acumulado con «Cargar más». */
  private async onSaved({ id, created }: { id: number; created: boolean }) {
    if (this.narrow() && !created) {
      try { const row = await this.api.get(this.def(), id); this.accumulated.update(a => a.map(x => (x.id === id ? { ...x, ...row } : x))); return; } catch { /* se recarga completo */ }
    }
    if (this.narrow() && this.morePage() > 1) this.morePage.set(1); else this.res.reload();
  }

  /** Con el formulario abierto en el panel, la consulta cambia sin cerrarlo. */
  private get here() { return this.route.firstChild ?? this.route; }
  /** Cambia la consulta en la URL. Cambiar un filtro vuelve a la página 1. */
  update(patch: Partial<ResourceQuery>, replace = false, compare = this.comparing()) {
    const next = { ...this.query(), page: 1, ...patch };
    void this.router.navigate([], { relativeTo: this.here, replaceUrl: replace, queryParams: { ...toQueryParams(this.def(), next, this.today), comparar: compare ? 'si' : null }, queryParamsHandling: 'merge' });
  }
  setView(v: DataViewMode) {
    this.memory.setPrefs(this.def().module, { view: v });
    const value = v === (this.prefs().view ?? this.def().view) ? null : v === 'table' ? 'tabla' : 'tarjetas';
    void this.router.navigate([], { relativeTo: this.route, queryParams: { vista: value }, queryParamsHandling: 'merge', replaceUrl: true });
  }
  onSearch(q: string) {
    this.search.set(q);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.update({ q: q.trim() }, true), 300);
  }

  // Filtros
  private readonly lookupNames = computed(() => [...new Set((this.def().filters ?? []).flatMap(f => (f.lookup ? [f.lookup] : [])))], { equal: (a, b) => a.join() === b.join() });
  private readonly lookups = resource({
    params: () => this.lookupNames(),
    loader: async ({ params }) => Object.fromEntries(await Promise.all(params.map(async n => [n, await this.api.lookupOnce(n)] as const))) as Partial<Record<LookupName, LookupOption[]>>,
  });
  optionsOf(f: FilterDef): ZcOption<string>[] {
    if (!f.lookup) return (f.options ?? []).map(o => ({ value: o.value, label: o.label }));
    const all = this.lookups.hasValue() ? this.lookups.value()[f.lookup] : undefined;
    return (all ?? []).map(o => ({ value: String(o.value), label: o.label }));
  }
  rangeOf(f: FilterDef): DateRangeValue | null { const r = parseRange(this.query().filters[f.id]); return r && { ...r, compare: this.comparing() }; }
  setFilter(f: FilterDef, v: unknown) {
    const filters = { ...this.query().filters };
    const range = v as DateRangeValue | null;
    const text = f.type === 'daterange' ? (range ? rangeText(range.from, range.to) : '') : String(v ?? '');
    if (text) filters[f.id] = text; else delete filters[f.id];
    this.update({ filters }, false, f.type === 'daterange' ? !!range?.compare : this.comparing());
  }
  private readonly controls = computed(() => (this.def().filters ?? []).filter(f => f.type !== 'record'));
  /** Nombre de los registros por los que se filtra al llegar desde su ficha. */
  private readonly records = computed(() => (this.def().filters ?? []).filter(f => f.type === 'record' && this.query().filters[f.id]).map(f => ({ f, id: Number(this.query().filters[f.id]) })), { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
  private readonly recordNames = resource({
    params: () => this.records(),
    loader: async ({ params }) => Object.fromEntries(await Promise.all(params.map(async ({ f, id }) => [f.id, await this.api.get({ module: f.module! }, id).then(r => (f.name ?? []).map(k => this.str(r[k])).join(' ').trim(), () => '')] as const))) as Record<string, string>,
  });
  private recordName(f: FilterDef, id: string) { return (this.recordNames.hasValue() && this.recordNames.value()[f.id]) || `ID ${id}`; }
  /** Tres filtros a la vista; los demás, en «Más filtros». */
  readonly mainFilters = computed(() => this.controls().slice(0, 3));
  readonly moreFilters = computed(() => this.controls().slice(3));
  readonly moreActive = computed(() => this.chips().filter(c => this.moreFilters().some(f => f.id === c.id)).length);
  readonly chips = computed<ZcFilterChip[]>(() => {
    const { filters } = this.query(); const base = defaultFilters(this.def(), this.today);
    return (this.def().filters ?? []).filter(f => filters[f.id] && filters[f.id] !== base[f.id]).map(f => {
      const r = this.rangeOf(f);
      const text = f.type === 'daterange' && r ? `${this.fmt.date(r.from)} – ${this.fmt.date(r.to)}` : f.type === 'record' ? this.recordName(f, filters[f.id]) : this.optionsOf(f).find(o => o.value === filters[f.id])?.label ?? filters[f.id];
      return { id: f.id, label: `${f.label}: ${text}` };
    });
  });
  removeChip(c: ZcFilterChip) {
    const filters = { ...this.query().filters };
    delete filters[c.id];
    this.update({ filters });
  }
  clearFilters() { this.search.set(''); this.update({ q: '', filters: {} }, false, false); }

  // Orden: el menú (tarjetas) y los encabezados (tabla) comparten el estado de la URL.
  readonly sortItems = computed<ZcMenuItem[]>(() => sortChoices(this.def()).map(o => ({ ...o, checked: o.id === (this.query().desc ? '-' : '') + this.query().sort })));
  readonly sortLabel = computed(() => this.sortItems().find(i => i.checked)?.label ?? '');
  onSort(i: ZcMenuItem) { this.update({ sort: i.id.replace(/^-/, ''), desc: i.id.startsWith('-') }); }
  readonly tableSort = computed<ZcSort>(() => ({ id: this.query().sort, desc: this.query().desc }));
  onTableSort(s: ZcSort) { if (s && (s.id !== this.query().sort || s.desc !== this.query().desc)) this.update({ sort: s.id, desc: s.desc }); }

  // Tabla y tarjetas
  /** Columnas que comparten celda. Lo que el programa oculta simplemente no se junta. */
  readonly cells = computed(() => {
    const find = (id?: string) => this.def().columns.find(c => c.id === id); const all = (ids: readonly string[] = []) => ids.flatMap(id => find(id) ?? []);
    return new Map(this.def().columns.filter(c => c.cell).map(c => [c.id, { header: c.cell!.header, image: find(c.cell!.image) ?? null, join: all(c.cell!.join), below: all(c.cell!.below), separator: c.cell!.separator ?? ' ' }] as const));
  });
  /** Lo que se lee dentro de otra celda y en cuál: la foto junto al nombre, la marca debajo. */
  private readonly hostOf = computed(() => new Map([...this.cells()].flatMap(([host, c]) => [...(c.image ? [c.image] : []), ...c.join, ...c.below].map(x => [x.id, host] as const))));
  /** De entrada se ve todo menos el ID y lo que cada recurso oculta; lo que va dentro de otra celda ya se ve ahí. */
  private onAtFirst(id: string) { return this.hostOf().has(id) || (id !== 'id' && !this.def().columns.find(c => c.id === id)?.hidden); }
  /** Lo que la persona cambió en «Columnas». Solo se guarda lo que difiere de lo inicial: una columna nueva del panel aparecerá aunque haya preferencias. */
  private readonly chosen = linkedSignal<string, Record<string, boolean>>({ source: () => this.def().module, computation: () => this.prefs().columns ?? {} });
  private readonly on = (id: string) => this.chosen()[id] ?? this.onAtFirst(id);
  /** Un dato va dentro de su celda; si esa celda se oculta, pasa a su propia columna. */
  private readonly inCell = (id: string) => { const host = this.hostOf().get(id); return !!host && (host === this.def().card.title || this.on(host)); };
  readonly menuColumns = computed(() => {
    const d = this.def(); const hosts = this.hostOf(); const own = d.columns.filter(c => !hosts.has(c.id)).sort((a, b) => Number(b.id === d.card.title) - Number(a.id === d.card.title));
    const list = own.flatMap(c => [...(c.id === d.card.title ? [] : [c]), ...d.columns.filter(x => hosts.get(x.id) === c.id).sort((a, b) => Number(b.type === 'image') - Number(a.type === 'image'))]).map(c => ({ id: c.id, header: c.header }));
    return d.toggle ? [{ id: 'estado', header: 'Estado' }, ...list] : list;
  });
  readonly menuVisibility = computed(() => Object.fromEntries(this.menuColumns().map(c => [c.id, this.on(c.id)])));
  setVisibility(v: Record<string, boolean>) {
    const columns = Object.fromEntries(Object.entries(v).filter(([id, on]) => on !== this.onAtFirst(id)));
    this.chosen.set(columns); this.memory.setPrefs(this.def().module, { columns });
  }
  /** Las celdas con lo que se eligió ver. */
  readonly shownCells = computed(() => new Map([...this.cells()].map(([id, c]) => [id, { ...c, image: c.image && this.on(c.image.id) ? c.image : null, join: c.join.filter(x => this.on(x.id)), below: c.below.filter(x => this.on(x.id)) }] as const)));
  /** El nombre en la tabla, sin el apellido si se ocultó. */
  readonly tableTitle = (r: Row) => { const extra = this.def().card.titleExtra; return extra && !this.on(extra) ? this.nameOf(r) : this.titleOf(r); };
  readonly isEmpty = isEmpty;
  /** «hideable: false» quita el menú Columnas de la tabla: lo reemplaza app-column-menu. */
  readonly columns = computed<ZcColumn<Row>[]>(() => {
    const d = this.def(); const cells = this.shownCells();
    const headerOf = (c: ColumnDef) => { const x = cells.get(c.id); return x?.header && (x.image || x.join.length || x.below.length) ? x.header : c.header; };
    // La primera columna queda fija al desplazar la tabla: va el nombre del registro. Le sigue su estado; el ID se muestra desde «Columnas».
    const ordered = [...d.columns].sort((a, b) => Number(b.id === d.card.title) - Number(a.id === d.card.title));
    const cols: ZcColumn<Row>[] = ordered.map(c => ({
      id: c.id, header: headerOf(c), value: r => textOf(c, r[c.id], this.fmt), sortable: !!c.sortable, hideable: false, hidden: c.id !== d.card.title && (this.inCell(c.id) || !this.on(c.id)), grow: c.id === d.card.title,
      align: c.type === 'number' || c.type === 'money' || c.type === 'percent' ? 'end' : 'start',
    }));
    return d.toggle ? [cols[0], { id: 'estado', header: 'Estado', hideable: false, hidden: !this.on('estado'), value: r => (r['estado'] ? 'Activo' : 'Inactivo') }, ...cols.slice(1)] : cols;
  });
  private readonly column = (id?: string) => this.def().columns.find(c => c.id === id) ?? null;
  readonly cardMeta = computed(() => this.column(this.def().card.meta));
  readonly cardState = computed(() => this.column(this.def().card.footer?.state));
  readonly cardFooter = computed(() => this.column(this.def().card.footer?.field));
  readonly subtitleOf = (r: Row) => { const c = this.column(this.def().card.subtitle); const text = c && r[c.id] ? textOf(c, r[c.id], this.fmt) : ''; return text === this.titleOf(r) ? '' : text; };
  readonly listOf = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  readonly cardFields = computed(() => this.def().card.fields.flatMap(id => this.def().columns.find(c => c.id === id) ?? []));
  /** Fecha final del rango que empieza en esta columna. */
  readonly rangeEnd = (c: ColumnDef) => { const end = c.type === 'date' ? this.cells().get(c.id)?.join[0] : undefined; return end?.type === 'date' ? end : null; };
  readonly rangeText = (r: Row, c: ColumnDef, end: ColumnDef) => (this.str(r[c.id]) ? this.fmt.dateRange(this.str(r[c.id]), this.str(r[end.id])) : '—');
  readonly headingOf = (r: Row) => this.str(r[this.column(this.def().card.heading)?.id ?? '']) || this.titleOf(r);
  /** El segundo nombre no cuenta: «Ana María Rojas» es AR. */
  readonly initialsOf = (r: Row) => { const { initials, titleExtra } = this.def().card; return typeof initials === 'string' ? this.str(r[initials]) : titleExtra ? `${this.nameOf(r).split(' ')[0]} ${this.str(r[titleExtra])}` : this.nameOf(r); };
  readonly rowId = (r: Row) => String(r.id);
  readonly nameOf = (r: Row) => { const c = this.def().columns.find(x => x.id === this.def().card.title); return c ? (isEmpty(r[c.id]) && c.empty) || textOf(c, r[c.id], this.fmt) : String(r.id); };
  readonly titleOf = (r: Row) => { const extra = this.def().card.titleExtra; return [this.nameOf(r), extra ? this.str(r[extra]) : ''].filter(Boolean).join(' '); };
  /** El nombre con lo que lo distingue: «Arequipa Centro · Dulce Alba». */
  readonly fullName = (r: Row) => { const q = this.def().card.qualifier; return [this.titleOf(r), q ? this.str(r[q]) : ''].filter(Boolean).join(' · '); };
  readonly rowLabel = (r: Row) => `${this.def().singular} ${this.fullName(r)}`;
  readonly lookOf = (r: Row) => activeLook(this.def(), r);
  readonly str = (v: unknown) => (typeof v === 'string' ? v : '');
  readonly nameLink = (r: Row) => [this.base(), r.id];

  menuFor(r: Row): ZcMenuItem[] {
    const d = this.def();
    return [
      { id: 'ver', label: 'Ver detalle', icon: 's:eye' },
      ...(this.editableRow(r) ? [{ id: 'editar', label: 'Editar ' + d.singular, icon: 's:pen' as const }] : []),
      ...(d.form?.duplicate && this.canCreate() ? [{ id: 'duplicar', label: 'Duplicar ' + d.singular, icon: 's:copy' as const }] : []),
      ...(this.canExport() ? (d.downloads ?? []).filter(x => x.when?.(r) ?? true).map(x => ({ id: 'd:' + x.id, label: x.label, icon: 's:download-minimalistic' as const })) : []),
      ...this.actionsFor(r).map(x => ({ id: 'a:' + x.id, label: x.label(r), icon: x.icon })),
      ...(d.toggle && this.canEdit() ? [r['estado'] ? { id: 'estado', label: 'Desactivar', icon: 's:close-circle' as const, separatorBefore: true } : { id: 'estado', label: 'Activar', icon: 's:check-circle' as const, separatorBefore: true }] : []),
      ...(this.canCancel() && d.cancel!.when(r) ? [{ id: 'anular', label: 'Anular ' + d.singular, icon: 's:trash-bin-trash' as const, danger: true, separatorBefore: true }] : []),
      ...(this.canCancel() && d.cancel!.batch && r[d.cancel!.batch.field] ? [{ id: 'anular-lote', label: 'Anular todo el lote', icon: 's:box' as const, danger: true, separatorBefore: !d.cancel!.when(r) }] : []),
    ];
  }
  onMenu(i: ZcMenuItem, r: Row) {
    if (i.id === 'ver') this.openDetail(r);
    else if (i.id === 'editar') void this.router.navigate(this.nameLink(r), { queryParamsHandling: 'preserve' });
    else if (i.id === 'duplicar') void this.router.navigate([this.base(), 'registrar'], { queryParams: { desde: r.id }, queryParamsHandling: 'merge' });
    else if (i.id === 'estado') void this.toggle(r);
    else if (i.id === 'anular') void this.cancel([r.id], `«${this.fullName(r)}»`);
    else if (i.id === 'anular-lote') void this.cancelBatch(r);
    else if (i.id.startsWith('a:')) void this.startAction(i.id.slice(2), r);
    else { const d = this.def().downloads?.find(x => 'd:' + x.id === i.id); if (d) void this.run(() => this.api.download(d.path(r), `${d.id} ${this.titleOf(r)}`), this.fullName(r)); }
  }

  // Acciones propias del recurso: cada una trae su diálogo al usarse.
  readonly action = signal<{ type: Type<unknown>; inputs: Record<string, unknown> } | null>(null);
  actionsFor(r: Row) { return this.canEdit() ? (this.def().actions ?? []).filter(x => x.when(r)) : []; }
  async startAction(id: string, r: Row) {
    const a = this.def().actions?.find(x => x.id === id); if (!a) return;
    try {
      const type = await a.load();
      this.action.set({ type, inputs: { def: this.def(), row: r, done: (changed: boolean) => { this.action.set(null); if (changed) void this.afterAction(r.id); } } });
    } catch (e) { this.fail('No se pudo abrir', e); }
  }
  /** Al registrar, sigue la acción que el recurso indique, con el panel ya cerrado. */
  private async afterCreate(id: number) {
    if (!this.canEdit() || !this.def().actions?.some(a => a.onCreate)) return;
    const row = await this.api.get(this.def(), id).catch(() => null); const a = row && this.actionsFor(row).find(x => x.onCreate);
    if (a) await this.startAction(a.id, row);
  }
  private async afterAction(id: number) {
    void this.onSaved({ id, created: false });
    await this.stack.refresh(this.def().module, id);
  }

  /** Lo que tiene página propia se abre en ella; lo demás, en el panel. */
  readonly stack = inject(SheetStack);
  private readonly links = inject(SheetLinks);
  private readonly injector = inject(Injector);
  readonly hubLink = (r: Row) => [this.base(), r.id, 'detalle'];
  openDetail(r: Row) { if (this.def().hub) void this.router.navigate(this.hubLink(r), { queryParamsHandling: 'preserve' }); else { const ref = this.aboutOf(r); if (ref) this.links.open?.(ref); else this.stack.openRow(this.def(), r); } }
  /** De quién trata el registro, si abrirlo lleva a esa ficha. */
  private aboutOf(r: Row) { const { opensRef, title } = this.def().card; const ref = opensRef && this.column(title)?.ref; const id = ref ? r[ref.id] : null; return ref && typeof id === 'number' && this.session.can(ref.module) ? { module: ref.module, id } : null; }

  async toggle(r: Row) {
    const on = !r['estado']; const d = this.def(); const name = this.fullName(r);
    const also = await this.confirmState(`¿${on ? 'Activar' : 'Desactivar'} «${name}»?`, `${on ? 'Activar' : 'Desactivar'} ${d.singular}`, [r.id], on);
    if (!also) return;
    try {
      await this.api.toggle(d, r.id, on, also.map(x => x.module));
      this.mark(new Set([r.id]), on);
      this.toast.success(`Se ${on ? 'activó' : 'desactivó'} «${name}»`, this.alsoText(also));
      if (!this.narrow()) this.res.reload();
    } catch (e) { this.fail('No se pudo cambiar el estado', e); }
  }

  private readonly dialog = viewChild.required(StateDialogComponent);
  private confirmState(title: string, confirmLabel: string, ids: readonly number[], on: boolean) { return this.change.ask(this.dialog(), this.def(), title, confirmLabel, ids, on); }
  private alsoText(also: readonly DependentLine[]) { return this.change.alsoText(also); }

  // Selección múltiple. Se conserva al cambiar de página, de orden o de vista; al buscar o filtrar se vacía, para no actuar sobre algo que ya no se ve.
  /** Los reportes no la tienen: su descarga ya sigue los filtros. */
  readonly selectable = computed(() => isManaged(this.def()) && ((!!this.def().toggle && this.canEdit()) || this.canExport() || this.canCancel()));
  private readonly scope = computed(() => JSON.stringify([this.def().module, this.query().q, this.query().filters]));
  readonly selection = linkedSignal<string, string[]>({ source: this.scope, computation: () => [] });
  /** En tarjetas las casillas aparecen al pulsar «Seleccionar»; en la tabla están siempre. */
  private readonly pickMode = signal(false);
  readonly picking = computed(() => this.selectable() && !this.tableMode() && (this.pickMode() || this.selection().length > 0));
  readonly visibleIds = computed(() => this.items().map(this.rowId));
  readonly working = signal(false);
  togglePicking() { const on = !this.picking(); this.pickMode.set(on); if (!on) this.selection.set([]); }
  isPicked(r: Row) { return this.selection().includes(this.rowId(r)); }
  pick(r: Row, on: boolean) { const id = this.rowId(r); this.selection.update(s => (on ? [...s.filter(x => x !== id), id] : s.filter(x => x !== id))); }
  private countOf(n: number) { return `${this.fmt.number(n)} ${n === 1 ? this.def().singular : this.def().plural}`; }

  async toggleMany(on: boolean) {
    const ids = this.selection().map(Number); const d = this.def(); const verb = on ? 'Activar' : 'Desactivar';
    const also = await this.confirmState(`¿${verb} ${this.countOf(ids.length)}?`, verb, ids, on);
    if (!also) return;
    this.working.set(true);
    try {
      const { actualizados, errores } = await this.api.toggleMany(d, ids, on, also.map(x => x.module));
      this.mark(new Set(actualizados), on);
      // Lo que no se pudo cambiar queda seleccionado, para revisarlo.
      this.selection.set(errores.map(e => String(e.id)));
      if (!errores.length) this.pickMode.set(false);
      const n = actualizados.length; const done = `Se ${on ? 'activ' : 'desactiv'}${n === 1 ? 'ó' : 'aron'} `; const why = [...new Set(errores.map(e => e.mensaje))].join(' ');
      if (!errores.length) this.toast.success(done + this.countOf(n), this.alsoText(also));
      else if (n) this.toast.info(`${done}${n} de ${this.countOf(ids.length)}`, { text: why });
      else this.toast.error(`No se pudo ${verb.toLowerCase()}`, { text: why });
      if (n && !this.narrow()) this.res.reload();
    } catch (e) { this.fail('No se pudo cambiar el estado', e); } finally { this.working.set(false); }
  }
  private readonly cancelDialog = viewChild.required(CancelDialogComponent);
  cancelSelected() { const ids = this.selection().map(Number); return this.cancel(ids, this.countOf(ids.length)); }
  /** Lo que no se pudo anular queda seleccionado, para revisarlo. */
  private async cancel(ids: readonly number[], what: string) {
    const d = this.def();
    const reason = await this.cancelDialog().ask(`¿Anular ${what}?`, d.cancel!.note, 'Anular'); if (!reason) return;
    this.working.set(true);
    try {
      const { actualizados, errores } = await this.api.cancel(d, ids, reason); const n = actualizados.length; const why = [...new Set(errores.map(e => e.mensaje))].join(' ');
      if (ids.length > 1) { this.selection.set(errores.map(e => String(e.id))); if (!errores.length) this.pickMode.set(false); }
      if (!errores.length) this.toast.success(`Se ${n === 1 ? 'anuló' : 'anularon'} ${what}`);
      else if (n) this.toast.info(`Se ${n === 1 ? 'anuló' : 'anularon'} ${n} de ${this.countOf(ids.length)}`, { text: why });
      else this.toast.error('No se pudo anular', { text: why });
      if (n) void this.onSaved({ id: actualizados[0], created: n > 1 });
    } catch (e) { this.fail('No se pudo anular', e); } finally { this.working.set(false); }
  }
  private async cancelBatch(r: Row) { this.working.set(true); try { if (await this.change.cancelBatch(this.cancelDialog(), this.def(), r)) { this.selection.set([]); void this.onSaved({ id: r.id, created: true }); } } finally { this.working.set(false); } }
  exportSelected() { const ids = this.selection().map(Number); return this.run(() => this.api.exportXlsx(this.def(), this.query(), ids), this.countOf(ids.length)); }
  /** Refleja el nuevo estado sin esperar la recarga. */
  private mark(ids: ReadonlySet<number>, on: boolean) {
    const set = (x: Row) => (ids.has(x.id) ? { ...x, estado: on } : x);
    this.accumulated.update(a => a.map(set));
    this.data.update(v => v && { ...v, data: v.data.map(set) });
  }

  readonly downloading = signal(false);
  exportAll() { return this.run(() => this.api.exportXlsx(this.def(), this.query()), this.def().titulo); }
  private async run(job: () => Promise<void>, name: string) {
    this.downloading.set(true);
    try { await job(); this.toast.success(`Se descargó «${name}»`, { text: 'Revisa la carpeta de descargas.' }); } catch (e) { this.fail('No se pudo descargar', e); } finally { this.downloading.set(false); }
  }
  readonly mobileActions = computed<ZcMenuItem[]>(() => [
    ...(this.selectable() && this.total() && !this.picking() ? [{ id: 'seleccionar', label: 'Seleccionar', icon: 's:checklist-minimalistic' as const }] : []),
    ...this.uploads(),
    ...this.shortcuts().map(s => ({ id: s.link, label: s.label, icon: s.icon })),
    ...(this.canExport() ? [{ id: 'exportar', label: 'Descargar Excel', icon: 's:download-minimalistic' as const }] : []),
  ]);
  onMobileAction(i: ZcMenuItem) { if (i.id === 'seleccionar') this.togglePicking(); else if (i.id === 'exportar') void this.exportAll(); else if (i.id.endsWith('/importar')) void this.router.navigate([i.id], { queryParams: this.importQuery() }); else void this.router.navigateByUrl(i.id); }
  /** Importar recibe la búsqueda y los filtros: desde ahí se descargan esos registros para corregirlos. */
  readonly importQuery = computed(() => { const p = this.params(); return Object.fromEntries(p.keys.filter(k => k === 'q' || k.startsWith('f.')).map(k => [k, p.get(k)])); });
  /** Lo que se puede cargar desde aquí: su propio Excel y las cargas que son otro módulo. El id es su dirección. */
  readonly uploads = computed<ZcMenuItem[]>(() => [
    ...(this.canImport() ? [{ id: `${this.base()}/importar`, label: 'Importar Excel', icon: 's:upload-minimalistic' as const }] : []),
    ...(this.def().images && this.canEdit() ? [{ id: `${this.base()}/imagenes`, label: 'Cargar imágenes', icon: 's:cloud-upload' as const }] : []),
    ...(this.def().uploads ?? []).filter(u => this.session.can(u.module, 'importar')).map(u => ({ id: routeOf(moduleById(u.module)), label: u.label, icon: moduleById(u.module).icon })),
  ]);
  readonly shortcuts = computed(() => (this.def().shortcuts ?? []).filter(s => this.session.can(s.module)).map(s => ({ link: routeOf(moduleById(s.module)), label: s.label, icon: moduleById(s.module).icon })));
  /** Un listado que se abre desde otro (Inscritos, desde Eventos) dice de dónde cuelga y permite volver. Las vistas ya se cambian con sus pestañas. */
  readonly crumbs = computed<Crumb[]>(() => {
    const parent = moduleById(this.def().module).dentroDe; if (!parent || this.views().length || !this.session.can(parent)) return [];
    const m = moduleById(parent); return [{ label: 'Inicio', link: '/' }, { label: this.program.recursos?.[parent]?.titulo ?? m.nombre, link: routeOf(m) }, { label: this.def().titulo }];
  });
  /** Vistas del mismo listado que la persona puede abrir. Llevan la búsqueda y los filtros; el orden y las columnas son de cada una. */
  readonly views = computed(() => {
    const p = this.params(); const query = Object.fromEntries(p.keys.filter(k => k === 'q' || k === 'comparar' || k.startsWith('f.')).map(k => [k, p.get(k)]));
    return (this.def().views ?? []).filter(v => this.session.can(v.module)).map(v => ({ ...v, link: routeOf(moduleById(v.module)), query }));
  });
  private fail(title: string, e: unknown) { this.toast.error(title, { text: errorMessage(e) + (e instanceof AppError && e.reference ? ` Ref. ${e.reference}` : '') }); }
}
