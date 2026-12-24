import { describe, expect, it } from 'vitest';
import { programConfigErrors } from '../../core/config/program-config';
import { ImageSpec, imageFit, specOk, specText } from './image-fit';

const BANNER_SLIDER: ImageSpec = { proporcion: '16:7', minimo: 1200, ideal: 1600 };
describe('proporción de las imágenes', () => {
  it('acepta la justa, avisa lo que se recorta y por dónde', () => {
    expect(imageFit(BANNER_SLIDER, 1600, 700)).toEqual({}); expect(imageFit(BANNER_SLIDER, 1610, 700)).toEqual({});
    expect(imageFit(BANNER_SLIDER, 1600, 1400).note).toBe('Se recortará 50 % del alto, arriba y abajo.'); expect(imageFit(BANNER_SLIDER, 3200, 700).note).toBe('Se recortará 50 % del ancho, a los costados.');
  });
  it('rechaza la que no alcanza después de recortarla, aunque sea ancha', () => {
    expect(imageFit(BANNER_SLIDER, 1200, 525)).toEqual({}); expect(imageFit(BANNER_SLIDER, 1199, 700).problem).toContain('1200 × 525 px'); expect(imageFit(BANNER_SLIDER, 4000, 500).problem).toContain('borrosa');
  });
  it('se describe y se revisa en la configuración del programa', () => {
    expect(specText(BANNER_SLIDER)).toBe('Proporción 16:7. Ideal: 1600 × 700 px.');
    for (const bad of [null, {}, { ...BANNER_SLIDER, proporcion: '16/7' }, { ...BANNER_SLIDER, proporcion: '0:7' }, { ...BANNER_SLIDER, ideal: 100 }, { ...BANNER_SLIDER, minimo: 0 }]) expect(specOk(bad)).toBeFalsy();
    expect(programConfigErrors({ recursos: { banners: { proporciones: { imagen: { proporcion: 'x' } } } } }).join()).toContain('banners.proporciones'); expect(programConfigErrors({ recursos: { banners: { proporciones: { imagen: BANNER_SLIDER } } } }).join()).not.toContain('proporciones');
  });
});
