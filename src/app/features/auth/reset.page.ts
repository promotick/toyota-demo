import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { PasswordFieldComponent, PasswordRulesComponent } from '@zonacards/ui/commerce';
import { passwordChecks } from '@zonacards/ui/core';
import { FieldComponent } from '@zonacards/ui/field';
import { ToastService } from '@zonacards/ui/toast';
import { SessionService } from '../../core/auth/session.service';
import { errorMessage } from '../../core/http/app-error';
import { AuthLayoutComponent } from './auth-layout.component';

@Component({
  selector: 'app-reset',
  imports: [AlertComponent, ButtonDirective, FieldComponent, PasswordFieldComponent, PasswordRulesComponent, AuthLayoutComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-auth-layout title="Crear contraseña">
      <form novalidate class="grid grid-cols-[minmax(0,1fr)] gap-4" (submit)="submit($event)">
        @if (failure()) { <zc-alert tone="danger" title="No se pudo guardar">{{ failure() }}</zc-alert> }
        <zc-field label="Contraseña nueva" [required]="true" [reserve]="false" [error]="tried() && !ok() ? 'Cumple todos los requisitos.' : null"><zc-password-field #pw [(value)]="clave" /></zc-field>
        <zc-password-rules [for]="pw" />
        <button type="submit" zcButton [disabled]="busy()">{{ busy() ? 'Guardando…' : 'Guardar contraseña' }}</button>
      </form>
    </app-auth-layout>`,
})
export class ResetPage {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  /** Código del enlace del correo. */
  readonly token = input('');
  readonly clave = signal('');
  readonly ok = computed(() => Object.values(passwordChecks(this.clave())).every(Boolean));
  readonly tried = signal(false);
  readonly busy = signal(false);
  readonly failure = signal('');
  async submit(e: Event) {
    e.preventDefault();
    this.tried.set(true);
    if (!this.ok()) return;
    this.busy.set(true); this.failure.set('');
    try {
      await this.session.resetPassword(this.token(), this.clave());
      this.toast.success('Contraseña guardada', { text: 'Ya puedes ingresar con ella.' });
      await this.router.navigateByUrl('/ingresar');
    } catch (err) { this.failure.set(errorMessage(err)); } finally { this.busy.set(false); }
  }
}
