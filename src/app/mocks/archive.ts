/** Nombres de los archivos de un ZIP o RAR leyendo solo sus índices. Para la demo: el servidor real abre y revisa el contenido. */
export function listArchive(b: Uint8Array): { nombre: string; bytes: number }[] | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); const text = new TextDecoder();
  if (b.length > 22 && v.getUint32(0, true) === 0x04034b50) return listZip(b, v, text);
  const sig = (s: number[]) => s.every((x, i) => b[i] === x);
  if (sig([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00])) return listRar5(b, text);
  if (sig([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x00])) return listRar4(b, v, text);
  return null;
}
type Entry = { nombre: string; bytes: number };
const MAX = 5000;

function listZip(b: Uint8Array, v: DataView, text: TextDecoder): Entry[] | null {
  let e = b.length - 22; const min = Math.max(0, e - 65535);
  while (e >= min && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < min) return null;
  let p = v.getUint32(e + 16, true); const n = Math.min(v.getUint16(e + 10, true), MAX); const out: Entry[] = [];
  for (let i = 0; i < n && p + 46 <= b.length && v.getUint32(p, true) === 0x02014b50; i++) {
    const len = v.getUint16(p + 28, true); const nombre = text.decode(b.subarray(p + 46, p + 46 + len));
    if (!nombre.endsWith('/')) out.push({ nombre, bytes: v.getUint32(p + 24, true) });
    p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
function listRar4(b: Uint8Array, v: DataView, text: TextDecoder): Entry[] {
  const out: Entry[] = []; let p = 7;
  while (p + 7 <= b.length && out.length < MAX) {
    const type = b[p + 2]; const flags = v.getUint16(p + 3, true); const size = v.getUint16(p + 5, true);
    if (size < 7) break;
    let data = 0;
    if (type === 0x74 && p + 32 <= b.length) {
      data = v.getUint32(p + 7, true);
      const start = p + 32 + (flags & 0x100 ? 8 : 0); const raw = b.subarray(start, start + v.getUint16(p + 26, true)); const zero = raw.indexOf(0);
      if ((flags & 0xe0) !== 0xe0) out.push({ nombre: text.decode(zero < 0 ? raw : raw.subarray(0, zero)).replaceAll('\\', '/'), bytes: v.getUint32(p + 11, true) });
    } else if (flags & 0x8000 && p + 11 <= b.length) data = v.getUint32(p + 7, true);
    if (type === 0x7b) break;
    p += size + data;
  }
  return out;
}
function listRar5(b: Uint8Array, text: TextDecoder): Entry[] {
  const out: Entry[] = []; let p = 8;
  const vint = () => { let x = 0; let m = 1; for (let i = 0; i < 8 && p < b.length; i++) { const c = b[p++]; x += (c & 0x7f) * m; if (!(c & 0x80)) break; m *= 128; } return x; };
  while (p + 7 < b.length && out.length < MAX) {
    p += 4;
    const size = vint(); const start = p; const type = vint(); const flags = vint();
    if (flags & 1) vint();
    const data = flags & 2 ? vint() : 0;
    if (type === 2) {
      const ff = vint(); const bytes = vint(); vint();
      if (ff & 2) p += 4;
      if (ff & 4) p += 4;
      vint(); vint(); const len = vint();
      if (!(ff & 1)) out.push({ nombre: text.decode(b.subarray(p, p + len)), bytes });
    }
    if (type === 5 || size < 1) break;
    p = start + size + data;
  }
  return out;
}
