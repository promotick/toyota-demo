import { FieldContext, FieldNote } from '../../shared/resource/resource.model';

/**
 * La etiqueta y el precio sugerido de un beneficio. Son funciones puras: las usan el formulario, para mostrarlas mientras se escribe,
 * y el servidor, que es quien las entrega a la webview.
 */
export const ESTILOS_ETIQUETA = [{ value: 'off', label: '30% OFF' }, { value: 'dscto', label: '30% Dscto.' }] as const;
const SUFIJO: Record<string, string> = { off: 'OFF', dscto: 'Dscto.' };

type Values = Record<string, unknown>;
type Money = (n: number) => string;
const num = (x: unknown) => (x === null || x === undefined || x === '' ? null : Number(x));

/** El texto propio manda. Sin él: gratis, el descuento, la promoción u oferta. Vacía si todavía falta el tipo o su valor. */
export function offerLabel(b: Values, estilo: unknown, money: Money): string {
  const own = String(b['etiquetaTexto'] ?? '').trim(); if (own) return own;
  const tipo = b['tipoBeneficio']; const v = num(b['valorBeneficio']); if (!tipo) return '';
  if (tipo === 'regalo' || num(b['precioDescuento']) === 0 || (tipo === 'porcentaje' && v === 100)) return 'GRATIS';
  const off = SUFIJO[String(estilo)] ?? SUFIJO['off'];
  if (tipo === 'porcentaje') return v ? `${v}% ${off}` : '';
  if (tipo === 'monto') return v ? `${money(v).replace(/\u00a0/g, ' ').replace(/[.,]00$/, '')} ${off}` : '';
  return tipo === 'precio' ? 'OFERTA' : String(tipo);
}

/** Lo que se pagaría según el descuento y su tope. En 2x1 y 3x2, el precio regular es el de todas las unidades. */
export function suggestedPrice(b: Values): number | null {
  const regular = num(b['precioRegular']); const v = num(b['valorBeneficio']); if (!regular || regular < 0) return null;
  const round = (n: number) => Math.round(Math.max(0, n) * 100) / 100;
  switch (b['tipoBeneficio']) {
    case 'porcentaje': return v && v <= 100 ? round(regular - Math.min((regular * v) / 100, num(b['tope']) || Infinity)) : null;
    case 'monto': return v ? round(regular - v) : null;
    case '2x1': return round(regular / 2);
    case '3x2': return round((regular * 2) / 3);
    default: return null;
  }
}

/** Las marcas redondean (S/ 13.93 se publica como S/ 13.90): solo se avisa si la diferencia pasa del 5 % o de 1. */
export function priceOff(b: Values): boolean {
  const s = suggestedPrice(b); const p = num(b['precioDescuento']);
  return s !== null && p !== null && Math.abs(p - s) > Math.min(1, s * 0.05) + 0.001;
}

/** Cuánto se ahorra, en porcentaje entero. Nada si ya es gratis o si la etiqueta automática dice el mismo porcentaje. */
export function savings(b: Values): number | null {
  const regular = num(b['precioRegular']); const sale = num(b['precioDescuento']); if (!regular || !sale || b['tipoBeneficio'] === 'regalo') return null;
  if (b['tipoBeneficio'] === 'porcentaje' && !String(b['etiquetaTexto'] ?? '').trim()) return null;
  const n = Math.round((1 - sale / regular) * 100); return n > 0 ? n : null;
}

export const labelNote = (v: Values, x: FieldContext): FieldNote | null => { const badge = offerLabel(v, x.iniciales['etiquetaDescuento'], x.money); return badge ? { text: 'Se verá así:', badge } : null; };
export const regularNote = (v: Values): FieldNote | null => (v['tipoBeneficio'] === '2x1' || v['tipoBeneficio'] === '3x2' ? { text: `Lo que cuestan las ${String(v['tipoBeneficio'])[0]} unidades juntas.` } : null);
export function priceNote(v: Values, x: FieldContext): FieldNote | null {
  const s = suggestedPrice(v); if (s === null) return null;
  const p = num(v['precioDescuento']); const off = priceOff(v); if (p !== null && !off) return null;
  return { text: off ? `No coincide con el descuento: saldría ${x.money(s)}.` : `Según el descuento, sale ${x.money(s)}.`, warn: off, use: { label: `Usar ${x.money(s)}`, value: s } };
}
