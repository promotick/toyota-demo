import { ChangeDetectionStrategy, Component, ElementRef, TemplateRef, inject, input, model, viewChild } from '@angular/core';
import { ButtonDirective } from '@zonacards/ui/button';
import { CheckboxComponent } from '@zonacards/ui/checkbox';
import { IconComponent } from '@zonacards/ui/icon';
import { Panel } from '@zonacards/ui/panel';

/** Botón «Columnas» de la tabla. Reemplaza al de ZonaCards, que con muchas columnas se sale de la pantalla. */
@Component({
  selector: 'app-column-menu',
  imports: [ButtonDirective, CheckboxComponent, IconComponent],
  providers: [Panel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button #trigger type="button" zcButton variant="outline" size="sm" aria-haspopup="dialog" [attr.aria-expanded]="panel.isOpen()" (click)="toggle()"><zc-icon name="l:columns-3" [size]="16" />Columnas</button>
    <ng-template #content>
      <div class="grid px-1" role="group" aria-label="Columnas visibles">
        @for (c of columns(); track c.id) { <zc-checkbox [checked]="visibility()[c.id] !== false" (checkedChange)="show(c.id, $event)">{{ c.header }}</zc-checkbox> }
      </div>
    </ng-template>`,
})
export class ColumnMenuComponent {
  readonly panel = inject(Panel);
  readonly columns = input.required<readonly { id: string; header: string }[]>();
  readonly visibility = model.required<Record<string, boolean>>();
  private readonly trigger = viewChild.required<unknown, ElementRef<HTMLElement>>('trigger', { read: ElementRef });
  private readonly content = viewChild.required<TemplateRef<unknown>>('content');
  show(id: string, on: boolean) { this.visibility.update(v => ({ ...v, [id]: on })); }
  toggle() {
    if (this.panel.isOpen()) { this.panel.close(); return; }
    this.panel.open(this.content(), { title: 'Columnas visibles', origin: this.trigger().nativeElement, align: 'end', width: 260, trap: true, scroll: true, role: 'dialog', ariaLabel: 'Columnas visibles' });
  }
}
