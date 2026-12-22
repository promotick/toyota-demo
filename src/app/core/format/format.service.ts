import { Injectable, inject } from '@angular/core';
import { formatDate, formatMoney, formatNumber, isIsoDate, isoToDate, todayIso } from '@zonacards/ui/core';
import { PROGRAM } from '../config/program-config';

/** Este momento en la zona del programa: "aaaa-mm-ddThh:mm". */
export const localNow = (zone: string) => `${todayIso(zone)}T${new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())}`;

/** Fechas, montos y números con el país y la zona horaria del programa. Nada se formatea a mano en las pantallas. */
@Injectable({ providedIn: 'root' })
export class FormatService {
  private readonly region = inject(PROGRAM).region;
  today() { return todayIso(this.region.zonaHoraria); }
  now() { return localNow(this.region.zonaHoraria); }
  number(n: number) { return formatNumber(n, this.region.pais); }
  /** Porcentaje con un decimal solo si hace falta: «21,8 %» o «21.8 %» según el país, «22 %». */
  percent(n: number) { return `${new Intl.NumberFormat(this.region.pais === 'pe' ? 'es-PE' : `es-${this.region.pais.toUpperCase()}`, { maximumFractionDigits: 1 }).format(n)} %`; }
  money(n: number) { return formatMoney(n, this.region.pais); }
  /** Acepta "aaaa-mm-dd" y "aaaa-mm-ddThh:mm" (hora local de la operación, sin zona). */
  date(v: string) {
    const day = v.slice(0, 10);
    return isIsoDate(day) ? formatDate(isoToDate(day), 'medium', { timeZone: 'UTC' }) : v;
  }
  /** «5 – 20 Feb, 2027»: no repite el mes ni el año cuando son los mismos. Sin fin, un solo día. */
  dateRange(from: string, to: string) {
    if (!to || to.slice(0, 10) === from.slice(0, 10)) return this.date(from);
    const a = this.date(from); const b = this.date(to);
    if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8, 10))} – ${b}`;
    return `${from.slice(0, 4) === to.slice(0, 4) ? a.replace(/,? \d{4}$/, '') : a} – ${b}`;
  }
  /** «Diciembre 2026», de "aaaa-mm". */
  month(v: string) { const [y, m] = v.split('-').map(Number); const name = new Intl.DateTimeFormat('es', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1))); return `${name[0].toUpperCase()}${name.slice(1)} ${y}`; }
  dateTime(v: string) { return v.length > 10 ? `${this.date(v)}, ${v.slice(11, 16)}` : this.date(v); }
}
