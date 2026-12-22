import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, linkedSignal, resource, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, RouterOutlet } from '@angular/router';
import { BadgeComponent } from '@zonacards/ui/badge';
import { ButtonDirective } from '@zonacards/ui/button';
import { CARD } from '@zonacards/ui/card';
import { DateRangeValue, NARROW_QUERY, WIDE_QUERY, injectMedia } from '@zonacards/ui/core';
import { DateRangeComponent } from '@zonacards/ui/date-range';
import { FieldComponent } from '@zonacards/ui/field';
import { IconComponent } from '@zonacards/ui/icon';
import { ZcOption } from '@zonacards/ui/listbox';
import { MenuComponent, ZcMenuItem } from '@zonacards/ui/menu';
import { OverlayComponent } from '@zonacards/ui/overlay';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { PaginationComponent } from '@zonacards/ui/pagination';
import { SelectComponent } from '@zonacards/ui/select';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import {
  CardsViewDirective, CellDefDirective, DataTableComponent, DataViewComponent, DataViewMode, FilterBarComponent, FilterMainDirective, FilterMoreDirective, RowActionsDirective, TableViewDirective,
  ZcColumn, ZcFilterChip, ZcSort,
} from '@zonacards/ui/table';
import { ToastService } from '@zonacards/ui/toast';
import { TooltipDirective } from '@zonacards/ui/tooltip';
import { ConfirmService } from '@zonacards/ui/unsaved';
import { moduleById, routeOf } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { AppError, errorMessage } from '../../core/http/app-error';
import { RemoteImageComponent } from '../ui/remote-image.component';
import { ResourceApi } from './resource-api.service';
import { FilterDef, ListResponse, LookupName, LookupOption, ResourceDef, ResourceQuery, Row } from './resource.model';
import { ResourceDetailComponent } from './resource-detail.component';
import { ResourcePanel } from './resource-panel';
import { PAGE_SIZES, applyProgram, defaultFilters, parseQuery, parseRange, previousQuery, rangeText, toQueryParams, variation } from './resource.util';
import { StatusBadgeComponent } from './status-badge.component';
import { ValueComponent, textOf } from './value.component';

/**
 * Listado de cualquier recurso: búsqueda, filtros, orden y página en la URL; paginación en el servidor; tarjetas (siempre en móvil)
 * o tabla; detalle, edición, estado y descargas según los permisos. Estados: cargando, vacío, sin resultados y error con reintento.
 */
@Component({
  selector: 'app-resource-list',
  imports: [
    ...CARD, BadgeComponent, NgTemplateOutlet, RouterLink, RouterOutlet, ButtonDirective, DateRangeComponent, FieldComponent, IconComponent, MenuComponent, OverlayComponent, PageHeaderComponent, PaginationComponent,
    SelectComponent, SkeletonComponent, StateComponent, CardsViewDirective, CellDefDirective, DataTableComponent, DataViewComponent, FilterBarComponent, FilterMainDirective, FilterMoreDirective,
    RowActionsDirective, TableViewDirective, TooltipDirective, RemoteImageComponent, ResourceDetailComponent, StatusBadgeComponent, ValueComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ResourcePanel],
  templateUrl: './resource-list.page.html',
})
export class ResourceListPage {
  private readonly api = inject(ResourceApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly program = inject(PROGRAM);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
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
  readonly canImport = computed(() => !!this.def().importer && this.session.can(this.def().module, 'importar'));
  readonly canExport = computed(() => this.session.can(this.def().module, 'exportar'));

  // Estado en la URL
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readonly today = this.fmt.today();
  readonly query = computed(() => parseQuery(this.def(), k => this.params().get(k), this.today), { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
  readonly view = computed<DataViewMode>(() => {
    const v = this.params().get('vista');
    return v === 'tabla' ? 'table' : v === 'tarjetas' ? 'cards' : this.def().view;
  });
  /** La tabla solo existe desde 1024 px. */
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
    effect(() => { const id = this.linked(); if (id !== null) untracked(() => void this.openLinked(id)); });
    inject(ResourcePanel).saved.pipe(takeUntilDestroyed()).subscribe(e => void this.onSaved(e));
    inject(DestroyRef).onDestroy(() => clearTimeout(this.searchTimer));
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
    const value = v === this.def().view ? null : v === 'table' ? 'tabla' : 'tarjetas';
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
  /** Tres filtros a la vista; los demás, en «Más filtros». */
  readonly mainFilters = computed(() => (this.def().filters ?? []).slice(0, 3));
  readonly moreFilters = computed(() => (this.def().filters ?? []).slice(3));
  readonly moreActive = computed(() => this.chips().filter(c => this.moreFilters().some(f => f.id === c.id)).length);
  readonly chips = computed<ZcFilterChip[]>(() => {
    const { filters } = this.query(); const base = defaultFilters(this.def(), this.today);
    return (this.def().filters ?? []).filter(f => filters[f.id] && filters[f.id] !== base[f.id]).map(f => {
      const r = this.rangeOf(f);
      const text = f.type === 'daterange' && r ? `${this.fmt.date(r.from)} – ${this.fmt.date(r.to)}` : this.optionsOf(f).find(o => o.value === filters[f.id])?.label ?? filters[f.id];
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
  readonly sortItems = computed<ZcMenuItem[]>(() => this.def().columns.filter(c => c.sortable).flatMap(c => [false, true].map(desc => ({
    id: (desc ? '-' : '') + c.id, label: `${c.header}: ${this.sortWord(c.type, desc)}`, checked: this.query().sort === c.id && this.query().desc === desc,
  }))));
  readonly sortLabel = computed(() => this.sortItems().find(i => i.checked)?.label ?? 'Predeterminado');
  private sortWord(type: string | undefined, desc: boolean) {
    if (type === 'date' || type === 'datetime') return desc ? 'más recientes' : 'más antiguos';
    return type === 'number' || type === 'money' || type === 'percent' ? (desc ? 'mayor a menor' : 'menor a mayor') : (desc ? 'Z a A' : 'A a Z');
  }
  onSort(i: ZcMenuItem) { this.update({ sort: i.id.replace(/^-/, ''), desc: i.id.startsWith('-') }); }
  readonly tableSort = computed<ZcSort>(() => ({ id: this.query().sort, desc: this.query().desc }));
  onTableSort(s: ZcSort) { if (s && (s.id !== this.query().sort || s.desc !== this.query().desc)) this.update({ sort: s.id, desc: s.desc }); }

  // Tabla y tarjetas
  readonly columns = computed<ZcColumn<Row>[]>(() => {
    const d = this.def();
    // La primera columna queda fija al desplazar la tabla: va el nombre del registro, no su ID.
    const ordered = [...d.columns].sort((a, b) => Number(b.id === d.card.title) - Number(a.id === d.card.title));
    const cols: ZcColumn<Row>[] = ordered.map(c => ({
      id: c.id, header: c.header, value: r => textOf(c, r[c.id], this.fmt), sortable: !!c.sortable, hidden: !!c.hidden, grow: c.id === d.card.title,
      align: c.type === 'number' || c.type === 'money' || c.type === 'percent' ? 'end' : 'start',
    }));
    return d.toggle ? [...cols, { id: 'estado', header: 'Estado', value: r => (r['estado'] ? 'Activo' : 'Inactivo') }] : cols;
  });
  private readonly column = (id?: string) => this.def().columns.find(c => c.id === id) ?? null;
  readonly cardMeta = computed(() => this.column(this.def().card.meta));
  readonly cardFooter = computed(() => this.column(this.def().card.footer?.field));
  readonly subtitleOf = (r: Row) => { const c = this.column(this.def().card.subtitle); return c && r[c.id] ? textOf(c, r[c.id], this.fmt) : ''; };
  readonly listOf = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  readonly cardFields = computed(() => this.def().card.fields.flatMap(id => this.def().columns.find(c => c.id === id) ?? []));
  readonly rowId = (r: Row) => String(r.id);
  readonly nameOf = (r: Row) => { const c = this.def().columns.find(x => x.id === this.def().card.title); return c ? textOf(c, r[c.id], this.fmt) : String(r.id); };
  readonly titleOf = (r: Row) => { const extra = this.def().card.titleExtra; return [this.nameOf(r), extra ? this.str(r[extra]) : ''].filter(Boolean).join(' '); };
  /** El nombre con lo que lo distingue: «Arequipa Centro · Dulce Alba». */
  readonly fullName = (r: Row) => { const q = this.def().card.qualifier; return [this.titleOf(r), q ? this.str(r[q]) : ''].filter(Boolean).join(' · '); };
  readonly rowLabel = (r: Row) => `${this.def().singular} ${this.fullName(r)}`;
  readonly str = (v: unknown) => (typeof v === 'string' ? v : '');
  readonly nameLink = (r: Row) => [this.base(), r.id];

  menuFor(r: Row): ZcMenuItem[] {
    const d = this.def();
    return [
      { id: 'ver', label: 'Ver detalle', icon: 's:eye' },
      ...(this.editable() ? [{ id: 'editar', label: 'Editar ' + d.singular, icon: 's:pen' as const }] : []),
      ...(this.canExport() ? (d.downloads ?? []).filter(x => x.when?.(r) ?? true).map(x => ({ id: 'd:' + x.id, label: x.label, icon: 's:download-minimalistic' as const })) : []),
      ...(d.toggle && this.canEdit() ? [r['estado'] ? { id: 'estado', label: 'Desactivar', icon: 's:close-circle' as const, separatorBefore: true } : { id: 'estado', label: 'Activar', icon: 's:check-circle' as const, separatorBefore: true }] : []),
    ];
  }
  onMenu(i: ZcMenuItem, r: Row) {
    if (i.id === 'ver') this.openDetail(r);
    else if (i.id === 'editar') void this.router.navigate(this.nameLink(r), { queryParamsHandling: 'preserve' });
    else if (i.id === 'estado') void this.toggle(r);
    else { const d = this.def().downloads?.find(x => 'd:' + x.id === i.id); if (d) void this.run(() => this.api.download(d.path(r), `${d.id} ${this.titleOf(r)}`), this.fullName(r)); }
  }

  readonly detail = signal<Row | null>(null);
  readonly detailOpen = signal(false);
  /** `?ficha=ID` abre la ficha de ese registro aunque no esté en la página visible: así llega la búsqueda global. */
  private readonly linked = computed(() => { const v = this.params().get('ficha') ?? ''; return /^\d+$/.test(v) ? Number(v) : null; });
  private async openLinked(id: number) {
    try { const r = await this.api.get(this.def(), id); if (this.linked() === id) this.openDetail(r); }
    catch (e) { if (this.linked() === id) { this.fail('No se pudo abrir el registro', e); this.closeDetail(); } }
  }
  closeDetail() {
    this.detailOpen.set(false);
    if (this.params().has('ficha')) void this.router.navigate([], { relativeTo: this.here, queryParams: { ficha: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }
  openDetail(r: Row) { this.detail.set({ ...r }); this.detailOpen.set(true); }

  async toggle(r: Row) {
    const on = !r['estado']; const d = this.def(); const name = this.fullName(r);
    const ok = await this.confirm.ask({
      title: `¿${on ? 'Activar' : 'Desactivar'} «${name}»?`, text: 'El cambio se aplica de inmediato y puedes revertirlo cuando quieras.',
      confirmLabel: `${on ? 'Activar' : 'Desactivar'} ${d.singular}`, cancelLabel: 'Cancelar', confirmVariant: 'primary', // El rojo queda para lo que no se puede deshacer.
    });
    if (!ok) return;
    try {
      await this.api.toggle(d, r.id, on);
      const mark = (x: Row) => (x.id === r.id ? { ...x, estado: on } : x);
      this.accumulated.update(a => a.map(mark));
      this.data.update(v => v && { ...v, data: v.data.map(mark) });
      this.toast.success(`Se ${on ? 'activó' : 'desactivó'} «${name}»`);
      if (!this.narrow()) this.res.reload();
    } catch (e) { this.fail('No se pudo cambiar el estado', e); }
  }

  readonly downloading = signal(false);
  exportAll() { return this.run(() => this.api.exportXlsx(this.def(), this.query()), this.def().titulo); }
  private async run(job: () => Promise<void>, name: string) {
    this.downloading.set(true);
    try { await job(); this.toast.success(`Se descargó «${name}»`, { text: 'Revisa la carpeta de descargas.' }); } catch (e) { this.fail('No se pudo descargar', e); } finally { this.downloading.set(false); }
  }
  readonly mobileActions = computed<ZcMenuItem[]>(() => [
    ...(this.canImport() ? [{ id: 'importar', label: 'Importar Excel', icon: 's:upload-minimalistic' as const }] : []),
    ...(this.canExport() ? [{ id: 'exportar', label: 'Descargar Excel', icon: 's:download-minimalistic' as const }] : []),
  ]);
  onMobileAction(i: ZcMenuItem) { if (i.id === 'importar') void this.router.navigate([this.importLink()]); else void this.exportAll(); }
  readonly importLink = computed(() => `${this.base()}/importar`);
  private fail(title: string, e: unknown) { this.toast.error(title, { text: errorMessage(e) + (e instanceof AppError && e.reference ? ` Ref. ${e.reference}` : '') }); }
}
