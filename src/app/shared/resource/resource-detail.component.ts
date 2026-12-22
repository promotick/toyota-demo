import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output, resource, untracked } from '@angular/core';
import { AlertComponent } from '@zonacards/ui/alert';
import { GeoMapComponent } from '@zonacards/ui/geo-map';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent, IconName } from '@zonacards/ui/icon';
import { TabPanelDirective, TabsComponent, ZcTab } from '@zonacards/ui/tabs';
import { GroupCardComponent } from '../ui/group-card.component';
import { RemoteImageComponent } from '../ui/remote-image.component';
import { PROGRAM } from '../../core/config/program-config';
import { ChangeListComponent } from './change-list.component';
import { LatLng, latLngOk } from './field-values';
import { RecordsComponent } from './records.component';
import { ResourceActivityComponent } from './resource-activity.component';
import { ResourceApi } from './resource-api.service';
import { ResourceHistoryComponent } from './resource-history.component';
import { ResourceRelatedComponent } from './resource-related.component';
import { ratioOf } from './image-fit';
import { ColumnDef, FieldChange, ImportRowError, ResourceDef, Row } from './resource.model';
import { applyProgram, formFields, hasHistory, isEmpty } from './resource.util';
import { RESOURCE_LOOKUP } from './sheet-links';
import { StatusBadgeComponent } from './status-badge.component';
import { ValueComponent } from './value.component';

/** Ficha de un registro: sus datos por grupos, su actividad y su historial. Cada pestaña pide lo suyo al abrirse. */
@Component({
  selector: 'app-resource-detail',
  imports: [AlertComponent, ButtonDirective, IconComponent, RouterLink, NgTemplateOutlet, TabPanelDirective, TabsComponent, ChangeListComponent, GeoMapComponent, GroupCardComponent, RecordsComponent, RemoteImageComponent, ResourceActivityComponent, ResourceHistoryComponent, ResourceRelatedComponent, StatusBadgeComponent, ValueComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    @if (!only() && tabs().length > 1) {
      <zc-tabs [tabs]="tabs()" label="Secciones de la ficha" [value]="tab()" (valueChange)="select($event)">
        <div zcTabPanel="datos">@if (tab() === 'datos') { <ng-container [ngTemplateOutlet]="data" /> }</div>
        @if (hasRelated()) { <div zcTabPanel="relacionados">@if (tab() === 'relacionados') { <app-resource-related [def]="def()" [row]="row()" /> }</div> }
        @if (def().detail?.activity) { <div zcTabPanel="actividad">@if (tab() === 'actividad') { <app-resource-activity [def]="def()" [rowId]="row().id" /> }</div> }
        <div zcTabPanel="historial">@if (tab() === 'historial') { <app-resource-history [def]="def()" [rowId]="row().id" /> }</div>
      </zc-tabs>
    } @else { <ng-container [ngTemplateOutlet]="data" /> }

    <ng-template #data>
      <div class="grid grid-cols-[minmax(0,1fr)] gap-4" [class]="only() && !stack() && groups().length > 1 ? 'lg:grid-cols-2 lg:items-start ' + (beside() ? 'lg:grid-rows-[repeat(var(--beside),auto)_1fr]' : '') : ''" [style.--beside]="beside() - 1">
        @if (!only() && image(); as src) { <app-image class="w-full rounded-md" [style.aspect-ratio]="imageRatio()" [src]="src" /> }
        @if (!only() && def().toggle && groups().length > 1) { <app-status class="justify-self-start" [active]="!!row()['estado']" [hidden]="hidden()" /> }
        @for (n of notices(); track n.title) { <zc-alert [tone]="n.tone" [title]="n.title">{{ n.text(row()) }}</zc-alert> }
        @for (g of groups(); track g.title) {
          <app-group-card [heading]="g.title" [icon]="g.icon" [class]="!only() ? '' : !g.columns.length ? 'lg:col-span-full' : beside() && g.blocks.length ? 'lg:col-start-2 lg:row-start-1 lg:[grid-row-end:span_var(--span)]' : beside() ? 'lg:col-start-1' : ''" [style.--span]="beside()">
            @if (editing() && g.section) { <a groupAside zcButton variant="ghost" size="icon" class="shrink-0" [routerLink]="editing()!.concat(g.section)" queryParamsHandling="merge" [attr.aria-label]="'Editar ' + g.title.toLowerCase()"><zc-icon name="s:pen" /></a> }
            @if (g.columns.length) { <dl class="m-0 grid grid-cols-[minmax(0,1fr)] gap-3 p-3">
              @if (!only() && def().toggle && groups().length === 1) { <div class="{{ rowClass }}"><dt class="text-body-sm text-muted">Estado</dt><dd class="m-0"><app-status [active]="!!row()['estado']" [hidden]="hidden()" /></dd></div> }
              @for (c of g.columns; track c.id) {
                <div class="{{ stacked(c) ? 'grid grid-cols-[minmax(0,1fr)] gap-1' : rowClass }}">
                  <dt class="min-w-0 break-words text-body-sm text-muted">{{ c.header }}</dt>
                  <dd class="m-0 min-w-0 text-body-sm font-medium"><app-value [column]="c" [value]="values()[c.id]" [row]="values()" /></dd>
                </div>
              }
            </dl> }
            @for (b of g.blocks; track b.id) {
              @if (b.type === 'records') { <app-records [fields]="itemFields(b.id)" [value]="values()[b.id]" [wide]="!!only()" /> }
              @else if (point(b.id); as p) { <div class="px-3 pb-3"><zc-geo-map [label]="b.header" [points]="p" /></div> }
            }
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
  /** En la página del registro: solo estos grupos, sin pestañas y a dos columnas. */
  readonly only = input<readonly string[] | null>(null);
  /** Con `only`, una tarjeta debajo de otra. */
  readonly stack = input(false);
  /** Enlace que edita un grupo, al que se le suma su sección. Sin él, no se ofrece. */
  readonly editing = input<unknown[] | null>(null);
  readonly tabChange = output<string>();
  readonly tab = linkedSignal<Row, string>({ source: this.row, computation: () => untracked(this.startTab) });
  readonly hasRelated = computed(() => !!this.def().related?.length || !!this.def().changes);
  select(v: string | undefined) { if (v) { this.tab.set(v); this.tabChange.emit(v); } }
  readonly tabs = computed<ZcTab[]>(() => [
    { value: 'datos', label: 'Datos' }, ...(this.hasRelated() ? [{ value: 'relacionados', label: 'Relacionados' }] : []), ...(this.def().detail?.activity ? [{ value: 'actividad', label: 'Actividad' }] : []), ...(hasHistory(this.def()) ? [{ value: 'historial', label: 'Historial' }] : []),
  ]);
  readonly record = inject(ResourceApi).record(this.def, () => (!this.only() && this.def().detail?.extra?.length ? this.row().id : undefined));
  readonly values = computed<Row>(() => (this.record.hasValue() ? { ...this.row(), ...this.record.value() } : this.row()));
  /** En el registro de cambios, los campos se leen con la definición del módulo que cambió. */
  readonly changes = computed(() => (this.def().detail?.changes ? (this.row()['cambios'] as FieldChange[] | undefined) ?? [] : []));
  private readonly program = inject(PROGRAM);
  private readonly lookup = inject(RESOURCE_LOOKUP);
  readonly changed = resource({ params: () => (this.changes().length ? String(this.row()['modulo']) : undefined), loader: async ({ params }) => { const d = await this.lookup(params); return d && applyProgram(d, this.program); } });
  readonly errors = computed(() => (this.def().detail?.errors ? (this.values()['errores'] as ImportRowError[] | undefined) ?? null : null));
  readonly hidden = computed(() => { const k = this.def().hiddenBy; return !!k && !!this.row()[k]; });
  readonly notices = computed(() => (this.only() ? [] : this.def().notices ?? []).filter(n => n.when(this.row())));
  /** La proporción con la que la verá el participante. */
  readonly imageRatio = computed(() => { const s = formFields(this.def()).find(f => f.id === this.def().card.image)?.space; return s ? ratioOf(s) : 16 / 9; });
  readonly image = computed(() => { const k = this.def().card.image; const v = k ? this.row()[k] : null; return typeof v === 'string' ? v : ''; });
  /** Texto largo o fotos: el dato va debajo de su nombre, a todo el ancho. */
  stacked(c: ColumnDef) { return ['note', 'html', 'steps', 'photos'].includes(c.type ?? ''); }
  itemFields(id: string) { return formFields(this.def()).find(f => f.id === id)?.fields ?? []; }
  private readonly points = computed(() => new Map(this.groups().flatMap(g => g.blocks).filter(b => b.type === 'map').map(b => { const v = this.values()[b.id]; const { lat, lng } = (v ?? {}) as LatLng; return [b.id, latLngOk(v) ? [{ name: String(this.row()[this.def().card.title]), lat, lng }] : null] as const; })));
  point(id: string) { return this.points().get(id); }
  /** En la página, la tarjeta del mapa va a la derecha y las demás se apilan a su izquierda: cuántas son. */
  readonly beside = computed(() => { const g = this.groups(); return this.only() && g.length > 2 && g.filter(x => x.columns.length && x.blocks.some(b => b.type === 'map')).length === 1 ? g.length - 1 : 0; });
  /** `blocks`: contactos y mapas, que ocupan todo el ancho y no van como dato con etiqueta. */
  readonly groups = computed<{ title: string; icon?: IconName; section?: string; columns: ColumnDef[]; blocks: ColumnDef[] }[]>(() => {
    const { detail, columns } = this.def();
    if (!detail) return [{ title: '', columns: columns.filter(c => c.type !== 'image' && !columns.some(x => x.ref?.id === c.id)), blocks: [] }];
    // Los datos extra aparecen al llegar el registro completo: antes se verían como vacíos.
    const known = [...columns, ...(this.only() || this.record.hasValue() ? detail.extra ?? [] : [])];
    const block = (c: ColumnDef) => c.type === 'records' || c.type === 'map';
    // En la página, la cabecera y las pestañas ya dicen la situación y las cantidades.
    const hub = this.def().hub; const shown = new Set([hub?.status, ...(hub?.hide ?? []), ...(hub?.counts ?? []).map(c => c.field)]);
    const only = this.only(); const sections = new Set(this.def().form?.sections.map(s => s.id));
    return detail.groups.filter(g => !only || only.includes(g.title)).map(g => { const all = g.fields.filter(id => !only || !shown.has(id)).flatMap(id => known.find(c => c.id === id) ?? []); return { title: g.title, icon: g.icon, section: g.section && sections.has(g.section) ? g.section : undefined, columns: all.filter(c => !block(c) && !(c.optional && isEmpty(this.values()[c.id]))), blocks: all.filter(block) }; }).filter(g => g.columns.length || g.blocks.length);
  });
}
