import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonDirective } from '@zonacards/ui/button';
import { ChartComponent } from '@zonacards/ui/charts';
import { addMonths, formatDate, isoToDate, startOfMonth } from '@zonacards/ui/core';
import { FieldComponent } from '@zonacards/ui/field';
import { IconComponent, IconName } from '@zonacards/ui/icon';
import { KpiComponent } from '@zonacards/ui/kpi';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { SelectComponent } from '@zonacards/ui/select';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { AppError } from '../../core/http/app-error';

export type Metric = 'participantes' | 'beneficios' | 'visitas';
export type DashboardData = Record<Metric, number>;
export interface DailyData extends Record<Metric, number[]> { dias: number[] }

const METRICS: readonly { id: Metric; label: string; icon: IconName; unit: string }[] = [
  { id: 'participantes', label: 'Participantes', icon: 's:users-group-rounded', unit: 'participantes registrados' },
  { id: 'beneficios', label: 'Beneficios', icon: 's:gift', unit: 'beneficios canjeados' },
  { id: 'visitas', label: 'Visitas', icon: 's:eye', unit: 'visitas' },
];

/** Resumen del mes: cada indicador elige la serie diaria del gráfico. Mes e indicador viven en la URL. */
@Component({
  selector: 'app-dashboard',
  imports: [ButtonDirective, ChartComponent, FieldComponent, IconComponent, KpiComponent, PageHeaderComponent, SelectComponent, SkeletonComponent, StateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid grid-cols-[minmax(0,1fr)] gap-6">
      <zc-page-header title="Dashboard" [subtitle]="'Resumen de ' + monthLabel().toLowerCase()" />
      <zc-field label="Mes" class="w-full max-w-[280px]" [reserve]="false">
        <zc-select [options]="months" [searchable]="false" [value]="month()" (valueChange)="go({ mes: $any($event) })" />
      </zc-field>

      @if (totals.error(); as e) {
        <zc-state kind="error" icon="s:danger-circle" title="No se pudo cargar el resumen" [text]="asError(e).message" [reference]="asError(e).reference">
          <button zcButton variant="outline" (click)="totals.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button>
        </zc-state>
      } @else {
        <section class="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-3" aria-label="Indicadores del mes" [attr.aria-busy]="!shown() || null">
          @for (m of metrics; track m.id) {
            @if (shown(); as d) {
              <zc-kpi [label]="m.label" [value]="fmt.number(d[m.id])" [icon]="m.icon" [filter]="true" [pressed]="metric() === m.id" (pressedChange)="go({ ver: m.id })" />
            } @else { <zc-skeleton variant="block" class="h-[104px]" /> }
          }
        </section>
      }

      @defer (on viewport) {
        <zc-chart kind="stacked" [title]="headline()" [subtitle]="unitLabel() + ' por día · ' + monthLabel().toLowerCase()" [data]="chart()" categoryLabel="Día"
          [loading]="daily.isLoading()" [error]="!!daily.error()" [reference]="daily.error() ? asError(daily.error()).reference : ''" (retry)="daily.reload()" />
      } @placeholder { <zc-skeleton variant="block" class="h-[360px]" /> }
    </div>`,
})
export class DashboardPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(PROGRAM).api.base;
  readonly fmt = inject(FormatService);
  readonly metrics = METRICS;
  private readonly current = startOfMonth(this.fmt.today());
  /** Últimos 12 meses: no se ofrecen meses futuros. */
  readonly months = Array.from({ length: 12 }, (_, i) => addMonths(this.current, -i)).map(d => ({ value: d.slice(0, 7), label: this.name(d) }));
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly month = computed(() => { const m = this.params().get('mes'); return this.months.some(x => x.value === m) ? m! : this.months[0].value; });
  readonly metric = computed<Metric>(() => METRICS.find(m => m.id === this.params().get('ver'))?.id ?? 'visitas');
  readonly monthLabel = computed(() => this.name(this.month() + '-01'));
  readonly unitLabel = computed(() => { const u = METRICS.find(m => m.id === this.metric())!.unit; return u[0].toUpperCase() + u.slice(1); });

  readonly totals = httpResource<DashboardData>(() => `${this.api}/obtenerDashboard/${this.month()}`);
  readonly daily = httpResource<DailyData>(() => `${this.api}/obtenerGraficoVisitas/${this.month()}`);
  readonly shown = linkedSignal<DashboardData | undefined, DashboardData | undefined>({ source: () => (this.totals.hasValue() ? this.totals.value() : undefined), computation: (v, p) => v ?? p?.value });

  private readonly serie = computed(() => (this.daily.hasValue() ? this.daily.value()[this.metric()] : []));
  readonly chart = computed(() => (this.daily.hasValue() && this.serie().some(Boolean) ? { categories: this.daily.value().dias.map(String), series: [{ name: this.unitLabel(), values: this.serie() }] } : null));
  /** El título dice la conclusión del gráfico, no el nombre de la métrica. */
  readonly headline = computed(() => {
    const s = this.serie(); const max = Math.max(0, ...s);
    if (!max) return `Sin ${METRICS.find(m => m.id === this.metric())!.unit} este mes`;
    return `El ${s.indexOf(max) + 1} de ${this.monthLabel().split(' ')[0].toLowerCase()} tuvo el máximo: ${this.fmt.number(max)}`;
  });
  private name(iso: string) { return formatDate(isoToDate(iso), 'month', { timeZone: 'UTC' }); }
  asError(e: unknown) { return e instanceof AppError ? e : new AppError(500, 'Algo falló de nuestro lado. Inténtalo de nuevo.', ''); }
  go(q: { mes?: string; ver?: Metric }) { void this.router.navigate([], { relativeTo: this.route, queryParams: q, queryParamsHandling: 'merge', replaceUrl: true }); }
}
