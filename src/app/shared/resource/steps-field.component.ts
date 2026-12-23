import { LiveAnnouncer } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormControl } from '@angular/forms';
import { ButtonDirective } from '@zonacards/ui/button';
import { InputDirective } from '@zonacards/ui/field';
import { IconComponent } from '@zonacards/ui/icon';
import { OrderButtonsComponent, focusMove, swap } from './order-buttons.component';
import { FieldDef } from './resource.model';
import { toSteps } from './rich-text';

interface Step { id: number; text: string }

/** Pasos numerados. Valor: lista de textos, sin los que quedaron en blanco. Enter agrega el siguiente y pegar varias líneas crea un paso por línea. */
@Component({
  selector: 'app-steps-field',
  imports: [ButtonDirective, IconComponent, InputDirective, OrderButtonsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2' },
  template: `
    <div class="flex items-baseline justify-between gap-3"><span class="text-body-sm font-medium" [id]="controlId() + '-l'">{{ field().label }}</span><span class="num text-caption text-muted">{{ filled() }}/{{ max() }}</span></div>
    <ol [id]="controlId()" tabindex="-1" class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-2 p-0 outline-none" [attr.aria-labelledby]="controlId() + '-l'">
      @for (s of steps(); track s.id) {
        <li class="step flex min-w-0 flex-wrap items-start justify-end gap-x-3 gap-y-1">
          <span class="num mt-1.5 grid size-7 shrink-0 place-items-center rounded-full bg-surface-2 text-body-sm font-semibold" aria-hidden="true">{{ $index + 1 }}</span>
          <textarea zcInput rows="1" class="field-sizing-content min-h-(--shape-field-h)! min-w-0 flex-1 basis-40 resize-none!" [attr.maxlength]="field().maxLength ?? null" [attr.aria-label]="'Paso ' + ($index + 1)" [attr.aria-invalid]="error() ? true : null" [placeholder]="$first ? 'Ej. Muestra tu cupón antes de pagar.' : ''"
            [value]="s.text" (input)="write(s, $any($event.target).value)" (keydown.enter)="$event.preventDefault(); add($index + 1)" (paste)="paste($event, $index)" (blur)="list().markAsTouched()"></textarea>
          <!-- Con un solo paso no hay nada que ordenar ni que quitar. -->
          @if (steps().length > 1) { <app-order-buttons class="max-sm:basis-full max-sm:justify-end" [name]="'paso ' + ($index + 1)" [index]="$index" [count]="steps().length" (move)="move($index, $event)" (remove)="remove($index)" /> }
        </li>
      }
    </ol>
    <div><button type="button" zcButton variant="outline" size="sm" [disabled]="steps().length >= max()" (click)="add(steps().length)"><zc-icon name="s:add" [size]="16" />Agregar paso</button></div>
    @if (error()) { <p class="text-caption text-danger" role="alert">{{ error() }}</p> } @else if (field().hint) { <p class="text-caption text-muted">{{ field().hint }}</p> }`,
})
export class StepsFieldComponent implements OnInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly live = inject(LiveAnnouncer);
  private seq = 0;
  readonly field = input.required<FieldDef>();
  readonly controlId = input.required<string>();
  readonly error = input<string | null>(null);
  readonly list = input.required<FormControl<unknown>>();
  readonly max = computed(() => this.field().max ?? 10);
  readonly steps = signal<Step[]>([]);
  readonly filled = computed(() => this.steps().filter(s => s.text.trim()).length);
  private step(text = ''): Step { return { id: ++this.seq, text }; }

  /** Vacío muestra el primer paso en blanco: se puede escribir de inmediato. */
  ngOnInit() { const v = toSteps(this.list().value); this.steps.set((v.length ? v : ['']).map(x => this.step(x))); }
  private push(next: Step[]) { this.steps.set(next); this.list().setValue(toSteps(next.map(s => s.text))); this.list().markAsDirty(); }
  write(s: Step, text: string) { this.push(this.steps().map(x => (x.id === s.id ? { ...x, text } : x))); }
  add(at: number) {
    const next = this.steps()[at];
    // Ya hay un paso en blanco ahí: se usa ese.
    if (next && !next.text.trim()) { this.focus(at); return; }
    if (this.steps().length >= this.max()) return;
    this.push([...this.steps().slice(0, at), this.step(), ...this.steps().slice(at)]); this.focus(at);
  }
  move(i: number, d: -1 | 1) { this.push(swap(this.steps(), i, d)); void this.live.announce(`Ahora es el paso ${i + d + 1}`); setTimeout(() => focusMove(this.rows()[i + d], d)); }
  remove(i: number) { const next = this.steps().filter((_, n) => n !== i); this.push(next.length ? next : [this.step()]); this.focus(Math.min(i, this.steps().length - 1)); }
  paste(e: ClipboardEvent, i: number) {
    const lines = toSteps(e.clipboardData?.getData('text/plain')); if (lines.length < 2) return;
    e.preventDefault(); const now = this.steps(); const room = this.max() - now.length + (now[i].text.trim() ? 0 : 1);
    const added = lines.slice(0, room).map(x => this.step(x.slice(0, this.field().maxLength)));
    this.push([...now.slice(0, now[i].text.trim() ? i + 1 : i), ...added, ...now.slice(i + 1)]);
    void this.live.announce(added.length < lines.length ? `Se agregaron ${added.length} de ${lines.length} pasos: el máximo es ${this.max()}` : `Se agregaron ${added.length} pasos`);
  }
  private rows() { return this.host.nativeElement.querySelectorAll<HTMLElement>('.step'); }
  private focus(i: number) { setTimeout(() => this.rows()[i]?.querySelector('textarea')?.focus()); }
}
