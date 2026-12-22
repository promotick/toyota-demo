import { BulkError, MIME, passwordChecks, processMatrix, readXlsx, toXlsx } from '@zonacards/ui/core';
import { Action, AppModule, moduleForUrl } from '../core/access/modules';
import { Permissions, Session } from '../core/auth/session.models';
import { ProgramConfig } from '../core/config/program-config';
import { RESOURCES } from '../features/registry';
import { PAST_DATE, bodyProblems, fieldProblem } from '../shared/resource/form-builder';
import { parsePhone, parseSchedule, phoneText, scheduleText } from '../shared/resource/field-values';
import { fileFit } from '../shared/resource/image-fit';
import { imageKind } from '../shared/resource/image-kind';
import { ChangeAction, ColumnDef, DependentDef, FieldChange, FieldDef, FilterDef, ImportColumn, ImportRowError, RelatedGroup, RelatedItem, ResourceDef, TotalDef } from '../shared/resource/resource.model';
import { Photo, htmlText, toSteps } from '../shared/resource/rich-text';
import { applyProgram, formFields, hasHistory, isEmpty, isFile, parseRange, relatedFilters, missingFields } from '../shared/resource/resource.util';
import { listArchive } from './archive';
import { DemoDb } from './db';
import { Rec, Tables } from './seed';

const SESSION_KEY = 'demo-sesion';
const TTL = 120 * 60;
const json = (body: unknown, status = 200) => Response.json(body, { status });
const fail = (status: number, mensaje: string, campos?: Record<string, string>) => json({ mensaje, campos }, status);
const strip = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Módulo → campos que no se pueden repetir. */
const UNIQUE: Record<string, string> = { catalogos: 'nombre', categorias: 'nombre', marcas: 'nombre', preguntas: 'pregunta', vin: 'vin', usuarios: 'correo', roles: 'nombre', reutilizables: 'codigo', precarga: 'codigo', 'participantes-carga': 'nroDocumento' };

/** Entero al azar menor que n, sin favorecer a ninguno: se descartan los valores que no reparten parejo. */
function randomInt(n: number): number { const max = Math.floor(2 ** 32 / n) * n; const b = new Uint32Array(1); do crypto.getRandomValues(b); while (b[0] >= max); return b[0] % n; }

/** Tope de una acción en bloque. */
const BULK_MAX = 500;
const TOO_MANY = `Selecciona como máximo ${BULK_MAX} registros.`;
/** El servidor limpia por su cuenta lo que llega con formato: el editor no es una barrera. El limpiador se carga al usarse. */
async function cleanTexts(def: ResourceDef, body: Record<string, unknown>) {
  for (const f of formFields(def)) {
    if (f.type === 'steps' && f.id in body) body[f.id] = toSteps(body[f.id]);
    if (f.type === 'richtext' && typeof body[f.id] === 'string') body[f.id] = (await import('@zonacards/ui/rich-text')).sanitizeRichText(body[f.id] as string);
  }
}
const SAME_STORE = 'Esta marca ya tiene un local con ese nombre.';

/** Acción que exige un endpoint según su nombre. Un endpoint que no se reconoce se rechaza. */
export function requiredAction(method: string, tail: string, hasId: boolean): Action | null {
  if (method === 'POST' && /^listar/.test(tail)) return 'ver';
  if (method === 'GET' && /^\d+(\/(historial|actividad|relacionados))?$/.test(tail)) return 'ver';
  if (method === 'GET' && (tail === 'descargar-excel-error' || /^importaciones(\/\d+\/errores)?$/.test(tail))) return 'importar';
  if (method === 'GET' && /^descargar-/.test(tail)) return 'exportar';
  if (method === 'POST' && (tail === 'subir-excel' || /^cargar-archivo-/.test(tail))) return 'importar';
  if (method === 'POST' && (tail === 'actualizar-estado' || tail === 'actualizar-estados' || tail === 'impacto-estado' || tail === 'cargar-imagenes')) return 'editar';
  if (method === 'POST' && tail === 'anular') return 'anular';
  if (method === 'POST' && /^\d+\/sortear$/.test(tail)) return 'editar';
  if (method === 'POST' && tail === 'completar-excel') return 'editar';
  if (method === 'POST' && /^(guardar|actualizar)/.test(tail)) return hasId ? 'editar' : 'crear';
  return null;
}

/**
 * Servidor simulado. Aplica las mismas reglas que se esperan del backend: sesión con vigencia, CSRF, permiso por módulo y acción,
 * validación de cada dato y errores por campo. Recibe Request y devuelve Response: no depende del navegador y se prueba solo.
 */
export class DemoServer {
  private readonly defs: ReadonlyMap<string, ResourceDef>;
  private readonly lastErrors = new Map<string, ImportRowError[]>();
  private failures = 0;
  constructor(private readonly program: ProgramConfig, readonly db: DemoDb, private readonly storage: Storage, private readonly csrf: () => string, private readonly scenario: () => string | null = () => null) {
    this.defs = new Map(RESOURCES.map(d => [d.module, applyProgram(d, program)]));
    this.db.benefitDef = this.defs.get('beneficios')!;
  }

  async handle(req: Request): Promise<Response> {
    const url = new URL(req.url); const path = decodeURIComponent(url.pathname.slice(this.program.api.base.length));
    if (req.method !== 'GET' && req.headers.get('X-XSRF-TOKEN') !== this.csrf()) return fail(403, 'La página venció. Recárgala e inténtalo de nuevo.');
    if (path.startsWith('/auth/')) return this.auth(path.slice(6), req);
    const user = this.current();
    if (!user) return fail(401, 'Tu sesión venció. Vuelve a ingresar.');
    this.touch(user.id);
    const s = this.scenario();
    if (s === 'error') return fail(500, 'Error simulado');

    let m = /^\/(obtenerDashboard|obtenerGraficoVisitas|obtenerDetalleDashboard)\/(\d{4}-\d{2})$/.exec(path);
    if (m && req.method === 'GET') {
      if (m[2] > this.db.today.slice(0, 7)) return fail(400, 'El mes no puede ser futuro.');
      return json(m[1] === 'obtenerGraficoVisitas' ? this.db.daily(m[2]) : m[1] === 'obtenerDashboard' ? this.db.summary(m[2]) : this.db.breakdown(m[2]));
    }
    if (path === '/obtenerAvisosDashboard' && req.method === 'GET') {
      const can = this.permissions(user); const off = this.program.modulos.desactivados;
      return json(this.db.alerts(id => !off.includes(id) && !!can[id]?.includes('ver')));
    }
    if (path === '/buscar' && req.method === 'POST') {
      const { texto } = (await req.json().catch(() => ({}))) as { texto?: unknown };
      return json(s === 'vacio' ? [] : this.search(String(texto ?? '').slice(0, 80), this.permissions(user)));
    }
    m = /^\/opciones\/([a-z]+)$/.exec(path);
    // Los nombres de las personas del panel solo llegan a quien los usa para filtrar.
    if (m?.[1] === 'usuarios' && !this.permissions(user)['cambios']?.includes('ver')) return fail(403, 'Tu rol no permite esta acción.');
    if (m && req.method === 'GET') { const l = this.db.lookup(m[1]); return l ? json(l) : fail(404, 'La lista no existe.'); }

    const mod = moduleForUrl(path);
    if (!mod || this.program.modulos.desactivados.includes(mod.id)) return fail(404, 'La dirección no existe.');
    const tail = path.slice(mod.path.length + 1);
    return this.resource(mod, tail, req, url, user, s);
  }

  // ---- Sesión ----
  private read(): { id: number; exp: number } | null { try { return JSON.parse(this.storage.getItem(SESSION_KEY) ?? 'null') as { id: number; exp: number } | null; } catch { return null; } }
  private touch(id: number) { this.storage.setItem(SESSION_KEY, JSON.stringify({ id, exp: Date.now() + TTL * 1000 })); }
  private current(): Rec | null {
    const s = this.read(); const u = s && s.exp > Date.now() ? this.db.find('usuarios', s.id) : null;
    return u?.['estado'] ? u : null;
  }
  private permissions(u: Rec): Permissions { return (this.db.find('roles', u['rolId'])?.['permisos'] ?? {}) as Permissions; }
  private couponDefaults() { const { cuponVigencia, cuponVigenciaUnidad, etiquetaDescuento, color, stockBajo } = this.db.tables.programa[0]; return { cuponVigencia, cuponVigenciaUnidad, etiquetaDescuento, color, stockBajo }; }
  private session(u: Rec): Session {
    const permisos = this.permissions(u);
    return { usuario: { id: u.id, nombre: String(u['nombre']), correo: String(u['correo']), rol: { id: Number(u['rolId']), nombre: String(this.db.find('roles', u['rolId'])?.['nombre'] ?? '') } }, permisos, menu: this.db.menuFor(permisos), iniciales: this.couponDefaults(), expiraEn: TTL };
  }
  private async auth(op: string, req: Request): Promise<Response> {
    if (op === 'sesion' && req.method === 'GET') { const u = this.current(); if (!u) return fail(401, 'Sin sesión.'); this.touch(u.id); return json(this.session(u)); }
    if (req.method !== 'POST') return fail(404, 'La dirección no existe.');
    const body = (await req.json().catch(() => ({}))) as Record<string, string>;
    const weak = (v: string) => !Object.values(passwordChecks(v ?? '')).every(Boolean);
    if (op === 'ingresar') {
      if (this.failures >= 5) return fail(429, 'Hiciste demasiados intentos. Recarga la página para reiniciar la demo.');
      const u = this.db.tables.usuarios.find(x => strip(x['correo']) === strip(body['correo']) && x['clave'] && x['clave'] === body['clave'] && x['estado']);
      if (!u) { this.failures++; return fail(422, 'El correo o la contraseña no son correctos.'); }
      this.failures = 0; u['ultimoIngreso'] = `${this.db.today}T${new Date().toTimeString().slice(0, 5)}`; this.touch(u.id); this.db.save();
      return json(this.session(u));
    }
    if (op === 'salir') { this.storage.removeItem(SESSION_KEY); return new Response(null, { status: 204 }); }
    if (op === 'recuperar') return new Response(null, { status: 204 });
    if (op === 'restablecer') return !body['token'] ? fail(422, 'El enlace no es válido o ya venció. Pide uno nuevo.') : weak(body['clave']) ? fail(422, 'La contraseña no cumple los requisitos.') : new Response(null, { status: 204 });
    if (op === 'cambiar-clave') {
      const u = this.current(); if (!u) return fail(401, 'Tu sesión venció. Vuelve a ingresar.');
      if (u['clave'] !== body['actual']) return fail(422, 'Revisa la contraseña actual.', { actual: 'No coincide con tu contraseña.' });
      if (weak(body['nueva'])) return fail(422, 'La contraseña no cumple los requisitos.');
      u['clave'] = body['nueva']; this.db.save(); return new Response(null, { status: 204 });
    }
    return fail(404, 'La dirección no existe.');
  }

  // ---- Recursos ----
  private async resource(mod: AppModule, tail: string, req: Request, url: URL, user: Rec, scenario: string | null): Promise<Response> {
    const type = req.headers.get('content-type') ?? '';
    const isForm = type.includes('multipart/form-data');
    const body = req.method === 'POST' && !isForm ? ((await req.json().catch(() => ({}))) as Record<string, unknown>) : {};
    const action = requiredAction(req.method, tail, body['id'] !== undefined && body['id'] !== null);
    if (!action) return fail(404, 'La dirección no existe.');
    const can = this.permissions(user)[mod.id] ?? [];
    // Las imágenes de un registro recién creado se suben con el permiso de crear; los errores al completar, con el de editar.
    if (!can.includes(action) && !(tail === 'cargar-imagenes' && can.includes('crear')) && !(tail === 'descargar-excel-error' && can.includes('editar') && this.defs.get(mod.id)?.complete)) return fail(403, 'Tu rol no permite esta acción.');

    if (/^cargar-archivo-/.test(tail)) return this.bulkImages(await req.formData(), tail.endsWith('rar'), user);
    const def = this.defs.get(mod.id);
    if (!def) return fail(404, 'La dirección no existe.');
    const table = this.db.tableOf(mod.id);

    if (/^listar/.test(tail)) {
      const rows = scenario === 'vacio' ? [] : this.rowsFor(mod.id, user);
      const b = body as { start?: number; length?: number; busqueda?: string; filtros?: Record<string, string>; orden?: { campo: string; desc: boolean } };
      const found = this.query(def, rows, b.busqueda ?? '', b.filtros ?? {}, b.orden ?? { campo: def.sort.id, desc: def.sort.desc });
      const start = Math.max(0, Number(b.start) || 0); const length = Math.min(100, Math.max(1, Number(b.length) || 25));
      return json({ data: found.slice(start, start + length).map(r => (mod.id === 'importaciones' ? { ...r, errores: undefined } : r)), recordsTotal: rows.length, recordsFiltered: found.length, ...(def.totals ? { totales: this.totals(def.totals, found) } : {}) });
    }
    // El historial de la pantalla de importar: solo lo de este módulo.
    const past = /^importaciones(?:\/(\d+)\/errores)?$/.exec(tail);
    if (past && table) {
      const mine = this.db.tables.importaciones.filter(x => x['modulo'] === table);
      if (!past[1]) return json(mine.slice(-5).reverse().map(({ id, fecha, usuario, archivo, total, correctos, conError }) => ({ id, fecha, usuario, archivo, total, correctos, conError })));
      const i = mine.find(x => x.id === Number(past[1])); return i ? this.errorsXlsx(i['errores'] as ImportRowError[]) : fail(404, 'La importación no existe.');
    }
    const failed = mod.id === 'importaciones' && /^descargar-errores\/(\d+)$/.exec(tail);
    if (failed) { const i = this.rowsFor(mod.id, user).find(x => x.id === Number(failed[1])); return i ? this.errorsXlsx(i['errores'] as ImportRowError[]) : fail(404, 'La importación no existe.'); }
    if (tail === 'descargar-excel-error') return this.errorsXlsx(this.lastErrors.get(mod.id) ?? []);
    if (tail === 'descargar-excel') {
      const filters = Object.fromEntries([...url.searchParams].filter(([k]) => k.startsWith('f.')).map(([k, v]) => [k.slice(2), v]));
      const o = url.searchParams.get('orden') ?? '';
      const list = url.searchParams.get('ids'); const ids = list === null ? null : new Set(list.split(',').map(Number));
      if (ids && ids.size > BULK_MAX) return fail(422, TOO_MANY);
      const rows = this.query(def, this.rowsFor(mod.id, user), url.searchParams.get('busqueda') ?? '', filters, { campo: o.replace(/^-/, ''), desc: o.startsWith('-') }).filter(r => !ids || ids.has(r.id));
      this.logDownload(mod.id, this.contentName(def), rows.length, user, this.filterText(def, url.searchParams.get('busqueda') ?? '', filters, ids?.size ?? 0));
      const cols: ColumnDef[] = [...def.columns.filter(c => !c.screenOnly), ...(def.toggle ? [{ id: 'estado', header: 'Estado' }] : [])];
      return this.xlsx([cols.map(c => c.header), ...rows.map(r => cols.map(c => this.cell(c, r[c.id])))]);
    }
    const dl = /^descargar-excel-(precargado|reutilizables)\/(\d+)$/.exec(tail);
    if (dl) {
      const key = dl[1] === 'precargado' ? 'precarga' : 'reutilizables';
      const coupons = this.db.tables[key].filter(c => c['beneficioId'] === Number(dl[2])); const of = this.db.find('beneficios', dl[2]);
      this.logDownload(mod.id, `${this.defs.get(key)!.titulo}: ${of?.['titulo'] ?? 'Registro retirado'}`, coupons.length, user, null);
      return this.xlsx([['ID beneficio', 'Código', 'Vence', 'Anulado'], ...coupons.map(c => [Number(dl[2]), String(c['codigo']), String(c['vence']), c['anulado'] || c['situacion'] === 'anulado' ? 'Sí' : 'No'])]);
    }
    if (tail === 'descargar-excel-completar') return this.incompleteXlsx(def, user);
    if (tail === 'completar-excel') return this.completeXlsx(def, await req.formData(), user);
    if (tail === 'subir-excel') return this.importXlsx(mod.id, def, await req.formData(), user);
    if (/^\d+$/.test(tail)) { const r = this.rowsFor(mod.id, user).find(x => x.id === Number(tail)); return r ? json(r) : fail(404, 'El registro no existe o fue retirado.'); }
    const rel = /^(\d+)\/relacionados$/.exec(tail);
    if (rel) {
      const r = this.db.rows(mod.id).find(x => x.id === Number(rel[1]));
      return !def.related && !def.changes ? fail(404, 'La dirección no existe.') : r ? json(this.related(def, r, user)) : fail(404, 'El registro no existe o fue retirado.');
    }
    if (!table) return fail(404, 'La dirección no existe.');
    const sub = /^(\d+)\/(historial|actividad)$/.exec(tail);
    if (sub) {
      const r = this.db.find(table, sub[1]);
      if (!r) return fail(404, 'El registro no existe o fue retirado.');
      if (sub[2] === 'historial') return hasHistory(def) ? json(this.db.history(table, r)) : fail(404, 'La dirección no existe.');
      return def.detail?.activity && (table === 'beneficios' || table === 'participantes') ? json(this.db.activity(table, r.id)) : fail(404, 'La dirección no existe.');
    }
    const raffle = mod.id === 'eventos' && /^(\d+)\/sortear$/.exec(tail);
    if (raffle) return this.draw(Number(raffle[1]), user);
    if (tail === 'impacto-estado') { const can = this.permissions(user); return json((def.dependents ?? []).filter(x => can[x.module]?.includes('ver')).map(x => ({ modulo: x.module, total: this.dependents(x, this.idsOf(body['ids'])).length })).filter(x => x.total)); }
    if (tail === 'actualizar-estado') return this.toggle(def, table, body, user);
    if (tail === 'anular') return this.cancel(def, table, body, user);
    if (tail === 'actualizar-estados') return this.toggleMany(def, table, body, user);
    if (tail === 'cargar-imagenes') return this.images(def, table, await req.formData(), user);
    await cleanTexts(def, body);
    return this.save(def, table, body, user);
  }

  /** El nombre de cada participante solo llega a quien puede ver Participantes. */
  private rowsFor(module: string, user: Rec): Rec[] {
    if (module === 'cambios') return this.changeLog(user);
    if (module === 'descargas') return this.db.tables.descargas.filter(x => this.sees(user, String(x['modulo'])));
    if (module === 'importaciones') return this.db.tables.importaciones.filter(i => this.sees(user, String(i['modulo']))).map(i => ({ ...i, moduloTexto: this.defs.get(String(i['modulo']))?.titulo, resultado: !i['conError'] ? 'completa' : i['correctos'] ? 'parcial' : 'fallida' }));
    const rows = this.db.rows(module);
    if (this.permissions(user)['participantes']?.includes('ver')) return rows;
    if (module === 'inscripciones') return rows.map(r => ({ ...r, participante: null, documento: null, email: null }));
    return !module.startsWith('reporte-') ? rows : rows.map(r => ('participante' in r ? { ...r, participante: null } : r));
  }
  private sees(user: Rec, id: string) { return !this.program.modulos.desactivados.includes(id) && !!this.permissions(user)[id]?.includes('ver'); }
  private nameOf(d: ResourceDef, x: Rec) { return [x[d.card.title], d.card.titleExtra ? x[d.card.titleExtra] : ''].filter(Boolean).join(' '); }
  /** Los cambios de todos los módulos que la persona puede ver. Una importación es una sola fila, sin importar cuántos registros creó. */
  private changeLog(user: Rec): Rec[] {
    const groups = new Map<string, Rec[]>();
    for (const h of this.db.tables.historial) if (this.sees(user, String(h['tabla']))) {
      const key = h['accion'] === 'importar' ? [h['tabla'], h['usuarioId'], h['fecha']].join('|') : String(h.id); const g = groups.get(key);
      if (g) g.push(h); else groups.set(key, [h]);
    }
    const full = new Map<string, Map<number, Rec>>();
    const find = (d: ResourceDef, id: number) => { if (!full.has(d.module)) full.set(d.module, new Map(this.db.rows(d.module).map(r => [r.id, r]))); return full.get(d.module)!.get(id); };
    return [...groups.values()].map(g => {
      const h = g[0]; const d = this.defs.get(String(h['tabla']))!; const r = find(d, Number(h['registro'])); const fields = formFields(d); const q = d.card.qualifier;
      const cambios = (h['cambios'] as FieldChange[]).filter(c => fields.some(f => f.id === c.campo));
      return {
        id: h.id, fecha: h['fecha'], usuario: h['usuario'], usuarioId: h['usuarioId'], accion: h['accion'], modulo: d.module, moduloTexto: d.titulo, registroId: g.length === 1 && r ? r.id : null,
        registro: g.length > 1 ? `${g.length} ${d.plural}` : r ? this.nameOf(d, r) + (q && r[q] ? ` (${r[q]})` : '') : 'Registro retirado', resumen: h['accion'] === 'sortear' ? String((h['cambios'] as FieldChange[])[0]?.despues) : h['accion'] === 'anular' ? `Motivo: ${String((h['cambios'] as FieldChange[])[0]?.despues)}` : cambios.map(c => fields.find(f => f.id === c.campo)!.label).join(', ') || null, cambios,
      };
    });
  }
  private idsOf(v: unknown) { return Array.isArray(v) ? [...new Set(v.map(Number))] : []; }
  /** Registros activos de otro módulo que dependen de estos. */
  private dependents(x: DependentDef, ids: readonly number[]) {
    const d = this.defs.get(x.module)!; const field = d.filters?.find(f => f.id === x.filter)?.field ?? x.filter;
    return (this.db.tables[this.db.tableOf(x.module)!] as Rec[]).filter(r => r['estado'] && ids.includes(Number(r[field])));
  }
  /** Desactiva lo que depende de los registros elegidos, si la persona puede editarlo. */
  private cascade(def: ResourceDef, ids: readonly number[], body: Record<string, unknown>, user: Rec): Response | null {
    const also = Array.isArray(body['incluir']) ? body['incluir'].map(String) : []; if (!also.length || body['estado'] === 1) return null;
    const list = (def.dependents ?? []).filter(x => !x.hides && also.includes(x.module));
    if (list.length !== also.length) return fail(422, 'Hay un módulo que no se puede desactivar con este registro.');
    if (list.some(x => !this.permissions(user)[x.module]?.includes('editar'))) return fail(403, 'Tu rol no permite desactivar los registros relacionados.');
    for (const x of list) for (const r of this.dependents(x, ids)) this.setState(this.defs.get(x.module)!, this.db.tableOf(x.module)!, r.id, false, user);
    return null;
  }

  /** Los 5 primeros registros ligados de cada módulo que la persona puede ver, y cuántos hay en total. */
  private related(def: ResourceDef, r: Rec, user: Rec): RelatedGroup[] {
    const sees = (id: string) => this.sees(user, id);
    const groups = (def.related ?? []).filter(g => sees(g.module)).map(g => {
      const d = this.defs.get(g.module)!; const s = g.show ?? {};
      const found = this.query(d, this.rowsFor(g.module, user), '', relatedFilters(g, r, this.db.today), { campo: d.sort.id, desc: d.sort.desc });
      const registros = found.slice(0, 5).map((x): RelatedItem => ({
        ...(s.link ? (sees(s.link.module) ? { modulo: s.link.module, id: Number(x[s.link.id]) } : {}) : { modulo: g.module, id: x.id }), titulo: s.title ? String(x[s.title]) : this.nameOf(d, x),
        detalle: s.detail === undefined ? this.detail(d, x) : s.detail ? String(this.cell(d.columns.find(c => c.id === s.detail)!, x[s.detail])) : '', ...(s.date ? { fecha: String(x[s.date]) } : {}), ...(d.toggle ? { estado: !!x['estado'] } : {}), ...(!s.link && (d.card.image ?? d.card.thumb) ? { imagen: this.str(x[(d.card.image ?? d.card.thumb)!]) || null } : {}),
      }));
      return { grupo: g.module, total: found.length, registros };
    });
    if (!def.changes) return groups;
    const verbs = { crear: 'Creó', importar: 'Importó', editar: 'Editó', activar: 'Activó', desactivar: 'Desactivó', anular: 'Anuló', sortear: 'Sorteó' };
    // Las mismas filas que el registro de cambios filtrado por esta persona: la cantidad y «Ver todo» coinciden.
    const log = this.defs.get('cambios')!; const all = this.query(log, this.changeLog(user), '', { usuarioId: String(r.id) }, { campo: 'fecha', desc: true });
    const registros = all.slice(0, 5).map((c): RelatedItem => { const d = this.defs.get(String(c['modulo']))!; return { ...(c['registroId'] ? { modulo: d.module, id: Number(c['registroId']) } : {}), titulo: String(c['registro']), detalle: `${verbs[c['accion'] as ChangeAction]} ${c['registroId'] ? d.singular : d.plural}`, fecha: String(c['fecha']) }; });
    return [...groups, { grupo: 'cambios', total: all.length, registros }];
  }

  /** Hasta 5 registros por módulo que la persona puede ver; primero los que empiezan con lo escrito. */
  private search(text: string, can: Permissions) {
    const q = strip(text).trim(); if (q.length < 2) return [];
    const off = this.program.modulos.desactivados;
    return RESOURCES.map(d => this.defs.get(d.module)!).filter(d => d.columns.length && !['menus', 'programa'].includes(d.module) && (this.db.tableOf(d.module) || d.search.global) && !off.includes(d.module) && can[d.module]?.includes('ver')).flatMap(d => {
      const title = (r: Rec) => [r[d.card.title], d.card.titleExtra ? r[d.card.titleExtra] : ''].filter(Boolean).join(' ');
      const by = { ...d, search: { ...d.search, fields: d.search.global ?? d.search.fields } };
      return this.query(by, this.db.rows(d.module), q, {}, { campo: d.sort.id, desc: d.sort.desc }).map(r => ({
        first: strip(title(r)).startsWith(q), hit: { modulo: d.module, id: r.id, titulo: title(r), detalle: [this.db.tableOf(d.module) ? '' : this.str(r[d.search.global![0]]), d.card.subtitle ? this.detail(d, r) : ''].filter(Boolean).join(' · '), ...(d.toggle ? { estado: !!r['estado'] } : {}) },
      })).sort((a, b) => Number(b.first) - Number(a.first)).slice(0, 5);
    }).sort((a, b) => Number(b.first) - Number(a.first)).map(x => x.hit);
  }
  private str(v: unknown) { return typeof v === 'string' ? v : ''; }
  /** Fechas en crudo no: el detalle es un texto para leer. */
  private detail(d: ResourceDef, r: Rec) { const c = d.columns.find(x => x.id === d.card.subtitle); return c && !['date', 'datetime'].includes(c.type ?? '') ? String(this.cell(c, r[c.id])) : ''; }

  private query(def: ResourceDef, rows: Rec[], q: string, filters: Record<string, string>, sort: { campo: string; desc: boolean }): Rec[] {
    const words = strip(q).split(/\s+/).filter(Boolean);
    const html = new Set(def.columns.filter(c => c.type === 'html').map(c => c.id));
    const active = (def.filters ?? []).filter(f => filters[f.id]);
    const match = (f: FilterDef, r: Rec) => {
      const v = r[f.field ?? f.id];
      if (f.type === 'daterange') { const x = parseRange(filters[f.id]); const d = String(v).slice(0, 10); return !x || (d >= x.from && d <= x.to); }
      if (Array.isArray(v)) return v.map(String).includes(filters[f.id]);
      return (typeof v === 'boolean' ? (v ? '1' : '0') : String(v)) === filters[f.id];
    };
    const out = rows.filter(r => { if (!active.every(f => match(f, r))) return false; if (!words.length) return true; const hay = strip(def.search.fields.map(k => (html.has(k) ? htmlText(r[k]) : r[k])).join(' ')); return words.every(w => hay.includes(w)); });
    const key = def.columns.some(c => c.id === sort.campo && c.sortable) ? sort.campo : def.sort.id;
    const dir = sort.desc ? -1 : 1;
    return out.sort((a, b) => { const x = a[key]; const y = b[key]; const n = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'es'); return n * dir || (b.id - a.id); });
  }
  private totals(defs: readonly TotalDef[], rows: Rec[]) {
    const of = (t: TotalDef) => (t.op === 'count' ? rows.length : t.op === 'distinct' ? new Set(rows.map(r => r[t.field!])).size : Math.round(rows.reduce((a, r) => a + Number(r[t.field!] ?? 0), 0) * 100) / 100);
    return Object.fromEntries(defs.map(t => [t.id, of(t)]));
  }
  private cell(c: ColumnDef, v: unknown): string | number {
    if (c.id === 'estado') return v ? 'Activo' : 'Inactivo';
    if (v === null || v === undefined) return '';
    if (c.states) return c.states[String(v)]?.label ?? String(v);
    if (typeof v === 'boolean') return v ? 'Sí' : 'No';
    if (c.type === 'html') return htmlText(v);
    return typeof v === 'number' ? v : Array.isArray(v) ? v.join(', ') : String(v);
  }
  // ---- Registro de descargas ----
  private logDownload(modulo: string, contenido: string, filas: number, user: Rec, filtros: string | null) {
    this.db.tables.descargas.push({ id: this.db.nextId('descargas'), fecha: this.db.now(), usuario: user['nombre'], usuarioId: user.id, modulo, contenido, filas, filtros }); this.db.save();
  }
  private contentName(d: ResourceDef) { const v = d.views?.find(x => x.module === d.module); return v ? `${d.titulo}: ${v.label.toLowerCase()}` : d.titulo; }
  /** Los filtros como se leen en pantalla. Con registros elegidos a mano, los filtros no dicen qué salió: solo cuántos. */
  private filterText(def: ResourceDef, q: string, filters: Record<string, string>, picked: number): string | null {
    if (picked) return 'Registros elegidos a mano';
    const day = (d: string) => d.split('-').reverse().join('/');
    const text = (f: FilterDef, v: string) => {
      if (f.type === 'daterange') { const r = parseRange(v); return r ? `${day(r.from)} al ${day(r.to)}` : v; }
      if (f.type === 'record') { const d = this.defs.get(f.module!); const r = d && this.db.rows(d.module).find(x => x.id === Number(v)); return r ? this.nameOf(d, r) : v; }
      return f.lookup ? this.db.lookup(f.lookup)?.find(o => String(o.value) === v)?.label ?? v : f.options?.find(o => o.value === v)?.label ?? v;
    };
    return [...(q ? [`Búsqueda: «${q}»`] : []), ...(def.filters ?? []).filter(f => filters[f.id]).map(f => `${f.label}: ${text(f, filters[f.id])}`)].join(' · ') || null;
  }
  private errorsXlsx(list: readonly ImportRowError[]) { return this.xlsx([['Fila', 'Columna', 'Qué corregir'], ...list.map(e => [e.fila, e.columna, e.mensaje])]); }
  private xlsx(rows: (string | number)[][]) { return new Response(toXlsx(rows), { headers: { 'Content-Type': MIME.xlsx } }); }

  private toggle(def: ResourceDef, table: keyof Tables, body: Record<string, unknown>, user: Rec) {
    const denied = this.db.find(table, body['id']) ? this.cascade(def, [Number(body['id'])], body, user) : null; if (denied) return denied;
    const problem = this.setState(def, table, body['id'], body['estado'] === 1, user);
    if (problem) return fail(problem.status, problem.mensaje);
    this.db.save();
    return new Response(null, { status: 204 });
  }
  private toggleMany(def: ResourceDef, table: keyof Tables, body: Record<string, unknown>, user: Rec) {
    const ids = Array.isArray(body['ids']) ? [...new Set(body['ids'].map(Number))] : [];
    if (!def.toggle || !ids.length) return fail(400, 'Elige al menos un registro.');
    if (ids.length > BULK_MAX) return fail(422, TOO_MANY);
    const denied = this.cascade(def, ids, body, user); if (denied) return denied;
    const actualizados: number[] = []; const errores: { id: number; mensaje: string }[] = [];
    for (const id of ids) { const p = this.setState(def, table, id, body['estado'] === 1, user); if (p) errores.push({ id, mensaje: p.mensaje }); else actualizados.push(id); }
    this.db.save();
    return json({ actualizados, errores });
  }
  /** Anula para siempre. Lo que ya no está disponible vuelve con su motivo y no detiene al resto. */
  private cancel(def: ResourceDef, table: keyof Tables, body: Record<string, unknown>, user: Rec) {
    const ids = this.idsOf(body['ids']); const motivo = typeof body['motivo'] === 'string' ? body['motivo'].trim() : '';
    if (!def.cancel) return fail(404, 'La dirección no existe.');
    if (!ids.length) return fail(400, 'Elige al menos un registro.');
    if (ids.length > BULK_MAX) return fail(422, TOO_MANY);
    if (!motivo || motivo.length > 200) return fail(422, 'Escribe el motivo, de hasta 200 caracteres.', { motivo: 'Escribe el motivo.' });
    const rows = new Map(this.db.rows(def.module).map(r => [r.id, r])); const actualizados: number[] = []; const errores: { id: number; mensaje: string }[] = [];
    for (const id of ids) {
      const r = rows.get(id);
      if (!r || !def.cancel.when(r)) { errores.push({ id, mensaje: r ? def.cancel.reason : 'El registro no existe o fue retirado.' }); continue; }
      Object.assign(this.db.find(table, id)!, table === 'precarga' ? { situacion: 'anulado', motivo } : table === 'inscripciones' ? { situacion: 'anulada', motivo } : { anulado: true, motivo });
      this.db.log(table, id, user, 'anular', [{ campo: 'motivo', antes: null, despues: motivo }]); actualizados.push(id);
    }
    this.db.save();
    return json({ actualizados, errores });
  }
  private setState(def: ResourceDef, table: keyof Tables, id: unknown, on: boolean, user: Rec): { status: number; mensaje: string } | null {
    const r = this.db.find(table, id);
    if (!r || !def.toggle) return { status: 404, mensaje: 'El registro no existe o fue retirado.' };
    if (table === 'usuarios' && r.id === user.id && !on) return { status: 409, mensaje: 'No puedes desactivar tu propio usuario.' };
    if (r['estado'] !== on) { r['estado'] = on; this.db.log(table, r.id, user, on ? 'activar' : 'desactivar'); }
    return null;
  }

  private save(def: ResourceDef, table: keyof Tables, body: Record<string, unknown>, user: Rec) {
    const prev = body['id'] === undefined || body['id'] === null ? undefined : this.db.find(table, body['id']);
    if (body['id'] && !prev) return fail(404, 'El registro no existe o fue retirado.');
    const fields = formFields(def);
    // Los campos bloqueados al editar conservan su valor aunque el cuerpo traiga otro.
    const data: Record<string, unknown> = { ...body };
    if (prev) for (const f of fields) if (f.lockedOnEdit) data[f.id] = prev[f.id];
    const problems = bodyProblems(def, data, this.db.now(), prev);
    for (const f of fields) if (f.lookup && !problems[f.id] && data[f.id]) {
      const ids = new Set(this.db.lookup(f.lookup)?.filter(o => !f.dependsOn || o.padre === data[f.dependsOn]).map(o => o.value));
      if (![data[f.id]].flat().every(x => ids.has(x as number))) problems[f.id] = 'Elige una opción de la lista.';
    }
    if ((table === 'locales' || table === 'eventos') && !problems['ubigeo'] && !this.db.district(data['ubigeo'])) problems['ubigeo'] = 'Elige un distrito de la lista.';
    const uniq = UNIQUE[def.module];
    if (uniq && !problems[uniq] && this.db.tables[table].some(x => x !== prev && strip(x[uniq]) === strip(data[uniq]))) problems[uniq] = `Ya existe otro registro con ese dato.`;
    if (table === 'locales' && !problems['nombre'] && this.sameStore(data, prev)) problems['nombre'] = SAME_STORE;
    if (table === 'eventos' && prev) for (const [k, v] of Object.entries(this.eventLocks(prev, data))) problems[k] ??= v;
    if (table === 'roles' && prev && prev.id === user['rolId'] && !(data['permisos'] as Permissions | undefined)?.['roles']?.includes('editar')) problems['permisos'] = 'No puedes quitarte el acceso para editar roles.';
    if (table === 'usuarios' && prev && prev.id === user.id && data['rolId'] !== prev['rolId']) problems['rolId'] = 'No puedes cambiar tu propio rol.';
    if (Object.keys(problems).length) return fail(422, 'Revisa los datos marcados.', problems);
    const clean = Object.fromEntries(fields.filter(f => !isFile(f)).map(f => [f.id, !f.showIf || f.showIf(data) ? data[f.id] ?? null : f.type === 'switch' ? false : null]));
    if (prev) {
      const changes = this.changes(fields, prev, clean);
      Object.assign(prev, clean);
      if (changes.length) this.db.log(table, prev.id, user, 'editar', changes);
      this.db.save(); return json({ id: prev.id });
    }
    // Un duplicado conserva las imágenes que no se cambiaron.
    const from = body['copiaDe'] as { id?: unknown; imagenes?: unknown } | undefined; const source = from && this.db.find(table, from.id);
    if (from && (!def.form?.duplicate || !source)) return fail(422, 'El registro que quieres duplicar ya no existe.');
    const copied = Array.isArray(from?.imagenes) ? from.imagenes : [];
    const id = this.db.nextId(table);
    this.db.tables[table].push({ id, ...Object.fromEntries(fields.filter(isFile).map(f => [f.id, copied.includes(f.id) ? source?.[f.id] ?? null : f.type === 'gallery' ? [] : null])), ...clean, ...(def.toggle ? { estado: true } : {}), ...(table === 'usuarios' ? { clave: '', ultimoIngreso: null } : {}) });
    this.db.log(table, id, user, 'crear');
    this.db.save();
    return json({ id }, 201);
  }
  /** Lo que ya no se puede cambiar porque hay personas inscritas o porque ya se sorteó. */
  private eventLocks(prev: Rec, next: Record<string, unknown>): Record<string, string> {
    const out: Record<string, string> = {}; const live = this.db.tables.inscripciones.filter(x => x['eventoId'] === prev.id && x['situacion'] !== 'anulada'); const taken = this.db.taken(prev.id);
    if (live.length && next['modalidad'] !== prev['modalidad']) return { modalidad: 'Ya hay personas inscritas: la modalidad no se puede cambiar.' };
    if (next['modalidad'] === 'directo' && Number(next['aforo']) < taken) out['aforo'] = `Ya se entregaron ${taken} entradas.`;
    if (prev['sorteadoEn']) {
      const winners = live.filter(x => x['situacion'] === 'ganador').length;
      if (next['fechaSorteo'] !== prev['fechaSorteo']) out['fechaSorteo'] = 'El sorteo ya se realizó: su fecha no se puede cambiar.';
      if (Number(next['ganadores']) < winners) out['ganadores'] = `Ya hay ${winners} ganadores.`;
    }
    return out;
  }
  /** Elige ganadores al azar entre quienes participan. La primera vez cubre todos los lugares; después, solo los que quedaron libres. */
  private draw(id: number, user: Rec): Response {
    const e = this.db.find('eventos', id); if (!e || this.program.modulos.desactivados.includes('inscripciones')) return fail(404, 'El evento no existe o fue retirado.');
    const now = this.db.event(e);
    if (e['modalidad'] !== 'sorteo') return fail(409, 'Este evento no tiene sorteo.');
    if (now['situacion'] === 'finalizado') return fail(409, 'El evento ya pasó.');
    if (now['situacion'] === 'abierta') return fail(409, 'La inscripción sigue abierta. Se puede sortear cuando llegue la fecha del sorteo.');
    if (!now['vacantes']) return fail(409, 'El sorteo ya se realizó y no quedan lugares libres.');
    const pool = this.db.candidates(e); if (!pool.length) return fail(409, 'No hay personas inscritas para sortear.');
    const again = !!e['sorteadoEn']; const bag = [...pool];
    for (let i = bag.length - 1; i > 0; i--) { const j = randomInt(i + 1); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    const won = bag.slice(0, Number(now['vacantes'])); const ids = new Set(won.map(x => x.id));
    for (const x of again ? won : this.db.tables.inscripciones.filter(y => y['eventoId'] === id && y['situacion'] === 'en-sorteo')) x['situacion'] = ids.has(x.id) ? 'ganador' : 'no-seleccionado';
    if (!again) Object.assign(e, { sorteadoEn: this.db.now(), sorteadoPor: user['nombre'] });
    const n = won.length; const what = again ? (n === 1 ? 'reemplazo' : 'reemplazos') : n === 1 ? 'ganador' : 'ganadores';
    this.db.log('eventos', id, user, 'sortear', [{ campo: 'resultado', antes: null, despues: `${n} ${what} entre ${pool.length} ${pool.length === 1 ? 'inscrito' : 'inscritos'}` }]); this.db.save();
    const names = new Map(this.rowsFor('inscripciones', user).map(x => [x.id, x['participante'] as string | null]));
    return json({ total: n, participaron: pool.length, ...(this.sees(user, 'inscripciones') ? { ganadores: won.map(x => ({ codigo: x['codigo'], participante: names.get(x.id) ?? null })) } : {}) });
  }
  /** Lo que cambió de verdad. Las relaciones se anotan por su nombre de ese momento: el historial no cambia si luego se renombran. */
  private changes(fields: readonly FieldDef[], prev: Rec, next: Record<string, unknown>): FieldChange[] {
    const same = (a: unknown, b: unknown) => (isEmpty(a) && isEmpty(b)) || JSON.stringify(a) === JSON.stringify(b);
    const text = (f: FieldDef, v: unknown) => {
      if (f.type === 'richtext' || f.type === 'steps') return null;
      if (f.type === 'permissions' || f.type === 'list' || f.type === 'location') return null;
      if (f.type === 'schedule') return scheduleText(v) || null;
      if (f.type === 'ubigeo') return this.db.district(v)?.zona ?? null;
      if (!f.lookup || isEmpty(v)) return v ?? null;
      const l = this.db.lookup(f.lookup) ?? []; const name = (x: unknown) => l.find(o => o.value === x)?.label ?? String(x);
      return Array.isArray(v) ? v.map(name) : name(v);
    };
    return fields.filter(f => f.id in next && !same(prev[f.id], next[f.id])).map(f => ({ campo: f.id, antes: text(f, prev[f.id]), despues: text(f, next[f.id]) }));
  }

  private async images(def: ResourceDef, table: keyof Tables, form: FormData, user: Rec) {
    const r = this.db.find(table, form.get('id'));
    if (!r) return fail(404, 'El registro no existe o fue retirado.');
    const max = this.program.archivos.imagenMaxMb; const next: Record<string, unknown> = {};
    for (const f of formFields(def).filter(x => x.type === 'image')) {
      const file = form.get(f.id);
      if (!(file instanceof Blob)) continue;
      if (file.size > max * 1024 * 1024) return fail(413, `${f.label}: pesa más de ${max} MB.`);
      if (!(await imageKind(file))) return fail(422, 'Revisa las imágenes.', { [f.id]: 'El archivo no es una imagen JPG, PNG o WebP válida.' });
      const fit = await fileFit(f.space, file); if (fit.problem) return fail(422, 'Revisa las imágenes.', { [f.id]: fit.problem });
      next[f.id] = await toDataUrl(file);
    }
    for (const f of formFields(def).filter(x => x.type === 'gallery')) {
      const raw = form.get(f.id); if (typeof raw !== 'string') continue;
      const photos = await this.gallery(f, r, raw, form, max); if (photos instanceof Response) return photos;
      next[f.id] = photos;
    }
    Object.assign(r, next);
    if (Object.keys(next).length) this.db.log(table, r.id, user, 'editar', Object.keys(next).map(campo => ({ campo, antes: null, despues: null })));
    this.db.save();
    return new Response(null, { status: 204 });
  }

  /** La galería llega completa: las direcciones deben ser fotos que el registro ya tiene y lo demás, archivos de este envío. */
  private async gallery(f: FieldDef, r: Rec, raw: string, form: FormData, max: number): Promise<Photo[] | Response> {
    const bad = (m: string) => fail(422, 'Revisa las fotos.', { [f.id]: m });
    let list: { url?: unknown; archivo?: unknown; alt?: unknown }[]; try { list = JSON.parse(raw); } catch { return bad('No se pudo leer la lista de fotos.'); }
    if (!Array.isArray(list)) return bad('No se pudo leer la lista de fotos.');
    const own = new Set(((r[f.id] as Photo[] | null) ?? []).map(p => p.src)); const out: Photo[] = [];
    for (const [i, p] of list.entries()) {
      const alt = String(p?.alt ?? '').trim().slice(0, f.maxLength); const file = typeof p?.archivo === 'string' ? form.get(p.archivo) : null;
      if (file instanceof Blob) {
        if (file.size > max * 1024 * 1024) return bad(`La foto ${i + 1} pesa más de ${max} MB.`);
        if (!(await imageKind(file))) return bad(`La foto ${i + 1} no es una imagen JPG, PNG o WebP válida.`);
        const fit = await fileFit(f.space, file); if (fit.problem) return bad(`Foto ${i + 1}: ${fit.problem}`);
        out.push({ src: await toDataUrl(file), alt });
      } else if (typeof p?.url === 'string' && own.has(p.url)) out.push({ src: p.url, alt }); else return bad(`Vuelve a subir la foto ${i + 1}.`);
    }
    const problem = fieldProblem(f, out); return problem ? bad(problem) : out;
  }

  private async bulkImages(form: FormData, archive: boolean, user: Rec) {
    const file = form.get('archivo');
    if (!(file instanceof File)) return fail(400, 'Falta el archivo.');
    const { imagenMaxMb, comprimidoMaxMb, comprimidos } = this.program.archivos;
    const KEYS: Record<string, string> = { '': 'imagen', '-detalle': 'imagenDetalle', '-app': 'imagenApp' };
    const check = (nombre: string, bytes: number) => {
      const m = /^(\d+)(-detalle|-app)?\.(jpe?g|png|webp)$/i.exec(nombre.split('/').at(-1) ?? '');
      if (!m) return { mensaje: 'El nombre debe ser el ID del beneficio, ej. 125.jpg o 125-detalle.jpg.' };
      const b = this.db.find('beneficios', m[1]);
      if (!b) return { mensaje: `No existe un beneficio con ID ${m[1]}.` };
      return bytes > imagenMaxMb * 1024 * 1024 ? { mensaje: `Pesa más de ${imagenMaxMb} MB.` } : { b, key: KEYS[(m[2] ?? '').toLowerCase()] };
    };
    const review = form.get('validar') === '1'; const okText = review ? 'Lista' : 'Actualizada';
    if (!archive) {
      const c = check(file.name, file.size);
      const mensaje = c.mensaje || ((await imageKind(file)) ? '' : 'No es una imagen JPG, PNG o WebP válida.') || (await fileFit(formFields(this.defs.get('beneficios')!).find(f => f.id === c.key)?.space, file)).problem || '';
      if (!mensaje && c.b && !review) { c.b[c.key] = await toDataUrl(file); this.db.log('beneficios', c.b.id, user, 'editar', [{ campo: c.key, antes: null, despues: null }]); this.db.save(); }
      return json({ resultados: [{ archivo: file.name, ok: !mensaje, mensaje: mensaje || okText }], guardado: !review });
    }
    if (!comprimidos.some(x => file.name.toLowerCase().endsWith(x))) return fail(422, `Usa un archivo ${comprimidos.join(' o ')}.`);
    if (file.size > comprimidoMaxMb * 1024 * 1024) return fail(413, `El comprimido pesa más de ${comprimidoMaxMb} MB.`);
    const entries = listArchive(new Uint8Array(await file.arrayBuffer()));
    if (!entries) return fail(422, 'No pudimos abrir el comprimido. Vuelve a crearlo e inténtalo de nuevo.');
    if (!entries.length) return fail(422, 'El comprimido está vacío.');
    return json({ resultados: entries.map(e => { const c = check(e.nombre, e.bytes); return { archivo: e.nombre, ok: !c.mensaje, mensaje: c.mensaje ?? okText }; }), guardado: !review });
  }

  // ---- Importaciones ----
  private async importXlsx(module: string, def: ResourceDef, form: FormData, user: Rec) {
    const file = form.get('excelfile'); const i = def.importer; const table = this.db.tableOf(module);
    if (!(file instanceof Blob) || !i || !table) return fail(400, 'Falta el archivo.');
    if (file.size > this.program.archivos.excelMaxMb * 1024 * 1024) return fail(413, `El archivo pesa más de ${this.program.archivos.excelMaxMb} MB.`);
    let matrix: string[][];
    try { matrix = readXlsx(await file.arrayBuffer())[0]?.rows ?? []; } catch { return fail(422, 'No pudimos leer el archivo. Sube un Excel (.xlsx) creado desde la plantilla.'); }
    const res = processMatrix([...i.columns], matrix, i.keyOf, 5000);
    const title = (k?: string) => i.columns.find(c => c.key === k)?.title ?? '';
    if (res.fileError) return fail(422, bulkText(res.fileError, title(res.fileError.field)));
    const errores: ImportRowError[] = []; const good: Record<string, unknown>[] = [];
    for (const r of res.rows) {
      const values: Record<string, unknown> = { ...r.values };
      const bad = r.error ? { columna: title(r.error.field) || 'Fila', mensaje: bulkText(r.error, title(r.error.field)) } : this.rowProblem(module, def, table, i.columns, values);
      if (bad) errores.push({ fila: r.row, ...bad }); else good.push(values);
    }
    if (!res.rows.length) return fail(422, 'El archivo no tiene filas con datos.');
    const review = form.get('validar') === '1';
    let id = this.db.nextId(table);
    if (!review) for (const v of good) { this.db.tables[table].push({ id, ...this.fromImport(module, v) } as Rec); this.db.log(table, id++, user, 'importar'); }
    if (!review) this.db.tables.importaciones.push({ id: this.db.nextId('importaciones'), fecha: this.db.now(), usuario: user['nombre'], usuarioId: user.id, modulo: table, archivo: file instanceof File ? file.name : 'archivo.xlsx', total: res.rows.length, correctos: good.length, conError: errores.length, errores });
    this.lastErrors.set(module, errores); this.db.save();
    return json({ total: res.rows.length, correctos: good.length, conError: errores.length, errores: errores.slice(0, 200), guardado: !review });
  }
  // ---- Completar con Excel ----
  private completeFields(def: ResourceDef) { return formFields(def).filter(f => def.complete?.fields.includes(f.id)); }
  /** Los incompletos, con lo que ya tienen, para llenar el resto. */
  private incompleteXlsx(def: ResourceDef, user: Rec) {
    if (!def.complete) return fail(404, 'La dirección no existe.');
    const rows = this.query(def, this.db.rows(def.module), '', {}, { campo: def.sort.id, desc: def.sort.desc }).filter(r => missingFields(def, r).length);
    const context = def.complete.context.flatMap(id => def.columns.find(c => c.id === id) ?? []); const fields = this.completeFields(def);
    this.logDownload(def.module, `${def.titulo}: por completar`, rows.length, user, null);
    return this.xlsx([[`ID ${def.singular} *`, ...context.map(c => c.header), ...fields.map(f => f.label)], ...rows.map(r => [r.id, ...context.map(c => this.cell(c, r[c.id])), ...fields.map(f => (f.type === 'steps' ? toSteps(r[f.id]).join('\n') : String(r[f.id] ?? '')))])]);
  }
  /** Solo cambia las celdas llenas: una vacía no borra nada. */
  private async completeXlsx(def: ResourceDef, form: FormData, user: Rec) {
    const table = this.db.tableOf(def.module); if (!def.complete || !table) return fail(404, 'La dirección no existe.');
    const file = form.get('excelfile'); if (!(file instanceof Blob)) return fail(400, 'Falta el archivo.');
    if (file.size > this.program.archivos.excelMaxMb * 1024 * 1024) return fail(413, `El archivo pesa más de ${this.program.archivos.excelMaxMb} MB.`);
    let matrix: string[][];
    try { matrix = readXlsx(await file.arrayBuffer())[0]?.rows ?? []; } catch { return fail(422, 'No pudimos leer el archivo. Sube el Excel (.xlsx) de incompletos.'); }
    const fields = this.completeFields(def); const id = `ID ${def.singular}`;
    const cols: ImportColumn[] = [{ key: 'id', title: id, type: 'integer', required: true, help: '', example: 1 }, ...fields.map((f): ImportColumn => ({ key: f.id, title: f.label, type: 'text', maxLength: f.type === 'steps' ? undefined : f.maxLength, help: '', example: '' }))];
    const res = processMatrix(cols, matrix, v => String(v['id']), 5000); const title = (k?: string) => cols.find(c => c.key === k)?.title ?? '';
    if (res.fileError) return fail(422, bulkText(res.fileError, title(res.fileError.field)));
    if (!res.rows.length) return fail(422, 'El archivo no tiene filas con datos.');
    const errores: ImportRowError[] = []; const good: { r: Rec; next: Record<string, unknown>; changes: FieldChange[] }[] = []; let sinCambios = 0;
    for (const x of res.rows) {
      if (x.error) { errores.push({ fila: x.row, columna: title(x.error.field) || 'Fila', mensaje: bulkText(x.error, title(x.error.field)) }); continue; }
      const r = this.db.find(table, x.values['id']);
      if (!r) { errores.push({ fila: x.row, columna: id, mensaje: `No existe el ID ${x.values['id']}.` }); continue; }
      const next = Object.fromEntries(fields.filter(f => !isEmpty(x.values[f.id])).map(f => [f.id, f.type === 'steps' ? toSteps(x.values[f.id]) : x.values[f.id]]));
      const wrong = fields.find(f => f.id in next && fieldProblem(f, next[f.id])); if (wrong) { errores.push({ fila: x.row, columna: wrong.label, mensaje: fieldProblem(wrong, next[wrong.id])! }); continue; }
      const changes = this.changes(fields, r, next);
      if (changes.length) good.push({ r, next, changes }); else sinCambios++;
    }
    const review = form.get('validar') === '1';
    if (!review) { for (const g of good) { Object.assign(g.r, g.next); this.db.log(table, g.r.id, user, 'editar', g.changes); } this.db.save(); }
    this.lastErrors.set(def.module, errores);
    return json({ total: res.rows.length, correctos: good.length, conError: errores.length, sinCambios, errores: errores.slice(0, 200), guardado: !review });
  }
  private rowProblem(module: string, def: ResourceDef, table: keyof Tables, cols: readonly ImportColumn[], v: Record<string, unknown>): { columna: string; mensaje: string } | null {
    for (const c of cols) {
      const x = v[c.key]; if (x === undefined) continue;
      if (c.decimal) {
        const n = Number(String(x).replace(',', '.'));
        if (!Number.isFinite(n)) return { columna: c.title, mensaje: 'Debe ser un número.' };
        if ((c.min !== undefined && n < c.min) || (c.max !== undefined && n > c.max)) return { columna: c.title, mensaje: `Debe estar entre ${c.min} y ${c.max}.` };
        v[c.key] = n;
      }
      if (c.future && String(x) < this.db.today) return { columna: c.title, mensaje: PAST_DATE };
      if (c.lookup && !this.db.lookup(c.lookup)?.some(o => o.value === x)) return { columna: c.title, mensaje: `No existe el ID ${x}.` };
    }
    const u = UNIQUE[module];
    if (u && this.db.tables[table].some(r => strip(r[u]) === strip(v[u]))) return { columna: cols.find(c => c.key === u)?.title ?? '', mensaje: 'Ya está registrado.' };
    if (module === 'locales' && this.sameStore(v)) return { columna: cols.find(c => c.key === 'nombre')?.title ?? '', mensaje: SAME_STORE };
    if (module === 'eventos' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v['hora']))) return { columna: 'Hora', mensaje: 'Usa hh:mm en 24 horas, ej. 19:30.' };
    if (module === 'eventos' && (v['latitud'] === undefined) !== (v['longitud'] === undefined)) return { columna: v['latitud'] === undefined ? 'Latitud' : 'Longitud', mensaje: 'Escribe la latitud y la longitud, o ninguna.' };
    if (typeof v['horario'] === 'string' && !parseSchedule(v['horario'])) return { columna: 'Horario', mensaje: 'Escríbelo así: Lun - Vie: 10:00 - 21:00; Sáb: 10:00 - 14:00.' };
    if (v['localId'] && this.db.find('locales', v['localId'])?.['marcaId'] !== v['marcaId']) return { columna: 'ID local', mensaje: 'Ese local no es de la marca.' };
    // Las mismas reglas del formulario para los datos que ambos comparten.
    const mapped = this.fromImport(module, v); const shared = new Set(cols.filter(c => !c.later || v[c.key] !== undefined).map(c => c.key));
    const p = Object.entries(bodyProblems(def, mapped, this.db.now())).map(([k, m]) => [k === 'fechaHora' ? 'fecha' : k, m] as const).find(([k]) => shared.has(k));
    return p ? { columna: cols.find(c => c.key === p[0])?.title ?? p[0], mensaje: p[1] } : null;
  }
  /** Dos locales pueden llamarse igual solo si son de marcas distintas. */
  private sameStore(v: Record<string, unknown>, self?: Rec) { return this.db.tables.locales.some(x => x !== self && x['marcaId'] === v['marcaId'] && strip(x['nombre']) === strip(v['nombre'])); }
  private fromImport(module: string, v: Record<string, unknown>): Record<string, unknown> {
    switch (module) {
      case 'categorias': return { nombre: v['nombre'], orden: v['orden'], catalogoIds: [v['catalogoId']], imagen: null, estado: true };
      case 'marcas': return { web: null, orden: null, razonSocial: null, numeroDocumento: null, ...v, tipoDocumento: 'ruc', contactos: [], horario: parseSchedule(String(v['horario'] ?? '')) ?? [], imagen: null, estado: true };
      case 'locales': {
        const { latitud, longitud, distritoId, horario, telefono, ...rest } = v; const propio = parseSchedule(String(horario ?? '')); const phone = telefono ? parsePhone(telefono, this.program.region.pais) : null;
        return { correo: null, ...rest, telefono: phone ? phoneText(phone) : telefono ?? null, ubigeo: String(distritoId).padStart(6, '0'), ubicacion: { lat: latitud, lng: longitud }, horarioPropio: !!propio, horario: propio, contactos: [], estado: true };
      }
      case 'bloqueos': { const { localId, ...rest } = v; return { hasta: null, ...rest, localIds: localId ? [localId] : [], estado: true }; }
      case 'vin': return { ...v, vin: String(v['vin']).toUpperCase(), estado: true };
      case 'eventos': {
        const own = v['modalidad'] !== 'externo'; const only = (m: string, x: unknown) => (v['modalidad'] === m ? x ?? null : null);
        return {
          titulo: v['titulo'], descripcion: v['descripcion'], fechaHora: `${v['fecha']}T${v['hora']}`, lugar: v['lugar'], direccion: v['direccion'] ?? null, comoLlegar: null, ubicacion: v['latitud'] === undefined ? null : { lat: v['latitud'], lng: v['longitud'] }, ubigeo: String(v['distritoId']).padStart(6, '0'), privado: false, modalidad: v['modalidad'], enlace: only('externo', v['enlace']),
          fechaSorteo: only('sorteo', v['fechaSorteo'] && `${v['fechaSorteo']}T23:59`), ganadores: only('sorteo', v['ganadores']), aforo: only('directo', v['aforo']), maxAcompanantes: own ? v['maxAcompanantes'] ?? 0 : null, formatoEntrada: own ? 'qr' : null,
          terminos: null, sorteadoEn: null, sorteadoPor: null, imagen: null, estado: true,
        };
      }
      case 'reutilizables': return { ...v, usos: 0 };
      case 'precarga': return { ...v, situacion: 'disponible' };
      case 'participantes-carga': return { movil: null, vin: null, ...v, usuario: String(v['email']).split('@')[0], aceptaTyc: false, aceptaDatos: false, fechaRegistro: this.db.today, estado: true };
      // Queda activo desde la importación. Lo que falta va vacío, no con un texto de relleno que vería el participante.
      case 'beneficios': return {
        subtitulo: null, valorBeneficio: null, beneficios: null, condiciones: null, ...v, indicaciones: toSteps(v['indicaciones']), fotos: [], localizacionIds: [v['localizacionId']], localIds: [], especial: v['especial'] === 'si', precioRegular: v['precioRegular'] ?? null, precioDescuento: v['tipoBeneficio'] === 'regalo' ? null : v['precioDescuento'] ?? null, etiquetaTexto: v['etiquetaTexto'] ?? null, ilimitado: v['stock'] === undefined, stock: v['stock'] ?? null, tope: null, subvencionado: false, canjeable: true, tipoCanje: 'codigo', frecuencia: 'unica', frecuenciaValor: null,
        vigenciaCupon: this.couponDefaults().cuponVigencia, vigenciaUnidad: this.couponDefaults().cuponVigenciaUnidad, precargado: false, reutilizable: false, imagen: null, imagenDetalle: null, imagenApp: null, estado: true,
      };
      default: return v;
    }
  }
}

function bulkText(e: BulkError, title: string): string {
  const p = e.params ?? {};
  switch (e.code) {
    case 'required': return 'Falta el dato.';
    case 'maxLength': return `Usa como máximo ${p['max']} caracteres.`;
    case 'code': return 'Solo letras, números, punto, guion y guion bajo, sin espacios.';
    case 'integer': return 'Debe ser un número entero.';
    case 'min': return `No puede ser menor que ${p['min']}.`;
    case 'max': return `No puede ser mayor que ${p['max']}.`;
    case 'date': return 'No es una fecha válida (AAAA-MM-DD o dd/mm/aaaa).';
    case 'option': return `Debe ser uno de: ${p['list']}.`;
    case 'email': return 'No es un correo válido.';
    case 'duplicate': return `Está repetida: ya aparece en la fila ${p['row']}.`;
    case 'emptyFile': return 'El archivo está vacío.';
    case 'missingColumns': return `Faltan columnas: ${p['list']}. Usa la plantilla y no cambies los encabezados.`;
    case 'tooManyRows': return `El archivo tiene ${p['n']} filas y el máximo es ${p['max']}.`;
    default: return title ? `${title}: revisa el dato.` : 'No pudimos leer el archivo.';
  }
}

/** Reduce la imagen para que quepa en el almacenamiento de la pestaña. */
async function toDataUrl(file: Blob): Promise<string> {
  const bmp = await createImageBitmap(file); const k = Math.min(1, 800 / bmp.width);
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/webp', 0.75);
}
