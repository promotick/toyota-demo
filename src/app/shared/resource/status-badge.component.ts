import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BadgeComponent } from '@zonacards/ui/badge';
import { StatusLook } from './resource.model';

const OFF: StatusLook = { tone: 'neutral', icon: 's:close-circle', text: 'Inactivo' };
const ON: StatusLook = { tone: 'success', icon: 's:check-circle', text: 'Activo' };

@Component({
  selector: 'app-status',
  imports: [BadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<zc-badge [tone]="look().tone" [icon]="look().icon">{{ look().text }}</zc-badge>`,
})
export class StatusBadgeComponent {
  readonly active = input.required<boolean>();
  /** Está activo, pero hay algo más que decir: «Oculto» o «Invitado». Ver `activeLook`. */
  readonly as = input<StatusLook | null>(null);
  readonly look = computed(() => (!this.active() ? OFF : this.as() ?? ON));
}
