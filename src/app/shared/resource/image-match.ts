/** A qué registro va una imagen, según el nombre de su archivo. El servidor real aplica las mismas reglas: ver `docs/API.md`. */
export interface NameRecord { id: number; titulo: string; /** Marca o segmento: distingue dos títulos iguales. */ apoyo?: string }
export interface NameMatch { /** Solo cuando no hay dudas. */ id: number | null; campo: string; por: 'id' | 'nombre' | null; motivo: string; /** Hasta tres, de la más parecida a la menos. */ sugerencias: number[] }
export interface NameRules { records: readonly NameRecord[]; /** El de `125.jpg`. */ campo: string; /** `{ imagenDetalle: 'detalle' }` */ suffixes: Readonly<Record<string, string>>; singular: string }

/** Palabras que no dicen nada del registro. */
const NOISE = new Set('final finales ultimo ultima copia copy editado editada nuevo nueva version web hd imagen imagenes foto fotos logo px de del la las el los en con y a al por para tu un una s id'.split(' '));
/** Los números que pone la cámara o el teléfono no son un ID. */
const CAMERA = /(^|[^a-z])(img|dsc|dscn|dscf|pxl|wa|image|photo|picture|screenshot|whatsapp|captura|foto|imagen)[\s_-]*\(?\d/;

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const words = (s: string) => plain(s).split(/[^a-z0-9]+/).filter(Boolean);
/** Si todas sobran, se quedan: hay títulos como «Final». */
const useful = (list: readonly string[]) => { const out = list.filter(w => !NOISE.has(w) && !/^v\d+$/.test(w)); return new Set(out.length ? out : list); };
const isNumber = (w: string) => /^\d+$/.test(w);
const inside = (a: ReadonlySet<string>, ...b: ReadonlySet<string>[]) => [...a].every(w => b.some(x => x.has(w)));

/** Iguales, o con una letra de diferencia en palabras largas: «pizza» y «pizzas», «cortesia» y «cortecia». */
export function alike(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1 || isNumber(a) || isNumber(b)) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let j = 0; while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}

/** Prepara los registros una vez y sirve para todos los nombres de la carga. */
export function nameMatcher({ records, campo: main, suffixes, singular }: NameRules): (nombre: string) => NameMatch {
  const list = records.map(r => ({ id: r.id, titulo: r.titulo, title: useful(words(r.titulo)), extra: new Set(words(r.apoyo ?? '').filter(w => !isNumber(w) && !NOISE.has(w))) }));
  const byId = new Map(list.map(r => [r.id, r]));
  type Item = (typeof list)[number];
  /** Tiene todo el título y nada que no sea de ese registro. */
  const named = (w: ReadonlySet<string>) => list.filter(r => r.title.size && inside(r.title, w) && inside(w, r.title, r.extra));
  const score = (w: ReadonlySet<string>, r: Item) => {
    const hit = (set: ReadonlySet<string>) => [...w].filter(x => !isNumber(x) && [...set].some(y => alike(x, y))).length;
    const t = hit(r.title); const e = hit(r.extra); return t || e ? (t * 2 + e) / w.size + t / r.title.size : 0;
  };
  /** Junto a uno muy parecido, los que solo comparten una palabra estorban. */
  const closest = (w: ReadonlySet<string>) => { const all = list.map(r => ({ id: r.id, n: score(w, r) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n || a.id - b.id); return all.filter(x => x.n >= all[0].n * 0.6).map(x => x.id); };

  return nombre => {
    const raw = plain((nombre.split(/[\\/]/).at(-1) ?? '').replace(/\.[a-z0-9]+$/i, ''))
      .replace(/\d{3,5}\s*x\s*\d{3,5}(\s*px)?/g, ' ') // medidas, no «2x1»
      .replace(/\s*\(\d{1,2}\)\s*$/, ''); // «(1)», de una descarga repetida
    const all = words(raw);
    const whole = named(useful(all)); // un título puede decir «detalle»
    const found = whole.length ? undefined : Object.entries(suffixes).find(([, s]) => all.includes(s));
    const campo = found?.[0] ?? main; const rest = found ? all.filter(w => w !== found[1]) : all; const w = useful(rest);
    const give = (id: number, por: 'id' | 'nombre'): NameMatch => ({ id, campo, por, motivo: '', sugerencias: [] });
    const ask = (motivo: string, ids: readonly number[]): NameMatch => ({ id: null, campo, por: null, motivo, sugerencias: [...new Set(ids)].slice(0, 3) });

    const byName = found ? named(w) : whole;
    // El número de «20% en toda la carta» es del descuento.
    const numbers = [...new Set([...raw.matchAll(/(?<![a-z0-9])\d+(?![a-z0-9]|\s*%)/g)].map(x => x[0]))]; const camera = CAMERA.test(raw);
    if (!camera) for (const n of numbers) {
      const r = byId.get(Number(n)); const others = new Set([...w].filter(x => x !== n));
      if (r && (others.size === 0 || inside(others, r.title, r.extra)) && !byName.some(x => x.id !== r.id)) return give(r.id, 'id');
    }
    if (byName.length === 1) return give(byName[0].id, 'nombre');
    if (byName.length) return ask(`Hay ${byName.length} con ese nombre. Elige cuál es.`, byName.map(r => r.id));

    const near = closest(w); const first = numbers[0]; const r = first === undefined ? undefined : byId.get(Number(first)); const only = w.size === 1 && isNumber([...w][0]);
    if (camera) return ask(near.length ? 'No estamos seguros de cuál es.' : 'El nombre no dice de qué registro es.', near);
    if (only) return ask(`No existe el ID ${first}.`, []);
    if (r && all[0] === first) return ask(`El ID ${first} es «${r.titulo}», pero el nombre dice otra cosa.`, [r.id, ...near]);
    return near.length ? ask('No estamos seguros de cuál es.', near) : ask(`El nombre no coincide con ${/(a|ón)$/.test(singular) ? 'ninguna' : 'ningún'} ${singular}.`, []);
  };
}
