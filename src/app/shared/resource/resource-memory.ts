import { DestroyRef, Injectable, inject } from '@angular/core';
import { SessionService } from '../../core/auth/session.service';
import { PROGRAM } from '../../core/config/program-config';

/** Cómo ve cada persona un listado. */
export interface ListPrefs { columns?: Record<string, boolean>; view?: 'cards' | 'table' }
/** Lo escrito en un alta sin terminar. Los archivos no se pueden guardar. */
export interface Draft { values: Record<string, unknown>; step: number }

const read = <T>(s: Storage, k: string): T | null => { try { return JSON.parse(s.getItem(k) ?? 'null') as T | null; } catch { return null; } };
const write = (s: Storage, k: string, v: unknown) => { try { if (v === null) s.removeItem(k); else s.setItem(k, JSON.stringify(v)); } catch { /* almacenamiento lleno o bloqueado: se sigue sin recordar */ } };

/**
 * Lo que el panel recuerda en este navegador, separado por programa y persona (por su ID, sin datos personales).
 * Las preferencias duran; los borradores viven en la pestaña y se borran al guardar o al salir sin guardar.
 */
@Injectable({ providedIn: 'root' })
export class ResourceMemory {
  private readonly session = inject(SessionService);
  private readonly program = inject(PROGRAM);
  private key(kind: string, module = '') { return `${this.program.id}:${this.session.user()?.id ?? 0}:${kind}:${module}`; }

  prefs(module: string): ListPrefs { return read<ListPrefs>(localStorage, this.key('listado', module)) ?? {}; }
  setPrefs(module: string, patch: ListPrefs) { write(localStorage, this.key('listado', module), { ...this.prefs(module), ...patch }); }

  draft(module: string): Draft | null { return read<Draft>(sessionStorage, this.key('borrador', module)); }
  setDraft(module: string, d: Draft | null) { write(sessionStorage, this.key('borrador', module), d); }

  /** Registro que se dejó de editar y páginas ya cargadas en móvil: el listado vuelve a ese punto. Sirve una sola vez. */
  private back: { module: string; id: number } | null = null;
  private pages: { module: string; key: string; page: number } | null = null;
  leaveRecord(module: string, id: number) { this.back = { module, id }; }
  leaveList(module: string, key: string, page: number) { this.pages = { module, key, page }; }
  takeReturn(module: string, key: string): { id: number; page: number } | null {
    const { back, pages } = this; this.back = this.pages = null;
    return back?.module === module ? { id: back.id, page: pages?.module === module && pages.key === key ? pages.page : 1 } : null;
  }
}

/** Pide confirmación al recargar o cerrar la pestaña con cambios sin guardar. El guard de rutas solo cubre la navegación interna. */
export function warnOnUnload(dirty: () => boolean) {
  const on = (e: BeforeUnloadEvent) => { if (dirty()) e.preventDefault(); };
  addEventListener('beforeunload', on);
  inject(DestroyRef).onDestroy(() => removeEventListener('beforeunload', on));
}
