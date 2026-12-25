import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ChartData } from '@zonacards/ui/charts';
import { FormatService } from '../../core/format/format.service';

const W = 336; const H = 170; const LEFT = 30; const RIGHT = 14; const TOP = 14; const BOTTOM = 18;
/** Primer valor redondo (por una potencia de 10) que cubre el máximo en cuatro tramos. */
export const niceStep = (max: number) => { const raw = Math.max(max, 4) / 4; const p = 10 ** Math.floor(Math.log10(raw)); return [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10].map(k => k * p).find(s => s >= raw && Number.isInteger(s)) ?? Math.ceil(raw); };

/** Gráfico de líneas para el PDF. El de pantalla se dibuja como imagen y sale borroso al imprimir; este es vectorial. Los datos van en la tabla de al lado. */
@Component({
  selector: 'app-sheet-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data().series.length > 1) {
      <p class="mb-1 flex flex-wrap gap-x-3 text-caption text-muted">
        @for (s of lines(); track s.name) { <span class="flex items-center gap-1.5"><span class="h-0.5 w-3 rounded-full" [style.background]="s.color"></span>{{ s.name }}</span> }
      </p>
    }
    <svg viewBox="0 0 336 170" class="block h-auto w-full" aria-hidden="true">
      @for (t of ticks(); track t.v) {
        <line [attr.x1]="left" [attr.x2]="right" [attr.y1]="t.y" [attr.y2]="t.y" [attr.stroke]="t.v ? 'var(--border)' : 'var(--border-strong)'" stroke-width=".75" />
        <text [attr.x]="left - 6" [attr.y]="t.y + 3" text-anchor="end" font-size="9" fill="var(--text-muted)">{{ fmt.number(t.v) }}</text>
      }
      @for (c of labels(); track $index) { <text [attr.x]="c.x" [attr.y]="bottom" text-anchor="middle" font-size="9" fill="var(--text-muted)">{{ c.text }}</text> }
      @for (s of lines(); track s.name) {
        <polyline [attr.points]="s.points" fill="none" [attr.stroke]="s.color" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" />
        <circle [attr.cx]="s.x" [attr.cy]="s.y" r="3" [attr.fill]="s.color" stroke="var(--surface)" stroke-width="1.5" />
        @if (lines().length === 1) { <text [attr.x]="s.x" [attr.y]="s.y - 7" text-anchor="end" font-size="10" font-weight="600" fill="var(--text)">{{ fmt.number(s.last) }}</text> }
      }
    </svg>`,
})
export class SheetChartComponent {
  readonly fmt = inject(FormatService);
  readonly data = input.required<ChartData>();
  readonly left = LEFT; readonly right = W - RIGHT; readonly bottom = H - 4;
  private readonly step = computed(() => niceStep(Math.max(0, ...this.data().series.flatMap(s => s.values.map(Number)))));
  private x(i: number) { const n = this.data().categories.length; return n > 1 ? LEFT + 8 + (i * (W - LEFT - RIGHT - 16)) / (n - 1) : W / 2; }
  private y(v: number) { return H - BOTTOM - (v / (this.step() * 4)) * (H - TOP - BOTTOM); }
  readonly ticks = computed(() => [0, 1, 2, 3, 4].map(i => ({ v: i * this.step(), y: this.y(i * this.step()) })));
  /** Como máximo doce meses con nombre; con más, se saltan los intermedios y siempre queda el último. */
  readonly labels = computed(() => { const l = this.data().categories; const every = Math.ceil(l.length / (l.some(c => String(c).length > 4) ? 8 : 12)); return l.map((c, i) => ({ text: String(c), x: this.x(i), i })).filter(c => (l.length - 1 - c.i) % every === 0); });
  readonly lines = computed(() => this.data().series.map((s, k) => {
    const v = s.values.map(Number); const i = v.length - 1;
    return { name: s.name, color: `var(--chart-${k + 1})`, points: v.map((n, j) => `${this.x(j).toFixed(1)},${this.y(n).toFixed(1)}`).join(' '), x: this.x(i), y: this.y(v[i]), last: v[i] };
  }));
}
