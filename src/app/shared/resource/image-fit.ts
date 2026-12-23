/** Espacio en el que la plataforma muestra una imagen. `minimo` e `ideal` son anchos en píxeles, ya recortada a esa proporción. */
export interface ImageSpec { proporcion: string; minimo: number; ideal: number }

const parts = (p: string) => p.split(':').map(Number) as [number, number];
export const ratioOf = (s: ImageSpec) => { const [w, h] = parts(s.proporcion); return w / h; };
export const px = (s: ImageSpec, w: number) => `${w} × ${Math.round(w / ratioOf(s))} px`;
/** «Proporción 16:7. Ideal: 1600 × 700 px.» */
export const specText = (s: ImageSpec) => `Proporción ${s.proporcion}. Ideal: ${px(s, s.ideal)}.`;

export const specOk = (x: unknown): x is ImageSpec => {
  const s = x as Partial<ImageSpec> | null; const m = /^([1-9]\d?):([1-9]\d?)$/.test(String(s?.proporcion));
  return m && Number.isInteger(s?.minimo) && Number.isInteger(s?.ideal) && s!.minimo! > 0 && s!.ideal! >= s!.minimo!;
};

/**
 * La imagen siempre llena su espacio, así que lo que sobra se recorta por igual a ambos lados.
 * `problem`: no alcanza el tamaño y se vería borrosa. `note`: se puede usar, pero pierde una parte.
 */
export function imageFit(s: ImageSpec, w: number, h: number): { problem?: string; note?: string } {
  const ratio = ratioOf(s); const used = Math.min(w, h * ratio);
  if (Math.round(used) < s.minimo) return { problem: `Mide ${w} × ${h} px y se vería borrosa. Usa una de ${px(s, s.minimo)} o más.` };
  const wide = w / h > ratio; const lost = Math.round((wide ? 1 - used / w : 1 - used / ratio / h) * 100);
  return lost < 3 ? {} : { note: `Se recortará ${lost} % ${wide ? 'del ancho, a los costados' : 'del alto, arriba y abajo'}.` };
}

/** Medidas de una imagen, con su orientación ya aplicada. Nulo si no se puede leer. */
export async function imageSize(file: Blob): Promise<{ w: number; h: number } | null> {
  try { const b = await createImageBitmap(file); const out = { w: b.width, h: b.height }; b.close(); return out; } catch { return null; }
}
/** Medidas de una imagen ya guardada. */
export function urlSize(url: string): Promise<{ w: number; h: number } | null> {
  return new Promise(done => { const i = new Image(); i.onload = () => done({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => done(null); i.src = url; });
}
/** Revisa un archivo contra el espacio donde se mostrará. */
export async function fileFit(s: ImageSpec | undefined, file: Blob): Promise<{ problem?: string; note?: string }> {
  const m = s && (await imageSize(file)); return s && m ? imageFit(s, m.w, m.h) : {};
}
