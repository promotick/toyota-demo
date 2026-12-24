import { ChangeDetectionStrategy, Component, computed, effect, inject, DestroyRef, linkedSignal, resource, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { ButtonDirective } from '@zonacards/ui/button';
import { CommandPaletteComponent, OPEN_SEARCH_EVENT, ZcCommand } from '@zonacards/ui/command-palette';
import { IconComponent, IconName } from '@zonacards/ui/icon';
import { MenuComponent, ZcMenuItem } from '@zonacards/ui/menu';
import { KbdDirective } from '@zonacards/ui/misc';
import { SessionTimeoutComponent } from '@zonacards/ui/session-timeout';
import { SidebarComponent, ZcNavGroup } from '@zonacards/ui/sidebar';
import { ToastService } from '@zonacards/ui/toast';
import { filter, map } from 'rxjs';
import { GROUP_LOOK, MODULES, moduleById, moduleForUrl, routeOf } from '../core/access/modules';
import { SessionService } from '../core/auth/session.service';
import { PROGRAM } from '../core/config/program-config';
import { ThemeMode, ThemeService } from '../core/theme/theme.service';
import { errorMessage } from '../core/http/app-error';
import { LogoComponent } from '../shared/ui/logo.component';
import { MIN_SEARCH, SearchHit, SearchService } from './search.service';

/** Fila de la búsqueda mientras llegan los registros, o si fallan. */
const PENDING = 'registros';

const THEMES: readonly { id: ThemeMode; label: string; icon: IconName }[] = [
  { id: 'light', label: 'Tema claro', icon: 's:sun' }, { id: 'dark', label: 'Tema oscuro', icon: 's:moon' }, { id: 'system', label: 'Tema del sistema', icon: 's:monitor' },
];

/** Barra superior, menú lateral (completo, riel en tablet, cajón en móvil), contenido y aviso de sesión por vencer. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, ButtonDirective, CommandPaletteComponent, IconComponent, KbdDirective, LogoComponent, MenuComponent, SessionTimeoutComponent, SidebarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a href="#contenido" class="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-sm focus:bg-surface focus:px-3 focus:py-2" (click)="skip($event)">Saltar al contenido</a>
    <header class="sticky top-0 z-40 border-b border-border bg-surface">
      <div class="flex h-topbar items-center gap-1 px-3 sm:gap-2 sm:px-4">
        <button zcButton variant="ghost" size="icon" class="md:hidden" aria-label="Abrir menú" [attr.aria-expanded]="sb.overlayOpen()" (click)="sb.open()"><zc-icon name="s:hamburger-menu" /></button>
        <a routerLink="/" class="flex min-h-target min-w-0 items-center text-fg no-underline" [attr.aria-label]="program.nombre + ', inicio'"><app-logo class="h-5 sm:h-6" /></a>
        <span class="flex-1"></span>
        <button zcButton variant="outline" size="sm" class="max-md:hidden" (click)="search()"><zc-icon name="s:magnifier" [size]="16" />Buscar&ngsp;<kbd zcKbd>Ctrl K</kbd></button>
        <button zcButton variant="ghost" size="icon" class="md:hidden" aria-label="Buscar" (click)="search()"><zc-icon name="s:magnifier" /></button>
        <zc-menu class="max-md:hidden" label="Tema" tooltip="Tema" [triggerIcon]="themeIcon()" [items]="themeItems()" (select)="theme.mode.set($any($event.id))" />
        <zc-menu [label]="userLabel()" [triggerText]="initials()" [items]="userItems()" (select)="onUser($event)" />
      </div>
    </header>
    <div class="grid min-h-[calc(100dvh-var(--topbar-h))] grid-cols-[minmax(0,1fr)] md:grid-cols-[auto_minmax(0,1fr)]">
      <zc-sidebar #sb [groups]="nav()" storageKey="admin-menu" />
      <main id="contenido" tabindex="-1" class="mx-auto w-full min-w-0 max-w-(--content-max) px-(--margin-page) py-(--margin-page-y) outline-none"><router-outlet /></main>
    </div>
    <zc-session-timeout [open]="session.expiring()" [seconds]="program.sesion.avisoSegundos" (extend)="extend()" (logout)="expired()" />
    @defer (on idle; when searchAsked()) { <zc-command-palette [commands]="commands()" placeholder="Busca una página o un registro" (run)="run($event)" /> }`,
})
export class ShellComponent {
  readonly session = inject(SessionService);
  readonly theme = inject(ThemeService);
  readonly program = inject(PROGRAM);
  private readonly router = inject(Router);

  private readonly url = toSignal(this.router.events.pipe(filter(e => e instanceof NavigationEnd), map(e => e.urlAfterRedirects)), { initialValue: this.router.url });
  /** Al ver otra vista del mismo módulo (Canjes: participantes), su opción apunta a ella: así sigue marcada en el menú. */
  private linkOf(id: string) {
    const own = routeOf(moduleById(id)); const now = moduleForUrl(this.url());
    return now?.dentroDe === id && !routeOf(now).startsWith(own + '/') ? routeOf(now) : own;
  }
  readonly nav = computed<ZcNavGroup[]>(() => [{
    items: [
      { id: 'dashboard', label: 'Dashboard', short: 'Dashboard', icon: 's:widget-5', activeIcon: 's:widget-5-bold', link: '/dashboard' },
      ...this.session.menu().map(g => {
        // El ícono sale del grupo de origen: así el nombre del grupo se puede cambiar desde «Menú».
        const look = GROUP_LOOK[moduleById(g.opciones[0].id).grupo];
        return { id: 'g-' + g.opciones[0].id, label: g.modulo, short: look.short, icon: look.icon, activeIcon: look.activeIcon, children: g.opciones.map(o => ({ id: o.id, label: this.optionLabel(o), link: this.linkOf(o.id) })) };
      }),
    ],
  }]);
  /** Un programa puede llamar distinto a un recurso; si la opción conserva su nombre original, usa el del programa. */
  private optionLabel(o: { id: string; nombre: string }) { return o.nombre === moduleById(o.id).nombre ? this.program.recursos[o.id]?.titulo ?? o.nombre : o.nombre; }

  // Registros: se piden al dejar de escribir y se suman a las páginas.
  private readonly finder = inject(SearchService);
  private readonly toast = inject(ToastService);
  private readonly palette = viewChild(CommandPaletteComponent);
  private readonly typed = computed(() => { const p = this.palette(); const q = p?.isOpen() ? p.q().trim() : ''; return q.length >= MIN_SEARCH ? q : undefined; });
  private readonly found = resource({
    params: () => this.typed(),
    loader: async ({ params, abortSignal }) => {
      await new Promise(r => setTimeout(r, 250));
      return { q: params, hits: abortSignal.aborted ? [] : await this.finder.find(params) };
    },
  });
  /** Mientras llega la respuesta se conserva la anterior: la paleta oculta lo que ya no coincide. */
  private readonly lastFound = linkedSignal<{ q: string; hits: SearchHit[] } | undefined, { q: string; hits: SearchHit[] } | undefined>({ source: () => (this.found.hasValue() ? this.found.value() : undefined), computation: (v, prev) => v ?? prev?.value });
  private readonly records = computed<ZcCommand[]>(() => {
    const q = this.typed(); if (!q) return [];
    const last = this.lastFound(); const names = new Map(this.session.menu().flatMap(g => g.opciones.map(o => [o.id, this.optionLabel(o)] as const)));
    // La paleta filtra por texto; el servidor también busca en datos que no se muestran, así que cada resultado lleva lo que se escribió.
    const hits = (last?.hits ?? []).flatMap(h => { const m = MODULES.find(x => x.id === h.modulo); return m ? [{
      id: `${routeOf(m)}?ficha=${h.id}`, label: h.titulo, group: [names.get(m.id) ?? m.nombre, h.detalle, h.estado === false ? 'Inactivo' : ''].filter(Boolean).join(' · '), icon: m.icon, keywords: last!.q,
    }] : []; });
    if (this.found.error()) return [...hits, { id: PENDING, label: 'No se pudo buscar en los registros', group: 'Elige esta opción para reintentar', icon: 's:refresh', keywords: q }];
    return this.found.isLoading() ? [...hits, { id: PENDING, label: 'Buscando en los registros…', group: q, icon: 's:hourglass', keywords: q }] : hits;
  });

  /** Lo que la persona puede registrar o importar, sin pasar antes por el listado. */
  private readonly actions = computed<ZcCommand[]>(() => this.session.menu().flatMap(g => g.opciones).flatMap(o => {
    const m = moduleById(o.id); const to = routeOf(m); const name = this.optionLabel(o).replace(/^\p{Lu}(?=\p{Ll})/u, c => c.toLowerCase());
    return [
      ...(m.alta && this.session.can(o.id, 'crear') ? [{ id: to + '/registrar', label: this.program.recursos[o.id]?.nuevo ?? m.alta, group: 'Acción', icon: 's:add' as const, keywords: 'crear agregar registrar' }] : []),
      ...(this.session.can(o.id, 'importar') ? [{ id: to + '/importar', label: 'Importar ' + name, group: 'Acción', icon: 's:upload-minimalistic' as const, keywords: 'subir cargar excel' }] : []),
    ];
  }));

  readonly commands = computed<ZcCommand[]>(() => [
    { id: '/dashboard', label: 'Dashboard', group: 'Ir a', icon: 's:widget-5' },
    ...this.session.menu().flatMap(g => g.opciones.map(o => ({ id: routeOf(moduleById(o.id)), label: this.optionLabel(o), group: 'Ir a · ' + g.modulo, icon: moduleById(o.id).icon }))),
    ...this.session.tucked().map(o => ({ id: routeOf(moduleById(o.id)), label: this.optionLabel(o), group: 'Ir a · ' + this.optionLabel({ id: o.dentroDe, nombre: moduleById(o.dentroDe).nombre }), icon: moduleById(o.id).icon, keywords: moduleById(o.id).acciones.includes('importar') ? 'importar subir' : '' })),
    { id: '/cuenta', label: 'Mi cuenta', group: 'Ir a', icon: 's:user-rounded' },
    ...this.actions(),
    ...this.records(),
  ]);
  /** El buscador se carga cuando el navegador está libre. Si se pide antes, se carga ya y se abre al llegar. */
  readonly searchAsked = signal(false);
  search() { if (this.palette()) document.dispatchEvent(new CustomEvent(OPEN_SEARCH_EVENT)); else this.searchAsked.set(true); }
  async run(c: ZcCommand) {
    if (c.id !== PENDING) { void this.router.navigateByUrl(c.id); return; }
    // Enter antes de que lleguen los registros: se espera la respuesta y se abre el primero.
    const q = c.keywords ?? '';
    try {
      const [h] = await this.finder.find(q);
      if (h) void this.router.navigateByUrl(`${routeOf(moduleById(h.modulo))}?ficha=${h.id}`); else this.toast.info('Sin coincidencias', { text: `No hay registros con «${q}».` });
    } catch (e) { this.toast.error('No se pudo buscar', { text: errorMessage(e) }); }
  }

  readonly themeIcon = computed(() => THEMES.find(t => t.id === this.theme.mode())!.icon);
  readonly themeItems = computed<ZcMenuItem[]>(() => THEMES.map(t => ({ ...t, checked: t.id === this.theme.mode() })));

  /** En móvil el tema se elige desde el menú de la cuenta: en la barra no hay lugar. */
  private readonly media = matchMedia('(max-width: 767.98px)');
  private readonly narrow = signal(this.media.matches);
  constructor() {
    effect(() => { if (this.palette() && this.searchAsked()) { this.searchAsked.set(false); queueMicrotask(() => this.search()); } });
    // El atajo lo atiende el buscador; mientras no llega, lo atiende el shell para que no se pierda.
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k' && !this.palette()) { e.preventDefault(); this.search(); } };
    document.addEventListener('keydown', key); inject(DestroyRef).onDestroy(() => document.removeEventListener('keydown', key));
    const on = () => this.narrow.set(this.media.matches);
    this.media.addEventListener('change', on);
    inject(DestroyRef).onDestroy(() => this.media.removeEventListener('change', on));
  }

  readonly initials = computed(() => (this.session.user()?.nombre ?? '').split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase());
  readonly userLabel = computed(() => { const u = this.session.user(); return u ? `${this.initials()} · ${u.nombre}, ${u.rol.nombre}` : ''; });
  readonly userItems = computed<ZcMenuItem[]>(() => { const u = this.session.user(); return [
    { id: 'cuenta', label: 'Mi cuenta', icon: 's:user-rounded', description: u ? `${u.nombre} · ${u.rol.nombre}` : '' }, ...(this.narrow() ? this.themeItems().map((t, i) => ({ ...t, id: 'tema-' + t.id, separatorBefore: i === 0 })) : []),
    { id: 'salir', label: 'Cerrar sesión', icon: 's:arrow-right', separatorBefore: true },
  ]; });
  async onUser(i: ZcMenuItem) {
    if (i.id === 'cuenta') { void this.router.navigateByUrl('/cuenta'); return; }
    if (i.id.startsWith('tema-')) { this.theme.mode.set(i.id.slice(5) as ThemeMode); return; }
    // Primero se sale de la página: así un formulario con cambios puede pedir confirmación.
    // Desde el Dashboard no hay a dónde ir: el router responde false a la misma URL y eso no es una cancelación.
    const onDashboard = this.router.url.split(/[?#]/)[0] === '/dashboard';
    if (onDashboard || await this.router.navigateByUrl('/dashboard') !== false) { await this.session.logout(); void this.router.navigateByUrl('/ingresar'); }
  }
  extend() { this.session.refresh().catch(() => undefined); }
  async expired() { const volver = this.router.url; await this.session.logout(); void this.router.navigate(['/sesion-vencida'], { queryParams: { volver } }); }
  /** Con <base href>, un enlace #ancla cambiaría de página: el foco se mueve a mano. */
  skip(e: Event) { e.preventDefault(); document.getElementById('contenido')?.focus(); }
}
