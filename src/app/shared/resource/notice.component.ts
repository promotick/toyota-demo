import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { ToastService } from '@zonacards/ui/toast';
import { ConfirmService } from '@zonacards/ui/unsaved';
import { SessionService } from '../../core/auth/session.service';
import { errorMessage } from '../../core/http/app-error';
import { ResourceApi } from './resource-api.service';
import { NoticeDef, Row } from './resource.model';
import { RESOURCE_LOOKUP } from './sheet-links';

/** Aviso de una ficha. Si lo resuelve activar otro registro, trae el botón; sin permiso, dice a quién pedírselo. */
@Component({
  selector: 'app-notice',
  imports: [AlertComponent, ButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <zc-alert [tone]="notice().tone" [title]="notice().title">
      {{ notice().text(row()) }}
      @if (fix(); as f) {
        @if (allowed()) { <div class="mt-3"><button type="button" zcButton variant="outline" size="sm" [disabled]="busy()" (click)="activate()">{{ f.label }}</button></div> }
        @else { {{ f.denied }} }
      }
    </zc-alert>`,
})
export class NoticeComponent {
  private readonly session = inject(SessionService);
  private readonly api = inject(ResourceApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly lookup = inject(RESOURCE_LOOKUP);
  readonly notice = input.required<NoticeDef>();
  readonly row = input.required<Row>();
  readonly fixed = output<void>();
  readonly busy = signal(false);
  readonly fix = computed(() => this.notice().activate);
  readonly allowed = computed(() => { const f = this.fix(); return !!f && typeof this.row()[f.id] === 'number' && this.session.can(f.module, 'editar'); });

  async activate() {
    const f = this.fix(); if (!f || this.busy()) return;
    const id = this.row()[f.id] as number; const name = String(this.row()[f.name] ?? '');
    if (!(await this.confirm.ask({ title: `¿${f.label} «${name}»?`, text: f.effect, confirmLabel: f.label, cancelLabel: 'Cancelar', confirmVariant: 'primary' }))) return;
    this.busy.set(true);
    try {
      const def = await this.lookup(f.module); if (!def) return;
      await this.api.toggle(def, id, true); this.toast.success(`Se activó «${name}»`); this.fixed.emit();
    } catch (e) { this.toast.error('No se pudo activar', { text: errorMessage(e) }); } finally { this.busy.set(false); }
  }
}
