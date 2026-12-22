import { isIsoDate } from '@zonacards/ui/core';
import { previousRange } from '@zonacards/ui/date-range';
import { moduleById } from '../../core/access/modules';
import { ProgramConfig } from '../../core/config/program-config';
import { FieldDef, ResourceDef, ResourceEndpoints, ResourceQuery } from './resource.model';

/** Rutas por convención; un recurso solo declara lo que se aparta de ella. */
export function endpointsOf(def: ResourceDef, apiBase: string): ResourceEndpoints {
  const b = apiBase + moduleById(def.module).path;
  const conv: ResourceEndpoints = {
    list: `${b}/listar`, detail: id => `${b}/${id}`, save: `${b}/guardar`, toggle: `${b}/actualizar-estado`, history: id => `${b}/${id}/historial`, activity: id => `${b}/${id}/actividad`, images: `${b}/cargar-imagenes`,
    exportXlsx: `${b}/descargar-excel`, importXlsx: `${b}/subir-excel`, importErrors: `${b}/descargar-excel-error`,
  };
  const own = Object.fromEntries(Object.entries(def.endpoints ?? {}).map(([k, v]) => [k, typeof v === 'string' ? apiBase + v : v]));
  return { ...conv, ...own };
}

/** Aplica a un recurso los nombres y omisiones del programa, y quita lo que depende de un módulo apagado. */
export function applyProgram(def: ResourceDef, program: ProgramConfig): ResourceDef {
  const o = program.recursos[def.module] ?? {};
  const off = new Set(program.modulos.desactivados);
  const hidden = new Set(o.ocultar ?? []);
  const keep = (x: { id: string; module?: string }) => !hidden.has(x.id) && !(x.module && off.has(x.module));
  const tag = (id: string, label: string) => o.etiquetas?.[id] ?? label;
  const singular = o.singular ?? def.singular;
  return {
    ...def,
    titulo: o.titulo ?? def.titulo,
    singular,
    plural: o.titulo?.toLowerCase() ?? def.plural,
    nuevo: def.nuevo && (o.nuevo ?? def.nuevo),
    columns: def.columns.filter(keep).map(c => ({ ...c, header: tag(c.id, c.header) })),
    card: { ...def.card, fields: def.card.fields.filter(f => def.columns.some(c => c.id === f && keep(c))) },
    detail: def.detail && { ...def.detail, extra: def.detail.extra?.filter(keep).map(c => ({ ...c, header: tag(c.id, c.header) })) },
    totals: def.totals?.filter(t => !t.field || !hidden.has(t.field)).map(t => ({ ...t, label: tag('total.' + t.id, t.label) })),
    filters: def.filters?.filter(keep).map(f => ({ ...f, label: tag(f.id, f.label) })),
    form: def.form && {
      ...def.form,
      sections: def.form.sections
        .map(s => ({ ...s, fields: s.fields.filter(keep).map(f => ({ ...f, label: tag(f.id, f.label) })) }))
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
  const sortOk = def.columns.some(c => c.id === sortId && c.sortable);
  const filters = defaultFilters(def, today);
  for (const f of def.filters ?? []) {
    const v = get('f.' + f.id);
    if (v === null) continue;
    const ok = f.type === 'daterange' ? parseRange(v) !== null : f.lookup ? /^\d+$/.test(v) : (f.options ?? []).some(o => o.value === v);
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

export const formFields = (def: ResourceDef): FieldDef[] => (def.form?.sections ?? []).flatMap(s => s.fields);
export const visibleFields = (def: ResourceDef, v: Record<string, unknown>) => formFields(def).filter(f => !f.showIf || f.showIf(v));
/** Hay algo que registrar en su historial: se crea, se edita o cambia de estado desde el panel. */
export const hasHistory = (def: ResourceDef) => !!(def.form || def.toggle || def.importer);
export const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);
