import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output, resource, untracked } from '@angular/core';
import { IconName } from '@zonacards/ui/icon';
import { TabPanelDirective, TabsComponent, ZcTab } from '@zonacards/ui/tabs';
import { GroupCardComponent } from '../ui/group-card.component';
import { RemoteImageComponent } from '../ui/remote-image.component';
import { PROGRAM } from '../../core/config/program-config';
import { ChangeListComponent } from './change-list.component';
import { ResourceActivityComponent } from './resource-activity.component';
import { ResourceApi } from './resource-api.service';
import { ResourceHistoryComponent } from './resource-history.component';
import { ResourceRelatedComponent } from './resource-related.component';
import { ColumnDef, FieldChange, ImportRowError, ResourceDef, Row } from './resource.model';
import { applyProgram, hasHistory } from './resource.util';
import { RESOURCE_LOOKUP } from './sheet-links';
import { StatusBadgeComponent } from './status-badge.component';
import { ValueComponent } from './value.component';

/** Ficha de un registro: sus datos por grupos, su actividad y su historial. Cada pestaña pide lo suyo al abrirse. */
@Component({
  selector: 'app-resource-detail',
  imports: [NgTemplateOutlet, TabPanelDirective, TabsComponent, ChangeListComponent, GroupCardComponent, RemoteImageComponent, ResourceActivityComponent, ResourceHistoryComponent, ResourceRelatedComponent, StatusBadgeComponent, ValueComponent],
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
      <div class="grid grid-cols-[minmax(0,1fr)] gap-4">
        @if (image(); as src) { <app-image class="aspect-video w-full rounded-md" [src]="src" /> }
        @if (def().toggle && groups().length > 1) { <app-status class="justify-self-start" [active]="!!row()['estado']" /> }
        @for (g of groups(); track g.title) {
          <app-group-card [heading]="g.title" [icon]="g.icon">
            <dl class="m-0 grid grid-cols-[minmax(0,1fr)] gap-3 p-3">
              @if (def().toggle && groups().length === 1) { <div class="{{ rowClass }}"><dt class="text-body-sm text-muted">Estado</dt><dd class="m-0"><app-status [active]="!!row()['estado']" /></dd></div> }
              @for (c of g.columns; track c.id) {
                <div class="{{ c.type === 'note' ? 'grid gap-1' : rowClass }}">
                  <dt class="min-w-0 break-words text-body-sm text-muted">{{ c.header }}</dt>
                  <dd class="m-0 min-w-0 text-body-sm font-medium"><app-value [column]="c" [value]="values()[c.id]" [row]="values()" /></dd>
                </div>
              }
            </dl>
          </app-group-card>
        }
        @if (changed.value(); as d) {
          <app-group-card heading="Qué cambió" icon="s:pen"><app-change-list [def]="d" [changes]="changes()" [plain]="true" /></app-group-card>
        }
        @if (errors(); as list) {
          @if (list.length) {
            <app-group-card heading="Filas con errores" icon="s:danger-triangle">
              <ul class="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-2 p-3 text-body-sm">
                @for (e of list; track $index) { <li class="min-w-0"><span class="num block text-caption text-muted">Fila {{ e.fila }} · {{ e.columna }}</span><span class="break-words font-medium">{{ e.mensaje }}</span></li> }
              </ul>
            </app-group-card>
          }
        }
        @if (record.error()) { <p class="text-body-sm text-muted" role="status">No se pudieron cargar todos los datos. Cierra la ficha y vuelve a abrirla.</p> }
      </div>
    </ng-template>`,
})
export class ResourceDetailComponent {
  /** Etiqueta y dato en dos columnas alineadas: se leen de corrido sin líneas entre ellos. */
  readonly rowClass = 'grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-3';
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
  /** En el registro de cambios, los campos se leen con la definición del módulo que cambió. */
  readonly changes = computed(() => (this.def().detail?.changes ? (this.row()['cambios'] as FieldChange[] | undefined) ?? [] : []));
  private readonly program = inject(PROGRAM);
  private readonly lookup = inject(RESOURCE_LOOKUP);
  readonly changed = resource({ params: () => (this.changes().length ? String(this.row()['modulo']) : undefined), loader: async ({ params }) => { const d = await this.lookup(params); return d && applyProgram(d, this.program); } });
  readonly errors = computed(() => (this.def().detail?.errors ? (this.values()['errores'] as ImportRowError[] | undefined) ?? null : null));
  readonly image = computed(() => { const k = this.def().card.image; const v = k ? this.row()[k] : null; return typeof v === 'string' ? v : ''; });
  readonly groups = computed<{ title: string; icon?: IconName; columns: ColumnDef[] }[]>(() => {
    const { detail, columns } = this.def();
    if (!detail) return [{ title: '', columns: columns.filter(c => c.type !== 'image' && !columns.some(x => x.ref?.id === c.id)) }];
    // Los datos extra aparecen al llegar el registro completo: antes se verían como vacíos.
    const known = [...columns, ...(this.record.hasValue() ? detail.extra ?? [] : [])];
    return detail.groups.map(g => ({ title: g.title, icon: g.icon, columns: g.fields.flatMap(id => known.find(c => c.id === id) ?? []) })).filter(g => g.columns.length);
  });
}
