import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, Type, afterNextRender, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { fieldError, focusFirstInvalid } from '@zonacards/ui/core';
import { FieldComponent, InputDirective } from '@zonacards/ui/field';
import { OtpComponent } from '@zonacards/ui/otp';
import { SsoButtonComponent } from '@zonacards/ui/sso-button';
import { environment } from '../../../environments/environment';
import { safeReturnUrl } from '../../core/auth/guards';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { errorMessage } from '../../core/http/app-error';
import { AuthLayoutComponent } from './auth-layout.component';

const DIGITS = 6;
/** Con qué vuelve el servidor cuando no se pudo entrar con Microsoft (/ingresar?error=…). */
const RETURNED: Record<string, string> = { 'sin-acceso': 'Tu cuenta de Microsoft no tiene acceso a este panel. Pide a quien administra los usuarios que te invite.' };
const NOT_COMPLETED = 'No se completó el ingreso con Microsoft. Inténtalo de nuevo.';

/** Ingreso sin contraseña: correo y código de un solo uso o, si el programa lo usa, la cuenta de Microsoft. */
@Component({
  selector: 'app-login',
  imports: [NgComponentOutlet, ReactiveFormsModule, AlertComponent, ButtonDirective, FieldComponent, InputDirective, OtpComponent, SsoButtonComponent, AuthLayoutComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-auth-layout [title]="sent() ? 'Revisa tu correo' : 'Ingresar'" [text]="sent() ? '' : 'Administrador de ' + program.nombre">
      @if (failure()) { <zc-alert tone="danger" title="No pudimos ingresar">{{ failure() }}</zc-alert> }
      @if (sent(); as s) {
        <form novalidate class="grid grid-cols-[minmax(0,1fr)] gap-4" (submit)="$event.preventDefault(); verify()">
          <p class="text-body-sm text-muted">Si <strong class="break-words font-medium text-fg">{{ s.correo }}</strong> tiene acceso al panel, le enviamos un código de {{ digits }} dígitos.</p>
          <zc-field label="Código de verificación" [hint]="'Vence en ' + s.minutos + ' minutos.'" [reserve]="false" [error]="codeError()"><zc-otp [length]="digits" [value]="code()" (valueChange)="type($event)" [state]="codeError() ? 'invalid' : null" [disabled]="busy()" (complete)="verify()" /></zc-field>
          <button type="submit" zcButton [loading]="busy()">Ingresar</button>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <button type="button" zcButton variant="ghost" size="sm" [disabled]="busy()" (click)="back()">Usar otro correo</button>
            <button type="button" zcButton variant="ghost" size="sm" [disabled]="busy() || wait() > 0" (click)="request(true)">{{ wait() > 0 ? 'Reenviar en ' + wait() + ' s' : 'Reenviar código' }}</button>
          </div>
          <p class="text-body-sm text-muted empty:hidden" role="status">{{ resent() ? 'Enviamos otro código. El anterior ya no sirve.' : '' }}</p>
        </form>
      } @else {
        <form [formGroup]="form" novalidate class="grid grid-cols-[minmax(0,1fr)] gap-4" (ngSubmit)="submit()">
          <zc-field label="Correo" hint="Te enviaremos un código para ingresar." [reserve]="false" [error]="correoError()"><input zcInput type="email" formControlName="correo" autocomplete="username" inputmode="email" /></zc-field>
          <button type="submit" zcButton [loading]="busy()">Enviar código</button>
        </form>
        @if (program.acceso.microsoft) {
          <div class="flex items-center gap-3 text-body-sm text-muted" aria-hidden="true"><span class="h-px flex-1 bg-border"></span>o<span class="h-px flex-1 bg-border"></span></div>
          <button type="button" zcSso provider="microsoft" text="signin" [block]="true" [loading]="leaving()" [disabled]="busy()" (click)="microsoft()"></button>
        }
      }
      @if (demo(); as d) { <ng-container *ngComponentOutlet="d; inputs: demoInputs()" /> }
      @if (demoMicrosoft(); as d) { <ng-container *ngComponentOutlet="d; inputs: { done: microsoftDone }" /> }
    </app-auth-layout>`,
})
export class LoginPage {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly program = inject(PROGRAM);
  readonly digits = DIGITS;
  /** Página a la que se vuelve después de ingresar. */
  readonly volver = input<string>();
  readonly error = input<string>();
  readonly form = inject(NonNullableFormBuilder).group({ correo: ['', [Validators.required, Validators.email]] });
  readonly correoError = fieldError(this.form.controls.correo);
  readonly busy = signal(false);
  readonly failure = linkedSignal(() => { const e = this.error(); return e ? RETURNED[e] ?? NOT_COMPLETED : ''; });

  // Paso del código.
  /** `envio` cambia con cada código que se pide. */
  readonly sent = signal<{ correo: string; minutos: number; envio: number } | null>(null);
  readonly code = signal('');
  readonly codeError = signal<string | null>(null);
  readonly resent = signal(false);
  private readonly resendAt = signal(0);
  private readonly now = signal(Date.now());
  readonly wait = computed(() => Math.max(0, Math.ceil((this.resendAt() - this.now()) / 1000)));
  private clock?: ReturnType<typeof setInterval>;

  // Solo en la demo: en producción `environment.demo` es null y nada de esto se compila.
  readonly demo = signal<Type<unknown> | null>(null);
  readonly demoMicrosoft = signal<Type<unknown> | null>(null);
  readonly demoInputs = computed(() => ({ correo: this.sent()?.correo ?? null, envio: this.sent()?.envio ?? 0, done: this.entered }));

  constructor() {
    void environment.demo?.login().then(c => this.demo.set(c));
    inject(DestroyRef).onDestroy(() => clearInterval(this.clock));
  }

  async submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid) { void focusFirstInvalid(this.host); return; }
    await this.request();
  }
  async request(again = false) {
    if (this.busy()) return;
    this.busy.set(true); this.failure.set(''); this.codeError.set(null); this.resent.set(false);
    const correo = this.form.getRawValue().correo.trim();
    try {
      const r = await this.session.requestCode(correo);
      this.sent.update(s => ({ correo, minutos: Math.max(1, Math.round(r.venceEn / 60)), envio: (s?.envio ?? 0) + 1 }));
      this.code.set(''); this.resent.set(again); this.countdown(r.reenvioEn);
      this.focus('zc-otp input');
    } catch (e) { this.failure.set(errorMessage(e)); } finally { this.busy.set(false); }
  }
  type(v: string) { this.code.set(v); if (v) this.codeError.set(null); }
  async verify() {
    const s = this.sent(); if (!s || this.busy()) return;
    if (this.code().length !== DIGITS) { this.codeError.set(`Escribe los ${DIGITS} dígitos.`); this.focus('zc-otp input'); return; }
    this.busy.set(true); this.failure.set(''); this.codeError.set(null); this.resent.set(false);
    try { await this.session.login(s.correo, this.code()); await this.enter(); }
    catch (e) { this.codeError.set(errorMessage(e)); this.code.set(''); this.focus('zc-otp input'); }
    finally { this.busy.set(false); }
  }
  back() { this.sent.set(null); this.code.set(''); this.codeError.set(null); this.failure.set(''); this.resent.set(false); this.focus('input[type=email]'); }

  readonly leaving = signal(false);
  async microsoft() {
    this.failure.set('');
    if (environment.demo) { this.demoMicrosoft.set(await environment.demo.microsoft()); return; }
    this.leaving.set(true);
    location.assign(this.session.microsoftUrl(safeReturnUrl(this.volver())));
  }
  readonly microsoftDone = (result: 'ok' | 'sin-acceso' | null) => {
    this.demoMicrosoft.set(null);
    if (result === 'ok') void this.entered(''); else if (result) this.failure.set(RETURNED[result]);
  };
  /** La sesión ya existe en el servidor: se lee y se entra. */
  readonly entered = async (problem: string) => {
    if (!problem && (await this.session.restore())) await this.enter(); else this.failure.set(problem || NOT_COMPLETED);
  };
  private enter() { return this.router.navigateByUrl(safeReturnUrl(this.volver()), { replaceUrl: true }); }

  private countdown(seconds: number) {
    clearInterval(this.clock); this.now.set(Date.now()); this.resendAt.set(Date.now() + seconds * 1000);
    this.clock = setInterval(() => { this.now.set(Date.now()); if (!this.wait()) clearInterval(this.clock); }, 1000);
  }
  private focus(selector: string) { afterNextRender(() => this.host.querySelector<HTMLElement>(selector)?.focus(), { injector: this.injector }); }
}
