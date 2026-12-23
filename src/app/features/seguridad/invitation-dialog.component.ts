import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, resource, signal } from '@angular/core';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { OverlayComponent } from '@zonacards/ui/overlay';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { firstValueFrom } from 'rxjs';
import { moduleById } from '../../core/access/modules';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { errorMessage } from '../../core/http/app-error';
import { ResourceDef, Row } from '../../shared/resource/resource.model';
import { LogoComponent } from '../../shared/ui/logo.component';

/** El texto lo arma el servidor, que es quien envía el correo: aquí se ve tal cual y nunca como HTML. */
interface Invitation { para: string; asunto: string; enviadaEn: string; cuerpo: string[]; boton: string; pie: string; aviso?: string }

/** Muestra el correo de invitación de un usuario que aún no ingresa y permite enviarlo otra vez. */
@Component({
  selector: 'app-invitation-dialog',
  imports: [AlertComponent, ButtonDirective, LogoComponent, OverlayComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <zc-modal title="Invitación" [subtitle]="name()" [open]="open()" (openChange)="$event ? null : close()">
      <div class="grid grid-cols-[minmax(0,1fr)] gap-4">
        @if (mail(); as m) {
          <p class="text-body-sm" role="status">{{ again() ? 'Se envió de nuevo' : 'Se envió' }} a <strong class="break-words font-medium">{{ m.para }}</strong> el {{ fmt.dateTime(m.enviadaEn) }}.</p>
          <section class="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-md border border-border bg-bg p-4" aria-label="Vista previa del correo">
            <p class="text-body-sm text-muted">Asunto: <span class="font-medium text-fg">{{ m.asunto }}</span></p>
            <div class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-md border border-border bg-surface p-4 text-body-sm">
              <app-logo class="h-6" />
              @for (p of m.cuerpo; track $index) { <p class="break-words">{{ p }}</p> }
              <!-- Es un dibujo del botón del correo: no se pulsa. -->
              <span class="justify-self-start rounded-md bg-fg px-4 py-2 font-medium text-bg">{{ m.boton }}</span>
              <p class="text-muted">{{ m.pie }}</p>
            </div>
            @if (m.aviso) { <p class="text-body-sm text-muted">{{ m.aviso }}</p> }
          </section>
        } @else if (!loadError()) { <zc-skeleton class="block h-72" /> }
        @if (failure() || loadError(); as f) { <zc-alert tone="danger" [title]="mail() ? 'No se pudo reenviar' : 'No se pudo abrir'">{{ f }}</zc-alert> }
      </div>
      <div zcOverlayFooter>
        <button type="button" zcButton variant="outline" [disabled]="busy()" (click)="close()">Cerrar</button>
        <button type="button" zcButton [disabled]="!mail() || again()" [loading]="busy()" (click)="resend()">{{ again() ? 'Reenviada' : 'Reenviar invitación' }}</button>
      </div>
    </zc-modal>`,
})
export class InvitationDialogComponent {
  private readonly http = inject(HttpClient);
  private readonly base = inject(PROGRAM).api.base + moduleById('usuarios').path;
  readonly fmt = inject(FormatService);
  readonly def = input.required<ResourceDef>();
  readonly row = input.required<Row>();
  readonly done = input.required<(changed: boolean) => void>();
  readonly open = signal(true);
  readonly busy = signal(false);
  readonly failure = signal('');
  /** Ya se reenvió desde aquí: otra vez seguida no ayuda. */
  readonly again = signal(false);
  readonly name = computed(() => String(this.row()['nombre']));
  private readonly res = resource({ params: () => this.row().id, loader: ({ params }) => firstValueFrom(this.http.get<Invitation>(`${this.base}/${params}/invitacion`)) });
  readonly mail = computed(() => (this.res.hasValue() ? this.res.value() : null));
  readonly loadError = computed(() => (this.res.error() ? errorMessage(this.res.error()) : ''));

  async resend() {
    if (this.busy()) return;
    this.busy.set(true); this.failure.set('');
    try { this.res.set(await firstValueFrom(this.http.post<Invitation>(`${this.base}/${this.row().id}/invitar`, {}))); this.again.set(true); }
    catch (e) { this.failure.set(errorMessage(e)); } finally { this.busy.set(false); }
  }
  close() { if (this.busy()) return; this.open.set(false); this.done()(this.again()); }
}
