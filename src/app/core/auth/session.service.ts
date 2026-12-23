import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Action, MODULES, moduleForUrl } from '../access/modules';
import { PROGRAM } from '../config/program-config';
import { SKIP_SESSION_HANDLING } from '../http/http-context';
import { CodeSent, Session } from './session.models';

const silent = () => ({ context: new HttpContext().set(SKIP_SESSION_HANDLING, true) });

/**
 * Sesión del Admin. La credencial es una cookie HttpOnly que pone el servidor: aquí no se guarda ningún token ni dato
 * personal en el navegador. Los permisos del cliente solo ordenan la interfaz; el servidor autoriza cada llamada.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly http = inject(HttpClient);
  private readonly program = inject(PROGRAM);
  private readonly api = this.program.api.base + '/auth';
  private readonly state = signal<Session | null>(null);
  private restoring: Promise<boolean> | null = null;
  private expiryTimer?: ReturnType<typeof setTimeout>;

  readonly session = this.state.asReadonly();
  readonly user = computed(() => this.state()?.usuario ?? null);
  readonly active = computed(() => this.state() !== null);
  /** La sesión está por vencer: el shell muestra el aviso con cuenta regresiva. */
  readonly expiring = signal(false);

  private readonly off = new Set(this.program.modulos.desactivados);
  moduleEnabled(id: string): boolean { return !this.off.has(id); }

  /** Menú lateral: lo que entrega el servidor para el rol, sin los módulos que este programa no usa. */
  private readonly options = computed(() => (this.state()?.menu ?? []).map(g => ({ ...g, opciones: g.opciones.filter(o => this.moduleEnabled(o.id) && MODULES.some(m => m.id === o.id)) })));
  private readonly inside = computed(() => { const all = new Set(this.options().flatMap(g => g.opciones.map(o => o.id))); return (id: string) => { const p = MODULES.find(m => m.id === id)?.dentroDe; return p && all.has(p) ? p : null; }; });
  readonly menu = computed(() => this.options().map(g => ({ ...g, opciones: g.opciones.filter(o => !this.inside()(o.id)) })).filter(g => g.opciones.length));
  /** Lo que la persona puede abrir y no ocupa una opción del menú, con el módulo desde el que se llega. */
  readonly tucked = computed(() => this.options().flatMap(g => g.opciones.flatMap(o => { const dentroDe = this.inside()(o.id); return dentroDe ? [{ ...o, dentroDe }] : []; })));

  can(moduleId: string, action: Action = 'ver'): boolean {
    return this.moduleEnabled(moduleId) && (this.state()?.permisos[moduleId]?.includes(action) ?? false);
  }
  /** Una URL sin módulo (Dashboard, Mi cuenta) está abierta a cualquier persona con sesión. La de un módulo apagado pasa: las rutas la muestran como no encontrada. */
  canOpen(url: string): boolean {
    const m = moduleForUrl(url);
    return !m || !this.moduleEnabled(m.id) || this.can(m.id);
  }

  /** Recupera la sesión al recargar. Una sola llamada aunque varios guards la pidan a la vez. */
  restore(): Promise<boolean> {
    if (this.state()) return Promise.resolve(true);
    return (this.restoring ??= firstValueFrom(this.http.get<Session>(this.api + '/sesion', silent()))
      .then(s => { this.set(s); return true; }, () => false)
      .finally(() => { this.restoring = null; }));
  }
  /** Pide el código por correo. La respuesta es la misma si el correo no tiene acceso. Dentro de la espera no se envía otro. */
  requestCode(correo: string): Promise<CodeSent> { return firstValueFrom(this.http.post<CodeSent>(this.api + '/codigo', { correo }, silent())); }
  async login(correo: string, codigo: string): Promise<void> {
    this.set(await firstValueFrom(this.http.post<Session>(this.api + '/ingresar', { correo, codigo }, silent())));
  }
  /** El servidor lleva a Microsoft y vuelve a `volver` con la sesión, o a /ingresar?error=… si no se pudo. */
  microsoftUrl(volver: string): string { return `${this.api}/microsoft?volver=${encodeURIComponent(volver)}`; }
  /** Vuelve a leer permisos y menú (después de cambiar un rol o el menú) y renueva la vigencia. */
  async refresh(): Promise<void> {
    this.set(await firstValueFrom(this.http.get<Session>(this.api + '/sesion')));
  }
  /** Mientras se cierra a pedido de la persona, un 401 de una consulta pendiente no es una sesión vencida. */
  private closing = false;
  get watching(): boolean { return this.state() !== null && !this.closing; }
  async logout(): Promise<void> {
    this.closing = true;
    try { await firstValueFrom(this.http.post(this.api + '/salir', {}, silent())); } catch { /* se cierra igual en este equipo */ }
    this.clear();
    this.closing = false;
  }

  clear(): void {
    clearTimeout(this.expiryTimer);
    this.expiring.set(false);
    this.state.set(null);
  }
  /** Cada respuesta correcta del servidor renueva la vigencia deslizante de la cookie. */
  touch(): void {
    const s = this.state();
    if (s && !this.expiring()) this.schedule(s.expiraEn);
  }
  private set(s: Session): void {
    this.state.set(s);
    this.expiring.set(false);
    this.schedule(s.expiraEn);
  }
  private schedule(seconds: number): void {
    clearTimeout(this.expiryTimer);
    const wait = Math.max(0, seconds - this.program.sesion.avisoSegundos) * 1000;
    this.expiryTimer = setTimeout(() => this.expiring.set(true), Math.min(wait, 2 ** 31 - 1));
  }
}
