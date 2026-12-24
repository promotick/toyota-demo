import { ImageSpec } from '../shared/resource/image-fit';

/** Medidas de la webview, iguales en celular y computadora. Otro programa las cambia en `recursos.{módulo}.proporciones` de su configuración. */
/** El slider del inicio. */
export const BANNER_SLIDER: ImageSpec = { proporcion: '16:7', minimo: 1200, ideal: 1600 };
/** Los que van fijos, uno debajo del otro. */
export const BANNER_BLOQUE: ImageSpec = { proporcion: '7:5', minimo: 840, ideal: 1400 };
export const LOGO_MARCA: ImageSpec = { proporcion: '1:1', minimo: 200, ideal: 512 };
export const TARJETA: ImageSpec = { proporcion: '16:10', minimo: 640, ideal: 1200 };
/** El beneficio abierto, su galería y los eventos. */
export const FOTO: ImageSpec = { proporcion: '4:3', minimo: 800, ideal: 1200 };
