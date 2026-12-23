import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent } from '@zonacards/ui/icon';
import { OverlayComponent } from '@zonacards/ui/overlay';
import { ResourceDetailComponent } from './resource-detail.component';
import { SheetStack } from './sheet-stack';

/** El panel lateral con la ficha abierta. El contenido proyectado son sus botones. */
@Component({
  selector: 'app-sheet-panel',
  imports: [ButtonDirective, IconComponent, OverlayComponent, ResourceDetailComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <zc-drawer [title]="stack.sheet()?.title ?? ''" [subtitle]="'Detalle de ' + (stack.sheet()?.def?.singular ?? '')" [open]="stack.open()" (openChange)="$event ? stack.open.set(true) : stack.close()">
      @for (s of stack.sheet() ? [stack.sheet()!] : []; track s.key) {
        <div class="min-w-0 outline-none" tabindex="-1" role="group" [attr.aria-label]="s.title" data-sheet>
          @if (stack.backLabel(); as label) { <button zcButton variant="ghost" size="sm" class="-mt-2 mb-2 -ml-3 max-w-full" (click)="stack.back()"><zc-icon name="l:arrow-left" [size]="16" class="shrink-0" /><span class="truncate">{{ label }}</span></button> }
          <app-resource-detail [def]="s.def" [row]="s.row" [startTab]="stack.tabs.get(s.key) ?? 'datos'" (tabChange)="stack.tabs.set(s.key, $event)" (changed)="stack.changed(s.ref)" />
        </div>
      }
      <div zcOverlayFooter><ng-content /></div>
    </zc-drawer>`,
})
export class SheetPanelComponent { readonly stack = inject(SheetStack); }
