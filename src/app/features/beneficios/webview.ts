import { IconName } from '@zonacards/ui/icon';
import { FieldContext } from '../../shared/resource/resource.model';

/** Lo que la webview muestra de un beneficio. Funciones puras: las usan las dos vistas previas del panel. */
type Values = Record<string, unknown>;
const num = (x: unknown) => (x === null || x === undefined || x === '' ? null : Number(x));

export function webPrice(b: Values, money: FieldContext['money']): { now: string; before: string } | null {
  const regular = num(b['precioRegular']); const sale = b['tipoBeneficio'] === 'regalo' ? 0 : num(b['precioDescuento']);
  if (sale === 0) return { now: 'GRATIS', before: '' };
  if (!regular) return null;
  return sale === null ? { now: money(regular), before: '' } : { now: money(sale), before: sale < regular ? money(regular) : '' };
}
/** Sin canje no hay dónde usarlo: no se muestran ni el lugar ni el botón. */
export function webChannel(b: Values): { icon: IconName; short: string; long: string } | null {
  if (b['canjeable'] !== true || !b['tipoCanje']) return null;
  if (b['dondeSeUsa'] === 'ambos') return { icon: 's:shop-2', short: 'En tienda y online', long: 'Canjeo en tienda y online' };
  return b['dondeSeUsa'] === 'linea' ? { icon: 'l:wifi', short: 'Online', long: 'Canjeo online' } : { icon: 's:shop-2', short: 'En tienda', long: 'Canjeo en tienda' };
}
export function webStock(b: Values, iniciales: Values, count: (n: number) => string): { low: boolean; text: string } | null {
  const n = num(b['stock']); if (b['ilimitado'] === true || !n) return null;
  const low = n <= Number(iniciales['stockBajo'] ?? 0); return { low, text: low ? (n === 1 ? '¡Queda 1!' : `¡Quedan ${count(n)}!`) : `Stock: ${count(n)} uds.` };
}
/** El fondo claro de la etiqueta y del botón sale del color del programa. */
export const webTint = (color: string) => `color-mix(in srgb, ${color} 12%, #fff)`;
