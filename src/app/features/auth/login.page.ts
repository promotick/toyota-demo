import { ChangeDetectionStrategy, Component, ElementRef, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { fieldError, focusFirstInvalid } from '@zonacards/ui/core';
import { FieldComponent, InputDirective } from '@zonacards/ui/field';
import { environment } from '../../../environments/environment';
import { safeReturnUrl } from '../../core/auth/guards';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { errorMessage } from '../../core/http/app-error';
import { AuthLayoutComponent } from './auth-layout.component';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, AlertComponent, ButtonDirective, FieldComponent, InputDirective, AuthLayoutComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-auth-layout title="Ingresar" [text]="'Administrador de ' + program.nombre">
      <form [formGroup]="form" novalidate class="grid grid-cols-[minmax(0,1fr)] gap-4" (ngSubmit)="submit()">
        @if (failure()) { <zc-alert tone="danger" title="No pudimos ingresar">{{ failure() }}</zc-alert> }
        <zc-field label="Correo" [reserve]="false" [error]="correoError()"><input zcInput type="email" formControlName="correo" autocomplete="username" inputmode="email" /></zc-field>
        <zc-field label="Contraseña" [reserve]="false" [error]="claveError()"><input zcInput type="password" formControlName="clave" autocomplete="current-password" /></zc-field>
        <button type="submit" zcButton [disabled]="busy()" [attr.aria-busy]="busy() || null">{{ busy() ? 'Ingresando…' : 'Ingresar' }}</button>
        <a routerLink="/recuperar" class="inline-flex min-h-target-sm items-center justify-self-center text-body-sm text-fg underline underline-offset-2">Olvidé mi contraseña</a>
      </form>
      @if (demoUsers().length) {
        <section class="grid gap-2 border-t border-border pt-4" aria-labelledby="demo">
          <h2 id="demo" class="text-body-sm font-medium">Demo: entra con un rol de prueba</h2>
          <div class="flex flex-wrap gap-2">
            @for (u of demoUsers(); track u.correo) { <button type="button" zcButton variant="outline" size="sm" [disabled]="busy()" (click)="useDemo(u)">{{ u.rol }}</button> }
          </div>
        </section>
      }
    </app-auth-layout>`,
})
export class LoginPage {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly program = inject(PROGRAM);
  /** Página a la que se vuelve después de ingresar. */
  readonly volver = input<string>();
  readonly form = inject(NonNullableFormBuilder).group({ correo: ['', [Validators.required, Validators.email]], clave: ['', Validators.required] });
  readonly correoError = fieldError(this.form.controls.correo);
  readonly claveError = fieldError(this.form.controls.clave);
  readonly busy = signal(false);
  readonly failure = signal('');
  readonly demoUsers = signal<readonly { rol: string; correo: string; clave: string }[]>([]);

  constructor() {
    // Producción no incluye este archivo: la condición es constante y el import se elimina al compilar.
    void environment.demo?.users().then(u => this.demoUsers.set(u));
  }
  useDemo(u: { correo: string; clave: string }) { this.form.setValue({ correo: u.correo, clave: u.clave }); void this.submit(); }
  async submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid) { void focusFirstInvalid(this.host.nativeElement); return; }
    this.busy.set(true); this.failure.set('');
    const { correo, clave } = this.form.getRawValue();
    try {
      await this.session.login(correo.trim(), clave);
      await this.router.navigateByUrl(safeReturnUrl(this.volver()), { replaceUrl: true });
    } catch (e) {
      this.failure.set(errorMessage(e));
      this.form.controls.clave.reset('');
    } finally { this.busy.set(false); }
  }
}
