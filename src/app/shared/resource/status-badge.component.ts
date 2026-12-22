import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BadgeComponent } from '@zonacards/ui/badge';

@Component({
  selector: 'app-status',
  imports: [BadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<zc-badge [tone]="look().tone" [icon]="look().icon">{{ look().text }}</zc-badge>`,
})
export class StatusBadgeComponent {
  readonly active = input.required<boolean>();
  /** Activo, pero oculto por otro registro. */
  readonly hidden = input(false);
  readonly look = computed(() => (!this.active() ? { tone: 'neutral', icon: 's:close-circle', text: 'Inactivo' } as const : this.hidden() ? { tone: 'warning', icon: 's:eye-closed', text: 'Oculto' } as const : { tone: 'success', icon: 's:check-circle', text: 'Activo' } as const));
}
