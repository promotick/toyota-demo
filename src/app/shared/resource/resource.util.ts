import { isIsoDate } from '@zonacards/ui/core';
import { previousRange } from '@zonacards/ui/date-range';
import { moduleById } from '../../core/access/modules';
import { ProgramConfig } from '../../core/config/program-config';
import { ColumnDef, FieldDef, RelatedDef, ResourceDef, ResourceEndpoints, ResourceQuery, Row, StatusLook } from './resource.model';

/** Rutas por convención; un recurso solo declara lo que se aparta de ella. */
export function endpointsOf(def: Pick<ResourceDef, 'module' | 'endpoints'>, apiBase: string): ResourceEndpoints {
  const b = apiBase + moduleById(def.module).path;
  const conv: ResourceEndpoints = {
    list: `${b}/listar`, detail: id => `${b}/${id}`, save: `${b}/guardar`, toggle: `${b}/actualizar-estado`, toggleMany: `${b}/actualizar-estados`, activity: id => `${b}/${id}/actividad`, related: id => `${b}/${id}/relacionados`, impact: `${b}/impacto-estado`, cancel: `${b}/anular`, cancelBatch: `${b}/anular-lote`, images: `${b}/cargar-imagenes`,
    exportXlsx: `${b}/descargar-excel`, importXlsx: `${b}/subir-excel`, importErrors: `${b}/descargar-excel-error`, currentXlsx: `${b}/descargar-excel-actualizar`, matchImages: `${b}/asignar-imagenes`, openArchive: `${b}/revisar-comprimido`, uploadArchive: `${b}/cargar-comprimido`,
  };
  const own = Object.fromEntries(Object.entries(def.endpoints ?? {}).map(([k, v]) => [k, typeof v === 'string' ? apiBase + v : v]));
  return { ...conv, ...own };
}

/** Aplica a un recurso los nombres y omisiones del programa, y quita lo que depende de un módulo apagado. */
export function applyProgram(def: ResourceDef, program: ProgramConfig): ResourceDef {
  const o = program.recursos[def.module] ?? {};
  const off = new Set(program.modulos.desactivados);
  const hidden = new Set(o.ocultar ?? []);
  const keep = (x: { id: string; module?: string; count?: ColumnDef['count'] }) => !hidden.has(x.id) && !(x.module && off.has(x.module)) && !(x.count && off.has(x.count.module));
  const tag = (id: string, label: string) => o.etiquetas?.[id] ?? label;
  const singular = o.singular ?? def.singular;
  return {
    ...def,
    titulo: o.titulo ?? def.titulo,
    singular,
    plural: o.titulo?.toLowerCase() ?? def.plural,
    nuevo: def.nuevo && (o.nuevo ?? def.nuevo),
    columns: def.columns.filter(keep).map(c => ({ ...c, header: tag(c.id, c.header), ref: c.ref && !off.has(c.ref.module) ? c.ref : undefined, cell: c.cell && { ...c.cell, header: c.cell.header && tag('celda.' + c.id, c.cell.header) } })),
    related: def.related?.filter(x => !off.has(x.module)),
    dependents: def.dependents?.filter(x => !off.has(x.module)),
    actions: def.actions?.filter(x => !x.module || !off.has(x.module)),
    shortcuts: def.shortcuts?.filter(x => !off.has(x.module)),
    card: { ...def.card, fields: def.card.fields.filter(f => def.columns.some(c => c.id === f && keep(c))) },
    detail: def.detail && { ...def.detail, extra: def.detail.extra?.filter(keep).map(c => ({ ...c, header: tag(c.id, c.header) })) },
    hub: def.hub && {
      ...def.hub, facts: def.hub.facts.filter(f => !hidden.has(f)), counts: def.hub.counts.filter(c => !hidden.has(c.field) && [...def.columns, ...(def.detail?.extra ?? [])].some(x => x.id === c.field && keep(x))),
      tabs: def.hub.tabs.filter(t => !off.has(t.list.module)),
    },
    totals: def.totals?.filter(t => !t.field || !hidden.has(t.field)).map(t => ({ ...t, label: tag('total.' + t.id, t.label) })),
    filters: def.filters?.filter(keep).map(f => ({ ...f, label: tag(f.id, f.label), ...(f.options ? { options: f.options.filter(x => !x.module || !off.has(x.module)) } : {}) })),
    importer: def.importer && { ...def.importer, columns: def.importer.columns.filter(c => !hidden.has(c.key) && !(c.module && off.has(c.module))).map(c => (c.rule ? { ...c, required: program.reglas[c.rule] } : c)) },
    form: def.form && {
      ...def.form,
      sections: def.form.sections
        .map(s => ({ ...s, fields: s.fields.filter(keep).map(f => ({ ...f, label: tag(f.id, f.label), space: o.proporciones?.[f.id] ?? f.space, ...(f.spaces ? { spaces: { ...f.spaces, by: Object.fromEntries(Object.entries(f.spaces.by).map(([k, s]) => [k, o.proporciones?.[`${f.id}.${k}`] ?? s])) } } : {}) })) }))
        .filter(s => s.fields.length),
    },
  };
}

export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_SIZE = 25;

/** Hoy menos n meses, sin pasarse de fin de mes (31 may − 3 = 28 feb). */
export function monthsAgo(today: string, n: number): string {
  const [y, m, d] = today.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 - n, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Filtros del listado relacionado, para la fila `r`. Los usan el enlace «Ver todo» y la API simulada: la cantidad y el listado coinciden. */
export function relatedFilters(rel: RelatedDef, r: Record<string, unknown>, today: string): Record<string, string> {
  return { [rel.filter]: String(r[rel.from ?? 'id']), ...(rel.months ? { periodo: rangeText(monthsAgo(today, rel.months), today) } : {}) };
}
export const rangeText = (from: string, to: string) => `${from}~${to}`;
const realDate = (v: string | undefined): v is string => { if (!v || !isIsoDate(v)) return false; const d = new Date(v + 'T00:00:00Z'); return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v); };
export function parseRange(v: string | undefined): { from: string; to: string } | null {
  const [from, to] = (v ?? '').split('~');
  return realDate(from) && realDate(to) && from <= to ? { from, to } : null;
}

/** La misma consulta en el periodo anterior de igual duración. Solo interesa el total: pide una fila. */
export function previousQuery(def: ResourceDef, q: ResourceQuery): { query: ResourceQuery; from: string; to: string } | null {
  const f = def.filters?.find(x => x.type === 'daterange'); const r = f && parseRange(q.filters[f.id]);
  if (!f || !r) return null;
  const [from, to] = previousRange(r.from, r.to);
  return { query: { ...q, filters: { ...q.filters, [f.id]: rangeText(from, to) }, page: 1, size: 1 }, from, to };
}
/** Variación en %, redondeada. Sin base (0 antes) no hay porcentaje que decir. */
export const variation = (now: number, before: number): number | null => (before ? Math.round(((now - before) / before) * 100) : null);

export function defaultFilters(def: ResourceDef, today: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of def.filters ?? []) if (f.defaultMonths) out[f.id] = rangeText(monthsAgo(today, f.defaultMonths), today);
  return out;
}

/** URL → consulta. Lo que no es válido se ignora: una URL editada a mano nunca rompe la pantalla. */
export function parseQuery(def: ResourceDef, get: (k: string) => string | null, today: string): ResourceQuery {
  const orden = get('orden') ?? '';
  const sortId = orden.replace(/^-/, '');
  const sortOk = sortChoices(def).some(c => c.id === orden);
  const filters = defaultFilters(def, today);
  for (const f of def.filters ?? []) {
    const v = get('f.' + f.id);
    if (v === null) continue;
    const ok = f.type === 'daterange' ? parseRange(v) !== null : f.lookup || f.type === 'record' ? /^\d+$/.test(v) : (f.options ?? []).some(o => o.value === v);
    if (ok) filters[f.id] = v;
  }
  const page = Number(get('pagina')); const size = Number(get('filas'));
  return {
    q: (get('q') ?? '').slice(0, 80),
    filters,
    sort: sortOk ? sortId : def.sort.id,
    desc: sortOk ? orden.startsWith('-') : def.sort.desc,
    page: Number.isInteger(page) && page > 0 ? page : 1,
    size: (PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_SIZE,
  };
}

/** Consulta → URL, sin los valores por defecto. null quita el parámetro. */
export function toQueryParams(def: ResourceDef, q: ResourceQuery, today: string): Record<string, string | null> {
  const base = defaultFilters(def, today);
  const out: Record<string, string | null> = {
    q: q.q || null,
    orden: q.sort !== def.sort.id || q.desc !== def.sort.desc ? (q.desc ? '-' : '') + q.sort : null,
    pagina: q.page > 1 ? String(q.page) : null,
    filas: q.size !== DEFAULT_SIZE ? String(q.size) : null,
  };
  for (const f of def.filters ?? []) { const v = q.filters[f.id]; out['f.' + f.id] = v && v !== base[f.id] ? v : null; }
  return out;
}

/** Cuerpo de POST …/listar. */
export function toListBody(q: ResourceQuery) {
  return { start: (q.page - 1) * q.size, length: q.size, busqueda: q.q, filtros: q.filters, orden: { campo: q.sort, desc: q.desc } };
}
/** Los mismos filtros para la descarga: viajan en la URL y no en la sesión, así dos pestañas no se pisan. */
export function toExportParams(q: ResourceQuery): Record<string, string> {
  const out: Record<string, string> = { orden: (q.desc ? '-' : '') + q.sort };
  if (q.q) out['busqueda'] = q.q;
  for (const [k, v] of Object.entries(q.filters)) out['f.' + k] = v;
  return out;
}

/** Opciones de «Ordenar». El ID no le dice nada a la persona: su orden es el de creación. */
export function sortChoices(def: ResourceDef): { id: string; label: string }[] {
  const word = (type: string | undefined, desc: boolean) => type === 'date' || type === 'datetime' ? (desc ? 'más recientes' : 'más antiguos')
    : type === 'number' || type === 'money' || type === 'percent' ? (desc ? 'mayor a menor' : 'menor a mayor') : (desc ? 'Z a A' : 'A a Z');
  const byId = def.sort.id === 'id' || def.columns.some(c => c.id === 'id' && c.sortable);
  return [
    ...(byId ? [{ id: '-id', label: 'Últimos agregados' }, { id: 'id', label: 'Primeros agregados' }] : []),
    ...def.columns.filter(c => c.sortable && c.id !== 'id').flatMap(c => [false, true].map(desc => ({ id: (desc ? '-' : '') + c.id, label: `${c.header}: ${word(c.type, desc)}` }))),
  ];
}

export const formFields = (def: ResourceDef): FieldDef[] => (def.form?.sections ?? []).flatMap(s => s.fields);
export const visibleFields = (def: ResourceDef, v: Record<string, unknown>) => formFields(def).filter(f => !f.showIf || f.showIf(v));
/** Sus registros se cambian desde el panel: se crean, se editan, se anulan o cambian de estado. Un reporte, no. */
export const isManaged = (def: ResourceDef) => !!(def.form || def.toggle || def.importer || def.cancel);
/** Se sube aparte, después de guardar los datos. */
export const isFile = (f: { type: string }) => f.type === 'image' || f.type === 'gallery';
/** La medida de una imagen para esos valores del registro. */
export const spaceOf = (f: FieldDef, v: Record<string, unknown>) => (f.spaces && f.spaces.by[String(v[f.spaces.field])]) ?? f.space;
export const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);

/** Campos obligatorios del formulario que un registro ya guardado no tiene: pasa con lo que llega por Excel. */
export const missingFields = (def: ResourceDef, r: Record<string, unknown>) => formFields(def).filter(f => f.required && (!f.showIf || f.showIf(r)) && isEmpty(r[f.id])).map(f => f.label);

/** Qué decir de un registro activo en lugar de «Activo»: lo oculta otro registro o le falta un paso. */
export function activeLook(def: ResourceDef | null | undefined, r: Row): StatusLook | null {
  return def?.hiddenBy && r[def.hiddenBy.field] ? { tone: 'warning', icon: 's:eye-closed', text: def.hiddenBy.text } : def?.pending?.when(r) ? def.pending.look : null;
}
