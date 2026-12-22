import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, resource, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { ButtonDirective } from '@zonacards/ui/button';
import { IconComponent } from '@zonacards/ui/icon';
import { PageHeaderComponent } from '@zonacards/ui/page-header';
import { SkeletonComponent } from '@zonacards/ui/skeleton';
import { StateComponent } from '@zonacards/ui/state';
import { TabPanelDirective, TabsComponent, ZcTab } from '@zonacards/ui/tabs';
import { ToastService } from '@zonacards/ui/toast';
import { moduleById, routeOf } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { FormatService } from '../../core/format/format.service';
import { AppError, errorMessage } from '../../core/http/app-error';
import { RemoteImageComponent } from '../ui/remote-image.component';
import { ResourceApi } from './resource-api.service';
import { ResourceDetailComponent } from './resource-detail.component';
import { ResourceHistoryComponent } from './resource-history.component';
import { ResourceHubListComponent } from './resource-hub-list.component';
import { ResourceMemory } from './resource-memory';
import { ResourcePanel } from './resource-panel';
import { HubTab, ResourceDef } from './resource.model';
import { applyProgram, hasHistory } from './resource.util';
import { SheetLinks } from './sheet-links';
import { SheetPanelComponent } from './sheet-panel.component';
import { SheetStack } from './sheet-stack';
import { StateChange } from './state-change.service';
import { StateDialogComponent } from './state-dialog.component';
import { StatusBadgeComponent } from './status-badge.component';
import { textOf } from './value.component';

/** Página de un registro del que dependen otros (`hub`): quién es, sus datos por tarjetas y un listado por módulo. La pestaña vive en la URL. */
@Component({
  selector: 'app-resource-hub',
  imports: [RouterLink, RouterOutlet, ButtonDirective, IconComponent, PageHeaderComponent, RemoteImageComponent, ResourceDetailComponent, ResourceHistoryComponent, ResourceHubListComponent, SheetPanelComponent, SkeletonComponent, StateComponent, StateDialogComponent, StatusBadgeComponent, TabPanelDirective, TabsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ResourcePanel, SheetLinks, SheetStack],
  template: `
    @if (record.hasValue()) {
      @let r = record.value();
      <div class="mx-auto grid w-full max-w-(--content-max) grid-cols-[minmax(0,1fr)] gap-6">
        <zc-page-header [title]="name()" [subtitle]="facts()" [crumbs]="crumbs()" [live]="false">
          @if (hub().image; as img) { <app-image zcHeaderLead class="size-16 rounded-full border border-border" [src]="str(r[img])" /> }
          <div zcHeaderMeta class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-body-sm">
            @if (def().toggle) { <app-status [active]="!!r['estado']" /> }
          </div>
          @if (canEdit()) {
            @if (def().toggle) { <button type="button" zcButton variant="outline" [disabled]="working()" (click)="toggle()">{{ r['estado'] ? 'Desactivar' : 'Activar' }}</button> }
            <a zcButton [routerLink]="[base(), r.id]" [queryParams]="{ volver: router.url }"><zc-icon name="s:pen" [size]="16" />Editar {{ def().singular }}</a>
          }
        </zc-page-header>
        <zc-tabs class="[&_[role=tab]_.num]:bg-surface-2 [&_[role=tab]_.num]:text-fg" [tabs]="tabs()" [label]="'Secciones de ' + name()" [value]="active()" (valueChange)="$event && $event !== active() ? select($event) : null">
          @for (t of tabs(); track t.value) {
            <div [zcTabPanel]="t.value" class="pt-2">
              @if (t.value === active()) {
                @if (t.value === 'historial') { <app-resource-history class="max-w-(--content-narrow)" [def]="def()" [rowId]="r.id" /> }
                @else {
                  <div class="grid grid-cols-[minmax(0,1fr)] gap-6">
                    @if (groups().length) { <app-resource-detail [def]="def()" [row]="r" [only]="groups()" [editing]="canEdit() ? [base(), r.id, 'detalle', 'editar'] : null" /> }
                    @if (tab()?.list; as list) { @for (l of [list]; track l.module) { <app-hub-list [owner]="def()" [row]="r" [list]="l" [version]="version()" /> } }
                  </div>
                }
              }
            </div>
          }
        </zc-tabs>
      </div>
    } @else if (record.error()) {
      <zc-state kind="error" icon="s:danger-circle" title="No se pudo abrir el registro" [text]="loadError().message" [reference]="loadError().reference">
        @if (loadError().status === 404) { <a zcButton variant="outline" [routerLink]="base()">Volver a {{ def().plural }}</a> } @else { <button zcButton variant="outline" (click)="record.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button> }
      </zc-state>
    } @else { <div class="grid gap-4" aria-busy="true"><zc-skeleton variant="block" class="h-24" /><zc-skeleton variant="block" class="h-64" /></div> }
    <app-sheet-panel>
      @if (stack.sheet(); as s) { <a zcButton variant="outline" [routerLink]="s.home" [queryParams]="{ ficha: s.row.id }">Ir a {{ s.def.titulo }}</a> }
    </app-sheet-panel>
    <app-state-dialog />
    <!-- Editar una tarjeta o registrar algo de este registro, en el panel lateral. -->
    <router-outlet />`,
})
export class ResourceHubPage {
  private readonly api = inject(ResourceApi);
  private readonly fmt = inject(FormatService);
  private readonly program = inject(PROGRAM);
  private readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  private readonly change = inject(StateChange);
  readonly router = inject(Router);
  readonly stack = inject(SheetStack);
  readonly resourceDef = input.required<ResourceDef>();
  readonly id = input.required<string>();
  /** Pestaña abierta (`?tab=locales`). */
  readonly tabId = input<string>(undefined, { alias: 'tab' });
  readonly def = computed(() => applyProgram(this.resourceDef(), this.program));
  readonly hub = computed(() => this.def().hub!);
  readonly base = computed(() => routeOf(moduleById(this.def().module)));
  readonly canEdit = computed(() => !!this.def().form && this.session.can(this.def().module, 'editar'));
  readonly record = resource({
    params: () => ({ def: this.def(), id: this.id() }),
    loader: ({ params }) => (/^\d+$/.test(params.id) ? this.api.get(params.def, Number(params.id)) : Promise.reject(new AppError(404, 'El registro no existe o fue retirado.', ''))),
  });
  readonly loadError = computed(() => { const e = this.record.error(); return e instanceof AppError ? e : new AppError(500, errorMessage(e), ''); });
  readonly str = (v: unknown) => (typeof v === 'string' ? v : null);
  readonly name = computed(() => (this.record.hasValue() ? String(this.record.value()[this.def().card.title] ?? '') : ''));
  readonly crumbs = computed(() => [{ label: 'Inicio', link: '/' }, { label: this.def().titulo, link: this.base() }, { label: this.name() }]);
  private read(id: string) { const c = [...this.def().columns, ...(this.def().detail?.extra ?? [])].find(x => x.id === id); const v = this.record.hasValue() ? this.record.value()[id] : null; return { label: c?.header ?? '', value: c && v !== null && v !== undefined && v !== '' ? textOf(c, v, this.fmt) : '' }; }
  readonly facts = computed(() => this.hub().facts.map(f => this.read(f).value).filter(Boolean).join(' · '));
  /** Cuántos hay, en su propia pestaña. */
  private countOf(tab: string) { const c = this.hub().counts.find(x => x.tab === tab); const n = c && this.record.hasValue() ? this.record.value()[c.field] : undefined; return typeof n === 'number' ? { count: n } : {}; }

  /** Un listado que la persona no puede ver no aparece; si la pestaña tenía además datos, quedan solos. */
  private readonly own = computed(() => this.hub().tabs.map((t): HubTab => (t.list && !this.session.can(t.list.module) ? { ...t, label: t.list.without ?? t.label, list: undefined } : t)).filter(t => t.list || t.groups?.length));
  readonly tabs = computed<ZcTab[]>(() => [{ value: 'general', label: 'General' }, ...this.own().map(t => ({ value: t.id, label: t.label, ...this.countOf(t.id) })), ...(hasHistory(this.def()) ? [{ value: 'historial', label: 'Historial' }] : [])]);
  readonly active = computed(() => { const t = this.tabId(); return this.tabs().some(x => x.value === t) ? t! : 'general'; });
  readonly tab = computed(() => this.own().find(t => t.id === this.active()));
  readonly groups = computed(() => { const taken = this.own().flatMap(t => t.groups ?? []); return this.active() === 'general' ? (this.def().detail?.groups ?? []).map(g => g.title).filter(g => !taken.includes(g)) : this.tab()?.groups ?? []; });
  select(tab: string) { void this.router.navigate([], { queryParams: { tab: tab === 'general' ? null : tab }, queryParamsHandling: 'merge', scroll: 'manual' }); }

  private readonly dialog = viewChild.required(StateDialogComponent);
  readonly working = signal(false);
  readonly version = signal(0);
  async toggle() {
    const r = this.record.value()!; const on = !r['estado']; const d = this.def(); const verb = on ? 'Activar' : 'Desactivar';
    const also = await this.change.ask(this.dialog(), d, `¿${verb} «${this.name()}»?`, `${verb} ${d.singular}`, [r.id], on); if (!also) return;
    this.working.set(true);
    try { await this.api.toggle(d, r.id, on, also.map(x => x.module)); this.toast.success(`Se ${on ? 'activó' : 'desactivó'} «${this.name()}»`, this.change.alsoText(also)); this.refresh(); }
    catch (e) { this.toast.error('No se pudo cambiar el estado', { text: errorMessage(e) + (e instanceof AppError && e.reference ? ` Ref. ${e.reference}` : '') }); }
    finally { this.working.set(false); }
  }
  private refresh() { this.record.reload(); this.version.update(n => n + 1); }

  constructor() {
    this.stack.connect(this.resourceDef);
    // En pantallas angostas las pestañas se desplazan: la abierta siempre queda a la vista.
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement; const injector = inject(Injector);
    effect(() => { this.active(); if (this.record.hasValue()) afterNextRender(() => host.querySelector('[role="tab"][aria-selected="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' }), { injector }); });
    const panel = inject(ResourcePanel); const memory = inject(ResourceMemory);
    panel.home = () => `${this.base()}/${this.id()}/detalle`;
    panel.saved.pipe(takeUntilDestroyed()).subscribe(() => this.refresh());
    // Al volver al listado, el foco regresa a este registro.
    inject(DestroyRef).onDestroy(() => { if (this.router.getCurrentNavigation()?.finalUrl?.toString().split('?')[0] === this.base()) memory.leaveRecord(this.def().module, Number(this.id())); });
  }
}
