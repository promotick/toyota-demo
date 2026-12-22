import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent } from '@zonacards/ui/icon';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import { FormatService } from '../../core/format/format.service';
import { AppError } from '../../core/http/app-error';
import { GroupCardComponent } from '../ui/group-card.component';
import { CHANGE_ACTIONS, ChangeListComponent } from './change-list.component';
import { ResourceApi } from './resource-api.service';
import { ChangeEntry, ResourceDef } from './resource.model';

const MANY = 8;
/** Quién cambió qué y cuándo, del cambio más reciente al más antiguo. */
@Component({
  selector: 'app-resource-history',
  imports: [NgTemplateOutlet, ButtonDirective, ChangeListComponent, GroupCardComponent, IconComponent, SkeletonComponent, StateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    @if (error(); as e) {
      <zc-state kind="error" icon="s:danger-circle" title="No se pudo cargar el historial" [text]="e.message" [reference]="e.reference">
        <button zcButton variant="outline" (click)="res.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button>
      </zc-state>
    } @else if (!res.hasValue()) {
      <div class="grid gap-4" aria-busy="true"><zc-skeleton variant="block" class="h-14" /><zc-skeleton variant="block" class="h-14" /></div>
    } @else if (!items().length) {
      <zc-state icon="s:history" title="Sin cambios registrados" text="Aquí verás quién edita este registro y qué cambia." />
    } @else {
      @if (months(); as list) {
        <div class="grid grid-cols-[minmax(0,1fr)] gap-4">
          @for (m of list; track m.key) { <app-group-card [heading]="m.label" [count]="m.count"><div class="p-3 pb-0"><ng-container [ngTemplateOutlet]="line" [ngTemplateOutletContext]="{ $implicit: m.items, label: 'Cambios de ' + m.label }" /></div></app-group-card> }
        </div>
      } @else { <ng-container [ngTemplateOutlet]="line" [ngTemplateOutletContext]="{ $implicit: items(), label: 'Historial de cambios' }" /> }
    }
    <ng-template #line let-list let-label="label">
      <ol class="m-0 grid list-none grid-cols-[minmax(0,1fr)] p-0" [attr.aria-label]="label">
        @for (it of list; track it.id; let last = $last) {
          <li class="relative grid grid-cols-[36px_minmax(0,1fr)] gap-3 pb-5">
            @if (!last) { <span class="absolute top-10 bottom-1 left-[17px] w-0.5 bg-border" aria-hidden="true"></span> }
            <span class="grid size-9 place-items-center rounded-full bg-surface-2" aria-hidden="true"><zc-icon [name]="it.icon" [size]="16" /></span>
            <div class="grid min-w-0 gap-0.5 pt-1.5">
              <span class="font-medium">{{ it.title }}</span>
              <span class="break-words text-caption text-muted">{{ it.who }} · <time [attr.datetime]="it.iso">{{ it.when }}</time></span>
              <app-change-list class="mt-2" [def]="def()" [changes]="it.changes" />
            </div>
          </li>
        }
      </ol>
    </ng-template>`,
})
export class ResourceHistoryComponent {
  private readonly fmt = inject(FormatService);
  readonly def = input.required<ResourceDef>();
  readonly rowId = input.required<number>();
  readonly res = inject(ResourceApi).history(this.def, this.rowId);
  readonly error = computed(() => (this.res.error() as AppError | undefined) ?? null);
  readonly items = computed(() => (this.res.hasValue() ? this.res.value() : []).map((e: ChangeEntry) => ({
    id: e.id, icon: CHANGE_ACTIONS[e.accion]?.icon ?? 's:pen', title: CHANGE_ACTIONS[e.accion]?.title ?? 'Datos editados', who: e.usuario, iso: e.fecha, when: this.fmt.dateTime(e.fecha), changes: e.cambios,
  })));
  /** Con pocos cambios basta la línea de tiempo; con muchos, una tarjeta por mes. */
  readonly months = computed(() => {
    const list = this.items(); if (list.length <= MANY) return null;
    const keys = [...new Set(list.map(i => i.iso.slice(0, 7)))];
    return keys.map(key => { const items = list.filter(i => i.iso.startsWith(key)); return { key, label: this.fmt.month(key), count: this.fmt.number(items.length), items }; });
  });
}
