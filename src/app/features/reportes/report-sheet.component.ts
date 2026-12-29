import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { ChartData } from '@zonacards/ui/charts';
import { FormatService } from '../../core/format/format.service';
import { FunnelComponent, FunnelStep } from '../../shared/ui/funnel.component';
import { LogoComponent } from '../../shared/ui/logo.component';
import { rate } from '../dashboard/dashboard.model';
import { InterestComponent } from './interest.component';
import { Interest, MonthlyReport } from './reporte-mensual.model';
import { SheetChartComponent } from './sheet-chart.component';

/** Lo que la página ya calculó: el PDF dice exactamente lo mismo que la pantalla. */
export interface SheetView {
  period: string; kpis: readonly { id: string; label: string; value: string; delta: number | null; before: string }[];
  funnel: readonly FunnelStep[]; funnelTitle: string; conversion: { value: string; note: string }; activity: ChartData | null; activityTitle: string; base: ChartData | null; partial: string;
  categoryTitle: string; brands: readonly Interest[]; brandTitle: string; brandNote: string;
}

/** El reporte como documento A4: compacto, con líneas en vez de tarjetas. Solo existe mientras se imprime. El pie de cada hoja está en styles.css. */
@Component({
  selector: 'app-report-sheet',
  imports: [FunnelComponent, InterestComponent, LogoComponent, SheetChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'documento hidden print:block' },
  template: `
    @let r = report(); @let v = view();
    <header class="mb-5 flex items-end justify-between gap-6 border-b border-border-strong pb-4">
      <div><h1 class="text-title font-semibold">Reporte mensual · {{ fmt.month(r.fecha.slice(0, 7)) }}</h1><p class="mt-1 text-body-sm text-muted">{{ v.period }}</p></div>
      <app-logo class="h-5 shrink-0" />
    </header>

    <dl class="hoja m-0 mb-6 grid grid-cols-5">
      @for (k of v.kpis; track k.id) {
        <div class="border-l border-border px-3 first:border-0 first:pl-0">
          <dt class="text-caption text-muted">{{ k.label }}</dt>
          <dd class="num m-0 mt-1 text-display-sm font-semibold">{{ k.value }}</dd>
          <dd class="num m-0 mt-0.5 text-caption text-muted">@if (k.delta !== null) { <strong class="font-semibold text-fg">{{ k.delta > 0 ? '+' : '' }}{{ fmt.percent(k.delta) }}</strong> } {{ k.before }}</dd>
        </div>
      }
    </dl>

    <section class="hoja mb-6">
      <h2 class="text-title-sm font-semibold">{{ v.funnelTitle }}</h2>
      <p class="mb-3 text-caption text-muted">Del correo al canje, en personas. Entre paréntesis, el porcentaje al {{ fmt.date(r.anterior.fecha) }}</p>
      <app-funnel class="block" [steps]="v.funnel" />
      <p class="mt-3 flex items-baseline justify-between gap-4 border-t border-border pt-3 text-body-sm"><span><span class="font-medium">Tasa de canje</span>&ngsp;<span class="text-caption text-muted">{{ v.conversion.note }}</span></span><strong class="num font-semibold">{{ v.conversion.value }}</strong></p>
    </section>

    @if (r.recomendaciones; as n) {
      <section class="mb-6 border-t border-border pt-5">
        <h2 class="mb-2 text-title-sm font-semibold">Recomendaciones</h2>
        <!-- Angular limpia lo que recibe innerHTML. -->
        <div class="app-prose break-words text-body-sm" [innerHTML]="n.texto"></div>
      </section>
    }

    <div class="hoja grid grid-cols-2 gap-6">
        @if (v.activity; as d) { <section class="min-w-0"><h2 class="text-title-sm font-semibold">{{ v.activityTitle }}</h2><p class="mb-2 text-caption text-muted">Actividad por mes{{ v.partial }}</p><app-sheet-chart [data]="d" /></section> }
        @if (v.base; as d) { <section class="flex min-w-0 flex-col"><h2 class="text-title-sm font-semibold">La base llegó a {{ fmt.number(r.registrados) }} correos</h2><p class="mb-2 text-caption text-muted">Registros acumulados al cierre de cada mes</p><app-sheet-chart class="mt-auto" [data]="d" /></section> }
    </div>

    <div class="hoja mt-6 grid grid-cols-2 gap-6">
      <section class="min-w-0"><h2 class="mb-2 text-title-sm font-semibold">Detalle por mes</h2>
        <table class="num w-full text-caption">
          <thead><tr class="border-b border-border-strong"><th class="py-1 text-left font-semibold">Mes</th><th class="text-right font-semibold">Registros</th><th class="text-right font-semibold">Base</th><th class="text-right font-semibold">Visitas</th><th class="text-right font-semibold">Canjes</th><th class="text-right font-semibold">Tasa</th></tr></thead>
          <tbody>@for (m of r.meses; track m.mes) { <tr class="border-b border-border last:border-0"><td class="py-1">{{ fmt.month(m.mes) }}</td><td class="text-right">{{ fmt.number(m.registros) }}</td><td class="text-right">{{ fmt.number(m.acumulado) }}</td><td class="text-right">{{ fmt.number(m.visitas) }}</td><td class="text-right">{{ fmt.number(m.canjes) }}</td><td class="text-right">{{ m.visitas ? fmt.percent(rate(m.canjes, m.visitas)) : '—' }}</td></tr> }</tbody>
        </table>
      </section>
      <section class="min-w-0"><h2 class="mb-2 text-title-sm font-semibold">Los beneficios más canjeados</h2>
        <table class="num w-full text-caption">
          <thead><tr class="border-b border-border-strong"><th class="py-1 text-left font-semibold">Beneficio</th><th class="text-left font-semibold">Marca</th><th class="text-right font-semibold">Canjes</th></tr></thead>
          <tbody>@for (b of r.beneficios; track b.id) { <tr class="border-b border-border last:border-0"><td class="py-1 pr-2">{{ b.titulo }}</td><td class="pr-2 text-muted">{{ b.marca }}</td><td class="text-right font-semibold">{{ fmt.number(b.canjes) }}</td></tr> } @empty { <tr><td colspan="3" class="py-1 text-muted">Aún no hay canjes en este periodo.</td></tr> }</tbody>
        </table>
      </section>
    </div>

    <div class="hoja mt-7 grid grid-cols-2 gap-6">
      <section class="min-w-0"><h2 class="text-title-sm font-semibold">{{ v.categoryTitle }}</h2><p class="mb-2 text-caption text-muted">Visitas y canjes por categoría</p><app-interest [items]="r.categorias" /></section>
      <section class="min-w-0"><h2 class="text-title-sm font-semibold">{{ v.brandTitle }}</h2><p class="mb-2 text-caption text-muted">{{ v.brandNote }}</p><app-interest [items]="v.brands" /></section>
    </div>

    <section class="hoja en-fila mt-7"><h2 class="text-title-sm font-semibold">Por segmento</h2><p class="mb-2 text-caption text-muted">Visitas y canjes según el segmento del participante</p><app-interest [items]="r.segmentos" /></section>`,
})
export class ReportSheetComponent {
  readonly fmt = inject(FormatService);
  readonly rate = rate;
  readonly report = input.required<MonthlyReport>();
  readonly view = input.required<SheetView>();
}
