/** Tope de imágenes por carga. */
export const MAX_IMAGES = 500;
export const isImageName = (n: string) => /\.(jpe?g|png|webp)$/i.test(n) && !/(^|\/)(__MACOSX\/|\.)/.test(n);
const TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
export interface ZipImage { nombre: string; file: File | null; problem: string }

/**
 * Las imágenes de un ZIP, abiertas en el navegador para verlas antes de subirlas. Nulo si no es un ZIP que se pueda leer.
 * Lo que pasa de `maxBytes` no se termina de descomprimir, diga lo que diga su índice.
 */
export async function zipImages(zip: Blob, maxBytes: number): Promise<ZipImage[] | null> {
  const b = new Uint8Array(await zip.arrayBuffer()); const v = new DataView(b.buffer); const text = new TextDecoder();
  if (b.length < 22 || v.getUint32(0, true) !== 0x04034b50) return null;
  let e = b.length - 22; const min = Math.max(0, e - 65535);
  while (e >= min && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < min) return null;
  const out: ZipImage[] = []; let p = v.getUint32(e + 16, true);
  while (out.length <= MAX_IMAGES && p + 46 <= b.length && v.getUint32(p, true) === 0x02014b50) {
    const [flags, method, size, len] = [v.getUint16(p + 8, true), v.getUint16(p + 10, true), v.getUint32(p + 20, true), v.getUint16(p + 28, true)]; const at = v.getUint32(p + 42, true);
    const nombre = text.decode(b.subarray(p + 46, p + 46 + len)); p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (!isImageName(nombre)) continue;
    const bad = (problem: string) => out.push({ nombre, file: null, problem });
    if (flags & 1 || (method !== 0 && method !== 8) || at + 30 > b.length) { bad('No se pudo abrir dentro del comprimido.'); continue; }
    const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true); const raw = b.slice(start, start + size);
    const data = method === 0 ? (raw.length > maxBytes ? 'big' : raw) : await inflate(raw, maxBytes);
    if (typeof data === 'string') bad(data === 'big' ? `Pesa más de ${maxBytes / 1024 / 1024} MB.` : 'No se pudo abrir dentro del comprimido.');
    else out.push({ nombre, problem: '', file: new File([data], nombre.split('/').at(-1)!, { type: TYPES[nombre.split('.').at(-1)!.toLowerCase()] }) });
  }
  return out;
}
async function inflate(raw: Uint8Array<ArrayBuffer>, max: number): Promise<Uint8Array<ArrayBuffer> | 'big' | 'bad'> {
  const reader = new Response(raw).body!.pipeThrough(new DecompressionStream('deflate-raw')).getReader(); const parts: Uint8Array[] = []; let total = 0;
  try {
    for (;;) { const { done, value } = await reader.read(); if (done) break; total += value.length; if (total > max) { await reader.cancel(); return 'big'; } parts.push(value); }
  } catch { return 'bad'; }
  const out = new Uint8Array(total); let at = 0; for (const x of parts) { out.set(x, at); at += x.length; } return out;
}
