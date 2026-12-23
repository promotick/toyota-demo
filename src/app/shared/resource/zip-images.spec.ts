import { describe, expect, it } from 'vitest';
import { zipImages } from './zip-images';

type Item = { name: string; data: Uint8Array<ArrayBuffer>; method?: number; flags?: number };
const deflate = async (d: Uint8Array<ArrayBuffer>) => new Uint8Array(await new Response(new Response(d).body!.pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
const zip = async (items: Item[]) => {
  const files: Uint8Array[] = []; const index: Uint8Array[] = []; let at = 0;
  for (const { name, data, method = 8, flags = 0 } of items) {
    const n = new TextEncoder().encode(name); const z = method === 8 ? await deflate(data) : data;
    const h = new Uint8Array(30); const v = new DataView(h.buffer); v.setUint32(0, 0x04034b50, true); v.setUint16(8, method, true); v.setUint16(26, n.length, true); files.push(h, n, z);
    const c = new Uint8Array(46); const w = new DataView(c.buffer); w.setUint32(0, 0x02014b50, true); w.setUint16(8, flags, true); w.setUint16(10, method, true); w.setUint32(20, z.length, true); w.setUint16(28, n.length, true); w.setUint32(42, at, true); index.push(c, n);
    at += 30 + n.length + z.length;
  }
  const end = new Uint8Array(22); const e = new DataView(end.buffer); e.setUint32(0, 0x06054b50, true); e.setUint16(10, items.length, true); e.setUint32(16, at, true);
  const all = [...files, ...index, end]; const out = new Uint8Array(all.reduce((t, x) => t + x.length, 0)); let p = 0; for (const x of all) { out.set(x, p); p += x.length; }
  return { arrayBuffer: async () => out.buffer } as unknown as Blob;
};
const data = new Uint8Array(3000).map((_, i) => i % 7);

describe('imágenes de un ZIP', () => {
  it('abre las comprimidas y las guardadas tal cual, y deja fuera lo que no es imagen', async () => {
    const r = await zipImages(await zip([{ name: 'a/1.jpg', data }, { name: '2.PNG', data, method: 0 }, { name: 'leeme.txt', data }, { name: '__MACOSX/._1.jpg', data }]), 5000);
    expect(r!.map(x => [x.nombre, x.file?.name, x.file?.type, x.file?.size])).toEqual([['a/1.jpg', '1.jpg', 'image/jpeg', 3000], ['2.PNG', '2.PNG', 'image/png', 3000]]);
  });
  it('corta la que pasa del límite y avisa de las que no puede abrir', async () => {
    const r = await zipImages(await zip([{ name: '1.jpg', data }, { name: '2.jpg', data, flags: 1 }, { name: '3.jpg', data, method: 9 }]), 1024);
    expect(r!.every(x => !x.file)).toBe(true); expect(r![0].problem).toContain('Pesa más'); expect(r![1].problem).toContain('No se pudo abrir'); expect(r![2].problem).toContain('No se pudo abrir');
  });
  it('lo que no es un ZIP no se abre', async () => expect(await zipImages({ arrayBuffer: async () => new ArrayBuffer(40) } as unknown as Blob, 10)).toBeNull());
});
