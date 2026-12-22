import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { ButtonDirective } from '@zonacards/ui/button';
import { FieldComponent, InputDirective } from '@zonacards/ui/field';
import { OverlayComponent } from '@zonacards/ui/overlay';

export const REASON_MAX = 200;
interface Request { title: string; note: string; confirmLabel: string; answer: (reason: string | null) => void }

/** Confirma algo que no se puede deshacer y pide el motivo, que queda en el registro. */
@Component({
  selector: 'app-cancel-dialog',
  imports: [ButtonDirective, FieldComponent, InputDirective, OverlayComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <zc-modal [title]="request()?.title ?? ''" dialogRole="alertdialog" [open]="open()" (openChange)="$event ? null : close(null)">
      <p class="mb-4 text-body-sm text-muted">{{ request()?.note }} No se puede deshacer.</p>
      <zc-field label="Motivo" [required]="true" hint="Queda en el registro de cambios." [error]="tried() && !reason() ? 'Escribe el motivo.' : null" [counter]="reason().length + '/' + max">
        <textarea zcInput rows="3" [attr.maxlength]="max" [value]="text()" (input)="text.set($any($event.target).value)"></textarea>
      </zc-field>
      <div zcOverlayFooter>
        <button type="button" zcButton variant="outline" (click)="close(null)">Cancelar</button>
        <button type="button" zcButton variant="danger" (click)="confirm()">{{ request()?.confirmLabel }}</button>
      </div>
    </zc-modal>`,
})
export class CancelDialogComponent {
  readonly max = REASON_MAX;
  readonly request = signal<Request | null>(null);
  readonly open = signal(false);
  readonly text = signal('');
  readonly tried = signal(false);
  readonly reason = computed(() => this.text().trim());

  /** El motivo, o `null` si se desiste. */
  ask(title: string, note: string, confirmLabel: string): Promise<string | null> {
    this.request()?.answer(null); this.text.set(''); this.tried.set(false);
    return new Promise(answer => { this.request.set({ title, note, confirmLabel, answer }); this.open.set(true); });
  }
  confirm() { this.tried.set(true); if (this.reason()) this.close(this.reason()); }
  close(reason: string | null) { if (!this.open()) return; this.open.set(false); this.request()?.answer(reason); }
}
