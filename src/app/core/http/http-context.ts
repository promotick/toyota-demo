import { HttpContextToken } from '@angular/common/http';

/** La llamada maneja sola su 401 (ingreso, recuperar sesión): no redirige a «Sesión vencida» ni renueva la vigencia. */
export const SKIP_SESSION_HANDLING = new HttpContextToken<boolean>(() => false);
