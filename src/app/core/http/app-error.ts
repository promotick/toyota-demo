/** Error normalizado: toda la interfaz recibe qué pasó, la referencia para soporte y los errores por campo. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly reference: string,
    readonly fieldErrors: Record<string, string> = {},
    readonly code = '',
  ) { super(message); }
}

const DEFAULTS: Record<number, string> = {
  0: 'No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.',
  401: 'Tu sesión venció. Vuelve a ingresar.',
  403: 'Tu rol no permite esta acción.',
  404: 'El registro no existe o fue retirado.',
  413: 'El archivo supera el tamaño permitido.',
  429: 'Hiciste demasiados intentos. Espera unos minutos.',
};
export const defaultMessage = (status: number) => DEFAULTS[status] ?? 'Algo falló de nuestro lado. Inténtalo de nuevo.';
export const errorMessage = (e: unknown) => (e instanceof AppError ? e.message : defaultMessage(500));
