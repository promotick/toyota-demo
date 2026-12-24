import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, computed, inject, linkedSignal, signal } from '@angular/core';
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
import { moduleById } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { AppError } from '../../core/http/app-error';
import { FunnelComponent, FunnelStep } from '../../shared/ui/funnel.component';
import { LogoComponent } from '../../shared/ui/logo.component';
import { change, rate } from '../dashboard/dashboard.model';
import { InterestComponent } from './interest.component';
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
  imports: [ButtonDirective, ChartComponent, DateFieldComponent, FieldComponent, FunnelComponent, IconComponent, InterestComponent, KpiComponent, LogoComponent, PageHeaderComponent, SegmentedComponent, SkeletonComponent, StateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div class="hidden print:block"><app-logo class="h-6" /></div>
      <zc-page-header title="Reporte mensual" [subtitle]="period()">
        @if (canExport) { <button zcButton variant="outline" class="print:hidden" [disabled]="!report()" (click)="print()"><zc-icon name="s:download-minimalistic" [size]="16" />Guardar en PDF</button> }
      </zc-page-header>

      <div class="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[repeat(2,minmax(0,240px))] print:hidden">
        <zc-field label="Fecha de corte" [error]="cutError()"><zc-date-field [max]="today" [timeZone]="zone" [value]="cutDraft()" (valueChange)="setCut($any($event))" /></zc-field>
        <zc-field label="Comparar con" [error]="beforeError()"><zc-date-field [max]="today" [timeZone]="zone" [value]="beforeDraft()" (valueChange)="setBefore($any($event))" /></zc-field>
      </div>

      @if (data.error(); as e) {
        <zc-state kind="error" icon="s:danger-circle" title="No se pudo cargar el reporte" [text]="asError(e).message" [reference]="asError(e).reference">
          <button zcButton variant="outline" (click)="data.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button>
        </zc-state>
      } @else if (report(); as r) {
        <section class="indicadores hoja grid grid-cols-2 gap-4 sm:grid-cols-6 xl:grid-cols-5" aria-label="Indicadores acumulados" [attr.aria-busy]="data.isLoading() || null">
          @for (k of kpis(); track k.id) { <zc-kpi class="first:max-sm:col-span-2 sm:max-xl:col-span-2 sm:max-xl:nth-[-n+2]:col-span-3 [&_.text-caption]:flex-wrap [&_.text-caption]:whitespace-nowrap" [label]="k.label" [value]="k.value" [delta]="k.delta" [deltaLabel]="k.before" [icon]="k.icon" /> }
        </section>

        <section class="hoja min-w-0 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="recorrido">
          <h2 id="recorrido" class="text-title-sm font-semibold">{{ funnelTitle() }}</h2>
          <p class="mb-4 text-body-sm text-muted">Del correo al canje, en personas. Entre paréntesis, el porcentaje al {{ fmt.date(r.anterior.fecha) }}</p>
          <app-funnel [steps]="funnel()" />
        </section>

        @defer (on immediate) {
          <div class="columnas grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-2">
            <zc-chart class="hoja" kind="line" [title]="activityTitle()" [subtitle]="'Actividad por mes' + partial()" [data]="activity()" categoryLabel="Mes" [format]="format" />
            <zc-chart class="hoja" kind="line" [title]="'La base llegó a ' + fmt.number(r.registrados) + ' correos'" [subtitle]="'Registros acumulados al cierre de cada mes' + partial()" [data]="base()" categoryLabel="Mes" [format]="format" />
          </div>
        } @placeholder { <zc-skeleton variant="block" class="h-[360px]" /> }

        <!-- En pantalla, cada gráfico ya tiene su vista Datos. En el PDF no se puede cambiar de vista. -->
        <section class="hoja hidden print:block" aria-label="Detalle por mes">
          <h2 class="mb-3 text-title-sm font-semibold">Detalle por mes</h2>
          <table class="num w-full text-caption">
            <thead><tr class="border-b border-border text-left"><th class="py-1.5 font-semibold">Mes</th><th class="text-right font-semibold">Registros</th><th class="text-right font-semibold">Base acumulada</th><th class="text-right font-semibold">Visitas</th><th class="text-right font-semibold">Canjes</th></tr></thead>
            <tbody>@for (m of r.meses; track m.mes) { <tr class="border-b border-border"><td class="py-1.5">{{ fmt.month(m.mes) }}</td><td class="text-right">{{ fmt.number(m.registros) }}</td><td class="text-right">{{ fmt.number(m.acumulado) }}</td><td class="text-right">{{ fmt.number(m.visitas) }}</td><td class="text-right">{{ fmt.number(m.canjes) }}</td></tr> }</tbody>
          </table>
        </section>

        <div class="columnas grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
          <div class="grid min-w-0 gap-6">
            <section class="hoja min-w-0 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="categorias">
              <h2 id="categorias" class="text-title-sm font-semibold">{{ categoryTitle() }}</h2><p class="mb-3 text-body-sm text-muted">Visitas y canjes por categoría</p>
              <app-interest [items]="r.categorias" />
            </section>
            <section class="hoja min-w-0 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="segmentos">
              <h2 id="segmentos" class="text-title-sm font-semibold">Por segmento</h2><p class="mb-3 text-body-sm text-muted">Visitas y canjes según el segmento del participante</p>
              <app-interest [items]="r.segmentos" />
            </section>
          </div>
          <div class="grid min-w-0 gap-6">
            <section class="hoja min-w-0 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="marcas">
              <div class="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div><h2 id="marcas" class="text-title-sm font-semibold">{{ order() === 'canjes' ? 'Las marcas más canjeadas' : 'Las marcas más visitadas' }}</h2><p class="text-body-sm text-muted">{{ brandNote() }}</p></div>
                <zc-segmented class="print:hidden" label="Ordenar marcas por" size="sm" [options]="orders" [(value)]="order" />
              </div>
              <app-interest [items]="brands()" />
            </section>
            <section class="hoja min-w-0 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="canjeados">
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
      } @else { <div class="grid gap-6" aria-busy="true"><zc-skeleton variant="block" class="h-[128px]" /><zc-skeleton variant="block" class="h-[260px]" /><zc-skeleton variant="block" class="h-[360px]" /></div> }
    </div>`,
})
export class MonthlyReportPage {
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
  setCut(v: string | null) { this.cutDraft.set(v ?? ''); if (!this.cutError()) this.go({ corte: v! }); }
  setBefore(v: string | null) { this.beforeDraft.set(v ?? ''); if (!this.beforeError()) this.go({ comparar: v! }); }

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
  readonly brandNote = computed(() => { const n = this.report()?.marcas.length ?? 0; return n > TOP ? `Las primeras ${TOP} de ${n} marcas` : 'Visitas y canjes de cada marca'; });

  // El PDF lo hace el navegador: texto seleccionable y sin otra librería. Siempre en claro, aunque el panel esté en oscuro.
  private restore: (() => void) | null = null;
  constructor() {
    const win = this.doc.defaultView!; const on = () => this.prepare(); const off = () => { this.restore?.(); this.restore = null; };
    win.addEventListener('beforeprint', on); win.addEventListener('afterprint', off);
    inject(DestroyRef).onDestroy(() => { win.removeEventListener('beforeprint', on); win.removeEventListener('afterprint', off); off(); });
  }
  private prepare() {
    if (this.restore) return;
    const root = this.doc.documentElement; const dark = root.classList.contains('dark'); const title = this.doc.title;
    root.classList.remove('dark'); root.classList.add('imprimiendo'); this.doc.title = `Reporte mensual ${this.program.nombre} ${this.report()?.fecha ?? ''}`.trim();
    this.restore = () => { root.classList.toggle('dark', dark); root.classList.remove('imprimiendo'); this.doc.title = title; };
  }
  async print() {
    this.prepare();
    // Los gráficos se vuelven a dibujar en claro y al ancho de la hoja.
    await new Promise(r => setTimeout(r, 700));
    if (this.restore) this.doc.defaultView!.print();
  }

  asError(e: unknown) { return e instanceof AppError ? e : new AppError(500, 'Algo falló de nuestro lado. Inténtalo de nuevo.', ''); }
  private go(q: { corte?: string; comparar?: string }) { void this.router.navigate([], { relativeTo: this.route, queryParams: q, queryParamsHandling: 'merge', replaceUrl: true }); }
}
