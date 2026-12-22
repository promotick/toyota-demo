import { HttpErrorResponse, HttpInterceptorFn, HttpResponse, HttpXsrfTokenExtractor } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, tap, throwError } from 'rxjs';
import { PROGRAM } from '../config/program-config';
import { SessionService } from '../auth/session.service';
import { AppError, defaultMessage } from './app-error';
import { SKIP_SESSION_HANDLING } from './http-context';

const REF = 'X-Correlation-Id';

/**
 * Solo para la API del programa: envía la cookie de sesión, el token CSRF en los cambios y un id de correlación.
 * A cualquier otra dirección (textos, configuración) no se le agrega nada.
 */
export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const base = inject(PROGRAM).api.base;
  if (!req.url.startsWith(base + '/')) return next(req);
  const headers: Record<string, string> = { [REF]: 'BEN-' + crypto.randomUUID().slice(0, 8).toUpperCase() };
  const token = inject(HttpXsrfTokenExtractor).getToken();
  if (token && req.method !== 'GET' && req.method !== 'HEAD') headers['X-XSRF-TOKEN'] = token;
  return next(req.clone({ withCredentials: true, setHeaders: headers }));
};

/** Con responseType blob el cuerpo del error también llega como Blob: se lee para no perder el mensaje del servidor. */
async function errorBody(e: HttpErrorResponse): Promise<Record<string, unknown>> {
  try {
    const raw: unknown = e.error instanceof Blob ? JSON.parse(await e.error.text()) : e.error;
    return typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  } catch { return {}; }
}

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(SessionService);
  const router = inject(Router);
  const handled = req.context.get(SKIP_SESSION_HANDLING);
  return next(req).pipe(
    tap(ev => { if (ev instanceof HttpResponse && !handled && req.headers.has(REF)) session.touch(); }),
    catchError((e: HttpErrorResponse) => from(errorBody(e)).pipe(switchMap(body => {
      if (e.status === 401 && !handled && session.watching) {
        session.clear();
        void router.navigate(['/sesion-vencida'], { queryParams: { volver: router.url } });
      }
      // Un 404 sin mensaje no es «registro retirado»: la API no está en esa dirección.
      const message = e.status === 404 && typeof body['mensaje'] !== 'string' ? 'El servicio no responde en esta dirección. Recarga la página; si continúa, avisa a soporte.' : typeof body['mensaje'] === 'string' && e.status < 500 ? body['mensaje'] : defaultMessage(e.status);
      const fields = typeof body['campos'] === 'object' && body['campos'] !== null ? (body['campos'] as Record<string, string>) : {};
      return throwError(() => new AppError(e.status, message, req.headers.get(REF) ?? '', fields, typeof body['codigo'] === 'string' ? body['codigo'] : ''));
    }))),
  );
};
