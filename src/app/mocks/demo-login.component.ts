import { HttpClient, HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ButtonDirective } from '@zonacards/ui/button';
import { firstValueFrom } from 'rxjs';
import { PROGRAM } from '../core/config/program-config';
import { errorMessage } from '../core/http/app-error';
import { SKIP_SESSION_HANDLING } from '../core/http/http-context';
import { DEMO_USERS, codeKey, readCodes } from './demo-users';

/** Solo en la demo: entra con un rol de prueba y muestra el código que habría llegado por correo. */
@Component({
  selector: 'app-demo-login',
  imports: [ButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="grid gap-2 border-t border-border pt-4" aria-labelledby="demo">
      @if (correo()) {
        <h2 id="demo" class="text-body-sm font-medium">Demo: no sale ningún correo</h2>
        @if (mail()) { <p class="text-body-sm text-muted">El código que llegaría es <strong class="num text-title-sm font-semibold tracking-widest text-fg" data-codigo>{{ mail() }}</strong></p> }
        @else { <p class="text-body-sm text-muted">Ese correo no es de un usuario activo del panel, así que no recibiría nada. La persona no lo sabe: ve el mismo mensaje.</p> }
      } @else {
        <h2 id="demo" class="text-body-sm font-medium">Demo: entra con un rol de prueba</h2>
        <div class="flex flex-wrap gap-2">
          @for (u of users; track u.correo) { <button type="button" zcButton variant="outline" size="sm" [disabled]="busy()" (click)="enter(u.correo)">{{ u.rol }}</button> }
        </div>
      }
    </section>`,
})
export class DemoLoginComponent {
  private readonly http = inject(HttpClient);
  private readonly url = inject(PROGRAM).api.base + '/auth/demo';
  readonly users = DEMO_USERS;
  readonly correo = input<string | null>(null);
  readonly envio = input(0);
  readonly done = input.required<(problem: string) => unknown>();
  readonly busy = signal(false);
  readonly mail = computed(() => { this.envio(); const c = readCodes(sessionStorage)[codeKey(this.correo())]; return c?.enviado ? c.codigo : null; });
  async enter(correo: string) {
    this.busy.set(true);
    try { await firstValueFrom(this.http.post(this.url, { correo }, { context: new HttpContext().set(SKIP_SESSION_HANDLING, true) })); await this.done()(''); }
    catch (e) { await this.done()(errorMessage(e)); } finally { this.busy.set(false); }
  }
}
