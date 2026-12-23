import { DIAL_COUNTRIES, PhoneValue, formatPhoneIntl, isValidPhone } from '@zonacards/ui/core';

/** Datos con forma propia: cómo viajan por la API, cómo se validan y cómo se leen. Sin Angular: los usan el formulario, la ficha y la API simulada. */

// ---- Teléfono: viaja como «+51987654321» ----
/** Sin prefijo, es del país `country`. Null si el prefijo no se reconoce. */
export function parsePhone(text: unknown, country = 'pe'): PhoneValue | null {
  const t = String(text ?? '').replace(/[\s().-]/g, '');
  if (!t.startsWith('+')) return /^\d+$/.test(t) ? { country, number: t } : null;
  const c = DIAL_COUNTRIES.filter(x => t.startsWith(x.dial)).sort((a, b) => b.dial.length - a.dial.length)[0];
  return c && /^\d*$/.test(t.slice(c.dial.length)) ? { country: c.code, number: t.slice(c.dial.length) } : null;
}
export const phoneText = (v: PhoneValue): string => (v.number ? DIAL_COUNTRIES.find(c => c.code === v.country)!.dial + v.number : '');
export const phoneOk = (v: unknown) => { const p = parsePhone(v); return !!p && isValidPhone(p.country, p.number); };
/** «+51 987 654 321». */
export const phoneLabel = (v: unknown) => { const p = parsePhone(v); return p ? formatPhoneIntl(p.country, p.number) : String(v); };

// ---- Punto en el mapa ----
export interface LatLng { lat: number; lng: number }
export const latLngOk = (v: unknown): v is LatLng => { const p = v as LatLng | null; return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180; };
