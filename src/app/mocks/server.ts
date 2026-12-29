import { BulkError, MIME, isIsoDate, processMatrix, readXlsx, toXlsx } from '@zonacards/ui/core';
import { Action, AppModule, moduleById, moduleForUrl } from '../core/access/modules';
import { Permissions, Session } from '../core/auth/session.models';
import { ProgramConfig } from '../core/config/program-config';
import { RESOURCES } from '../features/registry';
import { PAST_DATE, bodyProblems, fieldProblem } from '../shared/resource/form-builder';
import { parsePhone, phoneText } from '../shared/resource/field-values';
import { fileFit } from '../shared/resource/image-fit';
import { imageKind } from '../shared/resource/image-kind';
import { nameMatcher } from '../shared/resource/image-match';
import { ColumnDef, DependentDef, FieldDef, FilterDef, ImageAssignment, ImageMatch, ImportChange, ImportColumn, ImportRowError, RelatedGroup, RelatedItem, ResourceDef, TotalDef } from '../shared/resource/resource.model';
import { sanitizeRichText } from '@zonacards/ui/rich-text';
import { MAX_RECOMMENDATIONS } from '../features/reportes/reporte-mensual.model';
import { Photo, htmlLength, htmlText, toSteps } from '../shared/resource/rich-text';
import { applyProgram, formFields, isEmpty, isFile, parseRange, relatedFilters } from '../shared/resource/resource.util';
import { MAX_IMAGES, isImageName } from '../shared/resource/zip-images';
import { idColumn } from '../shared/resource/import-columns';
import { listArchive } from './archive';
import { DemoDb, GuestIds } from './db';
import { codeKey, readCodes, writeCodes } from './demo-users';
import { Rec, Tables } from './seed';

const SESSION_KEY = 'demo-sesion';
/** Código de ingreso: segundos que vale, segundos de espera para pedir otro e intentos por código. */
const CODE_TTL = 600; const CODE_WAIT = 30; const CODE_TRIES = 5;
const TTL = 120 * 60;
const json = (body: unknown, status = 200) => Response.json(body, { status });
const fail = (status: number, mensaje: string, campos?: Record<string, string>) => json({ mensaje, campos }, status);
const strip = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Módulo → campos que no se pueden repetir. */
const UNIQUE: Record<string, string> = { catalogos: 'nombre', categorias: 'nombre', marcas: 'nombre', preguntas: 'pregunta', vin: 'vin', usuarios: 'correo', roles: 'nombre', reutilizables: 'codigo', precarga: 'codigo', usos: 'codigo', 'participantes-carga': 'nroDocumento' };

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
const NOT_ONLINE = 'Solo va si se usa en línea. Escribe linea o ambos en «Dónde se usa».';
const NO_STORE = 'La marca no tiene locales activos: elige «En línea», o registra o activa un local.';

/** Acción que exige un endpoint según su nombre. Un endpoint que no se reconoce se rechaza. */
export function requiredAction(method: string, tail: string, hasId: boolean): Action | null {
  if (method === 'POST' && /^listar/.test(tail)) return 'ver';
  if (method === 'GET' && /^\d{4}-\d{2}-\d{2}$/.test(tail)) return 'ver';
  if (method === 'GET' && /^\d+(\/(actividad|relacionados))?$/.test(tail)) return 'ver';
  if (method === 'GET' && (tail === 'descargar-excel-error' || tail === 'descargar-excel-actualizar')) return 'importar';
  if (method === 'GET' && /^descargar-/.test(tail)) return 'exportar';
  if (method === 'POST' && tail === 'subir-excel') return 'importar';
  if (method === 'POST' && (tail === 'actualizar-estado' || tail === 'actualizar-estados' || tail === 'impacto-estado' || ['cargar-imagenes', 'asignar-imagenes', 'revisar-comprimido', 'cargar-comprimido', 'contar-invitados', 'leer-invitados'].includes(tail))) return 'editar';
  if (method === 'POST' && tail === 'recomendaciones') return 'editar';
  if (method === 'POST' && (tail === 'anular' || tail === 'anular-lote')) return 'anular';
  if (method === 'POST' && /^\d+\/sortear$/.test(tail)) return 'editar';
  if ((method === 'GET' && /^\d+\/invitacion$/.test(tail)) || (method === 'POST' && /^\d+\/invitar$/.test(tail))) return 'editar';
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
  private enter(u: Rec): Response { u['ultimoIngreso'] = this.db.now(); this.touch(u.id); this.db.save(); return json(this.session(u)); }
  private async auth(op: string, req: Request): Promise<Response> {
    if (op === 'sesion' && req.method === 'GET') { const u = this.current(); if (!u) return fail(401, 'Sin sesión.'); this.touch(u.id); return json(this.session(u)); }
    if (req.method !== 'POST') return fail(404, 'La dirección no existe.');
    const body = (await req.json().catch(() => ({}))) as Record<string, string>;
    const key = codeKey(body['correo']); const u = this.db.tables.usuarios.find(x => codeKey(x['correo']) === key && x['estado']);
    if (op === 'codigo') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key)) return fail(422, 'Escribe un correo válido.', { correo: 'Escribe un correo válido.' });
      const codes = readCodes(this.storage); let c = codes[key]; const now = Date.now();
      // Dentro de la espera no se envía otro: la respuesta dice cuánto falta, exista o no el correo.
      if (!c || c.reenvio <= now) { c = codes[key] = { codigo: String(randomInt(10 ** 6)).padStart(6, '0'), vence: now + CODE_TTL * 1000, reenvio: now + CODE_WAIT * 1000, quedan: CODE_TRIES, enviado: !!u }; writeCodes(this.storage, codes); }
      return json({ venceEn: Math.ceil((c.vence - now) / 1000), reenvioEn: Math.ceil((c.reenvio - now) / 1000) });
    }
    if (op === 'ingresar') {
      const codes = readCodes(this.storage); const c = codes[key];
      if (c && c.quedan <= 0) return fail(429, 'Hiciste demasiados intentos. Pide otro código.');
      if (!c || c.vence <= Date.now()) return fail(422, 'El código no es correcto o ya venció.');
      if (!c.enviado || !u || body['codigo'] !== c.codigo) {
        c.quedan--; writeCodes(this.storage, codes);
        return c.quedan ? fail(422, 'El código no es correcto o ya venció.') : fail(429, 'Hiciste demasiados intentos. Pide otro código.');
      }
      delete codes[key]; writeCodes(this.storage, codes);
      return this.enter(u);
    }
    // Solo de la demo: los roles de prueba y la cuenta de Microsoft simulada.
    if (op === 'demo') return u ? this.enter(u) : fail(403, 'Esa cuenta no tiene acceso al panel.');
    if (op === 'salir') { this.storage.removeItem(SESSION_KEY); return new Response(null, { status: 204 }); }
    return fail(404, 'La dirección no existe.');
  }

  // ---- Recursos ----
  private recommend(b: Record<string, unknown>, user: Rec) {
    const mes = String(b['mes'] ?? ''); if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes) || mes > this.db.today.slice(0, 7) || mes < this.db.launch().slice(0, 7)) return fail(400, 'El mes no es válido.');
    // El editor ya limpia lo que se pega, pero el servidor no confía en eso.
    const clean = sanitizeRichText(String(b['texto'] ?? '')); const texto = htmlText(clean) ? clean : '';
    if (htmlLength(texto) > MAX_RECOMMENDATIONS) return fail(422, `Usa como máximo ${MAX_RECOMMENDATIONS} caracteres.`);
    const rows = this.db.tables.recomendaciones; const prev = rows.find(r => r['mes'] === mes); const seen = prev?.['texto'] ? Number(prev['version']) : 0;
    if (Number(b['version'] ?? 0) !== seen) return fail(409, `${prev?.['actualizadoPor']} cambió las recomendaciones mientras escribías. Copia tu texto y vuelve a abrir el reporte.`);
    const next = { mes, texto, version: Number(prev?.['version'] ?? 0) + 1, actualizadoEn: this.db.now(), actualizadoPor: user['nombre'] };
    if (prev) Object.assign(prev, next); else rows.push({ id: this.db.nextId('recomendaciones'), ...next });
    this.db.save(); return json({ recomendaciones: this.db.recommendations(mes).recomendaciones });
  }
  private monthly(req: Request, corte: string, url: URL) {
    const comparar = url.searchParams.get('comparar') ?? '';
    if (req.method !== 'GET' || !isIsoDate(corte)) return fail(404, 'La dirección no existe.');
    if (corte > this.db.today) return fail(400, 'La fecha de corte no puede ser futura.');
    if (!isIsoDate(comparar) || comparar >= corte) return fail(400, 'La fecha con la que se compara debe ser anterior a la de corte.');
    return json(this.db.monthlyReport(corte, comparar));
  }
  private async resource(mod: AppModule, tail: string, req: Request, url: URL, user: Rec, scenario: string | null): Promise<Response> {
    const type = req.headers.get('content-type') ?? '';
    const isForm = type.includes('multipart/form-data');
    const body = req.method === 'POST' && !isForm ? ((await req.json().catch(() => ({}))) as Record<string, unknown>) : {};
    const action = requiredAction(req.method, tail, body['id'] !== undefined && body['id'] !== null);
    if (!action) return fail(404, 'La dirección no existe.');
    const can = this.permissions(user)[mod.id] ?? [];
    // Las imágenes de un registro recién creado y los invitados de un evento nuevo van con el permiso de crear.
    if (!can.includes(action) && !(['cargar-imagenes', 'contar-invitados', 'leer-invitados'].includes(tail) && can.includes('crear'))) return fail(403, 'Tu rol no permite esta acción.');

    if (mod.id === 'reporte-mensual') return tail === 'recomendaciones' ? this.recommend(body, user) : this.monthly(req, tail, url);
    const def = this.defs.get(mod.id);
    if (!def) return fail(404, 'La dirección no existe.');
    const table = this.db.tableOf(mod.id);

    if (/^listar/.test(tail)) {
      const rows = scenario === 'vacio' ? [] : this.rowsFor(mod.id, user);
      const b = body as { start?: number; length?: number; busqueda?: string; filtros?: Record<string, string>; orden?: { campo: string; desc: boolean } };
      const found = this.query(def, rows, b.busqueda ?? '', b.filtros ?? {}, b.orden ?? { campo: def.sort.id, desc: def.sort.desc });
      const start = Math.max(0, Number(b.start) || 0); const length = Math.min(100, Math.max(1, Number(b.length) || 25));
      const data = found.slice(start, start + length).map(({ invitados: _, ...r }) => r);
      return json({ data, recordsTotal: this.counted(def, rows, b.filtros ?? {}).length, recordsFiltered: found.length, ...(def.totals ? { totales: this.totals(def.totals, found) } : {}) });
    }
    if (tail === 'descargar-excel-error') return this.errorsXlsx(this.lastErrors.get(mod.id) ?? []);
    if (tail === 'descargar-excel') {
      const filters = Object.fromEntries([...url.searchParams].filter(([k]) => k.startsWith('f.')).map(([k, v]) => [k.slice(2), v]));
      const o = url.searchParams.get('orden') ?? '';
      const list = url.searchParams.get('ids'); const ids = list === null ? null : new Set(list.split(',').map(Number));
      if (ids && ids.size > BULK_MAX) return fail(422, TOO_MANY);
      const rows = this.query(def, this.rowsFor(mod.id, user), url.searchParams.get('busqueda') ?? '', filters, { campo: o.replace(/^-/, ''), desc: o.startsWith('-') }).filter(r => !ids || ids.has(r.id));
      const cols: ColumnDef[] = [...def.columns.filter(c => !c.screenOnly), ...(def.toggle ? [{ id: 'estado', header: 'Estado' }] : [])];
      return this.xlsx([cols.map(c => c.header), ...rows.map(r => cols.map(c => this.cell(c, r[c.id])))]);
    }
    const dl = /^descargar-excel-(precargado|reutilizables)\/(\d+)$/.exec(tail);
    if (dl) {
      const key = dl[1] === 'precargado' ? 'precarga' : 'reutilizables';
      const coupons = this.db.tables[key].filter(c => c['beneficioId'] === Number(dl[2]));
      return this.xlsx([['ID beneficio', 'Código', 'Anulado'], ...coupons.map(c => [Number(dl[2]), String(c['codigo']), c['anulado'] || c['situacion'] === 'anulado' ? 'Sí' : 'No'])]);
    }
    // La carga de participantes es un módulo aparte: sus registros y sus permisos para verlos y cambiarlos son los de Participantes.
    const owner = mod.id === 'participantes-carga' ? 'participantes' : mod.id; const may = (x: Action) => !!this.permissions(user)[owner]?.includes(x);
    if (tail === 'subir-excel') return this.importXlsx(mod.id, def, await req.formData(), may('editar') || !moduleById(owner).acciones.includes('editar'));
    if (tail === 'descargar-excel-actualizar') {
      if (!may('ver')) return fail(403, 'Tu rol no permite ver estos registros.');
      const list = this.defs.get(owner)!; const filters = Object.fromEntries([...url.searchParams].filter(([k]) => k.startsWith('f.')).map(([k, v]) => [k.slice(2), v]));
      return this.currentXlsx(mod.id, def, this.query(list, this.rowsFor(owner, user), url.searchParams.get('busqueda') ?? '', filters, { campo: list.sort.id, desc: list.sort.desc }));
    }
    if (/^\d+$/.test(tail)) { const r = this.rowsFor(mod.id, user).find(x => x.id === Number(tail)); return r ? json(r['invitados'] ? { ...r, invitados: this.namedGuests(r['invitados'] as GuestIds, user) } : r) : fail(404, 'El registro no existe o fue retirado.'); }
    const rel = /^(\d+)\/relacionados$/.exec(tail);
    if (rel) {
      const r = this.db.rows(mod.id).find(x => x.id === Number(rel[1]));
      return !def.related ? fail(404, 'La dirección no existe.') : r ? json(this.related(def, r, user)) : fail(404, 'El registro no existe o fue retirado.');
    }
    if (!table) return fail(404, 'La dirección no existe.');
    const sub = /^(\d+)\/actividad$/.exec(tail);
    if (sub) {
      const r = this.db.find(table, sub[1]);
      if (!r) return fail(404, 'El registro no existe o fue retirado.');
      return def.detail?.activity && (table === 'beneficios' || table === 'participantes') ? json(this.db.activity(table, r.id)) : fail(404, 'La dirección no existe.');
    }
    const raffle = mod.id === 'eventos' && /^(\d+)\/sortear$/.exec(tail);
    if (raffle) return this.draw(Number(raffle[1]), user);
    if (mod.id === 'eventos' && tail === 'contar-invitados') return this.countGuests(body);
    if (mod.id === 'eventos' && tail === 'leer-invitados') return this.readGuests(await req.formData(), user);
    const invite = mod.id === 'usuarios' && /^(\d+)\/invita(cion|r)$/.exec(tail);
    if (invite) return this.invitation(Number(invite[1]), invite[2] === 'r', user);
    if (tail === 'impacto-estado') { const can = this.permissions(user); return json((def.dependents ?? []).filter(x => can[x.module]?.includes('ver')).map(x => ({ modulo: x.module, total: this.dependents(x, this.idsOf(body['ids'])).length })).filter(x => x.total)); }
    if (tail === 'actualizar-estado') return this.toggle(def, table, body, user);
    if (tail === 'anular') return this.cancel(def, table, body);
    if (tail === 'anular-lote') return this.cancelBatch(def, table, body);
    if (tail === 'actualizar-estados') return this.toggleMany(def, table, body, user);
    if (def.images && tail === 'asignar-imagenes') return Array.isArray(body['archivos']) && body['archivos'].length <= MAX_IMAGES ? json({ resultados: this.matchImages(mod.id, def, body['archivos'].map(String)) }) : fail(422, `Sube como máximo ${MAX_IMAGES} imágenes a la vez.`);
    if (def.images && tail === 'revisar-comprimido') { const x = await this.openArchive(await req.formData()); return x instanceof Response ? x : json({ archivos: x.map(e => e.nombre) }); }
    if (def.images && tail === 'cargar-comprimido') return this.uploadArchive(def, table, await req.formData());
    if (tail === 'cargar-imagenes') return this.images(def, table, await req.formData());
    await cleanTexts(def, body);
    return this.save(def, table, body, user);
  }

  /** El nombre de cada participante solo llega a quien puede ver Participantes. */
  private rowsFor(module: string, user: Rec): Rec[] {
    let rows = this.db.rows(module);
    // Un programa sin VIN no tiene registros a medias. Sin ver participantes, no hay a quién escribir.
    if (module === 'reporte-comunicar') { if (!this.sees(user, 'participantes')) return []; if (this.program.modulos.desactivados.includes('vin')) rows = rows.filter(r => !r['sinVin']); }
    if (this.permissions(user)['participantes']?.includes('ver')) return rows;
    if (module === 'vin') return rows.map(r => ({ ...r, participante: null, participanteId: null }));
    if (module === 'invitados' || module === 'reporte-reutilizables') return rows.map(r => ({ ...r, participante: `Participante ${r['participanteId']}`, documento: null }));
    if (module === 'cupones-unicos' || module === 'usos') return rows.map(r => ({ ...r, participante: null, participanteId: null, documento: null }));
    if (module === 'reporte-canjes') return rows.map(r => ({ ...r, participante: null, documento: null, usuario: null, nombres: null, apellidos: null, email: null }));
    if (module === 'inscripciones' || module === 'reporte-eventos') return rows.map(r => ({ ...r, participante: null, documento: null, email: null }));
    if (module === 'reporte-intentos') return rows.map(r => ({ ...r, participante: r['participanteId'] ? r['usuario'] : null, participanteId: null, documento: null }));
    return !module.startsWith('reporte-') ? rows : rows.map(r => ('participante' in r ? { ...r, participante: null } : r));
  }
  private sees(user: Rec, id: string) { return !this.program.modulos.desactivados.includes(id) && !!this.permissions(user)[id]?.includes('ver'); }
  private nameOf(d: ResourceDef, x: Rec) { return [x[d.card.title], d.card.titleExtra ? x[d.card.titleExtra] : ''].filter(Boolean).join(' '); }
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
    return (def.related ?? []).filter(g => sees(g.module) && (!g.when || g.when(r))).map(g => {
      const d = this.defs.get(g.module)!; const s = g.show ?? {};
      const found = this.query(d, this.rowsFor(g.module, user), '', relatedFilters(g, r, this.db.today), { campo: d.sort.id, desc: d.sort.desc });
      const registros = found.slice(0, 5).map((x): RelatedItem => ({
        ...(s.link ? (sees(s.link.module) ? { modulo: s.link.module, id: Number(x[s.link.id]) } : {}) : { modulo: g.module, id: x.id }), titulo: s.title ? String(x[s.title]) : this.nameOf(d, x),
        detalle: s.detail === undefined ? this.detail(d, x) : s.detail ? String(this.cell(d.columns.find(c => c.id === s.detail)!, x[s.detail])) : '', ...(s.date ? { fecha: String(x[s.date]) } : {}), ...(d.toggle ? { estado: !!x['estado'] } : {}), ...(!s.link && (d.card.image ?? d.card.thumb) ? { imagen: this.str(x[(d.card.image ?? d.card.thumb)!]) || null } : {}),
      }));
      return { grupo: g.module, total: found.length, registros };
    });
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

  /** Un reporte no cuenta las cuentas de prueba, salvo que se pida una persona o un cupón en particular. */
  private counted(def: ResourceDef, rows: Rec[], filters: Record<string, string>) { return !def.module.startsWith('reporte-') || filters['participanteId'] || filters['cuponId'] ? rows : rows.filter(r => !r['prueba']); }
  private query(def: ResourceDef, all: Rec[], q: string, filters: Record<string, string>, sort: { campo: string; desc: boolean }): Rec[] {
    const rows = this.counted(def, all, filters);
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
    // Lo que no tiene el dato va siempre al final, de la A a la Z, sin importar el sentido.
    const none = (v: unknown) => v === null || v === undefined || v === ''; const by = key === def.sort.id ? def.sort.by : undefined;
    return out.sort((a, b) => {
      if (by && a[by] !== b[by]) return Number(a[by]) - Number(b[by]);
      const x = a[key]; const y = b[key]; if (none(x) || none(y)) return Number(none(x)) - Number(none(y)) || this.nameOf(def, a).localeCompare(this.nameOf(def, b), 'es') || b.id - a.id;
      const n = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es'); return n * dir || b.id - a.id;
    });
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
  private cancel(def: ResourceDef, table: keyof Tables, body: Record<string, unknown>) {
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
      actualizados.push(id);
    }
    this.db.save();
    return json({ actualizados, errores });
  }
  /** Un lote puede tener miles de cupones: el servidor los busca, no se le mandan los ids. Con `validar` solo cuenta. */
  private cancelBatch(def: ResourceDef, table: keyof Tables, body: Record<string, unknown>) {
    const batch = def.cancel?.batch; if (!batch) return fail(404, 'La dirección no existe.');
    const all = this.db.rows(def.module).filter(r => r[batch.field] === body['lote']); if (!all.length) return fail(404, 'El lote no existe.');
    const live = all.filter(def.cancel!.when); const result = { total: all.length, anulables: live.length, grupos: new Set(live.map(r => r[batch.across])).size };
    if (body['validar'] === true) return json({ ...result, anulado: false });
    const motivo = typeof body['motivo'] === 'string' ? body['motivo'].trim() : ''; if (!motivo || motivo.length > 200) return fail(422, 'Escribe el motivo, de hasta 200 caracteres.', { motivo: 'Escribe el motivo.' });
    for (const r of live) Object.assign(this.db.find(table, r.id)!, table === 'precarga' ? { situacion: 'anulado', motivo } : { anulado: true, motivo });
    this.db.save(); return json({ ...result, anulado: true });
  }
  private setState(def: ResourceDef, table: keyof Tables, id: unknown, on: boolean, user: Rec): { status: number; mensaje: string } | null {
    const r = this.db.find(table, id);
    if (!r || !def.toggle) return { status: 404, mensaje: 'El registro no existe o fue retirado.' };
    if (table === 'usuarios' && r.id === user.id && !on) return { status: 409, mensaje: 'No puedes desactivar tu propio usuario.' };
    r['estado'] = on;
    return null;
  }

  private save(def: ResourceDef, table: keyof Tables, body: Record<string, unknown>, user: Rec) {
    const prev = body['id'] === undefined || body['id'] === null ? undefined : this.db.find(table, body['id']);
    if (body['id'] && !prev) return fail(404, 'El registro no existe o fue retirado.');
    const fields = formFields(def);
    // Los campos bloqueados al editar conservan su valor aunque el cuerpo traiga otro.
    const data: Record<string, unknown> = { ...body };
    if (prev) for (const f of fields) if (f.lockedOnEdit) data[f.id] = prev[f.id];
    if (table === 'eventos' && data['invitados']) data['invitados'] = this.guestIds(data['invitados']);
    const problems = bodyProblems(def, data, this.db.now(), prev);
    if (table === 'eventos' && data['publico'] === 'privado' && !problems['invitados'] && this.lostGuest(data['invitados'] as GuestIds)) problems['invitados'] = 'Uno de los invitados ya no existe. Quítalo y vuelve a guardar.';
    for (const f of fields) if (f.lookup && !problems[f.id] && data[f.id]) {
      const ids = new Set(this.db.lookup(f.lookup)?.filter(o => !f.dependsOn || o.padre === data[f.dependsOn]).map(o => o.value));
      if (![data[f.id]].flat().every(x => ids.has(x as number))) problems[f.id] = 'Elige una opción de la lista.';
    }
    if ((table === 'locales' || table === 'eventos') && !problems['ubigeo'] && !this.db.district(data['ubigeo'])) problems['ubigeo'] = 'Elige un distrito de la lista.';
    if ((table === 'locales' || table === 'eventos') && !problems['ubigeo'] && !problems['ubicacion']) { const other = this.db.pinElsewhere(data['ubigeo'], data['ubicacion']); if (other) problems['ubicacion'] = `El pin está en ${other}. Muévelo o cambia el distrito.`; }
    const uniq = UNIQUE[def.module];
    if (uniq && fields.some(f => f.id === uniq) && !problems[uniq] && this.db.tables[table].some(x => x !== prev && strip(x[uniq]) === strip(data[uniq]))) problems[uniq] = `Ya existe otro registro con ese dato.`;
    if (table === 'beneficios' && ['dondeSeUsa', 'marcaId', 'localIds'].some(k => !prev || JSON.stringify(prev[k] ?? null) !== JSON.stringify(data[k] ?? null)) && !problems['dondeSeUsa'] && !problems['marcaId'] && data['dondeSeUsa'] !== 'linea' && !this.db.hasStore(data)) problems[(data['localIds'] as unknown[] | null)?.length ? 'localIds' : 'dondeSeUsa'] ??= (data['localIds'] as unknown[] | null)?.length ? 'Ninguno de los locales elegidos está activo.' : NO_STORE;
    if (table === 'locales' && !problems['nombre'] && this.sameStore(data, prev)) problems['nombre'] = SAME_STORE;
    if (table === 'eventos' && prev) for (const [k, v] of Object.entries(this.eventLocks(prev, data))) problems[k] ??= v;
    if (table === 'reutilizables' && prev?.['anulado']) return fail(409, 'El cupón está anulado: su límite ya no se puede cambiar.');
    if (table === 'reutilizables' && prev && Number(data['limite']) < Number(prev['usos'])) problems['limite'] ??= `Ya se usó ${prev['usos']} veces: no puede ser menor.`;
    if (table === 'roles' && prev && prev.id === user['rolId'] && !(data['permisos'] as Permissions | undefined)?.['roles']?.includes('editar')) problems['permisos'] = 'No puedes quitarte el acceso para editar roles.';
    if (table === 'usuarios' && prev && prev.id === user.id && data['rolId'] !== prev['rolId']) problems['rolId'] = 'No puedes cambiar tu propio rol.';
    if (Object.keys(problems).length) return fail(422, 'Revisa los datos marcados.', problems);
    const clean = Object.fromEntries(fields.filter(f => !isFile(f)).map(f => [f.id, !f.showIf || f.showIf(data) ? data[f.id] ?? null : f.type === 'switch' ? false : null]));
    if (table === 'beneficios') { clean['precargado'] = clean['origenCupon'] === 'precargados'; clean['reutilizable'] = clean['origenCupon'] === 'reutilizables'; delete clean['origenCupon']; }
    if (prev) { Object.assign(prev, clean); this.db.save(); return json({ id: prev.id }); }
    // Un duplicado conserva las imágenes que no se cambiaron.
    const from = body['copiaDe'] as { id?: unknown; imagenes?: unknown } | undefined; const source = from && this.db.find(table, from.id);
    if (from && (!def.form?.duplicate || !source)) return fail(422, 'El registro que quieres duplicar ya no existe.');
    const copied = Array.isArray(from?.imagenes) ? from.imagenes : [];
    const id = this.db.nextId(table);
    this.db.tables[table].push({ id, ...Object.fromEntries(fields.filter(isFile).map(f => [f.id, copied.includes(f.id) ? source?.[f.id] ?? null : f.type === 'gallery' ? [] : null])), ...clean, ...(def.toggle ? { estado: true } : {}), ...(table === 'usuarios' ? { ultimoIngreso: null, ...this.invited(user) } : {}) });
    this.db.save();
    return json({ id }, 201);
  }
  // ---- Invitados de un evento privado ----
  private guestIds(v: unknown): GuestIds { const g = (v ?? {}) as Record<string, unknown>; const ids = (x: unknown) => (Array.isArray(x) ? [...new Set(x.map(y => Number((y as { id?: unknown } | null)?.id ?? y)))] : []); return { segmentos: ids(g['segmentos']), vines: ids(g['vines']), participantes: ids(g['participantes']) }; }
  private lostGuest(g: GuestIds) { return ([['catalogos', g.segmentos], ['vin', g.vines], ['participantes', g.participantes]] as const).some(([t, ids]) => ids.some(id => !this.db.find(t, id))); }
  /** Los nombres solo llegan a quien puede ver Participantes. */
  private namedGuests(g: GuestIds, user: Rec) {
    const sees = this.sees(user, 'participantes');
    return { segmentos: g.segmentos, vines: g.vines.map(id => ({ id, nombre: String(this.db.find('vin', id)?.['vin'] ?? id) })), participantes: g.participantes.map(id => { const p = this.db.find('participantes', id); return { id, nombre: p && sees ? this.db.fullName(p) : `Participante ${id}` }; }) };
  }
  private countGuests(body: Record<string, unknown>) {
    const g = this.guestIds(body['invitados']); const found = this.db.guests(g); const ids = new Set([...found.keys()].map(p => p.id)); const owned = new Set(this.db.tables.participantes.map(p => p['vin']));
    return json({ total: found.size, repetidos: [...found.values()].filter(by => by.length > 1).length, sinParticipante: g.vines.filter(id => !owned.has(this.db.find('vin', id)?.['vin'])).length, inscritosFuera: body['eventoId'] ? this.db.outsiders(Number(body['eventoId']), ids) : 0 });
  }
  /** Lista en Excel: cada fila trae un VIN o un número de documento. Lo que no se reconoce vuelve con su motivo. */
  private async readGuests(form: FormData, user: Rec) {
    if (!this.sees(user, 'participantes')) return fail(403, 'Tu rol no permite ver a los participantes.');
    const file = form.get('excelfile'); if (!(file instanceof Blob)) return fail(400, 'Falta el archivo.');
    if (file.size > this.program.archivos.excelMaxMb * 1024 * 1024) return fail(413, `El archivo pesa más de ${this.program.archivos.excelMaxMb} MB.`);
    let matrix: string[][]; try { matrix = readXlsx(await file.arrayBuffer())[0]?.rows ?? []; } catch { return fail(422, 'No pudimos leer el archivo. Sube un Excel (.xlsx) creado desde la plantilla.'); }
    const heads = (matrix[0] ?? []).map(h => strip(h).trim()); const vinAt = heads.indexOf('vin'); const docAt = heads.indexOf('nro documento');
    if (vinAt < 0 && docAt < 0) return fail(422, 'Falta la columna VIN o la columna Nro documento. Usa la plantilla y no cambies los encabezados.');
    if (matrix.length > 5001) return fail(422, 'El archivo tiene más de 5000 filas.');
    const { vin, participantes } = this.db.tables; const errores: ImportRowError[] = []; const v = new Set<number>(); const p = new Set<number>();
    for (const [i, row] of matrix.entries()) {
      const code = strip(row[vinAt]).trim(); const doc = strip(row[docAt]).trim(); if (!i || (!code && !doc)) continue;
      const hit = code ? vin.find(x => strip(x['vin']) === code) : participantes.find(x => strip(x['nroDocumento']) === doc);
      if (!hit) errores.push({ fila: i + 1, columna: code ? 'VIN' : 'Nro documento', mensaje: code ? 'No existe ese VIN.' : 'No hay un participante con ese documento.' });
      else if (!hit['estado']) errores.push({ fila: i + 1, columna: code ? 'VIN' : 'Nro documento', mensaje: 'Está inactivo.' });
      else (code ? v : p).add(hit.id);
    }
    if (!v.size && !p.size && !errores.length) return fail(422, 'El archivo no tiene filas con datos.');
    const named = this.namedGuests({ segmentos: [], vines: [...v], participantes: [...p] }, user); return json({ vines: named.vines, participantes: named.participantes, errores });
  }
  private invited(by: Rec) { return { invitadoEn: this.db.now(), invitadoPor: by['nombre'] }; }
  /** El correo de la invitación tal como lo recibe la persona. Con `send` se vuelve a enviar. */
  private invitation(id: number, send: boolean, user: Rec) {
    const u = this.db.find('usuarios', id);
    if (!u) return fail(404, 'El registro no existe o fue retirado.');
    if (u['ultimoIngreso']) return fail(409, 'Ya ingresó al panel: no necesita otra invitación.');
    if (!u['estado']) return fail(409, 'El usuario está inactivo. Actívalo para invitarlo.');
    if (send) { Object.assign(u, this.invited(user)); this.db.save(); }
    const rol = String(this.db.find('roles', u['rolId'])?.['nombre'] ?? '');
    return json({
      para: u['correo'], asunto: `Te invitaron a ${this.program.nombre}`, enviadaEn: u['invitadoEn'], boton: 'Ingresar al panel', pie: 'Si no esperabas esta invitación, ignora este mensaje.',
      cuerpo: [`Hola, ${u['nombre']}:`, `${u['invitadoPor']} te invitó al panel de administración de ${this.program.nombre} con el rol ${rol}.`, `Escribe este correo en la pantalla de ingreso y te enviaremos un código de 6 dígitos. No necesitas contraseña.${this.program.acceso.microsoft ? ' También puedes entrar con tu cuenta de Microsoft.' : ''}`],
      aviso: 'En la demo no sale ningún correo. Esto es lo que recibiría la persona.',
    });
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
    if (now['situacion'] === 'finalizado' || now['situacion'] === 'en-curso') return fail(409, 'El evento ya empezó.');
    if (now['situacion'] === 'abierta' || now['situacion'] === 'programado') return fail(409, 'La inscripción sigue abierta. Se puede sortear cuando llegue la fecha del sorteo.');
    if (!now['vacantes']) return fail(409, 'El sorteo ya se realizó y no quedan lugares libres.');
    const pool = this.db.candidates(e); if (!pool.length) return fail(409, 'No hay personas inscritas para sortear.');
    const again = !!e['sorteadoEn']; const bag = [...pool];
    for (let i = bag.length - 1; i > 0; i--) { const j = randomInt(i + 1); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    const won = bag.slice(0, Number(now['vacantes'])); const ids = new Set(won.map(x => x.id));
    for (const x of again ? won : this.db.tables.inscripciones.filter(y => y['eventoId'] === id && y['situacion'] === 'en-sorteo')) x['situacion'] = ids.has(x.id) ? 'ganador' : 'no-seleccionado';
    if (!again) Object.assign(e, { sorteadoEn: this.db.now(), sorteadoPor: user['nombre'] });
    this.db.save();
    const names = new Map(this.rowsFor('inscripciones', user).map(x => [x.id, x['participante'] as string | null]));
    return json({ total: won.length, participaron: pool.length, ...(this.sees(user, 'inscripciones') ? { ganadores: won.map(x => ({ codigo: x['codigo'], participante: names.get(x.id) ?? null })) } : {}) });
  }
  private async images(def: ResourceDef, table: keyof Tables, form: FormData) {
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
    Object.assign(r, next); this.db.save();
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

  // ---- Carga masiva de imágenes ----
  /** El nombre dice el registro, por su ID o por su título, y cuál de sus imágenes es. Con dudas, sugiere. */
  private matchImages(module: string, def: ResourceDef, nombres: string[]): ImageMatch[] {
    const fields = formFields(def).filter(f => f.type === 'image'); const rows = new Map(this.db.rows(module).map(r => [r.id, r]));
    const sub = (r: Rec) => { const v = def.card.subtitle ? r[def.card.subtitle] : ''; return typeof v === 'string' && !/^\d{4}-/.test(v) ? v : ''; };
    const match = nameMatcher({ records: [...rows.values()].map(r => ({ id: r.id, titulo: this.nameOf(def, r), apoyo: sub(r) })), campo: fields[0].id, suffixes: def.images?.suffixes ?? {}, singular: def.singular });
    const to = (id: number, campo: string) => { const r = rows.get(id)!; const f = fields.find(x => x.id === campo)!; return { id, campo, registro: this.nameOf(def, r), reemplaza: !!r[campo] }; };
    return nombres.map(nombre => {
      const m = match(nombre); const base = { nombre, motivo: m.motivo, por: m.por, sugerencias: m.sugerencias.map(id => ({ ...to(id, m.campo), detalle: sub(rows.get(id)!) })) };
      return m.id === null ? { ...base, id: null, campo: null, registro: '', reemplaza: false } : { ...base, ...to(m.id, m.campo) };
    });
  }
  /** Lo que trae un comprimido. Solo se leen sus nombres: el servidor real abre y revisa cada imagen. */
  private async openArchive(form: FormData): Promise<Response | { nombre: string; bytes: number }[]> {
    const file = form.get('archivo'); const { comprimidoMaxMb, comprimidos } = this.program.archivos;
    if (!(file instanceof File)) return fail(400, 'Falta el archivo.');
    if (!comprimidos.some(x => file.name.toLowerCase().endsWith(x))) return fail(422, `Usa un archivo ${comprimidos.join(' o ')}.`);
    if (file.size > comprimidoMaxMb * 1024 * 1024) return fail(413, `El comprimido pesa más de ${comprimidoMaxMb} MB.`);
    const entries = listArchive(new Uint8Array(await file.arrayBuffer()));
    if (!entries) return fail(422, 'No pudimos abrir el comprimido. Vuelve a crearlo e inténtalo de nuevo.');
    const images = entries.filter(e => isImageName(e.nombre));
    return images.length ? images : fail(422, 'El comprimido no tiene imágenes JPG, PNG o WebP.');
  }
  private async uploadArchive(def: ResourceDef, table: keyof Tables, form: FormData) {
    const inside = await this.openArchive(form); if (inside instanceof Response) return inside;
    let list: ImageAssignment[]; try { list = JSON.parse(String(form.get('asignaciones'))); } catch { return fail(400, 'Faltan las asignaciones.'); }
    if (!Array.isArray(list)) return fail(400, 'Faltan las asignaciones.');
    const fields = new Set(formFields(def).filter(f => f.type === 'image').map(f => f.id)); const max = this.program.archivos.imagenMaxMb; const taken = new Set<string>();
    return json({ aviso: 'La demo no guarda las imágenes de un RAR: lo hará el servicio real. Las sueltas y las de un ZIP sí se guardan.', resultados: list.map(x => {
      const e = inside.find(y => y.nombre === x.nombre); const key = `${x.id}/${x.campo}`;
      const mensaje = !e ? 'No está en el comprimido.' : !this.db.find(table, x.id) ? `No existe el ID ${x.id}.` : !fields.has(x.campo) ? 'Ese registro no tiene esa imagen.' : e.bytes > max * 1024 * 1024 ? `Pesa más de ${max} MB.` : taken.has(key) ? 'Otra imagen va al mismo lugar.' : '';
      taken.add(key); return { nombre: x.nombre, ok: !mensaje, mensaje };
    }) });
  }

  // ---- Importaciones ----
  /** Un solo Excel crea y actualiza: sin ID, la fila es un registro nuevo; con ID, cambia solo las celdas llenas de ese registro. */
  private async importXlsx(module: string, def: ResourceDef, form: FormData, canEdit: boolean) {
    const file = form.get('excelfile'); const i = def.importer; const table = this.db.tableOf(module);
    if (!(file instanceof Blob) || !i || !table) return fail(400, 'Falta el archivo.');
    if (file.size > this.program.archivos.excelMaxMb * 1024 * 1024) return fail(413, `El archivo pesa más de ${this.program.archivos.excelMaxMb} MB.`);
    let matrix: string[][];
    try { matrix = readXlsx(await file.arrayBuffer())[0]?.rows ?? []; } catch { return fail(422, 'No pudimos leer el archivo. Sube un Excel (.xlsx) creado desde la plantilla.'); }
    // Lo obligatorio se exige aquí y no en el motor: solo aplica a las filas nuevas.
    const cols: ImportColumn[] = [idColumn(def), ...i.columns.map(c => ({ ...c, required: false }))];
    const res = processMatrix(cols, matrix, v => (v['id'] === undefined ? `n:${i.keyOf?.(v) ?? JSON.stringify(v)}` : `id:${v['id']}`), 5000);
    const title = (k?: string) => cols.find(c => c.key === k)?.title ?? '';
    if (res.fileError) return fail(422, bulkText(res.fileError, title(res.fileError.field)));
    const heads = new Set((matrix[0] ?? []).map(h => strip(h).replace(/\*/g, '').trim())); const missing = i.columns.filter(c => c.required && ![c.title, c.key, ...(c.aliases ?? [])].some(h => heads.has(strip(h)))).map(c => c.title);
    if (missing.length && (!res.rows.length || res.rows.some(r => r.values['id'] === undefined))) return fail(422, `Faltan columnas: ${missing.join(', ')}. Usa la plantilla y no cambies los encabezados.`);
    if (!res.rows.length) return fail(422, 'El archivo no tiene filas con datos.');
    const errores: ImportRowError[] = []; const cambios: ImportChange[] = []; const nuevos: Record<string, unknown>[] = []; const editados: { r: Rec; next: Record<string, unknown> }[] = []; let sinCambios = 0;
    const uniq = UNIQUE[module]; const used = new Set<string>(); const vins = new Set<string>();
    /** Un VIN es de un solo participante, también dentro del archivo. */
    const sameVin = (v: unknown) => { if (module !== 'participantes-carga' || !v) return false; const k = strip(v); if (vins.has(k)) return true; vins.add(k); return false; };
    for (const x of res.rows) {
      const bad = (columna: string, mensaje: string) => { errores.push({ fila: x.row, columna, mensaje }); };
      const { id, ...values } = x.values as Record<string, unknown>;
      const empty = id === undefined && (!x.error || x.error.code === 'duplicate') ? i.columns.find(c => c.required && values[c.key] === undefined) : undefined;
      if (empty) { bad(empty.title, 'Falta el dato.'); continue; }
      if (x.error) { bad(title(x.error.field) || 'Fila', bulkText(x.error, title(x.error.field))); continue; }
      const prev = id === undefined ? undefined : this.db.find(table, id);
      if (id !== undefined && !prev) { bad('ID', `No existe el ID ${id}. Déjalo vacío para crear un registro.`); continue; }
      if (prev && !canEdit) { bad('ID', 'Tu rol no permite actualizar registros.'); continue; }
      const repeated = (v: Record<string, unknown>) => { if (!uniq) return false; const k = strip(v[uniq]); if (used.has(k)) return true; used.add(k); return false; };
      if (!prev) {
        const p = this.rowProblem(module, def, table, i.columns, values); if (p) { bad(p.columna, p.mensaje); continue; }
        if (repeated(values)) { bad(title(uniq), 'Está repetido en el archivo.'); continue; }
        if (sameVin(values['vin'])) { bad('VIN', 'Está repetido en el archivo.'); continue; }
        nuevos.push(values); continue;
      }
      const u = this.updateOf(module, def, table, i.columns, prev, values);
      if ('columna' in u) { bad(u.columna, u.mensaje); continue; }
      if (!u.changed.length) { sinCambios++; continue; }
      if (uniq && u.changed.some(c => c.key === uniq) && repeated(u.merged)) { bad(title(uniq), 'Está repetido en el archivo.'); continue; }
      if (u.changed.some(c => c.key === 'vin') && sameVin(u.merged['vin'])) { bad('VIN', 'Está repetido en el archivo.'); continue; }
      editados.push({ r: prev, next: u.next });
      const registro = String(prev[def.card.title === 'id' ? 'nombres' : def.card.title] ?? prev['codigo'] ?? prev.id);
      for (const c of u.changed) cambios.push({ fila: x.row, id: prev.id, registro, dato: c.title.replace(/^ID (.)/, (_, l: string) => l.toUpperCase()), antes: this.importText(c, u.current[c.key]), ahora: this.importText(c, u.merged[c.key]) });
    }
    const review = form.get('validar') === '1';
    if (!review) {
      let next = this.db.nextId(table);
      for (const x of editados) Object.assign(x.r, x.next);
      // Los cupones que entran juntos forman un lote: así se pueden anular juntos.
      let lote = {}; if (nuevos.length && (table === 'precarga' || table === 'reutilizables')) { const file = form.get('excelfile'); lote = { loteId: this.db.nextId('lotes') }; this.db.tables.lotes.push({ id: this.db.nextId('lotes'), tabla: table, archivo: (file instanceof File ? file.name : 'cupones.xlsx').slice(-80), fecha: this.db.now() }); }
      for (const v of nuevos) this.db.tables[table].push({ id: next++, ...this.fromImport(module, v), ...lote } as Rec);
      this.db.save();
    }
    this.lastErrors.set(module, errores);
    return json({ total: res.rows.length, correctos: nuevos.length + editados.length, creados: nuevos.length, actualizados: editados.length, sinCambios, conError: errores.length, errores: errores.slice(0, 200), cambios: cambios.slice(0, 200), guardado: !review });
  }
  /** Los registros actuales en el formato de importar. Los nombres y lo que falta van al final, solo para leer. */
  private currentXlsx(module: string, def: ResourceDef, rows: Rec[]) {
    const i = def.importer; const table = this.db.tableOf(module); if (!i || !table) return fail(404, 'La dirección no existe.');
    const ids = new Set(rows.map(r => r.id)); const shown = new Map(rows.map(r => [r.id, r]));
    const list = module === 'precarga' ? this.db.tables.precarga.filter(c => ids.has(Number(c['beneficioId'])) && c['situacion'] === 'disponible') : rows.flatMap(r => this.db.find(table, r.id) ?? []).filter(r => !r['anulado']);
    const names = i.columns.filter(c => c.lookup); const pending = !!def.complete;
    return this.xlsx([
      ['ID', ...i.columns.map(c => c.title + (c.required ? ' *' : '')), ...names.map(c => `${c.title.replace(/^ID (.)/, (_, l: string) => l.toUpperCase())} (solo lectura)`), ...(pending ? ['Datos por completar (solo lectura)'] : [])],
      ...list.map(r => { const v = this.toImport(module, r); return [r.id, ...i.columns.map(c => (c.list ? (v[c.key] as number[] | undefined ?? []).join('; ') : (v[c.key] as string | number | undefined) ?? '')), ...names.map(c => this.importText(c, v[c.key])), ...(pending ? [(shown.get(r.id)?.['faltantes'] as string[] | undefined ?? []).join(', ')] : [])]; }),
    ]);
  }
  /** Un dato del Excel como se lee: los IDs, por su nombre. */
  private importText(c: ImportColumn, v: unknown): string {
    if (v === undefined || v === null || (Array.isArray(v) && !v.length)) return '';
    if (!c.lookup) return String(v);
    const all = this.db.lookup(c.lookup) ?? []; return [v].flat().map(x => all.find(o => o.value === x)?.label ?? String(x)).join(', ');
  }
  /** Qué cambia en un registro, con las mismas reglas que al editarlo en su formulario. */
  private updateOf(module: string, def: ResourceDef, table: keyof Tables, cols: readonly ImportColumn[], prev: Rec, v: Record<string, unknown>): { columna: string; mensaje: string } | { changed: ImportColumn[]; next: Record<string, unknown>; current: Record<string, unknown>; merged: Record<string, unknown> } {
    const current = this.toImport(module, prev);
    const cell = this.cellProblem(cols, v, current); if (cell) return cell;
    const merged = { ...current, ...v }; const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    const base = this.fromImport(module, current); const full = this.fromImport(module, merged);
    // Una celda cuenta como cambio si sin ella el registro quedaría distinto: «987 654 321» y «+51987654321» son el mismo teléfono.
    const changed = cols.filter(c => c.key in v && !same(full, this.fromImport(module, { ...merged, [c.key]: current[c.key] })));
    const at = (key: string, mensaje: string) => ({ columna: cols.find(c => c.key === key)?.title ?? 'Fila', mensaje });
    if (table === 'beneficios' && v['lineaDepartamentoIds'] && prev['dondeSeUsa'] === 'locales' && merged['dondeSeUsa'] === 'locales') return at('lineaDepartamentoIds', NOT_ONLINE);
    if (!changed.length) return { changed, next: {}, current, merged };
    if (table === 'precarga' && prev['situacion'] !== 'disponible') return at('id', prev['situacion'] === 'anulado' ? 'El cupón está anulado: ya no se puede cambiar.' : 'El cupón ya se canjeó: no se puede cambiar.');
    if (table === 'reutilizables' && prev['anulado']) return at('id', 'El cupón está anulado: ya no se puede cambiar.');
    const fixed = changed.find(c => c.fixed); if (fixed) return at(fixed.key, 'Este dato no se puede cambiar en un registro que ya existe.');
    const next = Object.fromEntries(Object.entries(full).filter(([k, x]) => !same(x, base[k]))); delete next['usuario'];
    // El canje sigue a dónde se usa: en línea es una compra en la web y en un local no puede serlo.
    if (table === 'beneficios' && 'dondeSeUsa' in next) { const web = prev['tipoCanje'] === 'web'; delete next['tipoCanje']; if (prev['canjeable'] && next['dondeSeUsa'] !== 'ambos' && web !== (next['dondeSeUsa'] === 'linea')) next['tipoCanje'] = web ? 'codigo' : 'web'; }
    // Los locales elegidos son de la marca anterior.
    if (table === 'beneficios' && 'marcaId' in next) next['localIds'] = [];
    const p = this.mergedProblem(module, table, cols, merged, prev, changed); if (p) return p;
    const after = { ...prev, ...next };
    if (table === 'reutilizables' && Number(after['limite']) < Number(prev['usos'])) return at('limite', `Ya se usó ${prev['usos']} veces: no puede ser menor.`);
    const column = (k: string) => ({ fechaHora: 'fecha', fechaFin: 'horaFin', ubigeo: 'distritoId' })[k] ?? k;
    if (table === 'eventos') { const lock = Object.entries(this.eventLocks(prev, after))[0]; if (lock) return at(column(lock[0]), lock[1]); }
    // Lo que ya estaba mal o incompleto no impide corregir otro dato.
    const before = bodyProblems(def, prev, this.db.now(), prev); const wrong = Object.entries(bodyProblems(def, after, this.db.now(), prev)).find(([k, m]) => before[k] !== m);
    return wrong ? at(column(wrong[0]), wrong[1]) : { changed, next, current, merged };
  }
  /** Cada celda por separado. Convierte en `v` los decimales y las listas. */
  private cellProblem(cols: readonly ImportColumn[], v: Record<string, unknown>, current: Record<string, unknown> = {}): { columna: string; mensaje: string } | null {
    for (const c of cols) {
      const x = v[c.key]; if (x === undefined) continue;
      if (c.decimal) {
        const n = Number(String(x).replace(',', '.'));
        if (!Number.isFinite(n)) return { columna: c.title, mensaje: 'Debe ser un número.' };
        if ((c.min !== undefined && n < c.min) || (c.max !== undefined && n > c.max)) return { columna: c.title, mensaje: `Debe estar entre ${c.min} y ${c.max}.` };
        v[c.key] = n;
      }
      if (c.list) {
        const ids = String(x).split(/[\s,;]+/).filter(Boolean);
        if (!ids.length || ids.some(n => !/^\d+$/.test(n))) return { columna: c.title, mensaje: 'Escribe los IDs separados por punto y coma, ej. 1; 2.' };
        v[c.key] = [...new Set(ids.map(Number))];
      }
      if (c.future && String(x) < this.db.today && x !== current[c.key]) return { columna: c.title, mensaje: PAST_DATE };
      const known = c.lookup && new Set(this.db.lookup(c.lookup)?.map(o => o.value)); const lost = known && [v[c.key]].flat().find(n => !known.has(n as number));
      if (lost !== undefined && lost !== false) return { columna: c.title, mensaje: `No existe el ID ${lost}.` };
    }
    return null;
  }
  /** Lo que depende de varias celdas o de otros registros. Al actualizar, `self` es el registro y `changed` lo que cambia. */
  private mergedProblem(module: string, table: keyof Tables, cols: readonly ImportColumn[], v: Record<string, unknown>, self?: Rec, changed?: readonly ImportColumn[]): { columna: string; mensaje: string } | null {
    const touches = (...keys: string[]) => !changed || changed.some(c => keys.includes(c.key));
    const u = UNIQUE[module];
    if (u && touches(u) && this.db.tables[table].some(r => r !== self && strip(r[u]) === strip(v[u]))) return { columna: cols.find(c => c.key === u)?.title ?? '', mensaje: 'Ya está registrado.' };
    if (module === 'participantes-carga' && v['vin'] && touches('vin')) {
      const x = this.db.tables.vin.find(y => strip(y['vin']) === strip(v['vin']));
      const mensaje = !x ? 'No existe en el módulo VIN. Regístralo primero.' : !x['estado'] ? 'Está inactivo.' : this.db.tables.participantes.some(p => p !== self && p['vin'] === x['vin']) ? 'Ya es de otro participante.' : '';
      if (mensaje) return { columna: 'VIN', mensaje };
    }
    if (module === 'usos') { const x = this.db.useProblem(String(v['codigo']), String(v['fechaUso'])); if (x) return { columna: cols.find(c => c.key === x.key)?.title ?? '', mensaje: x.mensaje }; }
    if (module === 'beneficios' && !self && v['vigenciaUnidad'] !== undefined && v['vigenciaCupon'] === undefined) return { columna: cols.find(c => c.key === 'vigenciaCupon')?.title ?? '', mensaje: 'Escribe cuántas horas o días.' };
    if (module === 'locales' && touches('nombre', 'marcaId') && this.sameStore(v, self)) return { columna: cols.find(c => c.key === 'nombre')?.title ?? '', mensaje: SAME_STORE };
    if (v['latitud'] !== undefined && v['longitud'] !== undefined && touches('distritoId', 'latitud', 'longitud')) {
      const other = this.db.pinElsewhere(String(v['distritoId']).padStart(6, '0'), { lat: Number(v['latitud']), lng: Number(v['longitud']) });
      if (other) return { columna: cols.find(c => c.key === 'distritoId')?.title ?? '', mensaje: `Las coordenadas están en ${other}, no en ese distrito.` };
    }
    if (module === 'beneficios' && touches('marcaId', 'dondeSeUsa') && v['dondeSeUsa'] !== 'linea' && !this.db.hasStore({ marcaId: v['marcaId'], dondeSeUsa: 'locales' })) return { columna: 'Dónde se usa', mensaje: NO_STORE };
    if (module === 'beneficios' && touches('dondeSeUsa', 'lineaDepartamentoIds') && v['lineaDepartamentoIds'] && (v['dondeSeUsa'] ?? 'locales') === 'locales' && (!self || changed?.some(c => c.key === 'lineaDepartamentoIds'))) return { columna: 'ID departamentos en línea', mensaje: NOT_ONLINE };
    if (module === 'eventos' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v['hora']))) return { columna: 'Hora', mensaje: 'Usa hh:mm en 24 horas, ej. 19:30.' };
    if (module === 'eventos' && v['horaFin'] !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v['horaFin']))) return { columna: 'Hora de fin', mensaje: 'Usa hh:mm en 24 horas, ej. 22:30.' };
    if (module === 'eventos' && v['fechaFin'] !== undefined && v['horaFin'] === undefined) return { columna: 'Hora de fin', mensaje: 'Escribe a qué hora termina ese día.' };
    if (module === 'eventos' && (v['latitud'] === undefined) !== (v['longitud'] === undefined)) return { columna: v['latitud'] === undefined ? 'Latitud' : 'Longitud', mensaje: 'Escribe la latitud y la longitud, o ninguna.' };
    return null;
  }
  private rowProblem(module: string, def: ResourceDef, table: keyof Tables, cols: readonly ImportColumn[], v: Record<string, unknown>): { columna: string; mensaje: string } | null {
    const problem = this.cellProblem(cols, v) ?? this.mergedProblem(module, table, cols, v); if (problem) return problem;
    // Las mismas reglas del formulario para los datos que ambos comparten.
    const mapped = this.fromImport(module, v); const shared = new Set(cols.filter(c => !c.later || v[c.key] !== undefined).map(c => c.key));
    const p = Object.entries(bodyProblems(def, mapped, this.db.now())).map(([k, m]) => [k === 'fechaHora' ? 'fecha' : k === 'fechaFin' ? 'horaFin' : k, m] as const).find(([k]) => shared.has(k));
    return p ? { columna: cols.find(c => c.key === p[0])?.title ?? p[0], mensaje: p[1] } : null;
  }
  /** Dos locales pueden llamarse igual solo si son de marcas distintas. */
  private sameStore(v: Record<string, unknown>, self?: Rec) { return this.db.tables.locales.some(x => x !== self && x['marcaId'] === v['marcaId'] && strip(x['nombre']) === strip(v['nombre'])); }
  /** Un registro como lo escribe el Excel: lo inverso de `fromImport`. Lo que no tiene dato no va. */
  private toImport(module: string, r: Rec): Record<string, unknown> {
    const point = r['ubicacion'] as { lat: number; lng: number } | null | undefined; const place = { distritoId: r['ubigeo'] ? Number(r['ubigeo']) : undefined, latitud: point?.lat, longitud: point?.lng };
    const own = module === 'locales' ? place
      : module === 'eventos' ? { ...place, fecha: String(r['fechaHora']).slice(0, 10), hora: String(r['fechaHora']).slice(11, 16), horaFin: r['fechaFin'] ? String(r['fechaFin']).slice(11, 16) : undefined, fechaFin: r['fechaFin'] && String(r['fechaFin']).slice(0, 10) !== String(r['fechaHora']).slice(0, 10) ? String(r['fechaFin']).slice(0, 10) : undefined, fechaSorteo: r['fechaSorteo'] ? String(r['fechaSorteo']).slice(0, 10) : undefined }
      : module === 'beneficios' ? { especial: r['especial'] ? 'si' : 'no', indicaciones: toSteps(r['indicaciones']).join('\n'), stock: r['ilimitado'] ? undefined : r['stock'] } : {};
    const keys = this.defs.get(module)!.importer!.columns.map(c => c.key);
    return Object.fromEntries(keys.map(k => [k, k in own ? (own as Record<string, unknown>)[k] : r[k]]).filter(([, x]) => x !== null && x !== undefined && x !== '' && !(Array.isArray(x) && !x.length)));
  }
  private fromImport(module: string, v: Record<string, unknown>): Record<string, unknown> {
    switch (module) {
      case 'categorias': return { nombre: v['nombre'], orden: v['orden'], catalogoIds: v['catalogoIds'], imagen: null, estado: true };
      case 'marcas': return { web: null, orden: null, ...v, imagen: null, estado: true };
      case 'locales': {
        const { latitud, longitud, distritoId, telefono, ...rest } = v; const phone = telefono ? parsePhone(telefono, this.program.region.pais) : null;
        return { correo: null, horario: null, ...rest, telefono: phone ? phoneText(phone) : telefono ?? null, ubigeo: String(distritoId).padStart(6, '0'), ubicacion: { lat: latitud, lng: longitud }, estado: true };
      }
      case 'vin': return { ...v, vin: String(v['vin']).toUpperCase(), estado: true };
      case 'eventos': {
        const only = (m: string, x: unknown) => (v['modalidad'] === m ? x ?? null : null);
        return {
          titulo: v['titulo'], descripcion: v['descripcion'], fechaHora: `${v['fecha']}T${v['hora']}`, fechaFin: v['horaFin'] ? `${v['fechaFin'] ?? v['fecha']}T${v['horaFin']}` : null, fechaPublicacion: v['fechaPublicacion'] ?? null, fechaHistorial: v['fechaHistorial'] ?? null, lugar: v['lugar'], direccion: v['direccion'] ?? null, comoLlegar: null, ubicacion: v['latitud'] === undefined ? null : { lat: v['latitud'], lng: v['longitud'] }, ubigeo: String(v['distritoId']).padStart(6, '0'), publico: 'masivo', invitados: null, modalidad: v['modalidad'],
          fechaSorteo: only('sorteo', v['fechaSorteo'] && `${v['fechaSorteo']}T23:59`), ganadores: only('sorteo', v['ganadores']), aforo: only('directo', v['aforo']), maxAcompanantes: v['maxAcompanantes'] ?? 0, formatoEntrada: 'qr',
          terminos: null, sorteadoEn: null, sorteadoPor: null, imagen: null, estado: true,
        };
      }
      case 'reutilizables': return { ...v, usos: 0 };
      case 'precarga': return { ...v, situacion: 'disponible' };
      case 'usos': return { ...v, codigo: this.db.couponCode(String(v['codigo'])) };
      case 'participantes-carga': { const own = v['vin'] ? this.db.tables.vin.find(x => strip(x['vin']) === strip(v['vin'])) : undefined; return { movil: null, ...v, ...(own ? { catalogoId: own['catalogoId'] } : {}), vin: v['vin'] ? String(v['vin']).toUpperCase() : null, usuario: String(v['email']).split('@')[0], aceptaTyc: false, aceptaDatos: false, fechaRegistro: this.db.today, estado: true }; }
      // Queda activo desde la importación. Lo que falta va vacío, no con un texto de relleno que vería el participante.
      case 'beneficios': return {
        subtitulo: null, valorBeneficio: null, condiciones: null, ...v, finCampania: v['finCampania'] ?? null, sinFin: !v['finCampania'], dondeSeUsa: v['dondeSeUsa'] ?? 'locales', ...onlineReach(v), indicaciones: toSteps(v['indicaciones']), fotos: [], localIds: [], especial: v['especial'] === 'si', precioRegular: v['precioRegular'] ?? null, precioDescuento: v['tipoBeneficio'] === 'regalo' ? null : v['precioDescuento'] ?? null, etiquetaTexto: v['etiquetaTexto'] ?? null, ilimitado: v['stock'] === undefined, stock: v['stock'] ?? null, tope: null, subvencionado: false, canjeable: true, tipoCanje: v['dondeSeUsa'] === 'linea' ? 'web' : 'codigo', frecuencia: 'unica', frecuenciaValor: null,
        vigenciaCupon: v['vigenciaCupon'] ?? this.couponDefaults().cuponVigencia, vigenciaUnidad: v['vigenciaCupon'] === undefined ? this.couponDefaults().cuponVigenciaUnidad : v['vigenciaUnidad'] ?? 'horas', validador: v['validador'] ?? 'marca', precargado: false, reutilizable: false, imagen: null, imagenDetalle: null, estado: true,
      };
      default: return v;
    }
  }
}

/** Hasta dónde llega en línea lo que se importó: sin departamentos, a todo el país. */
function onlineReach(v: Record<string, unknown>) {
  if (v['dondeSeUsa'] !== 'linea' && v['dondeSeUsa'] !== 'ambos') return { lineaAlcance: null, lineaDepartamentoIds: null };
  const ids = v['lineaDepartamentoIds'] as number[] | undefined; return { lineaAlcance: ids?.length ? 'departamentos' : 'pais', lineaDepartamentoIds: ids?.length ? ids : null };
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
