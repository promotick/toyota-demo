import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, Type, afterNextRender, computed, effect, inject, input, resource, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { NoticeComponent } from './notice.component';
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
import { CancelDialogComponent } from './cancel-dialog.component';
import { ResourceActivityComponent } from './resource-activity.component';
import { ResourceApi } from './resource-api.service';
import { ResourceDetailComponent } from './resource-detail.component';
import { ResourceHubListComponent } from './resource-hub-list.component';
import { ResourceMemory } from './resource-memory';
import { ResourcePanel } from './resource-panel';
import { ResourceDef, Row } from './resource.model';
import { applyProgram } from './resource.util';
import { SheetLinks } from './sheet-links';
import { SheetPanelComponent } from './sheet-panel.component';
import { SheetStack } from './sheet-stack';
import { StateChange } from './state-change.service';
import { StateDialogComponent } from './state-dialog.component';
import { StatusBadgeComponent } from './status-badge.component';
import { ValueComponent, textOf } from './value.component';

/** Página de un registro del que dependen otros (`hub`): quién es, sus datos por tarjetas y un listado por módulo. La pestaña vive en la URL. */
@Component({
  selector: 'app-resource-hub',
  imports: [NgComponentOutlet, NgTemplateOutlet, RouterLink, RouterOutlet, NoticeComponent, ButtonDirective, CancelDialogComponent, IconComponent, PageHeaderComponent, RemoteImageComponent, ResourceActivityComponent, ResourceDetailComponent, ResourceHubListComponent, SheetPanelComponent, SkeletonComponent, StateComponent, StateDialogComponent, StatusBadgeComponent, TabPanelDirective, TabsComponent, ValueComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ResourcePanel, SheetLinks, SheetStack],
  template: `
    @if (record.hasValue()) {
      @let r = record.value();
      <div class="mx-auto grid w-full max-w-(--content-max) grid-cols-[minmax(0,1fr)] gap-6">
        <zc-page-header class="max-md:[&_div:has(>[data-accion])]:flex-wrap" [title]="name()" [subtitle]="facts()" [crumbs]="crumbs()" [live]="false">
          @if (hub().image; as img) { <app-image zcHeaderLead class="size-16 rounded-full border border-border" [src]="str(r[img])" [name]="name()" /> }
          @if (hub().initials) { <app-image zcHeaderLead class="size-16 rounded-full border border-border text-title-sm" [name]="name()" /> }
          @if (hub().photo; as img) { <app-image zcHeaderLead class="h-16 w-20 rounded-md border border-border" [src]="str(r[img])" /> }
          <div zcHeaderMeta class="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-body-sm">
            @if (def().toggle) { <app-status [active]="!!r['estado']" /> }
            @if (status(); as s) { <app-value [column]="s" [value]="r[s.id]" /> }
          </div>
          @if (hub().open; as o) { @if (session.can(o.module) && r[o.id]) { <a zcButton variant="outline" [href]="links.href({ module: o.module, id: num(r[o.id]) })" (click)="links.click($event, { module: o.module, id: num(r[o.id]) })"><zc-icon name="s:eye" [size]="16" />{{ o.label }}</a> } }
          @if (canChange()) {
            @if (def().toggle) { <button type="button" zcButton variant="outline" [disabled]="working()" (click)="toggle()">{{ r['estado'] ? 'Desactivar' : 'Activar' }}</button> }
            @for (a of actions(); track a.id) { <button type="button" zcButton data-accion class="md:order-last max-md:order-first max-md:basis-full!" (click)="startAction(a.id)"><zc-icon [name]="a.icon" [size]="16" />{{ a.label(r) }}</button> }
            @if (canEdit()) { <a zcButton [variant]="actions().length ? 'outline' : 'primary'" [routerLink]="brief() ? [base(), r.id, 'detalle', 'editar', brief()] : [base(), r.id]" [queryParams]="brief() ? {} : { volver: router.url }" [queryParamsHandling]="brief() ? 'merge' : ''"><zc-icon name="s:pen" [size]="16" />Editar {{ def().singular }}</a> }
          }
        </zc-page-header>
        @for (n of notices(); track n.title) { <app-notice [notice]="n" [row]="r" (fixed)="refresh()" /> }
        @if (figures().length) {
          <dl class="m-0 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-flow-col md:auto-cols-fr md:grid-cols-none">
            @for (f of figures(); track f.label) { <div class="bg-surface p-4 max-md:last:odd:col-span-2 md:px-6"><dt class="text-body-sm text-muted">{{ f.label }}</dt><dd class="num m-0 text-title font-semibold">{{ f.value }}</dd></div> }
          </dl>
        }
        @if (hub().flat) { <ng-container [ngTemplateOutlet]="content" /> } @else {
        <zc-tabs class="[&_[role=tab]_.num]:bg-surface-2 [&_[role=tab]_.num]:text-fg" [tabs]="tabs()" [label]="'Secciones de ' + name()" [value]="active()" (valueChange)="$event && $event !== active() ? select($event) : null">
          @for (t of tabs(); track t.value) {
            <div [zcTabPanel]="t.value" class="pt-2">
              @if (t.value === active()) { <ng-container [ngTemplateOutlet]="content" /> }
            </div>
          }
        </zc-tabs>
        }
        <ng-template #content>
                <div class="grid grid-cols-[minmax(0,1fr)] gap-6">
                  @if (groups().length) { <div class="grid grid-cols-[minmax(0,1fr)] gap-4" [class]="recent() ? 'lg:grid-cols-2 lg:items-start' : ''"><app-resource-detail [stack]="recent()" [def]="def()" [row]="r" [only]="groups()" [editing]="canEdit() && !brief() ? [base(), r.id, 'detalle', 'editar'] : null" />@if (recent()) { <app-resource-activity [def]="def()" [rowId]="r.id" /> }</div> }
                  @if (tab()?.list; as list) { @for (l of [list]; track l.module) { <app-hub-list [owner]="def()" [row]="r" [list]="l" [version]="version()" (changed)="refresh()" /> } }
                </div>
        </ng-template>
      </div>
    } @else if (record.error()) {
      <zc-state kind="error" icon="s:danger-circle" title="No se pudo abrir el registro" [text]="loadError().message" [reference]="loadError().reference">
        @if (loadError().status === 404) { <a zcButton variant="outline" [routerLink]="base()">Volver a {{ def().plural }}</a> } @else { <button zcButton variant="outline" (click)="record.reload()"><zc-icon name="s:refresh" [size]="16" />Reintentar</button> }
      </zc-state>
    } @else { <div class="grid gap-4" aria-busy="true"><zc-skeleton variant="block" class="h-24" /><zc-skeleton variant="block" class="h-64" /></div> }
    <app-sheet-panel>
      @if (stack.sheet(); as s) {
        @if (canCancel(s.def, s.row)) { <button type="button" zcButton variant="outline" [disabled]="working()" (click)="cancel(s.def, s.row)">Anular {{ s.def.singular }}</button> }
        @if (s.def.hub) { <a zcButton variant="outline" [routerLink]="[s.home, s.row.id, 'detalle']">Ver página completa</a> }
        @else { <a zcButton variant="outline" [routerLink]="s.home" [queryParams]="{ ficha: s.row.id }">Ir a {{ s.def.titulo }}</a> }
      }
    </app-sheet-panel>
    <app-state-dialog />
    <app-cancel-dialog />
    @if (action(); as a) { <ng-container *ngComponentOutlet="a.type; inputs: a.inputs" /> }
    <!-- Editar una tarjeta o registrar algo de este registro, en el panel lateral. -->
    <router-outlet />`,
})
export class ResourceHubPage {
  private readonly api = inject(ResourceApi);
  private readonly fmt = inject(FormatService);
  private readonly program = inject(PROGRAM);
  readonly session = inject(SessionService);
  readonly links = inject(SheetLinks);
  readonly num = Number;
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
  readonly canChange = computed(() => this.session.can(this.def().module, 'editar'));
  readonly canEdit = computed(() => !!this.def().form && this.canChange());
  /** Un formulario corto se abre en el panel, sobre esta página; uno largo, en la suya. */
  readonly brief = computed(() => { const f = this.def().form; return f && !f.page && f.sections.length === 1 ? f.sections[0].id : undefined; });
  readonly record = resource({
    params: () => ({ def: this.def(), id: this.id() }),
    loader: ({ params }) => (/^\d+$/.test(params.id) ? this.api.get(params.def, Number(params.id)) : Promise.reject(new AppError(404, 'El registro no existe o fue retirado.', ''))),
  });
  readonly loadError = computed(() => { const e = this.record.error(); return e instanceof AppError ? e : new AppError(500, errorMessage(e), ''); });
  readonly str = (v: unknown) => (typeof v === 'string' ? v : null);
  readonly name = computed(() => (this.record.hasValue() ? [this.def().card.title, this.def().card.titleExtra].flatMap(k => (k ? this.str(this.record.value()![k]) ?? [] : [])).join(' ') : ''));
  readonly crumbs = computed(() => [{ label: 'Inicio', link: '/' }, { label: this.def().titulo, link: this.base() }, { label: this.name() }]);
  private read(id: string) { const c = [...this.def().columns, ...(this.def().detail?.extra ?? [])].find(x => x.id === id); const v = this.record.hasValue() ? this.record.value()[id] : null; return { label: c?.header ?? '', value: c && v !== null && v !== undefined && v !== '' ? textOf(c, v, this.fmt) : '' }; }
  readonly facts = computed(() => this.hub().facts.map(f => this.read(f).value).filter(Boolean).join(' · '));
  readonly figures = computed(() => (this.hub().figures ?? []).map(f => this.read(f)));
  /** Cuántos hay, en su propia pestaña. */
  private countOf(tab: string) { const c = this.hub().counts.find(x => x.tab === tab); const n = c && this.record.hasValue() ? this.record.value()[c.field] : undefined; return typeof n === 'number' ? { count: n } : {}; }

  /** Un listado que la persona no puede ver no aparece. */
  private readonly own = computed(() => this.hub().tabs.filter(t => this.session.can(t.list.module) && !(this.record.hasValue() && t.list.when?.(this.record.value()) === false)));
  readonly tabs = computed<ZcTab[]>(() => [...(this.hub().flat ? [] : [{ value: 'general', label: 'General' }]), ...this.own().map(t => ({ value: t.id, label: t.label, ...this.countOf(t.id) }))]);
  readonly active = computed(() => { const t = this.tabId(); return this.tabs().some(x => x.value === t) ? t! : this.tabs()[0]?.value ?? 'general'; });
  readonly tab = computed(() => this.own().find(t => t.id === this.active()));
  readonly groups = computed(() => (!this.hub().figures && (this.hub().flat || this.active() === 'general') ? (this.def().detail?.groups ?? []).map(g => g.title) : []));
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
  /** Lo más reciente, junto a los datos. */
  readonly recent = computed(() => !!this.def().detail?.activity && this.active() === 'general');
  readonly status = computed(() => this.def().columns.find(c => c.id === this.hub().status) ?? null);
  readonly notices = computed(() => (this.record.hasValue() ? (this.def().notices ?? []).filter(n => n.when(this.record.value()!)) : []));
  // Acciones propias del recurso: cada una trae su diálogo al usarse.
  readonly actions = computed(() => (this.record.hasValue() ? (this.def().actions ?? []).filter(a => a.when(this.record.value()!)) : []));
  readonly action = signal<{ type: Type<unknown>; inputs: Record<string, unknown> } | null>(null);
  async startAction(id: string) {
    const a = this.def().actions?.find(x => x.id === id); const row = this.record.value(); if (!a || !row) return;
    try { const type = await a.load(); this.action.set({ type, inputs: { def: this.def(), row, done: (changed: boolean) => { this.action.set(null); if (changed) this.refresh(); } } }); }
    catch (e) { this.toast.error('No se pudo abrir', { text: errorMessage(e) }); }
  }
  /** Anular algo de este registro desde su ficha, sin ir a su módulo. */
  private readonly cancelDialog = viewChild.required(CancelDialogComponent);
  canCancel(d: ResourceDef, r: Row) { return !!d.cancel && this.session.can(d.module, 'anular') && d.cancel.when(r); }
  async cancel(d: ResourceDef, r: Row) {
    const what = `«${String(r[d.card.title])}»`; const reason = await this.cancelDialog().ask(`¿Anular ${what}?`, d.cancel!.note, 'Anular'); if (!reason) return;
    this.working.set(true);
    try {
      const { errores } = await this.api.cancel(d, [r.id], reason);
      if (errores.length) this.toast.error('No se pudo anular', { text: errores[0].mensaje }); else { this.toast.success(`Se anuló ${what}`); this.refresh(); await this.stack.refresh(d.module, r.id); }
    } catch (e) { this.toast.error('No se pudo anular', { text: errorMessage(e) + (e instanceof AppError && e.reference ? ` Ref. ${e.reference}` : '') }); }
    finally { this.working.set(false); }
  }
  refresh() { this.record.reload(); this.version.update(n => n + 1); }

  constructor() {
    this.stack.connect(this.resourceDef);
    // En pantallas angostas las pestañas se desplazan: la abierta siempre queda a la vista.
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement; const injector = inject(Injector);
    effect(() => { this.active(); if (this.record.hasValue()) afterNextRender(() => host.querySelector('[role="tab"][aria-selected="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' }), { injector }); });
    const panel = inject(ResourcePanel); const memory = inject(ResourceMemory);
    panel.home = () => `${this.base()}/${this.id()}/detalle`;
    panel.saved.pipe(takeUntilDestroyed()).subscribe(() => this.refresh());
    effect(() => { if (this.stack.changes()) untracked(() => this.refresh()); });
    // Al volver al listado, el foco regresa a este registro.
    inject(DestroyRef).onDestroy(() => { if (this.router.getCurrentNavigation()?.finalUrl?.toString().split('?')[0] === this.base()) memory.leaveRecord(this.def().module, Number(this.id())); });
  }
}
