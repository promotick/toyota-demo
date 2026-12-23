import { HttpClient, HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { ButtonDirective } from '@zonacards/ui/button';
import { OverlayComponent } from '@zonacards/ui/overlay';
import { firstValueFrom } from 'rxjs';
import { PROGRAM } from '../core/config/program-config';
import { SKIP_SESSION_HANDLING } from '../core/http/http-context';
import { DEMO_INVITED, DEMO_STRANGER, DEMO_USERS } from './demo-users';

/** Solo en la demo: ocupa el lugar de la página de Microsoft. No pide ni recibe datos de una cuenta real. */
@Component({
  selector: 'app-demo-microsoft',
  imports: [ButtonDirective, OverlayComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <zc-modal title="Elige una cuenta de prueba" subtitle="Simulación: aquí se abriría la página de Microsoft." [open]="open()" (openChange)="$event ? null : close(null)">
      <ul class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-2 p-0">
        @for (a of accounts; track a.correo) {
          <li><button type="button" class="flex min-h-target w-full min-w-0 items-center gap-3 rounded-md border border-border bg-surface p-3 text-left hover:bg-surface-2 focus-visible:shadow-(--focus-halo) disabled:opacity-60" [disabled]="busy()" (click)="pick(a.correo)">
            <span class="min-w-0 flex-1"><span class="block break-words font-medium">{{ a.nombre }}</span><span class="block break-words text-body-sm text-muted">{{ a.correo }}</span></span>
            <span class="text-right text-body-sm text-muted">{{ a.nota }}</span>
          </button></li>
        }
      </ul>
      <div zcOverlayFooter><button type="button" zcButton variant="outline" [disabled]="busy()" (click)="close(null)">Cancelar</button></div>
    </zc-modal>`,
})
export class DemoMicrosoftComponent {
  private readonly http = inject(HttpClient);
  private readonly url = inject(PROGRAM).api.base + '/auth/demo';
  readonly accounts = [...DEMO_USERS.map(u => ({ nombre: u.nombre, correo: u.correo, nota: u.rol as string })), { ...DEMO_INVITED, nota: 'Invitado' }, { ...DEMO_STRANGER, nota: 'Sin acceso' }];
  readonly done = input.required<(result: 'ok' | 'sin-acceso' | null) => void>();
  readonly open = signal(true);
  readonly busy = signal(false);
  async pick(correo: string) {
    this.busy.set(true);
    const ok = await firstValueFrom(this.http.post(this.url, { correo }, { context: new HttpContext().set(SKIP_SESSION_HANDLING, true) })).then(() => true, () => false);
    this.busy.set(false); this.close(ok ? 'ok' : 'sin-acceso');
  }
  close(r: 'ok' | 'sin-acceso' | null) { if (this.busy()) return; this.open.set(false); this.done()(r); }
}
