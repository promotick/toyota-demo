import { Injectable, inject } from '@angular/core';
import { formatDate, formatMoney, formatNumber, isIsoDate, isoToDate, todayIso } from '@zonacards/ui/core';
import { PROGRAM } from '../config/program-config';

/** Fechas, montos y números con el país y la zona horaria del programa. Nada se formatea a mano en las pantallas. */
@Injectable({ providedIn: 'root' })
export class FormatService {
  private readonly region = inject(PROGRAM).region;
  today() { return todayIso(this.region.zonaHoraria); }
  number(n: number) { return formatNumber(n, this.region.pais); }
  money(n: number) { return formatMoney(n, this.region.pais); }
  /** Acepta "aaaa-mm-dd" y "aaaa-mm-ddThh:mm" (hora local de la operación, sin zona). */
  date(v: string) {
    const day = v.slice(0, 10);
    return isIsoDate(day) ? formatDate(isoToDate(day), 'medium', { timeZone: 'UTC' }) : v;
  }
  dateTime(v: string) { return v.length > 10 ? `${this.date(v)}, ${v.slice(11, 16)}` : this.date(v); }
}
