import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ButtonDirective } from '@zonacards/ui/button';
import { CheckboxComponent } from '@zonacards/ui/checkbox';
import { OverlayComponent } from '@zonacards/ui/overlay';
import { SessionService } from '../../core/auth/session.service';
import { FormatService } from '../../core/format/format.service';

export interface DependentLine { module: string; total: number; name: string; /** Solo se oculta: no se elige. */ hides?: boolean }
interface Request { title: string; confirmLabel: string; lines: DependentLine[]; answer: (also: string[] | null) => void }

/** Confirma una desactivación que deja registros activos colgando: dice cuáles y permite desactivarlos también. Nada viene marcado. */
@Component({
  selector: 'app-state-dialog',
  imports: [ButtonDirective, CheckboxComponent, OverlayComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <zc-modal [title]="request()?.title ?? ''" dialogRole="alertdialog" [open]="open()" (openChange)="$event ? null : answer(false)">
      @if (request(); as r) {
        @if (hidden(); as text) { <p class="text-body-sm">{{ text }}</p><p class="mt-2 text-body-sm text-muted">No cambian de estado: al reactivar este registro vuelven a mostrarse solos.</p> }
        @if (optional().length) { <p class="text-body-sm text-muted">Hay registros que dependen de esto y seguirán activos, salvo que los marques.</p>
        <ul class="m-0 mt-4 grid list-none gap-3 p-0">
          @for (l of optional(); track l.module) {
            <li>
              @if (session.can(l.module, 'editar')) { <zc-checkbox [checked]="also().includes(l.module)" (checkedChange)="mark(l.module, $event)">Desactivar también {{ fmt.number(l.total) }} {{ l.name }}</zc-checkbox> }
              @else { {{ fmt.number(l.total) }} {{ l.name }} }
            </li>
          }
        </ul> }
        @if (also().length) { <p class="mt-4 text-body-sm text-muted">Si después reactivas este registro, los demás se activan por separado.</p> }
      }
      <div zcOverlayFooter>
        <button type="button" zcButton variant="outline" (click)="answer(false)">Cancelar</button>
        <button type="button" zcButton (click)="answer(true)">{{ request()?.confirmLabel }}</button>
      </div>
    </zc-modal>`,
})
export class StateDialogComponent {
  readonly session = inject(SessionService);
  readonly fmt = inject(FormatService);
  readonly request = signal<Request | null>(null);
  readonly open = signal(false);
  readonly also = signal<string[]>([]);
  readonly optional = computed(() => (this.request()?.lines ?? []).filter(l => !l.hides));
  readonly hidden = computed(() => {
    const list = (this.request()?.lines ?? []).filter(l => l.hides); if (!list.length) return '';
    return `${list.map(l => `${this.fmt.number(l.total)} ${l.name}`).join(' y ')} ${list.length === 1 && list[0].total === 1 ? 'dejará' : 'dejarán'} de mostrarse a los participantes.`;
  });

  /** Módulos que también se desactivan, o `null` si se cancela. */
  ask(title: string, confirmLabel: string, lines: DependentLine[]): Promise<string[] | null> {
    this.request()?.answer(null); this.also.set([]);
    return new Promise(answer => { this.request.set({ title, confirmLabel, lines, answer }); this.open.set(true); });
  }
  mark(module: string, on: boolean) { this.also.update(a => (on ? [...a.filter(x => x !== module), module] : a.filter(x => x !== module))); }
  answer(ok: boolean) {
    if (!this.open()) return;
    this.open.set(false); this.request()?.answer(ok ? this.also() : null);
  }
}
