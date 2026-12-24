import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output, untracked } from '@angular/core';
import { NoticeComponent } from './notice.component';
import { GeoMapComponent } from '@zonacards/ui/geo-map';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent, IconName } from '@zonacards/ui/icon';
import { TabPanelDirective, TabsComponent, ZcTab } from '@zonacards/ui/tabs';
import { GroupCardComponent } from '../ui/group-card.component';
import { RemoteImageComponent } from '../ui/remote-image.component';
import { LatLng, latLngOk } from './field-values';
import { ResourceActivityComponent } from './resource-activity.component';
import { ResourceApi } from './resource-api.service';
import { ResourceRelatedComponent } from './resource-related.component';
import { ratioOf } from './image-fit';
import { ColumnDef, ResourceDef, Row } from './resource.model';
import { activeLook, formFields, isEmpty } from './resource.util';
import { StatusBadgeComponent } from './status-badge.component';
import { ValueComponent } from './value.component';

/** Ficha de un registro: sus datos por grupos, sus relacionados y su actividad. Cada pestaña pide lo suyo al abrirse. */
@Component({
  selector: 'app-resource-detail',
  imports: [NoticeComponent, ButtonDirective, IconComponent, RouterLink, NgTemplateOutlet, TabPanelDirective, TabsComponent, GeoMapComponent, GroupCardComponent, RemoteImageComponent, ResourceActivityComponent, ResourceRelatedComponent, StatusBadgeComponent, ValueComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
  template: `
    @if (!only() && tabs().length > 1) {
      <zc-tabs [tabs]="tabs()" label="Secciones de la ficha" [value]="tab()" (valueChange)="select($event)">
        <div zcTabPanel="datos">@if (tab() === 'datos') { <ng-container [ngTemplateOutlet]="data" /> }</div>
        @if (hasRelated()) { <div zcTabPanel="relacionados">@if (tab() === 'relacionados') { <app-resource-related [def]="def()" [row]="row()" /> }</div> }
        @if (def().detail?.activity) { <div zcTabPanel="actividad">@if (tab() === 'actividad') { <app-resource-activity [def]="def()" [rowId]="row().id" /> }</div> }
      </zc-tabs>
    } @else { <ng-container [ngTemplateOutlet]="data" /> }

    <ng-template #data>
      <div class="grid grid-cols-[minmax(0,1fr)] gap-4" [class]="only() && !stack() && groups().length > 1 ? 'lg:grid-cols-2 lg:items-start ' + (beside() ? 'lg:grid-rows-[repeat(var(--beside),auto)_1fr]' : '') : ''" [style.--beside]="beside() - 1">
        @if (!only() && image(); as src) { <app-image class="w-full rounded-md" [style.aspect-ratio]="imageRatio()" [src]="src" /> }
        @if (!only() && def().toggle && groups().length > 1) { <app-status class="justify-self-start" [active]="!!row()['estado']" [as]="look()" /> }
        @for (n of notices(); track n.title) { <app-notice [notice]="n" [row]="row()" (fixed)="changed.emit()" /> }
        @for (g of groups(); track g.title) {
          <app-group-card [heading]="g.title" [icon]="g.icon" [class]="!only() ? '' : !g.columns.length ? 'lg:col-span-full' : beside() && g.blocks.length ? 'lg:col-start-2 lg:row-start-1 lg:[grid-row-end:span_var(--span)]' : beside() ? 'lg:col-start-1' : ''" [style.--span]="beside()">
            @if (editing() && g.section) { <a groupAside zcButton variant="ghost" size="icon" class="shrink-0" [routerLink]="editing()!.concat(g.section)" queryParamsHandling="merge" [attr.aria-label]="'Editar ' + g.title.toLowerCase()"><zc-icon name="s:pen" /></a> }
            @if (g.columns.length) { <dl class="m-0 grid grid-cols-[minmax(0,1fr)] gap-3 p-3">
              @if (!only() && def().toggle && groups().length === 1) { <div class="{{ rowClass }}"><dt class="text-body-sm text-muted">Estado</dt><dd class="m-0"><app-status [active]="!!row()['estado']" [as]="look()" /></dd></div> }
              @for (c of g.columns; track c.id) {
                <div class="{{ stacked(c) ? 'grid grid-cols-[minmax(0,1fr)] gap-1' : rowClass }}">
                  <dt class="min-w-0 break-words text-body-sm text-muted">{{ c.header }}</dt>
                  <dd class="m-0 min-w-0 text-body-sm font-medium"><app-value [column]="c" [value]="values()[c.id]" [row]="values()" /></dd>
                </div>
              }
            </dl> }
            @for (b of g.blocks; track b.id) {
              @if (point(b.id); as p) { <div class="px-3 pb-3"><zc-geo-map [label]="b.header" [points]="p" /></div> }
            }
          </app-group-card>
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
  /** Un aviso se resolvió: hay que volver a pedir la ficha. */
  readonly changed = output<void>();
  readonly tab = linkedSignal<Row, string>({ source: this.row, computation: () => untracked(this.startTab) });
  readonly hasRelated = computed(() => !!this.def().related?.length);
  select(v: string | undefined) { if (v) { this.tab.set(v); this.tabChange.emit(v); } }
  readonly tabs = computed<ZcTab[]>(() => [
    { value: 'datos', label: 'Datos' }, ...(this.hasRelated() ? [{ value: 'relacionados', label: 'Relacionados' }] : []), ...(this.def().detail?.activity ? [{ value: 'actividad', label: 'Actividad' }] : []),
  ]);
  readonly record = inject(ResourceApi).record(this.def, () => (!this.only() && this.def().detail?.extra?.length ? this.row().id : undefined));
  readonly values = computed<Row>(() => (this.record.hasValue() ? { ...this.row(), ...this.record.value() } : this.row()));
  readonly look = computed(() => activeLook(this.def(), this.row()));
  readonly notices = computed(() => (this.only() ? [] : this.def().notices ?? []).filter(n => n.when(this.row())));
  /** La proporción con la que la verá el participante. */
  readonly imageRatio = computed(() => { const f = formFields(this.def()).find(x => x.id === this.def().card.image); const s = f?.space; return s ? ratioOf(s) : 16 / 9; });
  readonly image = computed(() => { const k = this.def().card.image; const v = k ? this.row()[k] : null; return typeof v === 'string' ? v : ''; });
  /** Texto largo o fotos: el dato va debajo de su nombre, a todo el ancho. */
  stacked(c: ColumnDef) { return ['note', 'html', 'steps', 'photos'].includes(c.type ?? ''); }
  private readonly points = computed(() => new Map(this.groups().flatMap(g => g.blocks).filter(b => b.type === 'map').map(b => { const v = this.values()[b.id]; const { lat, lng } = (v ?? {}) as LatLng; return [b.id, latLngOk(v) ? [{ name: String(this.row()[this.def().card.title]), lat, lng }] : null] as const; })));
  point(id: string) { return this.points().get(id); }
  /** En la página, la tarjeta del mapa va a la derecha y las demás se apilan a su izquierda: cuántas son. */
  readonly beside = computed(() => { const g = this.groups(); return this.only() && g.length > 2 && g.filter(x => x.columns.length && x.blocks.some(b => b.type === 'map')).length === 1 ? g.length - 1 : 0; });
  /** `blocks`: mapas, que ocupan todo el ancho y no van como dato con etiqueta. */
  readonly groups = computed<{ title: string; icon?: IconName; section?: string; columns: ColumnDef[]; blocks: ColumnDef[] }[]>(() => {
    const { detail, columns } = this.def();
    if (!detail) return [{ title: '', columns: columns.filter(c => c.type !== 'image' && !columns.some(x => x.ref?.id === c.id)), blocks: [] }];
    // Los datos extra aparecen al llegar el registro completo: antes se verían como vacíos.
    const known = [...columns, ...(this.only() || this.record.hasValue() ? detail.extra ?? [] : [])];
    const block = (c: ColumnDef) => c.type === 'map';
    // En la página, la cabecera y las pestañas ya dicen la situación y las cantidades.
    const hub = this.def().hub; const shown = new Set([hub?.status, ...(hub?.hide ?? []), ...(hub?.counts ?? []).filter(c => hub!.tabs.find(t => t.id === c.tab)?.list.when?.(this.row()) !== false).map(c => c.field)]);
    const only = this.only(); const sections = new Set(this.def().form?.sections.map(s => s.id));
    return detail.groups.filter(g => !only || only.includes(g.title)).map(g => { const all = g.fields.filter(id => !only || !shown.has(id)).flatMap(id => known.find(c => c.id === id) ?? []); return { title: g.title, icon: g.icon, section: g.section && sections.has(g.section) ? g.section : undefined, columns: all.filter(c => !block(c) && !(c.optional && isEmpty(this.values()[c.id]))), blocks: all.filter(block) }; }).filter(g => g.columns.length || g.blocks.length);
  });
}
