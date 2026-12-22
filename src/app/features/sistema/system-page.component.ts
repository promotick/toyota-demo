import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from '@zonacards/ui/button';
import { ErrorPageComponent } from '@zonacards/ui/error-page';
import { IconName } from '@zonacards/ui/icon';
import { safeReturnUrl } from '../../core/auth/guards';
import { SessionService } from '../../core/auth/session.service';

type Kind = '403' | '404' | 'sesion';
const COPY: Record<Kind, { code: string; icon: IconName; title: string; text: string }> = {
  '403': { code: '403', icon: 's:lock-keyhole-minimalistic', title: 'No tienes acceso a esta página', text: 'Tu rol no incluye este módulo. Si lo necesitas, pídelo a quien administra los usuarios.' },
  '404': { code: '404', icon: 's:magnifier', title: 'No encontramos esta página', text: 'La dirección cambió o no existe. Usa el menú para llegar a lo que buscas.' },
  sesion: { code: '', icon: 's:clock-circle', title: 'Tu sesión venció', text: 'Por seguridad la cerramos. Vuelve a ingresar y seguirás en la misma página.' },
};

/** Sin acceso, no encontrada y sesión vencida: qué pasó y cómo seguir. */
@Component({
  selector: 'app-system-page',
  imports: [RouterLink, ButtonDirective, ErrorPageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid grid-cols-[minmax(0,1fr)] place-items-center', '[class.min-h-dvh]': 'kind() === "sesion"' },
  template: `
    <h1 class="sr-only">Página no disponible</h1>
    <zc-error-page [code]="copy().code" [icon]="copy().icon" [title]="copy().title" [text]="copy().text">
      @if (kind() === 'sesion' || !session.active()) { <a zcButton routerLink="/ingresar" [queryParams]="{ volver: back() }">Ingresar</a> }
      @else { <a zcButton routerLink="/">Ir al inicio</a> }
    </zc-error-page>`,
})
export class SystemPage {
  readonly session = inject(SessionService);
  readonly kind = input.required<Kind>();
  readonly volver = input<string>();
  readonly copy = computed(() => COPY[this.kind()]);
  readonly back = computed(() => { const u = safeReturnUrl(this.volver()); return u === '/' ? null : u; });
}
