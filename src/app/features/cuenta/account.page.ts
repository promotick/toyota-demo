import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { PasswordFieldComponent, PasswordRulesComponent } from '@zonacards/ui/commerce';
import { passwordChecks } from '@zonacards/ui/core';
import { DescriptionListComponent } from '@zonacards/ui/description-list';
import { FieldComponent, InputDirective } from '@zonacards/ui/field';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { ToastService } from '@zonacards/ui/toast';
import { SessionService } from '../../core/auth/session.service';
import { AppError, errorMessage } from '../../core/http/app-error';

@Component({
  selector: 'app-account',
  imports: [AlertComponent, ButtonDirective, DescriptionListComponent, FieldComponent, InputDirective, PageHeaderComponent, PasswordFieldComponent, PasswordRulesComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto grid w-full max-w-(--content-narrow) grid-cols-[minmax(0,1fr)] gap-6">
      <zc-page-header title="Mi cuenta" />
      <section class="rounded-lg border border-border bg-surface p-4 md:p-6" aria-label="Tus datos"><zc-description-list [items]="data()" /></section>
      <section class="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-lg border border-border bg-surface p-4 md:p-6" aria-labelledby="clave">
        <h2 id="clave" class="text-title-sm font-semibold">Cambiar contraseña</h2>
        <form novalidate class="grid max-w-[420px] grid-cols-[minmax(0,1fr)] gap-4" (submit)="submit($event)">
          @if (failure()) { <zc-alert tone="danger" title="No se pudo cambiar">{{ failure() }}</zc-alert> }
          <input type="email" class="hidden" autocomplete="username" [value]="session.user()?.correo ?? ''" readonly tabindex="-1" aria-hidden="true" />
          <zc-field label="Contraseña actual" [required]="true" [reserve]="false" [error]="currentError()"><input zcInput #cur type="password" autocomplete="current-password" [value]="actual()" (input)="actual.set(cur.value)" /></zc-field>
          <zc-field label="Contraseña nueva" [required]="true" [reserve]="false" [error]="tried() && !ok() ? 'Cumple todos los requisitos.' : null"><zc-password-field #pw [(value)]="nueva" /></zc-field>
          <zc-password-rules [for]="pw" />
          <button type="submit" zcButton class="justify-self-start" [disabled]="busy()">{{ busy() ? 'Guardando…' : 'Cambiar contraseña' }}</button>
        </form>
      </section>
    </div>`,
})
export class AccountPage {
  readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  readonly data = computed(() => { const u = this.session.user(); return u ? [{ term: 'Nombre', value: u.nombre }, { term: 'Correo', value: u.correo }, { term: 'Rol', value: u.rol.nombre }] : []; });
  readonly actual = signal('');
  readonly nueva = signal('');
  readonly tried = signal(false);
  readonly busy = signal(false);
  readonly failure = signal('');
  private readonly serverCurrent = signal('');
  readonly ok = computed(() => Object.values(passwordChecks(this.nueva())).every(Boolean));
  readonly currentError = computed(() => (this.tried() && !this.actual() ? 'Escribe tu contraseña actual.' : this.serverCurrent() || null));
  async submit(e: Event) {
    e.preventDefault();
    this.tried.set(true); this.serverCurrent.set(''); this.failure.set('');
    if (!this.actual() || !this.ok()) return;
    this.busy.set(true);
    try {
      await this.session.changePassword(this.actual(), this.nueva());
      this.actual.set(''); this.nueva.set(''); this.tried.set(false);
      this.toast.success('Contraseña cambiada', { text: 'Úsala la próxima vez que ingreses.' });
    } catch (err) {
      const field = err instanceof AppError ? err.fieldErrors['actual'] : '';
      if (field) this.serverCurrent.set(field); else this.failure.set(errorMessage(err));
    } finally { this.busy.set(false); }
  }
}
