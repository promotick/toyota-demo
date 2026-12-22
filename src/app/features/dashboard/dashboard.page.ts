import { NgTemplateOutlet } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonDirective } from '@zonacards/ui/button';
import { ChartComponent, ChartData } from '@zonacards/ui/charts';
import { NARROW_QUERY, addMonths, formatDate, injectMedia, isoToDate, startOfMonth } from '@zonacards/ui/core';
import { FieldComponent } from '@zonacards/ui/field';
import { IconComponent } from '@zonacards/ui/icon';
import { KpiComponent } from '@zonacards/ui/kpi';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { SegmentedComponent } from '@zonacards/ui/segmented';
import { SelectComponent } from '@zonacards/ui/select';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import { moduleById, routeOf } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { AppError } from '../../core/http/app-error';
import { ALERTS, Alert, Breakdown, DAYS_SHORT, DailyData, DashboardData, METRICS, Metric, busiestDay, change, rate, seriesOf, totalOf } from './dashboard.model';

/** Día que el mes anterior no tuvo (29, 30 o 31): vacío en el gráfico, la tabla y la descarga, en vez de un 0 que no es cierto. */
const NO_DAY = '' as unknown as number;

/** Resumen del mes: qué cambió, qué atender y por qué. Cada bloque pide sus datos: si uno falla, los demás siguen. Mes e indicador viven en la URL. */
@Component({
  selector: 'app-dashboard',
  imports: [NgTemplateOutlet, RouterLink, ButtonDirective, ChartComponent, FieldComponent, IconComponent, KpiComponent, PageHeaderComponent, SegmentedComponent, SelectComponent, SkeletonComponent, StateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div class="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[minmax(0,1fr)_240px] sm:items-start">
        <zc-page-header title="Dashboard" [subtitle]="period()" />
        <zc-field label="Mes" [reserve]="false">
          <zc-select [options]="months" [searchable]="false" [value]="month()" (valueChange)="go({ mes: $any($event) })" />
        </zc-field>
      </div>

      <!-- En móvil va primero lo único que pide hacer algo. -->
      @if (narrow()) { <ng-container [ngTemplateOutlet]="attention" /> }

      @if (totals.error(); as e) {
        <zc-state kind="error" icon="s:danger-circle" title="No se pudo cargar el resumen" [text]="asError(e).message" [reference]="asError(e).reference">
          <button zcButton variant="outline" (click)="totals.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button>
        </zc-state>
      } @else {
        <div class="grid grid-cols-[minmax(0,1fr)] gap-3">
        <p id="elegir" class="text-body-sm text-muted">Elige un indicador para verlo en el gráfico.</p>
        <section class="grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-6" aria-label="Indicadores del mes" aria-describedby="elegir" [attr.aria-busy]="!shown() || null">
          @for (m of metrics; track m.id) {
            @if (kpis(); as k) {
              <zc-kpi class="[&_.text-caption]:flex-wrap [&_.text-caption]:whitespace-nowrap" [label]="m.label" [value]="k[m.id].value" [delta]="k[m.id].delta" [deltaLabel]="k[m.id].before" [icon]="m.icon" [filter]="true" [pressed]="metric() === m.id" (pressedChange)="go({ ver: m.id })" />
            } @else { <zc-skeleton variant="block" class="h-[128px]" /> }
          }
        </section>
        </div>
      }

      <div class="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        @defer (on viewport) {
          <zc-chart kind="line" [title]="headline()" [subtitle]="subtitle()" [data]="chart()" categoryLabel="Día" [format]="format()"
            [loading]="daily.isLoading()" [error]="!!daily.error()" [reference]="refOf(daily.error())" (retry)="daily.reload()" />
        } @placeholder { <zc-skeleton variant="block" class="h-[360px]" /> }

        @if (!narrow()) { <ng-container [ngTemplateOutlet]="attention" /> }
      </div>

      <div class="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <div class="flex min-w-0 flex-col gap-6">
          <section class="grid min-w-0 content-start gap-4 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="embudo" [attr.aria-busy]="detail.isLoading() || null">
            <div><h2 id="embudo" class="text-title-sm font-semibold">{{ funnelTitle() }}</h2><p class="text-body-sm text-muted">Del registro al canje, en personas</p></div>
            @if (detail.error(); as e) {
              <p class="text-body-sm text-muted">No se pudo cargar. Ref. {{ refOf(e) }}</p>
              <button zcButton variant="outline" size="sm" class="justify-self-start" (click)="detail.reload()">Reintentar</button>
            } @else if (funnel(); as steps) {
              <ol class="m-0 grid list-none gap-4 p-0">
                @for (s of steps; track s.label) {
                  <li class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1.5 text-body-sm">
                    <span><span class="font-medium">{{ s.label }}</span> @if (s.note) { <span class="ml-1.5 text-caption text-muted">{{ s.note }}</span> }</span>
                    <strong class="num font-semibold">{{ fmt.number(s.value) }}</strong>
                    <span class="col-span-2 h-3 overflow-hidden rounded-full bg-surface-2" aria-hidden="true"><span class="block h-full rounded-full bg-(--chart-1)" [style.width.%]="s.width"></span></span>
                  </li>
                }
              </ol>
            } @else { <zc-skeleton variant="block" class="h-[160px]" /> }
          </section>
          @defer (on viewport) {
            <zc-chart kind="heatmap" [title]="hoursTitle()" subtitle="Visitas del mes por día de la semana y hora" [data]="hours()" height="370px" categoryLabel="Hora"
              [loading]="detail.isLoading()" [error]="!!detail.error()" [reference]="refOf(detail.error())" (retry)="detail.reload()" />
          } @placeholder { <zc-skeleton variant="block" class="h-[360px]" /> }
        </div>

        <section class="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="top" [attr.aria-busy]="detail.isLoading() || null">
          <div><h2 id="top" class="text-title-sm font-semibold">Los beneficios más canjeados</h2><p class="text-body-sm text-muted">Canjes y tasa de canje sobre sus visitas</p></div>
          @if (detail.error(); as e) {
            <p class="text-body-sm text-muted">No se pudo cargar el ranking. Ref. {{ refOf(e) }}</p>
            <button zcButton variant="outline" size="sm" class="self-start" (click)="detail.reload()">Reintentar</button>
          } @else if (top(); as rows) {
            <ol id="ranking" class="m-0 flex flex-1 list-none flex-col justify-between gap-1 p-0">
              @for (b of narrow() && !allTop() ? rows.slice(0, 5) : rows; track b.id) {
                <li class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1.5 py-1.5">
                  <span class="min-w-0 text-body-sm">
                    @if (canSeeBenefits) { <a class="inline-flex min-h-6 items-center font-medium text-fg no-underline hover:underline" [routerLink]="benefitsLink" [queryParams]="{ q: b.titulo }">{{ b.titulo }}</a> } @else { <span class="font-medium">{{ b.titulo }}</span> }
                    <span class="block text-caption text-muted">{{ b.marca }}</span>
                  </span>
                  <span class="text-right text-body-sm"><strong class="num font-semibold">{{ fmt.number(b.canjes) }}</strong><span class="num block text-caption text-muted">{{ b.rate }}</span></span>
                  <span class="col-span-2 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true"><span class="block h-full rounded-full bg-(--chart-1)" [style.width.%]="b.width"></span></span>
                </li>
              } @empty { <li class="py-3 text-body-sm text-muted">Aún no hay canjes este mes.</li> }
            </ol>
            @if (narrow() && rows.length > 5) { <button zcButton variant="outline" size="sm" class="self-start" aria-controls="ranking" [attr.aria-expanded]="allTop()" (click)="allTop.set(!allTop())">{{ allTop() ? 'Ver solo 5' : 'Ver los ' + rows.length }}</button> }
          } @else { <zc-skeleton variant="block" class="h-[480px]" /> }
        </section>
      </div>

      @defer (on viewport) {
        <zc-chart kind="bar-h" [title]="groupTitle()" [subtitle]="'Beneficios canjeados por ' + (group() === 'categorias' ? 'categoría' : 'catálogo del participante')" [data]="groups()" [height]="group() === 'categorias' ? '340px' : '160px'"
          [categoryLabel]="group() === 'categorias' ? 'Categoría' : 'Catálogo'" [loading]="detail.isLoading()" [error]="!!detail.error()" [reference]="refOf(detail.error())" (retry)="detail.reload()">
          <zc-segmented zcChartFilters label="Agrupar por" size="sm" [options]="groupOptions" [(value)]="group" />
        </zc-chart>
      } @placeholder { <zc-skeleton variant="block" class="h-[440px]" /> }
    </div>

    <ng-template #attention>
        <section class="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="avisos" [attr.aria-busy]="alerts.isLoading() || null">
          <div><h2 id="avisos" class="text-title-sm font-semibold">Requiere tu atención</h2><p class="text-body-sm text-muted">Situación al día de hoy</p></div>
          @if (alerts.error(); as e) {
            <p class="text-body-sm text-muted">No se pudieron cargar los avisos. Ref. {{ refOf(e) }}</p>
            <button zcButton variant="outline" size="sm" class="justify-self-start self-start" (click)="alerts.reload()">Reintentar</button>
          } @else if (alerts.hasValue()) {
            <ul class="m-0 grid list-none gap-0 p-0">
              @for (a of alertItems(); track a.tipo) {
                <li class="border-b border-border last:border-0">
                  <a class="flex min-h-14 items-center gap-3 rounded-sm py-2 text-body-sm no-underline hover:bg-(--state-hover-bg)" [routerLink]="a.link" [queryParams]="a.query">
                    <span class="grid size-8 shrink-0 place-items-center rounded-sm bg-surface-2"><zc-icon [name]="a.icon" [size]="16" /></span>
                    <span class="min-w-0 flex-1"><strong class="num font-semibold">{{ fmt.number(a.total) }}</strong> {{ a.text }}</span>
                    <zc-icon name="l:chevron-right" [size]="16" class="shrink-0 text-muted" />
                  </a>
                </li>
              } @empty { <li class="flex items-center gap-2 py-3 text-body-sm"><zc-icon name="s:check-circle" [size]="16" class="text-success" />Todo está al día.</li> }
            </ul>
          } @else { <zc-skeleton variant="block" class="h-[200px]" /> }
        </section>
    </ng-template>`,
})
export class DashboardPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly api = inject(PROGRAM).api.base;
  readonly fmt = inject(FormatService);
  readonly metrics = METRICS;
  readonly narrow = injectMedia(NARROW_QUERY);
  /** En móvil el ranking muestra 5 hasta que se pide el resto. */
  readonly allTop = signal(false);
  private readonly current = startOfMonth(this.fmt.today());
  /** Últimos 12 meses: no se ofrecen meses futuros. */
  readonly months = Array.from({ length: 12 }, (_, i) => addMonths(this.current, -i)).map(d => ({ value: d.slice(0, 7), label: this.name(d) }));
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly month = computed(() => { const m = this.params().get('mes'); return this.months.some(x => x.value === m) ? m! : this.months[0].value; });
  readonly metric = computed<Metric>(() => METRICS.find(m => m.id === this.params().get('ver'))?.id ?? 'visitas');
  readonly monthLabel = computed(() => this.name(this.month() + '-01'));
  private readonly def = computed(() => METRICS.find(m => m.id === this.metric())!);

  readonly totals = httpResource<DashboardData>(() => `${this.api}/obtenerDashboard/${this.month()}`);
  readonly daily = httpResource<DailyData>(() => `${this.api}/obtenerGraficoVisitas/${this.month()}`);
  readonly detail = httpResource<Breakdown>(() => `${this.api}/obtenerDetalleDashboard/${this.month()}`);
  readonly alerts = httpResource<Alert[]>(() => `${this.api}/obtenerAvisosDashboard`);
  readonly shown = linkedSignal<DashboardData | undefined, DashboardData | undefined>({ source: () => (this.totals.hasValue() ? this.totals.value() : undefined), computation: (v, p) => v ?? p?.value });

  // Indicadores
  private text(m: Metric, n: number) { const f = METRICS.find(x => x.id === m)!.format; return f === 'money' ? this.fmt.money(n) : f === 'percent' ? this.fmt.percent(n) : this.fmt.number(n); }
  readonly kpis = computed(() => {
    const d = this.shown(); if (!d) return null;
    return Object.fromEntries(METRICS.map(m => {
      const now = totalOf(d, m.id); const before = totalOf(d.anterior, m.id);
      return [m.id, { value: this.text(m.id, now), delta: change(now, before), before: `vs. ${this.text(m.id, before)}` }];
    })) as Record<Metric, { value: string; delta: number | null; before: string }>;
  });
  /** «1 al 22 de noviembre»: con qué se compara, dicho una sola vez. */
  private readonly beforeText = computed(() => { const a = this.shown()?.anterior; return a ? `del ${Number(a.desde.slice(8))} al ${Number(a.hasta.slice(8))} de ${this.monthName(a.hasta)}` : ''; });
  readonly period = computed(() => `${this.monthLabel()}${this.beforeText() ? ', comparado con el periodo ' + this.beforeText() : ''}`);

  // Tendencia
  readonly format = computed(() => { const m = this.metric(); return (v: number) => (typeof v === 'number' ? this.text(m, v) : '—'); });
  readonly chart = computed<ChartData | null>(() => {
    if (!this.daily.hasValue()) return null;
    const d = this.daily.value(); const now = seriesOf(d, this.metric()); const before = seriesOf(d.anterior, this.metric());
    if (!now.some(Boolean) && !before.some(Boolean)) return null;
    return { categories: d.dias.map(String), series: [{ name: this.monthLabel(), values: now }, { name: 'Mes anterior', values: d.dias.map((_, i) => before[i] ?? NO_DAY), dashed: true }] };
  });
  /** El título dice la conclusión del gráfico, no el nombre de la métrica. Mientras carga o si falló no hay conclusión que decir. */
  readonly headline = computed(() => {
    const label = this.def().label; const d = this.totals.hasValue() ? this.totals.value() : undefined;
    if (!this.daily.hasValue() || !d) return `${label} por día`;
    const v = change(totalOf(d, this.metric()), totalOf(d.anterior, this.metric()));
    if (v === null) return `${label} por día`;
    return `${label}: ${v ? `${this.fmt.percent(Math.abs(v))} ${v > 0 ? 'más' : 'menos'} que` : 'igual que'} en ${this.month() === this.months[0].value ? 'el mismo tramo de ' : ''}${this.monthName(d.anterior.hasta)}`;
  });
  readonly subtitle = computed(() => `${this.headline().endsWith('por día') ? '' : 'Por día, '}${this.monthLabel().toLowerCase()}`);

  // Avisos: solo los que esta versión conoce y de módulos que la persona puede abrir.
  readonly alertItems = computed(() => (this.alerts.hasValue() ? this.alerts.value() : []).flatMap(a => {
    const x = ALERTS[a.tipo];
    return x && a.total > 0 && this.session.can(x.module) ? [{ ...a, icon: x.icon, text: x.text(a.total), query: x.query, link: routeOf(moduleById(x.module)) }] : [];
  }));

  // Detalle del mes
  private readonly parts = computed(() => (this.detail.hasValue() ? this.detail.value() : null));
  /** Barras desde cero y no un embudo dibujado: así el largo es la proporción real. */
  readonly funnel = computed(() => {
    const e = this.parts()?.embudo; if (!e) return null;
    const width = (n: number) => (e.registrados ? (n / e.registrados) * 100 : 0); const pct = (a: number, b: number) => this.fmt.percent(Math.round(rate(a, b)));
    return [
      { label: 'Registrados', value: e.registrados, width: width(e.registrados), note: '' },
      { label: 'Visitaron', value: e.visitaron, width: width(e.visitaron), note: `${pct(e.visitaron, e.registrados)} de los registrados` },
      { label: 'Canjearon', value: e.canjearon, width: width(e.canjearon), note: `${pct(e.canjearon, e.visitaron)} de quienes visitaron` },
    ];
  });
  readonly funnelTitle = computed(() => { const e = this.parts()?.embudo; return e?.visitaron ? `El ${this.fmt.percent(Math.round(rate(e.canjearon, e.visitaron)))} de quienes visitaron canjeó un beneficio` : 'De la visita al canje'; });
  readonly group = signal<'categorias' | 'catalogos' | null>('categorias');
  readonly groupOptions = [{ value: 'categorias' as const, label: 'Categoría' }, { value: 'catalogos' as const, label: 'Catálogo' }];
  private readonly ranked = computed(() => this.parts()?.[this.group() ?? 'categorias'] ?? []);
  readonly groups = computed<ChartData | null>(() => { const r = this.ranked(); return r.length ? { categories: r.map(x => x.nombre), series: [{ name: 'Canjes', values: r.map(x => x.canjes) }] } : null; });
  readonly groupTitle = computed(() => {
    const [a, b] = this.ranked();
    return !a ? 'Canjes por grupo' : b?.canjes === a.canjes ? `${a.nombre} y ${b.nombre} empatan en canjes` : `${a.nombre} lidera los canjes`;
  });
  readonly top = computed(() => {
    const l = this.parts()?.beneficios; const max = l?.[0]?.canjes ?? 1;
    return l?.map(b => ({ ...b, width: (b.canjes / max) * 100, rate: b.visitas ? this.fmt.percent(Math.round(rate(b.canjes, b.visitas))) : '—' })) ?? null;
  });
  readonly canSeeBenefits = this.session.can('beneficios');
  readonly benefitsLink = routeOf(moduleById('beneficios'));
  readonly hours = computed<ChartData | null>(() => {
    const h = this.parts()?.horas; if (!h?.dias.some(d => d.some(Boolean))) return null;
    return { categories: h.dias[0].map((_, i) => `${h.desde + i}:00`), series: h.dias.map((values, i) => ({ name: DAYS_SHORT[i], values })) };
  });
  readonly hoursTitle = computed(() => {
    const h = this.parts()?.horas; const m = this.month(); const today = this.fmt.today();
    const days = today.startsWith(m) ? Number(today.slice(8, 10)) : new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
    const day = h && busiestDay(h.dias, m, days);
    return day ? `El ${day} es el día con más visitas en promedio` : 'Cuándo visitan';
  });

  private name(iso: string) { return formatDate(isoToDate(iso), 'month', { timeZone: 'UTC' }); }
  private monthName(iso: string) { return this.name(iso.slice(0, 7) + '-01').split(' ')[0].toLowerCase(); }
  asError(e: unknown) { return e instanceof AppError ? e : new AppError(500, 'Algo falló de nuestro lado. Inténtalo de nuevo.', ''); }
  refOf(e: unknown) { return e ? this.asError(e).reference : ''; }
  go(q: { mes?: string; ver?: Metric }) { void this.router.navigate([], { relativeTo: this.route, queryParams: q, queryParamsHandling: 'merge', replaceUrl: true }); }
}
