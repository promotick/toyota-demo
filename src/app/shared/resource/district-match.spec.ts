import { describe, expect, it } from 'vitest';
import ubigeo from '@zonacards/tokens/assets/geo/ubigeo-pe.json';
import { matchPin } from './district-match';

const fit = (lat: number, lng: number, code: string | null) => { const m = matchPin({ lat, lng }, code, ubigeo.distritos); return [m.fit, m.nearest?.codigo ?? null]; };
describe('pin y distrito', () => {
  it('acepta un pin dentro del distrito y cerca de su límite', () => { expect(fit(-12.1211, -77.0297, '150122')[0]).toBe('ok'); expect(fit(-12.105, -77.035, '150122')[0]).toBe('ok'); });
  it('un distrito extenso no se contradice por estar lejos de su centro', () => { expect(fit(-11.95, -76.99, '150132')[0]).not.toBe('away'); });
  it('en otra provincia, el distrito cambia', () => { const [k, code] = fit(-16.399, -71.535, '150122'); expect(k).toBe('away'); expect(String(code).slice(0, 4)).toBe('0401'); });
  it('en otro distrito de la provincia solo lo sugiere', () => { expect(fit(-11.93, -77.05, '150122')[0]).toBe('near'); });
  it('sin distrito elegido propone el más cercano; en el mar o fuera del país, ninguno', () => { expect(fit(-12.1211, -77.0297, null)).toEqual(['away', '150122']); expect(fit(-20, -90, '150122')).toEqual(['nowhere', null]); });
});
