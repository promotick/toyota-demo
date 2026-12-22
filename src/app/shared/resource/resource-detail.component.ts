import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output, untracked } from '@angular/core';
import { TabPanelDirective, TabsComponent, ZcTab } from '@zonacards/ui/tabs';
import { RemoteImageComponent } from '../ui/remote-image.component';
import { ResourceActivityComponent } from './resource-activity.component';
import { ResourceApi } from './resource-api.service';
import { ResourceHistoryComponent } from './resource-history.component';
import { ResourceRelatedComponent } from './resource-related.component';
import { ColumnDef, ResourceDef, Row } from './resource.model';
import { hasHistory } from './resource.util';
import { StatusBadgeComponent } from './status-badge.component';
import { ValueComponent } from './value.component';

/** Ficha de un registro: sus datos por grupos, su actividad y su historial. Cada pestaña pide lo suyo al abrirse. */
@Component({
  selector: 'app-resource-detail',
  imports: [NgTemplateOutlet, TabPanelDirective, TabsComponent, RemoteImageComponent, ResourceActivityComponent, ResourceHistoryComponent, ResourceRelatedComponent, StatusBadgeComponent, ValueComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    @if (tabs().length > 1) {
      <zc-tabs [tabs]="tabs()" label="Secciones de la ficha" [value]="tab()" (valueChange)="select($event)">
        <div zcTabPanel="datos">@if (tab() === 'datos') { <ng-container [ngTemplateOutlet]="data" /> }</div>
        @if (hasRelated()) { <div zcTabPanel="relacionados">@if (tab() === 'relacionados') { <app-resource-related [def]="def()" [row]="row()" /> }</div> }
        @if (def().detail?.activity) { <div zcTabPanel="actividad">@if (tab() === 'actividad') { <app-resource-activity [def]="def()" [rowId]="row().id" /> }</div> }
        <div zcTabPanel="historial">@if (tab() === 'historial') { <app-resource-history [def]="def()" [rowId]="row().id" /> }</div>
      </zc-tabs>
    } @else { <ng-container [ngTemplateOutlet]="data" /> }

    <ng-template #data>
      <div class="grid grid-cols-[minmax(0,1fr)] gap-5">
        @if (image(); as src) { <app-image class="aspect-video w-full rounded-md" [src]="src" /> }
        @if (def().toggle && groups().length > 1) { <app-status class="justify-self-start" [active]="!!row()['estado']" /> }
        @for (g of groups(); track g.title) {
          <section class="min-w-0" [attr.aria-label]="g.title || 'Datos'">
            @if (g.title) { <h3 class="mb-1 text-body font-semibold">{{ g.title }}</h3> }
            <dl class="m-0 grid grid-cols-[minmax(0,1fr)]">
              @if (def().toggle && groups().length === 1) { <div class="flex items-center justify-between gap-4 border-b border-border py-2.5"><dt class="text-body-sm text-muted">Estado</dt><dd class="m-0"><app-status [active]="!!row()['estado']" /></dd></div> }
              @for (c of g.columns; track c.id) {
                <div class="border-b border-border py-2.5" [class]="c.type === 'note' ? 'grid gap-1' : 'flex items-start justify-between gap-4'">
                  <dt class="shrink-0 text-body-sm text-muted">{{ c.header }}</dt>
                  <dd class="m-0 min-w-0 text-body-sm font-medium" [class.text-right]="c.type !== 'note'"><app-value [column]="c" [value]="values()[c.id]" [row]="values()" /></dd>
                </div>
              }
            </dl>
          </section>
        }
        @if (record.error()) { <p class="text-body-sm text-muted" role="status">No se pudieron cargar todos los datos. Cierra la ficha y vuelve a abrirla.</p> }
      </div>
    </ng-template>`,
})
export class ResourceDetailComponent {
  readonly def = input.required<ResourceDef>();
  readonly row = input.required<Row>();
  /** Pestaña inicial: los datos o, al volver a una ficha, la que se estaba viendo. */
  readonly startTab = input('datos');
  readonly tabChange = output<string>();
  readonly tab = linkedSignal<Row, string>({ source: this.row, computation: () => untracked(this.startTab) });
  readonly hasRelated = computed(() => !!this.def().related?.length || !!this.def().changes);
  select(v: string | undefined) { if (v) { this.tab.set(v); this.tabChange.emit(v); } }
  readonly tabs = computed<ZcTab[]>(() => [
    { value: 'datos', label: 'Datos' }, ...(this.hasRelated() ? [{ value: 'relacionados', label: 'Relacionados' }] : []), ...(this.def().detail?.activity ? [{ value: 'actividad', label: 'Actividad' }] : []), ...(hasHistory(this.def()) ? [{ value: 'historial', label: 'Historial' }] : []),
  ]);
  readonly record = inject(ResourceApi).record(this.def, () => (this.def().detail?.extra?.length ? this.row().id : undefined));
  readonly values = computed<Row>(() => (this.record.hasValue() ? { ...this.row(), ...this.record.value() } : this.row()));
  readonly image = computed(() => { const k = this.def().card.image; const v = k ? this.row()[k] : null; return typeof v === 'string' ? v : ''; });
  readonly groups = computed<{ title: string; columns: ColumnDef[] }[]>(() => {
    const { detail, columns } = this.def();
    if (!detail) return [{ title: '', columns: columns.filter(c => c.type !== 'image' && !columns.some(x => x.ref?.id === c.id)) }];
    // Los datos extra aparecen al llegar el registro completo: antes se verían como vacíos.
    const known = [...columns, ...(this.record.hasValue() ? detail.extra ?? [] : [])];
    return detail.groups.map(g => ({ title: g.title, columns: g.fields.flatMap(id => known.find(c => c.id === id) ?? []) })).filter(g => g.columns.length);
  });
}
