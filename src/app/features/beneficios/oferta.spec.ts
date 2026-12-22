import { describe, expect, it } from 'vitest';
import { offerLabel, priceNote, priceOff, savings, suggestedPrice } from './oferta';

const money = (n: number) => `S/\u00a0${n.toFixed(2)}`;
const label = (b: object, e = 'off') => offerLabel(b as Record<string, unknown>, e, money);

describe('oferta', () => {
  it('arma la etiqueta por tipo; el texto propio manda y 0 es gratis', () => {
    expect(label({ tipoBeneficio: 'porcentaje', valorBeneficio: 12.5 })).toBe('12.5% OFF'); expect(label({ tipoBeneficio: 'monto', valorBeneficio: 7.5 }, 'dscto')).toBe('S/ 7.50 Dscto.');
    expect(label({ tipoBeneficio: 'porcentaje', valorBeneficio: 20, precioDescuento: 0 })).toBe('GRATIS'); expect(label({ tipoBeneficio: 'porcentaje', valorBeneficio: 100 })).toBe('GRATIS');
    expect(label({ tipoBeneficio: '3x2', etiquetaTexto: ' Solo hoy ' })).toBe('Solo hoy'); expect(label({})).toBe(''); expect(label({ tipoBeneficio: 'porcentaje' })).toBe('');
  });
  it('sugiere el precio con el tope y las unidades', () => {
    const p = (b: object) => suggestedPrice({ precioRegular: 90, ...b });
    expect(p({ tipoBeneficio: 'porcentaje', valorBeneficio: 20 })).toBe(72); expect(p({ tipoBeneficio: 'porcentaje', valorBeneficio: 20, tope: 10 })).toBe(80); expect(p({ tipoBeneficio: 'monto', valorBeneficio: 100 })).toBe(0);
    expect(p({ tipoBeneficio: '2x1' })).toBe(45); expect(p({ tipoBeneficio: '3x2' })).toBe(60); expect(p({ tipoBeneficio: 'precio' })).toBeNull(); expect(suggestedPrice({ tipoBeneficio: '2x1' })).toBeNull();
  });
  it('dice el ahorro solo si la etiqueta no lo dice ya', () => {
    const p = { precioRegular: 28.9, precioDescuento: 14.5 }; expect(savings({ ...p, tipoBeneficio: '2x1' })).toBe(50); expect(savings({ ...p, tipoBeneficio: 'porcentaje' })).toBeNull(); expect(savings({ ...p, tipoBeneficio: 'porcentaje', etiquetaTexto: 'Solo hoy' })).toBe(50);
    expect(savings({ ...p, tipoBeneficio: 'precio', precioDescuento: 0 })).toBeNull(); expect(savings({ ...p, tipoBeneficio: 'precio', precioDescuento: 28.9 })).toBeNull(); expect(savings({ tipoBeneficio: '2x1' })).toBeNull();
  });
  it('acepta los redondeos que ya publica la webview y avisa del resto', () => {
    const off = (tipoBeneficio: string, valorBeneficio: number | null, precioRegular: number, precioDescuento: number) => priceOff({ tipoBeneficio, valorBeneficio, precioRegular, precioDescuento });
    expect(off('porcentaje', 30, 19.9, 13.9)).toBe(false); expect(off('2x1', null, 32.9, 16.9)).toBe(false); expect(off('2x1', null, 18.5, 9.5)).toBe(false); expect(off('porcentaje', 20, 100, 50)).toBe(true); expect(off('porcentaje', 20, 5, 4.9)).toBe(true);
    expect(priceNote({ tipoBeneficio: 'porcentaje', valorBeneficio: 20, precioRegular: 100, precioDescuento: 50 }, { iniciales: {}, money })).toMatchObject({ warn: true, use: { value: 80 } });
  });
});
