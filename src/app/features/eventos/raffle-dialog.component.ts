import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AlertComponent } from '@zonacards/ui/alert';
import { ButtonDirective } from '@zonacards/ui/button';
import { OverlayComponent } from '@zonacards/ui/overlay';
import { firstValueFrom } from 'rxjs';
import { moduleById, routeOf } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { AppError, errorMessage } from '../../core/http/app-error';
import { ResourceDef, Row } from '../../shared/resource/resource.model';

/** `ganadores` llega solo si la persona puede ver a los inscritos. */
interface RaffleResult { total: number; participaron: number; ganadores?: { codigo: string; participante: string | null }[] }

/** Confirma el sorteo, lo pide al servidor y muestra quiénes ganaron. El azar es del servidor: aquí no se elige a nadie. */
@Component({
  selector: 'app-raffle-dialog',
  imports: [AlertComponent, ButtonDirective, OverlayComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <zc-modal [title]="title()" [subtitle]="name()" [open]="open()" (openChange)="$event ? null : close()">
      @if (result(); as r) {
        <p class="text-body-sm" role="status">{{ summary() }}</p>
        @if (r.ganadores; as list) {
          <ul class="m-0 mt-4 grid max-h-72 list-none grid-cols-[minmax(0,1fr)] overflow-y-auto rounded-md border border-border p-1" tabindex="0" aria-label="Ganadores">
            @for (g of list; track g.codigo) { <li class="flex min-h-10 min-w-0 flex-wrap items-center justify-between gap-x-3 px-2 py-1 text-body-sm"><span class="min-w-0 break-words font-medium">{{ g.participante ?? g.codigo }}</span>@if (g.participante) { <span class="num text-muted">{{ g.codigo }}</span> }</li> }
          </ul>
        }
      } @else {
        <dl class="m-0 grid grid-cols-2 gap-3">
          <div class="rounded-md border border-border p-3"><dt class="text-body-sm text-muted">{{ again() ? 'Pueden reemplazar' : 'Participan' }}</dt><dd class="num m-0 text-title-md font-semibold">{{ fmt.number(pool()) }}</dd></div>
          <div class="rounded-md border border-border p-3"><dt class="text-body-sm text-muted">{{ again() ? 'Lugares libres' : 'Ganan' }}</dt><dd class="num m-0 text-title-md font-semibold">{{ fmt.number(winners()) }}</dd></div>
        </dl>
        <p class="mt-4 text-body-sm text-muted">{{ pool() <= places() ? 'Hay lugar para todas las personas inscritas: ganan todas.' : 'Los ganadores se eligen al azar.' }} Verán el resultado en la plataforma de inmediato. No se puede deshacer.</p>
        @if (failure(); as f) { <zc-alert class="mt-4" tone="danger" title="No se pudo sortear">{{ f }}</zc-alert> }
      }
      <div zcOverlayFooter>
        @if (result()) {
          @if (canSeeAll()) { <a zcButton variant="outline" [routerLink]="listLink" [queryParams]="{ 'f.eventoId': row().id, 'f.situacion': 'ganador' }">Ver ganadores</a> }
          <button type="button" zcButton (click)="close()">Listo</button>
        } @else {
          <button type="button" zcButton variant="outline" [disabled]="busy()" (click)="close()">Cancelar</button>
          <button type="button" zcButton [loading]="busy()" (click)="draw()">{{ title() }}</button>
        }
      </div>
    </zc-modal>`,
})
export class RaffleDialogComponent {
  private readonly http = inject(HttpClient);
  private readonly base = inject(PROGRAM).api.base;
  private readonly session = inject(SessionService);
  readonly fmt = inject(FormatService);
  readonly def = input.required<ResourceDef>();
  readonly row = input.required<Row>();
  /** Avisa al cerrar si hubo cambios. */
  readonly done = input.required<(changed: boolean) => void>();
  readonly listLink = routeOf(moduleById('inscripciones'));
  readonly canSeeAll = computed(() => this.session.can('inscripciones'));
  readonly open = signal(true);
  readonly busy = signal(false);
  readonly failure = signal('');
  readonly result = signal<RaffleResult | null>(null);
  readonly name = computed(() => String(this.row()['titulo']));
  readonly again = computed(() => this.row()['situacion'] === 'sorteado');
  readonly title = computed(() => (this.again() ? 'Cubrir lugares' : 'Realizar sorteo'));
  readonly pool = computed(() => Number(this.row()['candidatos']));
  readonly places = computed(() => Number(this.row()['vacantes']));
  readonly winners = computed(() => Math.min(this.pool(), this.places()));
  readonly summary = computed(() => { const r = this.result()!; const n = this.fmt.number(r.participaron); return `${r.total === 1 ? 'Ganó 1 persona' : `Ganaron ${this.fmt.number(r.total)} personas`} de ${n} ${r.participaron === 1 ? 'inscrita' : 'inscritas'}.`; });

  async draw() {
    if (this.busy()) return;
    this.busy.set(true); this.failure.set('');
    try { this.result.set(await firstValueFrom(this.http.post<RaffleResult>(`${this.base}${moduleById('eventos').path}/${this.row().id}/sortear`, {}))); }
    catch (e) { this.failure.set(errorMessage(e) + (e instanceof AppError && e.reference ? ` Ref. ${e.reference}` : '')); }
    finally { this.busy.set(false); }
  }
  /** Mientras se sortea no se cierra: no se sabría si llegó a hacerse. */
  close() { if (this.busy()) return; this.open.set(false); this.done()(!!this.result()); }
}
