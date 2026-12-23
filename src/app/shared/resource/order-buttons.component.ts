import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent } from '@zonacards/ui/icon';

/** Subir, bajar y quitar un elemento de una lista con orden. Sin arrastrar: sirve igual con mouse, dedo o teclado. */
@Component({
  selector: 'app-order-buttons',
  imports: [ButtonDirective, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex shrink-0 gap-1' },
  template: `
    @if (count() > 1) {
    <button type="button" zcButton variant="ghost" size="sm" class="w-9 px-0!" data-move="-1" [disabled]="index() === 0" [attr.aria-label]="'Subir ' + name()" (click)="move.emit(-1)"><zc-icon name="l:arrow-up" [size]="16" /></button>
    <button type="button" zcButton variant="ghost" size="sm" class="w-9 px-0!" data-move="1" [disabled]="index() === count() - 1" [attr.aria-label]="'Bajar ' + name()" (click)="move.emit(1)"><zc-icon name="l:arrow-down" [size]="16" /></button>
    }
    <button type="button" zcButton variant="ghost" size="sm" class="w-9 px-0!" [attr.aria-label]="'Quitar ' + name()" (click)="remove.emit()"><zc-icon name="s:trash-bin-trash" [size]="16" /></button>`,
})
export class OrderButtonsComponent {
  /** «paso 2»: completa el nombre de cada botón. */
  readonly name = input.required<string>();
  readonly index = input.required<number>();
  readonly count = input.required<number>();
  readonly move = output<-1 | 1>();
  readonly remove = output<void>();
}

/** Intercambia un elemento con su vecino. */
export function swap<T>(list: readonly T[], i: number, d: -1 | 1): T[] { const out = [...list]; const j = i + d; if (j < 0 || j >= out.length) return out; [out[i], out[j]] = [out[j], out[i]]; return out; }
/** El foco sigue al elemento movido; en un extremo, su botón queda apagado y se usa el otro. */
export function focusMove(row: Element | undefined, d: -1 | 1) { const at = (n: number) => row?.querySelector<HTMLButtonElement>(`[data-move="${n}"]:not([disabled])`); (at(d) ?? at(-d))?.focus(); }
