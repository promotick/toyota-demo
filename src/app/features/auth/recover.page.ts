import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { fieldError, focusFirstInvalid } from '@zonacards/ui/core';
import { FieldComponent, InputDirective } from '@zonacards/ui/field';
import { SessionService } from '../../core/auth/session.service';
import { errorMessage } from '../../core/http/app-error';
import { AuthLayoutComponent } from './auth-layout.component';

/** La respuesta es la misma exista o no la cuenta: no revela qué correos están registrados. */
@Component({
  selector: 'app-recover',
  imports: [ReactiveFormsModule, RouterLink, AlertComponent, ButtonDirective, FieldComponent, InputDirective, AuthLayoutComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-auth-layout title="Recuperar contraseña" text="Te enviaremos un enlace para crear una nueva.">
      @if (sent()) { <zc-alert tone="success" title="Revisa tu correo">Si la cuenta existe, el enlace llegará en unos minutos. Vence en 30 minutos.</zc-alert> }
      @else {
        <form [formGroup]="form" novalidate class="grid grid-cols-[minmax(0,1fr)] gap-4" (ngSubmit)="submit()">
          @if (failure()) { <zc-alert tone="danger" title="No se pudo enviar">{{ failure() }}</zc-alert> }
          <zc-field label="Correo" [reserve]="false" [error]="correoError()"><input zcInput type="email" formControlName="correo" autocomplete="username" /></zc-field>
          <button type="submit" zcButton [disabled]="busy()">{{ busy() ? 'Enviando…' : 'Enviar enlace' }}</button>
        </form>
      }
      <a routerLink="/ingresar" class="inline-flex min-h-target-sm items-center justify-self-center text-body-sm text-fg underline underline-offset-2">Volver a ingresar</a>
    </app-auth-layout>`,
})
export class RecoverPage {
  private readonly session = inject(SessionService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly form = inject(NonNullableFormBuilder).group({ correo: ['', [Validators.required, Validators.email]] });
  readonly correoError = fieldError(this.form.controls.correo);
  readonly busy = signal(false);
  readonly sent = signal(false);
  readonly failure = signal('');
  async submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid) { void focusFirstInvalid(this.host.nativeElement); return; }
    this.busy.set(true); this.failure.set('');
    try { await this.session.requestReset(this.form.getRawValue().correo.trim()); this.sent.set(true); } catch (e) { this.failure.set(errorMessage(e)); } finally { this.busy.set(false); }
  }
}
