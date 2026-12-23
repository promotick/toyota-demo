import { Injectable, Injector, Signal, afterNextRender, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastService } from '@zonacards/ui/toast';
import { moduleById, routeOf } from '../../core/access/modules';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';
import { AppError, errorMessage } from '../../core/http/app-error';
import { ResourceApi } from './resource-api.service';
import { ResourceDef, Row } from './resource.model';
import { applyProgram } from './resource.util';
import { RESOURCE_LOOKUP, SheetLinks, SheetRef, parseSheets, pushSheet, sameRef, sheetsText } from './sheet-links';

export interface Sheet { ref: SheetRef; key: string; def: ResourceDef; row: Row; title: string; home: string }

/**
 * Fichas abiertas sobre una pantalla. Viven en la URL (`?ficha=4~usuarios.2`): un registro relacionado se abre en el mismo panel, encima del anterior,
 * y tanto «Volver» como «Atrás» del navegador regresan a él. Así también llega la búsqueda global. La provee la pantalla junto con SheetLinks.
 */
@Injectable()
export class SheetStack {
  private readonly api = inject(ResourceApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly session = inject(SessionService);
  private readonly program = inject(PROGRAM);
  private readonly toast = inject(ToastService);
  private readonly lookup = inject(RESOURCE_LOOKUP);
  private readonly injector = inject(Injector);
  private readonly links = inject(SheetLinks);
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  /** Definición de la pantalla, sin aplicar el programa. */
  private own!: Signal<ResourceDef>;
  readonly sheet = signal<Sheet | null>(null);
  readonly open = signal(false);
  /** Pestaña y nombre de cada ficha visitada. */
  readonly tabs = new Map<string, string>();
  private readonly names = new Map<string, string>();
  private readonly sheets = computed(() => parseSheets(this.params().get('ficha'), this.own().module), { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
  readonly backLabel = computed(() => { const p = this.sheets().at(-2); if (!p || !sameRef(this.sheets().at(-1), this.sheet()?.ref)) return ''; const n = this.names.get(this.keyOf(p)); return n ? `Volver a ${n}` : 'Volver'; });

  /** Se llama en el constructor de la pantalla. */
  connect(own: Signal<ResourceDef>) {
    this.own = own;
    this.links.open = ref => this.setSheets(pushSheet(this.sheets(), ref), false);
    effect(() => { const refs = this.sheets(); untracked(() => { const top = refs.at(-1); if (!top) this.open.set(false); else if (!this.open() || !sameRef(top, this.sheet()?.ref)) void this.openLinked(refs); }); }, { injector: this.injector });
  }
  private keyOf(r: SheetRef) { return `${r.module}.${r.id}`; }
  private setSheets(refs: readonly SheetRef[], replaceUrl: boolean) {
    void this.router.navigate([], { relativeTo: this.route.firstChild ?? this.route, queryParams: { ficha: sheetsText(refs, this.own().module) }, queryParamsHandling: 'merge', replaceUrl, scroll: 'manual' });
  }
  private async openLinked(refs: readonly SheetRef[]) {
    const top = refs.at(-1)!; const current = () => sameRef(this.sheets().at(-1), top);
    try {
      const raw = top.module === this.own().module ? this.own() : this.session.can(top.module) ? await this.lookup(top.module) : undefined;
      if (!raw) throw new AppError(403, 'No tienes acceso a este registro.', '');
      const def = applyProgram(raw, this.program); const row = await this.api.get(def, top.id);
      if (current()) this.show(top, def, row);
    } catch (e) {
      if (!current()) return;
      this.toast.error('No se pudo abrir el registro', { text: errorMessage(e) + (e instanceof AppError && e.reference ? ` Ref. ${e.reference}` : '') });
      if (refs.length > 1) this.setSheets(refs.slice(0, -1), true); else this.close();
    }
  }
  private show(ref: SheetRef, def: ResourceDef, r: Row) {
    const swap = this.open(); const key = this.keyOf(ref); const { title, titleExtra, qualifier } = def.card;
    const name = [[r[title] ?? def.columns.find(c => c.id === title)?.empty, titleExtra ? r[titleExtra] : ''].filter(Boolean).join(' '), qualifier ? r[qualifier] : ''].filter(Boolean).join(' · ');
    this.names.set(key, name);
    this.sheet.set({ ref, key, def, row: { ...r }, title: name, home: routeOf(moduleById(def.module)) }); this.open.set(true);
    // Al pasar de una ficha a otra, el enlace que tenía el foco ya no está: la nueva empieza arriba y con el foco dentro.
    if (swap) afterNextRender(() => { const el = document.querySelector<HTMLElement>('[data-sheet]'); for (let p = el?.parentElement; p && p.getAttribute('role') !== 'dialog'; p = p.parentElement) p.scrollTop = 0; el?.focus({ preventScroll: true }); }, { injector: this.injector });
  }
  /** Abre un registro de esta pantalla con lo que ya se tiene de él. */
  openRow(def: ResourceDef, r: Row) { const ref = { module: def.module, id: r.id }; this.tabs.clear(); this.show(ref, def, r); this.setSheets([ref], true); }
  back() { this.setSheets(this.sheets().slice(0, -1), true); }
  close() {
    this.open.set(false); this.tabs.clear();
    if (this.params().has('ficha')) this.setSheets([], true);
  }
  /** Algo cambió desde la ficha: se vuelve a pedir, y la pantalla de abajo también. */
  readonly changes = signal(0);
  changed(ref: SheetRef) { void this.refresh(ref.module, ref.id); this.changes.update(n => n + 1); }
  /** Vuelve a pedir la ficha abierta si es de ese registro. */
  async refresh(module: string, id: number) {
    const s = this.sheet(); if (!s || !this.open() || s.ref.id !== id || s.ref.module !== module) return;
    try { const row = await this.api.get(s.def, id); if (this.sheet()?.key === s.key) this.sheet.update(x => x && { ...x, row }); } catch { /* la ficha queda como estaba */ }
  }
}
