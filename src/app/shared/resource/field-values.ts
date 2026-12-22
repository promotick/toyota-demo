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

// ---- Horario semanal: solo los días que abre ----
export interface DayHours { dia: number; abre: string; cierra: string }
export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((label, i) => ({ dia: i + 1, label, corto: label.slice(0, 3) }));
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Cerrar «antes» de abrir es cerrar pasada la medianoche: 18:00 a 02:00. */
export function scheduleProblem(v: unknown): string | null {
  for (const h of v as DayHours[]) {
    const name = DAYS.find(d => d.dia === h.dia)?.label;
    if (!name) return 'Hay un día que no existe.';
    if (!TIME.test(h.abre) || !TIME.test(h.cierra)) return `${name}: escribe las dos horas como hh:mm.`;
    if (h.abre === h.cierra) return `${name}: la hora de cierre debe ser distinta de la de apertura.`;
  }
  return null;
}
/** «Lun - Vie: 10:00 - 21:00 · Sáb: 10:00 - 14:00». Junta los días seguidos con las mismas horas; es el texto que muestra la webview. */
export function scheduleText(v: unknown): string {
  const list = [...((v as DayHours[] | null) ?? [])].sort((a, b) => a.dia - b.dia); const groups: { from: number; to: number; hours: string }[] = [];
  for (const h of list) {
    const hours = `${h.abre} - ${h.cierra}`; const last = groups.at(-1);
    if (last && last.hours === hours && last.to === h.dia - 1) last.to = h.dia; else groups.push({ from: h.dia, to: h.dia, hours });
  }
  const day = (n: number) => DAYS[n - 1].corto;
  return groups.map(g => `${day(g.from)}${g.to > g.from ? ` - ${day(g.to)}` : ''}: ${g.hours}`).join(' · ');
}
/** Lee ese mismo texto, como viene en el Excel. Null si algo no se entiende. */
export function parseSchedule(text: string): DayHours[] | null {
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().slice(0, 3); const dayOf = (s: string) => DAYS.find(d => plain(d.label) === plain(s))?.dia ?? 0;
  const out = new Map<number, DayHours>();
  for (const part of text.split(/[·;|\n]/).map(s => s.trim()).filter(Boolean)) {
    const m = /^(\p{L}+)(?:\s*(?:-|–|a)\s*(\p{L}+))?\s*:\s*(\d{1,2}:\d{2})\s*(?:-|–|a)\s*(\d{1,2}:\d{2})$/u.exec(part); if (!m) return null;
    const from = dayOf(m[1]); const to = m[2] ? dayOf(m[2]) : from; if (!from || to < from) return null;
    for (let dia = from; dia <= to; dia++) out.set(dia, { dia, abre: m[3].padStart(5, '0'), cierra: m[4].padStart(5, '0') });
  }
  const list = [...out.values()].sort((a, b) => a.dia - b.dia);
  return list.length && !scheduleProblem(list) ? list : null;
}

// ---- Punto en el mapa ----
export interface LatLng { lat: number; lng: number }
export const latLngOk = (v: unknown): v is LatLng => { const p = v as LatLng | null; return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180; };
