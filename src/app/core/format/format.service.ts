import { Injectable, inject } from '@angular/core';
import { formatDate, formatMoney, formatNumber, isIsoDate, isoToDate, todayIso } from '@zonacards/ui/core';
import { PROGRAM } from '../config/program-config';

/** Fechas, montos y números con el país y la zona horaria del programa. Nada se formatea a mano en las pantallas. */
@Injectable({ providedIn: 'root' })
export class FormatService {
  private readonly region = inject(PROGRAM).region;
  today() { return todayIso(this.region.zonaHoraria); }
  number(n: number) { return formatNumber(n, this.region.pais); }
  /** Porcentaje con un decimal solo si hace falta: «21,8 %» o «21.8 %» según el país, «22 %». */
  percent(n: number) { return `${new Intl.NumberFormat(this.region.pais === 'pe' ? 'es-PE' : `es-${this.region.pais.toUpperCase()}`, { maximumFractionDigits: 1 }).format(n)} %`; }
  money(n: number) { return formatMoney(n, this.region.pais); }
  /** Acepta "aaaa-mm-dd" y "aaaa-mm-ddThh:mm" (hora local de la operación, sin zona). */
  date(v: string) {
    const day = v.slice(0, 10);
    return isIsoDate(day) ? formatDate(isoToDate(day), 'medium', { timeZone: 'UTC' }) : v;
  }
  /** «Diciembre 2026», de "aaaa-mm". */
  month(v: string) { const [y, m] = v.split('-').map(Number); const name = new Intl.DateTimeFormat('es', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1))); return `${name[0].toUpperCase()}${name.slice(1)} ${y}`; }
  dateTime(v: string) { return v.length > 10 ? `${this.date(v)}, ${v.slice(11, 16)}` : this.date(v); }
}
