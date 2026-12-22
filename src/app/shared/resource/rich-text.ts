/** Lo que se lee de un texto con formato, sin sus etiquetas: para tablas, búsqueda y Excel. Cada párrafo o punto, en su línea. */
export function htmlText(v: unknown): string {
  const html = String(v ?? ''); if (!html) return '';
  const spaced = html.replace(/<\/(p|div|li|h2|h3|blockquote|tr|ul|ol)>|<br\s*\/?>/gi, m => m + '\n').replace(/<\/t[dh]>/gi, m => m + ' ');
  return bodyOf(spaced).replace(/[ \t\u00a0]*\n[ \t\u00a0\n]*/g, '\n').trim();
}
/** Largo como lo cuenta el editor. */
export const htmlLength = (v: unknown) => bodyOf(String(v ?? '')).length;
/** DOMParser no ejecuta nada de lo que lee. */
const bodyOf = (html: string) => new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';

/** Pasos desde una lista o desde el texto de una celda: uno por línea, con o sin su número. */
export function toSteps(v: unknown): string[] {
  const list = Array.isArray(v) ? v.map(x => String(x ?? '')) : String(v ?? '').split(/\r?\n/).map(x => x.replace(/^\s*(\d{1,2}[.)]|[-•])\s+/, ''));
  return list.map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/** Foto de una galería: `src` es su dirección o, si se acaba de elegir, el archivo. */
export interface Photo { src: string | File; alt: string }
