import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { BadgeComponent } from '@zonacards/ui/badge';

@Component({
  selector: 'app-status',
  imports: [BadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<zc-badge [tone]="active() ? 'success' : 'neutral'" [icon]="active() ? 's:check-circle' : 's:close-circle'">{{ active() ? 'Activo' : 'Inactivo' }}</zc-badge>`,
})
export class StatusBadgeComponent { readonly active = input.required<boolean>(); }
