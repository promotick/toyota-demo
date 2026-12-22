import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateChildFn, CanActivateFn, CanMatchFn, Router } from '@angular/router';
import { Action, moduleById } from '../access/modules';
import { SessionService } from './session.service';

/** Destino después de ingresar: solo rutas internas. Descarta //otro.com, /\otro.com y URLs absolutas. */
export function safeReturnUrl(v: string | null | undefined): string {
  if (!v || !/^\/(?![/\\])/.test(v) || /[\u0000-\u001f\\]/.test(v)) return '/';
  return /^\/(ingresar|sesion-vencida|recuperar|restablecer)/.test(v) ? '/' : v;
}

export const authGuard: CanActivateFn = async (_route, state) => {
  const session = inject(SessionService); const router = inject(Router);
  if (await session.restore()) return true;
  return router.createUrlTree(['/ingresar'], { queryParams: state.url === '/' ? {} : { volver: state.url } });
};

/** Permiso por URL en cada navegación: módulo con la coincidencia más larga. Sin permiso, página propia de «Sin acceso». */
export const accessGuard: CanActivateChildFn = (_route, state) => {
  const session = inject(SessionService); const router = inject(Router);
  return session.canOpen(state.url) || router.createUrlTree(['/sin-acceso']);
};

export const actionGuard = (moduleId: string, action: Action | ((r: ActivatedRouteSnapshot) => Action)): CanActivateFn => route => {
  const session = inject(SessionService); const router = inject(Router);
  return session.can(moduleId, typeof action === 'function' ? action(route) : action) || router.createUrlTree(['/sin-acceso']);
};

/** Un módulo que el programa no usa no existe: su URL cae en «No encontrada». */
export const moduleEnabled = (id: string): CanMatchFn => {
  moduleById(id);
  return () => inject(SessionService).moduleEnabled(id);
};

export const guestGuard: CanActivateFn = async () => {
  const session = inject(SessionService); const router = inject(Router);
  return (await session.restore()) ? router.createUrlTree(['/']) : true;
};
