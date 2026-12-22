import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BadgeComponent } from '@zonacards/ui/badge';
import { ButtonDirective } from '@zonacards/ui/button';
import { CheckboxComponent } from '@zonacards/ui/checkbox';
import { TimeFieldComponent } from '@zonacards/ui/time-field';
import { DAYS, DayHours } from './field-values';

/** Horario de la semana: se marca cada día que abre y se escriben sus horas. Un día nuevo copia las del anterior. */
@Component({
  selector: 'app-schedule-field',
  imports: [BadgeComponent, ButtonDirective, CheckboxComponent, TimeFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2' },
  template: `
    <div role="group" [id]="controlId()" tabindex="-1" class="@container grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 outline-none" [attr.aria-label]="label()" [attr.aria-describedby]="controlId() + '-ayuda'">
      <div class="grid gap-0.5"><p class="text-label font-medium">{{ label() }}</p><p class="text-caption text-muted" [id]="controlId() + '-ayuda'">{{ hint() }}</p></div>
      <ul class="m-0 grid list-none grid-cols-[minmax(0,1fr)] divide-y divide-border rounded-md border border-border p-0">
        @for (d of rows(); track d.dia) {
          <li class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1">
            <zc-checkbox class="w-32 shrink-0" [checked]="!!d.hours" (checkedChange)="toggle(d.dia, $event)">{{ d.label }}</zc-checkbox>
            <zc-badge class="shrink-0" [tone]="d.hours ? 'success' : 'neutral'">{{ d.hours ? 'Abierto' : 'Cerrado' }}</zc-badge>
            @if (d.hours; as h) {
              <div class="flex w-full min-w-0 items-center gap-2 pb-2 @md:ml-auto @md:w-auto @md:pb-0">
                <zc-time-field class="min-w-0 flex-1 @md:w-36 @md:flex-none" from="00:00" to="23:30" [fieldLink]="false" [ariaLabel]="d.label + ', abre'" [value]="h.abre" (valueChange)="set(d.dia, { abre: $event ?? '' })" />
                <span class="text-body-sm text-muted" aria-hidden="true">a</span>
                <zc-time-field class="min-w-0 flex-1 @md:w-36 @md:flex-none" from="00:00" to="23:30" [fieldLink]="false" [ariaLabel]="d.label + ', cierra'" [value]="h.cierra" (valueChange)="set(d.dia, { cierra: $event ?? '' })" />
              </div>
            }
          </li>
        }
      </ul>
      @if (uneven()) { <div><button type="button" zcButton variant="ghost" size="sm" (click)="same()">Copiar las horas del {{ first() }} al resto</button></div> }
    </div>
    @if (error()) { <p class="text-caption text-danger" role="alert">{{ error() }}</p> }`,
})
export class ScheduleFieldComponent {
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly controlId = input.required<string>();
  readonly error = input<string | null>(null);
  readonly value = input<readonly DayHours[]>([]);
  readonly valueChange = output<DayHours[]>();
  readonly rows = computed(() => DAYS.map(d => ({ ...d, hours: this.value().find(h => h.dia === d.dia) })));
  readonly uneven = computed(() => new Set(this.value().map(h => h.abre + h.cierra)).size > 1);
  readonly first = computed(() => DAYS.find(d => d.dia === this.value()[0]?.dia)?.label.toLowerCase());
  private emit(list: DayHours[]) { this.valueChange.emit(list.sort((a, b) => a.dia - b.dia)); }
  toggle(dia: number, on: boolean) {
    const rest = this.value().filter(h => h.dia !== dia); if (!on) { this.emit(rest); return; }
    const near = rest.filter(h => h.dia < dia).at(-1) ?? rest[0];
    this.emit([...rest, { dia, abre: near?.abre ?? '10:00', cierra: near?.cierra ?? '21:00' }]);
  }
  set(dia: number, patch: Partial<DayHours>) { this.emit(this.value().map(h => (h.dia === dia ? { ...h, ...patch } : h))); }
  same() { const { abre, cierra } = this.value()[0]; this.emit(this.value().map(h => ({ ...h, abre, cierra }))); }
}
