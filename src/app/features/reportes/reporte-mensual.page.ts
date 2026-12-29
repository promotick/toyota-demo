import { httpResource } from '@angular/common/http';
import { ApplicationRef, ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, computed, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonDirective } from '@zonacards/ui/button';
import { ChartComponent, ChartData } from '@zonacards/ui/charts';
import { isIsoDate } from '@zonacards/ui/core';
import { DateFieldComponent } from '@zonacards/ui/date-field';
import { FieldComponent } from '@zonacards/ui/field';
import { IconComponent, IconName } from '@zonacards/ui/icon';
import { KpiComponent } from '@zonacards/ui/kpi';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { SegmentedComponent } from '@zonacards/ui/segmented';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import type { HasUnsavedChanges } from '@zonacards/ui/unsaved';
import { moduleById } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { AppError } from '../../core/http/app-error';
import { FunnelComponent, FunnelStep } from '../../shared/ui/funnel.component';
import { change, rate } from '../dashboard/dashboard.model';
import { InterestComponent } from './interest.component';
import { RecommendationsComponent } from './recommendations.component';
import { ReportSheetComponent, SheetView } from './report-sheet.component';
import { CutMetric, MonthlyReport } from './reporte-mensual.model';

const MODULE = 'reporte-mensual';
const KPIS: readonly { id: CutMetric; label: string; icon: IconName }[] = [
  { id: 'registrados', label: 'Correos registrados', icon: 's:letter' },
  { id: 'completos', label: 'Registros con VIN', icon: 's:user-check' },
  { id: 'visitaron', label: 'Personas con visita', icon: 's:eye' },
  { id: 'canjearon', label: 'Personas con canje', icon: 's:users-group-rounded' },
  { id: 'cupones', label: 'Cupones canjeados', icon: 's:ticket' },
];
const TOP = 10;
/** El mismo día del mes anterior; el 31 pasa al último día que ese mes tenga. */
export const monthBefore = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 2, Math.min(d, new Date(Date.UTC(y, m - 1, 0)).getUTCDate()))).toISOString().slice(0, 10); };

/** El reporte que se envía al cliente: todo lo acumulado hasta una fecha, comparado con otro corte. Las dos fechas viven en la URL. */
@Component({
  selector: 'app-monthly-report-page',
  imports: [ButtonDirective, ChartComponent, DateFieldComponent, FieldComponent, FunnelComponent, IconComponent, InterestComponent, KpiComponent, PageHeaderComponent, RecommendationsComponent, ReportSheetComponent, SegmentedComponent, SkeletonComponent, StateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (sheet(); as v) { <app-report-sheet [report]="report()!" [view]="v" /> }
    <div class="grid grid-cols-[minmax(0,1fr)] gap-6" [class.print:hidden]="sheet()">
      <zc-page-header title="Reporte mensual" [subtitle]="period()">
        @if (canExport) { <button zcButton variant="outline" [disabled]="!report()" (click)="print()"><zc-icon name="s:download-minimalistic" [size]="16" />Guardar en PDF</button> }
      </zc-page-header>

      <div class="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[repeat(2,minmax(0,240px))]">
        <zc-field label="Fecha de corte" [error]="cutError()"><zc-date-field [max]="today" [timeZone]="zone" [value]="cutDraft()" (valueChange)="setCut($any($event))" /></zc-field>
        <zc-field label="Comparar con" [error]="beforeError()"><zc-date-field [max]="today" [timeZone]="zone" [value]="beforeDraft()" (valueChange)="setBefore($any($event))" /></zc-field>
      </div>

      @if (data.error(); as e) {
        <zc-state kind="error" icon="s:danger-circle" title="No se pudo cargar el reporte" [text]="asError(e).message" [reference]="asError(e).reference">
          <button zcButton variant="outline" (click)="data.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button>
        </zc-state>
      } @else if (report(); as r) {
        <section class="grid grid-cols-2 gap-4 sm:grid-cols-6 xl:grid-cols-5" aria-label="Indicadores acumulados" [attr.aria-busy]="data.isLoading() || null">
          @for (k of kpis(); track k.id) { <zc-kpi class="first:max-sm:col-span-2 sm:max-xl:col-span-2 sm:max-xl:nth-[-n+2]:col-span-3 [&_.text-caption]:flex-wrap [&_.text-caption]:whitespace-nowrap" [label]="k.label" [value]="k.value" [delta]="k.delta" [deltaLabel]="k.before" [icon]="k.icon" /> }
        </section>

        <section class="min-w-0 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="recorrido">
          <h2 id="recorrido" class="text-title-sm font-semibold">{{ funnelTitle() }}</h2>
          <p class="mb-4 text-body-sm text-muted">Del correo al canje, en personas. Entre paréntesis, el porcentaje al {{ fmt.date(r.anterior.fecha) }}</p>
          <app-funnel [steps]="funnel()" />
          <p class="mt-4 flex items-baseline justify-between gap-4 border-t border-border pt-4 text-body-sm"><span class="min-w-0"><span class="font-medium">Tasa de canje</span>&ngsp;<span class="text-muted">{{ conversion().note }}</span></span><strong class="num shrink-0 font-semibold">{{ conversion().value }}</strong></p>
        </section>

        @defer (on immediate) {
          <div class="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-2">
            <zc-chart kind="line" [title]="activityTitle()" [subtitle]="'Actividad por mes' + partial()" [data]="activity()" categoryLabel="Mes" [format]="format" />
            <zc-chart kind="line" [title]="'La base llegó a ' + fmt.number(r.registrados) + ' correos'" [subtitle]="'Registros acumulados al cierre de cada mes' + partial()" [data]="base()" categoryLabel="Mes" [format]="format" />
          </div>
        } @placeholder { <zc-skeleton variant="block" class="h-[360px]" /> }

        <div class="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
          <div class="grid min-w-0 gap-6">
            <section class="min-w-0 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="categorias">
              <h2 id="categorias" class="text-title-sm font-semibold">{{ categoryTitle() }}</h2><p class="mb-3 text-body-sm text-muted">Visitas y canjes por categoría</p>
              <app-interest [items]="r.categorias" />
            </section>
            <section class="min-w-0 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="segmentos">
              <h2 id="segmentos" class="text-title-sm font-semibold">Por segmento</h2><p class="mb-3 text-body-sm text-muted">Visitas y canjes según el segmento del participante</p>
              <app-interest [items]="r.segmentos" />
            </section>
          </div>
          <div class="grid min-w-0 gap-6">
            <section class="min-w-0 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="marcas">
              <div class="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div><h2 id="marcas" class="text-title-sm font-semibold">{{ brandTitle() }}</h2><p class="text-body-sm text-muted">{{ brandNote() }}</p></div>
                <zc-segmented label="Ordenar marcas por" size="sm" [options]="orders" [(value)]="order" />
              </div>
              <app-interest [items]="brands()" />
            </section>
            <section class="min-w-0 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="canjeados">
              <h2 id="canjeados" class="text-title-sm font-semibold">Los beneficios más canjeados</h2><p class="mb-3 text-body-sm text-muted">Cupones canjeados desde el inicio del programa</p>
              <ol class="m-0 grid list-none gap-1 p-0">
                @for (b of r.beneficios; track b.id) {
                  <li class="flex items-baseline justify-between gap-4 border-b border-border py-2 text-body-sm last:border-0">
                    <span class="min-w-0"><span class="font-medium">{{ b.titulo }}</span><span class="block text-caption text-muted">{{ b.marca }}</span></span>
                    <strong class="num font-semibold">{{ fmt.number(b.canjes) }}</strong>
                  </li>
                } @empty { <li class="py-3 text-body-sm text-muted">Aún no hay canjes en este periodo.</li> }
              </ol>
            </section>
          </div>
        </div>

        <app-recommendations [month]="r.fecha.slice(0, 7)" [saved]="r.recomendaciones" [previous]="r.recomendacionesPrevias" (savedChange)="data.set({ ...r, recomendaciones: $event })" />
      } @else { <div class="grid gap-6" aria-busy="true"><zc-skeleton variant="block" class="h-[128px]" /><zc-skeleton variant="block" class="h-[260px]" /><zc-skeleton variant="block" class="h-[360px]" /></div> }
    </div>`,
})
export class MonthlyReportPage implements HasUnsavedChanges {
  private readonly notes = viewChild(RecommendationsComponent);
  hasUnsavedChanges() { return this.notes()?.dirty() ?? false; }
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly doc = inject(DOCUMENT);
  private readonly program = inject(PROGRAM);
  readonly fmt = inject(FormatService);
  readonly canExport = inject(SessionService).can(MODULE, 'exportar');
  readonly today = this.fmt.today();
  readonly zone = this.program.region.zonaHoraria;

  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  /** Sin fechas válidas en la URL: hoy, comparado con un mes antes. */
  readonly cut = computed(() => { const v = this.params().get('corte') ?? ''; return isIsoDate(v) && v <= this.today ? v : this.today; });
  readonly before = computed(() => { const v = this.params().get('comparar') ?? ''; return isIsoDate(v) && v < this.cut() ? v : monthBefore(this.cut()); });
  // Lo que se está escribiendo: solo pasa a la URL cuando es una fecha que sirve.
  readonly cutDraft = linkedSignal(() => this.cut());
  readonly beforeDraft = linkedSignal(() => this.before());
  readonly cutError = computed(() => { const v = this.cutDraft(); return !isIsoDate(v) ? 'Escribe una fecha válida.' : v > this.today ? 'No puede ser una fecha futura.' : ''; });
  readonly beforeError = computed(() => { const v = this.beforeDraft(); return !isIsoDate(v) ? 'Escribe una fecha válida.' : v >= this.cut() ? 'Debe ser anterior a la fecha de corte.' : ''; });
  setCut(v: string | null) { this.cutDraft.set(v ?? ''); if (!this.cutError()) void this.go({ corte: v! }); }
  setBefore(v: string | null) { this.beforeDraft.set(v ?? ''); if (!this.beforeError()) void this.go({ comparar: v! }); }

  readonly data = httpResource<MonthlyReport>(() => ({ url: `${this.program.api.base}${moduleById(MODULE).path}/${this.cut()}`, params: { comparar: this.before() } }));
  /** Mientras llega otro corte se conserva el anterior. */
  readonly report = linkedSignal<MonthlyReport | undefined, MonthlyReport | undefined>({ source: () => (this.data.hasValue() ? this.data.value() : undefined), computation: (v, p) => v ?? p?.value });
  readonly period = computed(() => { const r = this.report(); return r ? `Del ${this.fmt.date(r.desde)} al ${this.fmt.date(r.fecha)}, comparado con el corte del ${this.fmt.date(r.anterior.fecha)}` : ''; });

  readonly kpis = computed(() => { const r = this.report(); return r ? KPIS.map(k => ({ ...k, value: this.fmt.number(r[k.id]), delta: change(r[k.id], r.anterior[k.id]), before: `vs. ${this.fmt.number(r.anterior[k.id])}` })) : []; });

  private pct(a: number, b: number) { return this.fmt.percent(rate(a, b)); }
  readonly funnel = computed<FunnelStep[]>(() => {
    const r = this.report(); if (!r) return []; const p = r.anterior;
    return [
      { label: 'Dejaron su correo', value: r.registrados },
      { label: 'Completaron el VIN', value: r.completos, note: `${this.pct(r.completos, r.registrados)} de los correos (${this.pct(p.completos, p.registrados)})` },
      { label: 'Visitaron un beneficio', value: r.visitaron, note: `${this.pct(r.visitaron, r.completos)} de los registros completos (${this.pct(p.visitaron, p.completos)})` },
      { label: 'Canjearon un cupón', value: r.canjearon, note: `${this.pct(r.canjearon, r.visitaron)} de quienes visitaron (${this.pct(p.canjearon, p.visitaron)})` },
    ];
  });
  /** Se cuenta en visitas y cupones, no en personas: por eso no es un paso del recorrido. Sin visitas no hay tasa que decir. */
  private ratio(c: { cupones: number; visitas: number }) { return c.visitas ? this.pct(c.cupones, c.visitas) : '—'; }
  readonly conversion = computed(() => { const r = this.report(); return r ? { value: this.ratio(r), note: `${this.fmt.number(r.cupones)} canjes en ${this.fmt.number(r.visitas)} visitas a beneficios (${this.ratio(r.anterior)})` } : { value: '', note: '' }; });
  readonly funnelTitle = computed(() => {
    const r = this.report(); const n = r ? r.registrados - r.completos : 0;
    return n ? `${this.fmt.number(n)} ${n === 1 ? 'persona no completó' : 'personas no completaron'} el VIN` : 'Del registro al canje';
  });

  readonly format = (v: number) => (typeof v === 'number' ? this.fmt.number(v) : '—');
  private readonly labels = computed(() => { const l = this.report()?.meses ?? []; const many = new Set(l.map(m => m.mes.slice(0, 4))).size > 1; return l.map(m => { const [name, year] = this.fmt.month(m.mes).split(' '); return name.slice(0, 3) + (many ? ` ${year.slice(2)}` : ''); }); });
  readonly activity = computed<ChartData | null>(() => { const l = this.report()?.meses; return l?.length ? { categories: this.labels(), series: [{ name: 'Registros', values: l.map(m => m.registros) }, { name: 'Visitas a beneficios', values: l.map(m => m.visitas) }, { name: 'Canjes', values: l.map(m => m.canjes) }] } : null; });
  readonly base = computed<ChartData | null>(() => { const l = this.report()?.meses; return l?.length ? { categories: this.labels(), series: [{ name: 'Base acumulada', values: l.map(m => m.acumulado) }] } : null; });
  /** El último mes no está completo: sin decirlo, parecería una caída. */
  readonly partial = computed(() => { const f = this.report()?.fecha; if (!f) return ''; const last = new Date(Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)), 0)).getUTCDate(); const day = Number(f.slice(8)); return day < last ? `. ${this.fmt.month(f.slice(0, 7)).split(' ')[0]} llega hasta el día ${day}` : ''; });
  readonly activityTitle = computed(() => { const l = this.report()?.meses ?? []; const max = l.reduce((a, b) => (b.registros > a.registros ? b : a), l[0]); return max?.registros ? `${this.fmt.month(max.mes)} tuvo más registros: ${this.fmt.number(max.registros)}` : 'Actividad por mes'; });

  readonly categoryTitle = computed(() => {
    const r = this.report(); const [a, b] = [...(r?.categorias ?? [])].sort((x, y) => y.canjes - x.canjes);
    return !r || !a?.canjes ? 'Por categoría' : a.canjes === b?.canjes ? `${a.nombre} y ${b.nombre} empatan en canjes` : `${a.nombre} reúne el ${this.pct(a.canjes, r.cupones)} de los canjes`;
  });
  readonly orders = [{ value: 'visitas' as const, label: 'Visitas' }, { value: 'canjes' as const, label: 'Canjes' }];
  readonly order = signal<'visitas' | 'canjes' | null>('visitas');
  readonly brands = computed(() => { const k = this.order() ?? 'visitas'; return [...(this.report()?.marcas ?? [])].sort((a, b) => b[k] - a[k]).slice(0, TOP); });
  readonly brandTitle = computed(() => (this.order() === 'canjes' ? 'Las marcas más canjeadas' : 'Las marcas más visitadas'));
  readonly brandNote = computed(() => { const n = this.report()?.marcas.length ?? 0; return n > TOP ? `Las primeras ${TOP} de ${n} marcas` : 'Visitas y canjes de cada marca'; });

  // El PDF lo hace el navegador: texto seleccionable y sin otra librería. Es otro documento, siempre en claro, que solo existe mientras se imprime.
  private readonly printing = signal(false);
  readonly sheet = computed<SheetView | null>(() => (this.printing() && this.report() ? {
    period: this.period(), kpis: this.kpis(), funnel: this.funnel(), funnelTitle: this.funnelTitle(), conversion: this.conversion(), activity: this.activity(), activityTitle: this.activityTitle(), base: this.base(), partial: this.partial(),
    categoryTitle: this.categoryTitle(), brands: this.brands(), brandTitle: this.brandTitle(), brandNote: this.brandNote(),
  } : null));
  private readonly app = inject(ApplicationRef);
  private restore: (() => void) | null = null;
  constructor() {
    const win = this.doc.defaultView!; const on = () => this.prepare(); const off = () => { this.restore?.(); this.restore = null; };
    win.addEventListener('beforeprint', on); win.addEventListener('afterprint', off);
    inject(DestroyRef).onDestroy(() => { win.removeEventListener('beforeprint', on); win.removeEventListener('afterprint', off); off(); });
  }
  private prepare() {
    const r = this.report(); if (this.restore || !r) return;
    const root = this.doc.documentElement; const dark = root.classList.contains('dark'); const title = this.doc.title;
    root.classList.remove('dark'); this.doc.title = `Reporte mensual ${this.program.nombre} ${r.fecha}`; root.style.setProperty('--pie', JSON.stringify(`${this.program.emisor ? `Generado por ${this.program.emisor} para ${this.program.cliente}` : this.program.nombre} · Corte al ${this.fmt.date(r.fecha)}`));
    this.printing.set(true);
    this.restore = () => { root.classList.toggle('dark', dark); this.doc.title = title; root.style.removeProperty('--pie'); this.printing.set(false); };
    // El navegador toma la hoja al terminar este evento: tiene que estar dibujada ya.
    this.app.tick();
  }
  print() { this.prepare(); this.doc.defaultView!.print(); }

  asError(e: unknown) { return e instanceof AppError ? e : new AppError(500, 'Algo falló de nuestro lado. Inténtalo de nuevo.', ''); }
  private async go(q: { corte?: string; comparar?: string }) {
    // Otro corte puede ser de otro mes: no se pierde lo escrito sin preguntar.
    if (this.notes() && !(await this.notes()!.leave())) { this.cutDraft.set(this.cut()); this.beforeDraft.set(this.before()); return; }
    await this.router.navigate([], { relativeTo: this.route, queryParams: q, queryParamsHandling: 'merge', replaceUrl: true });
  }
}
