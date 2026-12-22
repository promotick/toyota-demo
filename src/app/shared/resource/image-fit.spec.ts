import { describe, expect, it } from 'vitest';
import { programConfigErrors } from '../../core/config/program-config';
import { ImageSpec, imageFit, specOk, specText } from './image-fit';

const BANNER: ImageSpec = { proporcion: '16:7', minimo: 1200, ideal: 1600 };
describe('proporción de las imágenes', () => {
  it('acepta la justa, avisa lo que se recorta y por dónde', () => {
    expect(imageFit(BANNER, 1600, 700)).toEqual({}); expect(imageFit(BANNER, 1610, 700)).toEqual({});
    expect(imageFit(BANNER, 1600, 1400).note).toBe('Se recortará 50 % del alto, arriba y abajo.'); expect(imageFit(BANNER, 3200, 700).note).toBe('Se recortará 50 % del ancho, a los costados.');
  });
  it('rechaza la que no alcanza después de recortarla, aunque sea ancha', () => {
    expect(imageFit(BANNER, 1200, 525)).toEqual({}); expect(imageFit(BANNER, 1199, 700).problem).toContain('1200 × 525 px'); expect(imageFit(BANNER, 4000, 500).problem).toContain('borrosa');
  });
  it('se describe y se revisa en la configuración del programa', () => {
    expect(specText(BANNER)).toBe('Proporción 16:7. Ideal: 1600 × 700 px.');
    for (const bad of [null, {}, { ...BANNER, proporcion: '16/7' }, { ...BANNER, proporcion: '0:7' }, { ...BANNER, ideal: 100 }, { ...BANNER, minimo: 0 }]) expect(specOk(bad)).toBeFalsy();
    expect(programConfigErrors({ recursos: { banners: { proporciones: { imagen: { proporcion: 'x' } } } } }).join()).toContain('banners.proporciones'); expect(programConfigErrors({ recursos: { banners: { proporciones: { imagen: BANNER } } } }).join()).not.toContain('proporciones');
  });
});
