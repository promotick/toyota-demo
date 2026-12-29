import { addDays, addMonths, todayIso } from '@zonacards/ui/core';
import ubigeo from '@zonacards/tokens/assets/geo/ubigeo-pe.json';
import { moduleById } from '../core/access/modules';
import type { Cut, Interest, MonthlyReport } from '../features/reportes/reporte-mensual.model';
import { offerLabel, priceOff, savings, suggestedPrice } from '../features/beneficios/oferta';
import { BENEFICIOS, TIPOS_BENEFICIO, TIPOS_CANJE, VALIDADORES } from '../features/beneficios/beneficios.def';
import { matchPin } from '../shared/resource/district-match';
import { ActivitySummary } from '../shared/resource/resource.model';
import { missingFields } from '../shared/resource/resource.util';
import { Events, LOCALIZACIONES, Rec, Redemption, Tables, Visit, seedEvents, seedTables, SeedBrand } from './seed';

const strip = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const KEY = 'demo-db-v38';
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];
/** Distritos del Perú con su provincia y su departamento, por código INEI. */
const DISTRITOS = (() => {
  const by = (l: { codigo: string; nombre: string }[]) => new Map(l.map(x => [x.codigo, x.nombre])); const dep = by(ubigeo.departamentos); const prov = by(ubigeo.provincias);
  return new Map(ubigeo.distritos.map(d => { const departamento = dep.get(d.codigo.slice(0, 2))!; const provincia = prov.get(d.codigo.slice(0, 4))!; return [d.codigo, { departamento, provincia, distrito: d.nombre, zona: [...new Set([d.nombre, provincia, departamento])].join(', ') }]; }));
})();
const year = (d?: string) => (d ? Number(d.slice(0, 4)) : null);
const month = (d?: string) => (d ? MONTHS[Number(d.slice(5, 7)) - 1] : null);

const soles = (n: unknown) => `S/ ${Number(n).toFixed(2)}`;

/** Base en memoria. Los cambios duran lo que la pestaña (sessionStorage); las visitas y canjes se regeneran con la semilla. */
export interface GuestIds { segmentos: number[]; vines: number[]; participantes: number[] }
export class DemoDb {
  readonly today: string;
  tables: Tables;
  readonly events: Events;
  /** Con los campos que el programa usa: uno oculto no cuenta como faltante. */
  benefitDef = BENEFICIOS;
  constructor(private readonly zone: string, private readonly storage: Storage | null, brand?: SeedBrand) {
    this.today = todayIso(zone);
    const saved = this.load();
    const seed = seedTables(this.today, brand);
    this.events = seedEvents(seed, this.today, this.now().slice(11, 16));
    this.tables = saved ?? seed;
  }
  private load(): Tables | null {
    try { const v = JSON.parse(this.storage?.getItem(KEY) ?? 'null') as { today: string; tables: Tables } | null; return v?.today === this.today ? v.tables : null; } catch { return null; }
  }
  /** El segmento lo define el VIN: su participante siempre lleva el mismo. */
  private followVin() { const by = new Map(this.tables.vin.map(x => [x['vin'], x['catalogoId']])); for (const p of this.tables.participantes) if (p['vin'] && by.has(p['vin'])) p['catalogoId'] = by.get(p['vin']); }
  save() { this.followVin(); try { this.storage?.setItem(KEY, JSON.stringify({ today: this.today, tables: this.tables })); } catch { /* sin espacio: los cambios duran hasta recargar */ } }

  /** Fecha y hora en la zona del programa, sin importar la del equipo. */
  now() { return `${this.today}T${new Intl.DateTimeFormat('en-GB', { timeZone: this.zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())}`; }
  /** Visitas y canjes de un beneficio (sin decir de quién) o de un participante. */
  activity(tabla: 'beneficios' | 'participantes', id: number): ActivitySummary {
    const mine = (v: Visit) => (tabla === 'beneficios' ? v.b : v.p) === id;
    const from = tabla === 'beneficios' ? this.real : this.events; const v = from.visitas.filter(mine); const c = from.canjes.filter(mine);
    const item = (tipo: 'visita' | 'canje', x: Visit, own: string) => ({ tipo, fecha: `${x.fecha}T${x.hora}`, detalle: tabla === 'beneficios' ? own : String(this.find('beneficios', x.b)?.['titulo'] ?? '') });
    return {
      desde: this.events.visitas[0]?.fecha ?? this.today, visitas: v.length, canjes: c.length,
      recientes: [...c.map(x => item('canje', x, x.cupon)), ...v.map(x => item('visita', x, x.dispositivo))].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 10),
    };
  }

  /** Correos del equipo que prueba la plataforma: no se cuentan en el Dashboard ni en los reportes. */
  private isTest(email: unknown) { const at = String(email ?? '').toLowerCase().split('@')[1]; return !!at && String(this.tables.programa[0]['dominiosPrueba'] ?? '').toLowerCase().split(',').some(x => x.trim() === at); }
  /** Todo lo que se cuenta: sin cuentas de prueba. */
  private get real() {
    const participantes = this.tables.participantes.filter(p => !this.isTest(p['email'])); const ids = new Set(participantes.map(p => p.id)); const mine = (v: Visit) => ids.has(v.p);
    return { participantes, registros: this.tables.registros.filter(x => !this.isTest(x['email'])), visitas: this.events.visitas.filter(mine), canjes: this.events.canjes.filter(mine) };
  }
  find(t: keyof Tables, id: unknown) { return this.tables[t].find(x => x.id === Number(id)); }
  district(code: unknown) { return DISTRITOS.get(String(code)); }
  /** El distrito donde cae el pin, si claramente no es el elegido. */
  pinElsewhere(code: unknown, pin: unknown) { const p = pin as { lat: number; lng: number } | null | undefined; if (!p) return null; const m = matchPin(p, String(code), ubigeo.distritos); return m.fit === 'away' && m.nearest ? DISTRITOS.get(m.nearest.codigo)!.zona : null; }
  private name(t: keyof Tables, id: unknown, k = 'nombre') { return (this.find(t, id)?.[k] as string | undefined) ?? null; }
  nextId(t: keyof Tables) { return Math.max(0, ...this.tables[t].map(x => x.id)) + 1; }

  lookup(name: string): { value: number; label: string; padre?: number; web?: string | null; grupo?: string; direccion?: string; inactivo?: boolean }[] | null {
    const list = (rows: readonly Rec[], k = 'nombre') => rows.map(x => ({ value: x.id, label: String(x[k]) }));
    if (name === 'lotes-reutilizables' || name === 'lotes-un-solo-uso') { const tabla = name === 'lotes-reutilizables' ? 'reutilizables' : 'precarga'; return this.tables.lotes.filter(l => l['tabla'] === tabla).reverse().map(l => ({ value: l.id, label: this.loteName(l.id)! })); }
    if (name === 'localizaciones') return LOCALIZACIONES.map(l => ({ value: l.id, label: l.nombre }));
    if (name === 'beneficios') return this.tables.beneficios.map(b => ({ value: b.id, label: `${b['titulo']} (${this.name('marcas', b['marcaId'])})` }));
    if (name === 'eventos') return list([...this.tables.eventos].sort((a, b) => String(b['fechaHora']).localeCompare(String(a['fechaHora']))), 'titulo');
    if (name === 'locales') return this.tables.locales.map(l => ({ value: l.id, label: `${l['nombre']} (${this.name('marcas', l['marcaId'])})`, padre: Number(l['marcaId']), grupo: DISTRITOS.get(String(l['ubigeo']))?.departamento, direccion: String(l['direccion']), inactivo: !l['estado'] }));
    if (name === 'distritos') return [...DISTRITOS].map(([codigo, d]) => ({ value: Number(codigo), label: d.zona }));
    if (name === 'marcas') return this.tables.marcas.map(m => ({ value: m.id, label: String(m['nombre']), web: (m['web'] as string | null) ?? null }));
    if (name === 'catalogos' || name === 'categorias' || name === 'roles') return list(this.tables[name]);
    return null;
  }

  /** «cupones-verano.xlsx · 12/11/2026 10:20»: la hora distingue dos cargas del mismo archivo. */
  private loteName(id: unknown) { const l = this.tables.lotes.find(x => x.id === id); if (!l) return null; const [d, h] = String(l['fecha']).split('T'); return `${l['archivo']} · ${d.split('-').reverse().join('/')} ${h.slice(0, 5)}`; }
  /** Tabla que guarda un módulo, si es editable. */
  tableOf(module: string): keyof Tables | null { return module in this.tables ? (module as keyof Tables) : module === 'participantes-carga' ? 'participantes' : module === 'cupones-unicos' ? 'precarga' : null; }

  /** Filas de un módulo con los nombres de sus relaciones ya resueltos. */
  rows(module: string): Rec[] {
    const rows = this.joined(module); return ['beneficios', 'categorias', 'banners', 'banners-bloque', 'eventos'].includes(module) ? rows.map(r => ({ ...r, conImagen: !!r['imagen'] })) : rows;
  }
  private joined(module: string): Rec[] {
    this.usesBy = undefined;
    const t = this.tables; const count = (k: string, id: number) => t.beneficios.filter(b => b[k] === id).length;
    switch (module) {
      case 'catalogos': return t.catalogos.map(c => ({ ...c, beneficios: count('catalogoId', c.id) }));
      case 'categorias': return t.categorias.map(c => ({ ...c, catalogos: (c['catalogoIds'] as number[]).map(i => this.name('catalogos', i)), beneficios: count('categoriaId', c.id) }));
      case 'marcas': return t.marcas.map(m => ({ m, places: this.brandPlaces(m) })).map(({ m, places }) => ({
        ...m, departamentoIds: places, apareceEn: this.placeNames(places), conLogo: !!m['imagen'], categoria: this.name('categorias', m['categoriaId']), departamentos: [...new Set(t.locales.filter(l => l['marcaId'] === m.id && l['estado']).map(l => DISTRITOS.get(String(l['ubigeo']))?.departamento))].filter(Boolean).sort(), beneficios: count('marcaId', m.id), locales: t.locales.filter(l => l['marcaId'] === m.id).length,
      }));
      case 'locales': return t.locales.map(l => this.store(l));
      case 'programa': return t.programa.map(p => ({ ...p, cuponVigenciaTexto: this.span(p['cuponVigencia'], p['cuponVigenciaUnidad']) }));
      case 'banners': case 'banners-bloque': return t[module].map(x => ({ ...x, catalogo: this.name('catalogos', x['catalogoId']) }));
      case 'vin': { const owner = new Map(t.participantes.map(p => [p['vin'], p])); return t.vin.map(x => { const p = owner.get(x['vin']); return { ...x, catalogo: this.name('catalogos', x['catalogoId']), asignacion: p ? 'asignado' : 'disponible', participante: p ? this.fullName(p) : null, participanteId: p?.id ?? null }; }); }
      case 'invitados': return this.invitations();
      case 'eventos': return t.eventos.map(e => this.event(e));
      case 'inscripciones': case 'reporte-eventos': return t.inscripciones.map(x => this.registration(x));
      case 'reporte-por-evento': return t.eventos.map(e => this.eventSummary(e));
      case 'preguntas': return t.preguntas;
      case 'beneficios': { const used = this.recentlyRedeemed(); return t.beneficios.map(b => ({ ...this.benefit(b), campania: this.campaign(b), situacion: this.benefitStatus(b, used) })); }
      case 'reutilizables': return t.reutilizables.map(c => ({ ...c, lote: this.loteName(c['loteId']), disponibilidad: this.couponStatus(c), beneficio: this.name('beneficios', c['beneficioId'], 'titulo'), imagen: this.find('beneficios', Number(c['beneficioId']))?.['imagen'] ?? null }));
      case 'precarga': return this.reserves();
      case 'usos': { const by = new Map(this.events.canjes.map(c => [c.cupon, c])); return t.usos.flatMap(u => { const c = by.get(String(u['codigo'])); if (!c) return []; const x = this.promo(c.b); const w = this.who(c); return [{ ...u, beneficioId: c.b, beneficio: x.promocion, imagen: x.imagen, marcaId: x.marcaId, marca: x.marca, participanteId: w.participanteId, participante: w.participante, documento: w.documento, fechaCanje: `${c.fecha}T${c.hora}` }]; }); }
      case 'cupones-unicos': {
        const used = new Map(this.events.canjes.map(c => [c.cupon, c]));
        return t.precarga.map(c => { const x = c['situacion'] === 'canjeado' ? used.get(String(c['codigo'])) : undefined; const p = x && this.find('participantes', x.p); return { ...c, lote: this.loteName(c['loteId']), beneficio: this.name('beneficios', c['beneficioId'], 'titulo'), imagen: this.find('beneficios', Number(c['beneficioId']))?.['imagen'] ?? null, participanteId: p?.id ?? null, participante: p ? this.fullName(p) : null, documento: p?.['nroDocumento'] ?? null, fechaCanje: x ? `${x.fecha}T${x.hora}` : null, ...(x ? this.usage(x) : { uso: null, fechaUso: null }) }; });
      }
      case 'participantes': case 'reporte-participantes': return this.participants();
      case 'usuarios': return t.usuarios.map(u => ({ id: u.id, nombre: u['nombre'], correo: u['correo'], rolId: u['rolId'], rol: this.name('roles', u['rolId']), estado: u['estado'], ultimoIngreso: u['ultimoIngreso'], invitacion: u['ultimoIngreso'] ? 'aceptada' : 'pendiente' }));
      case 'roles': return t.roles.map(r => ({ ...r, usuarios: t.usuarios.filter(u => u['rolId'] === r.id).length, modulos: Object.keys(r['permisos'] as object).length }));
      case 'menus': return t.menus.map(m => { const p = moduleById(String(m['modulo'])).dentroDe; return { ...m, dentroDe: p ? t.menus.find(x => x['modulo'] === p)?.['nombre'] : null }; });
      case 'reporte-canjes': return this.events.canjes.map((c, i) => this.redemption(c, i));
      case 'reporte-reutilizables': return this.events.generados.map((g, i) => ({ id: i + 1, ...this.who(g), ...this.promo(g.b), cuponId: g.cuponId, codigo: g.codigo, fecha: g.fecha, hora: g.hora }));
      case 'reporte-comunicar': return this.toContact();
      case 'reporte-visitados': return this.visited();
      case 'reporte-visitas': return this.accesses();
      case 'reporte-intentos': {
        const byUser = new Map(t.participantes.map(p => [p['usuario'], p]));
        return this.events.intentos.map(x => { const p = byUser.get(x['usuario']); return { ...x, participanteId: p?.id ?? null, participante: p ? `${p['nombres']} ${p['apellidoPaterno']}` : null, documento: p?.['nroDocumento'] ?? null, prueba: this.isTest(p?.['email'] ?? x['usuario']) }; });
      }
      default: return [];
    }
  }
  /** Locales a los que aplica un beneficio: los elegidos o, sin elegir, todos los de la marca. */
  private scope(r: Rec) { const ids = (r['localIds'] as number[] | null) ?? []; return r['dondeSeUsa'] === 'linea' ? [] : this.tables.locales.filter(l => l['marcaId'] === r['marcaId'] && (!ids.length || ids.includes(l.id))); }
  private scopeText(r: Rec) { return (r['localIds'] as number[] | null)?.length ? this.scope(r).map(l => String(l['nombre'])) : ['Todos los locales']; }
  /** Departamentos donde aparece un beneficio: los de sus locales activos y aquellos a los que llega en línea. */
  private places(b: Rec): number[] {
    const online = b['dondeSeUsa'] === 'locales' ? [] : b['lineaAlcance'] === 'departamentos' ? (b['lineaDepartamentoIds'] as number[] | null) ?? [] : LOCALIZACIONES.map(l => l.id);
    return this.sorted([...this.placesOf(this.scope(b)), ...online]);
  }
  /** Una marca aparece donde tiene locales activos o donde se usa alguno de sus beneficios activos y en campaña. */
  private brandPlaces(m: Rec): number[] {
    const live = this.tables.beneficios.filter(b => b['marcaId'] === m.id && b['estado'] && ['vigente', 'por-vencer'].includes(this.campaign(b)));
    return this.sorted([...this.placesOf(this.tables.locales.filter(l => l['marcaId'] === m.id)), ...live.flatMap(b => this.places(b))]);
  }
  private placesOf(locales: readonly Rec[]) { return locales.filter(l => l['estado']).map(l => Number(String(l['ubigeo']).slice(0, 2))); }
  private sorted(ids: readonly number[]) { return [...new Set(ids)].sort((a, b) => a - b); }
  private placeNames(ids: readonly number[]) { return ids.length === LOCALIZACIONES.length ? ['Todo el país'] : ids.map(i => LOCALIZACIONES[i - 1].nombre); }
  /** ¿Le queda algún local activo donde usarlo? */
  hasStore(b: Record<string, unknown>) { return this.scope(b as Rec).some(l => l['estado']); }
  /** Entradas que ya tienen dueño: la de cada persona y las de sus acompañantes. */
  taken(eventoId: number) { return this.tables.inscripciones.filter(x => x['eventoId'] === eventoId && (x['situacion'] === 'confirmada' || x['situacion'] === 'ganador')).reduce((a, x) => a + 1 + Number(x['acompanantes']), 0); }
  /** Quienes entran al sorteo o, si ya se hizo, a los reemplazos. Las cuentas inactivas y las de prueba no participan. */
  candidates(e: Rec) {
    const from = e['sorteadoEn'] ? 'no-seleccionado' : 'en-sorteo';
    return this.tables.inscripciones.filter(x => { if (x['eventoId'] !== e.id || x['situacion'] !== from) return false; const p = this.find('participantes', x['participanteId']); return !!p?.['estado'] && !this.isTest(p['email']); });
  }
  event(e: Rec): Rec {
    const now = this.now(); const mine = this.tables.inscripciones.filter(x => x['eventoId'] === e.id); const raffle = e['modalidad'] === 'sorteo'; const free = Math.max(0, Number(e['aforo']) - this.taken(e.id));
    const winners = mine.filter(x => x['situacion'] === 'ganador').length;
    // Sin hora de fin, termina al empezar.
    const fin = String(e['fechaFin'] ?? e['fechaHora']); const situacion = fin <= now ? 'finalizado' : String(e['fechaHora']) <= now ? 'en-curso' : e['fechaPublicacion'] && String(e['fechaPublicacion']) > this.today ? 'programado' : e['sorteadoEn'] ? 'sorteado' : raffle ? (String(e['fechaSorteo']) <= now ? 'por-sortear' : 'abierta') : e['modalidad'] === 'directo' && !free ? 'agotado' : 'abierta';
    return {
      ...e, ...this.audience(e, mine), zona: DISTRITOS.get(String(e['ubigeo']))?.zona ?? null, situacion, pasaHistorial: e['fechaHistorial'] ?? addDays(fin.slice(0, 10), 1), inscripciones: mine.length, candidatos: raffle ? this.candidates(e).length : 0, vacantes: raffle ? Math.max(0, Number(e['ganadores']) - winners) : 0,
      cupo: raffle ? `${e['ganadores']} ${e['ganadores'] === 1 ? 'ganador' : 'ganadores'}` : `Quedan ${free} de ${e['aforo']}`,
    };
  }
  fullName(p: Rec) { return `${p['nombres']} ${p['apellidoPaterno']}`; }
  /** Personas activas a las que alcanza una invitación, cada una una sola vez, con los caminos por los que llegó. */
  guests(g: GuestIds): Map<Rec, ('segmento' | 'vin' | 'participante')[]> {
    const vins = new Set(g.vines.map(id => this.find('vin', id)?.['vin'])); const segments = new Set(g.segmentos); const own = new Set(g.participantes); const out = new Map<Rec, ('segmento' | 'vin' | 'participante')[]>();
    for (const p of this.tables.participantes) {
      if (!p['estado']) continue;
      const by = ([['segmento', segments.has(Number(p['catalogoId']))], ['vin', !!p['vin'] && vins.has(p['vin'])], ['participante', own.has(p.id)]] as const).flatMap(([k, on]) => (on ? [k] : [])); if (by.length) out.set(p, by);
    }
    return out;
  }
  /** Inscritos con cuenta activa que no están entre los invitados. */
  outsiders(eventoId: number, invited: ReadonlySet<number>) { return this.tables.inscripciones.filter(x => x['eventoId'] === eventoId && x['situacion'] !== 'anulada' && !invited.has(Number(x['participanteId'])) && this.find('participantes', x['participanteId'])?.['estado']).length; }
  private invitations(): Rec[] {
    const vin = new Map(this.tables.vin.map(v => [v['vin'], v.id])); const label = { segmento: 'Segmento', vin: 'VIN', participante: 'Elegido' };
    return this.tables.eventos.filter(e => e['publico'] === 'privado').flatMap(e => {
      const joined = new Map(this.tables.inscripciones.filter(x => x['eventoId'] === e.id).map(x => [Number(x['participanteId']), x])); const guests = this.guests(e['invitados'] as GuestIds);
      // Se inscribieron y ya no están invitados: conservan su inscripción.
      const others = [...joined.keys()].flatMap(id => this.find('participantes', id) ?? []).filter(p => !guests.has(p));
      return [...guests, ...others.map(p => [p, [] as ('segmento' | 'vin' | 'participante')[]] as const)].map(([p, by]) => {
        const x = joined.get(p.id);
        return {
          id: e.id * 100000 + p.id, eventoId: e.id, evento: e['titulo'], participanteId: p.id, participante: this.fullName(p), documento: p['nroDocumento'], vin: p['vin'], vinId: vin.get(p['vin']) ?? null, catalogoId: p['catalogoId'], segmento: this.name('catalogos', p['catalogoId']),
          origenIds: by.length ? by : ['ninguno'], origen: by.length ? by.map(k => label[k]) : ['Sin invitación'], situacion: x?.['situacion'] ?? 'sin-inscribir', codigo: x?.['codigo'] ?? null, inscripcionId: x?.id ?? null, acompanantes: x?.['acompanantes'] ?? null,
        };
      });
    });
  }
  /** Lo que resume a quién va un evento privado. */
  private audience(e: Rec, mine: readonly Rec[]): Record<string, unknown> {
    const g = e['invitados'] as GuestIds | null; if (e['publico'] !== 'privado' || !g) return {};
    const guests = this.guests(g); const people = new Set([...[...guests.keys()].map(p => p.id), ...mine.map(x => Number(x['participanteId']))]);
    return { invitadosTotal: guests.size, personasTotal: people.size, segmentosInvitadosIds: g.segmentos, segmentosInvitados: g.segmentos.map(id => this.name('catalogos', id)), vinesInvitados: g.vines.length || null, participantesInvitados: g.participantes.length || null };
  }
  /** Sin contar cuentas de prueba, salvo en lo disponible: sus entradas ocupan lugar de verdad y se dicen aparte. */
  private eventSummary(e: Rec): Rec {
    const { situacion, publico, modalidad } = this.event(e); const all = this.tables.inscripciones.filter(x => x['eventoId'] === e.id).map(x => this.registration(x)); const mine = all.filter(x => !x['prueba']); const seats = (l: Rec[]) => l.reduce((a, x) => a + Number(x['entradas'] ?? 0), 0);
    const raffle = modalidad === 'sorteo'; const totales = raffle ? Number(e['ganadores']) * (1 + Number(e['maxAcompanantes'] ?? 0)) : Number(e['aforo']);
    return { id: e.id, eventoId: e.id, titulo: e['titulo'], imagen: e['imagen'], lugar: e['lugar'], fechaHora: e['fechaHora'], fechaFin: e['fechaFin'] ?? null, situacion, publico, modalidad, inscritos: mine.length, conEntrada: mine.filter(x => x['conEntrada']).length, totales, entregadas: seats(mine), disponibles: raffle ? null : Math.max(0, totales - seats(all)), dePrueba: seats(all) - seats(mine) };
  }
  private registration(x: Rec): Rec {
    const e = this.find('eventos', x['eventoId']); const p = this.find('participantes', x['participanteId']); const holds = x['situacion'] === 'confirmada' || x['situacion'] === 'ganador';
    return { ...x, evento: e?.['titulo'], participante: p ? `${p['nombres']} ${p['apellidoPaterno']}` : null, documento: p?.['nroDocumento'] ?? null, email: p?.['email'] ?? null, prueba: this.isTest(p?.['email']), vin: p?.['vin'] ?? null, segmento: this.name('catalogos', p?.['catalogoId']), entradas: holds ? 1 + Number(x['acompanantes']) : null, conEntrada: holds, vigente: !!e && String(e['fechaHora']) > this.now() };
  }
  private span(n: unknown, unit: unknown) { return `${n} ${unit === 'dias' ? 'día' : 'hora'}${n === 1 ? '' : 's'}`; }
  private store(l: Rec): Rec {
    const zone = DISTRITOS.get(String(l['ubigeo'])); const brand = this.find('marcas', l['marcaId']); const point = l['ubicacion'] as { lat: number; lng: number } | null;
    return {
      ...l, ...zone, departamentoId: Number(String(l['ubigeo']).slice(0, 2)) || null, latitud: point?.lat ?? null, longitud: point?.lng ?? null, marca: brand?.['nombre'] ?? null, marcaImagen: brand?.['imagen'] ?? null, marcaInactiva: this.brandOff(l),
      beneficioIds: this.tables.beneficios.filter(b => this.scope(b).some(x => x.id === l.id)).map(b => b.id),
    };
  }
  private brandOff(r: Rec) { return !this.find('marcas', r['marcaId'])?.['estado']; }
  private benefit(b: Rec): Rec {
    const v = b['valorBeneficio']; const faltantes = missingFields(this.benefitDef, { ...b, origenCupon: 'generados' }); const places = this.places(b);
    return {
      ...b, faltantes, informacion: faltantes.length ? 'incompleta' : 'completa', marcaInactiva: this.brandOff(b), catalogo: this.name('catalogos', b['catalogoId']), categoria: this.name('categorias', b['categoriaId']), marca: this.name('marcas', b['marcaId']),
      origenCupon: b['precargado'] ? 'precargados' : b['reutilizable'] ? 'reutilizables' : 'generados', departamentoIds: places, departamentos: this.placeNames(places), canales: b['dondeSeUsa'] === 'ambos' ? ['locales', 'linea'] : [b['dondeSeUsa']], sinLocales: b['dondeSeUsa'] !== 'linea' && !this.hasStore(b), tipoBeneficioTexto: TIPOS_BENEFICIO.find(x => x.value === b['tipoBeneficio'])?.label,
      tipoCanjeTexto: TIPOS_CANJE.find(x => x.value === b['tipoCanje'])?.label ?? null, validadorTexto: b['canjeable'] ? VALIDADORES.find(x => x.value === b['validador'])?.label ?? null : null, alcance: this.scope(b).map(l => l.id), locales: b['dondeSeUsa'] === 'linea' ? null : this.scopeText(b), webMarca: this.find('marcas', b['marcaId'])?.['web'] ?? null, precio: this.price(b),
      vigenciaTexto: b['vigenciaCupon'] ? this.span(b['vigenciaCupon'], b['vigenciaUnidad']) : null, valor: b['tipoBeneficio'] === 'porcentaje' ? `${v} %` : b['tipoBeneficio'] === 'monto' ? `S/ ${Number(v).toFixed(2)}` : b['tipoBeneficio'] === '2x1' || b['tipoBeneficio'] === '3x2' ? b['tipoBeneficio'] : null,
      sinStock: this.outOfStock(b), stockTexto: this.stockText(b), etiqueta: offerLabel(b, this.tables.programa[0]['etiquetaDescuento'], soles), ahorro: savings(b), precioSugerido: priceOff(b) ? soles(suggestedPrice(b)!) : null, precioDescuento: b['tipoBeneficio'] === 'regalo' && b['precioRegular'] ? 0 : b['precioDescuento'],
    };
  }
  /** Como lo lee el participante: «S/ 65.00 (regular S/ 83.20)» o «GRATIS». */
  private price(b: Rec): string | null {
    const regular = b['precioRegular']; const sale = b['tipoBeneficio'] === 'regalo' ? 0 : b['precioDescuento'];
    if (!regular) return null; if (sale === null || sale === undefined) return soles(regular);
    return `${sale === 0 ? 'GRATIS' : soles(sale)} (regular ${soles(regular)})`;
  }
  private who(v: Visit) { const p = this.find('participantes', v.p); return { prueba: this.isTest(p?.['email']), participanteId: v.p, participante: p ? `${p['nombres']} ${p['apellidoPaterno']}` : null, documento: p?.['nroDocumento'], vin: p?.['vin'] ?? null, usuario: p?.['usuario'], nombres: p?.['nombres'], apellidos: p?.['apellidoPaterno'], email: p?.['email'], segmento: this.name('catalogos', p?.['catalogoId']), estadoTexto: p?.['estado'] ? 'Activo' : 'Inactivo' }; }
  private promo(id: number) { const b = this.find('beneficios', id); return { promocionId: id, promocion: b?.['titulo'], imagen: b?.['imagen'] ?? null, categoria: this.name('categorias', b?.['categoriaId']), marca: this.name('marcas', b?.['marcaId']), marcaId: b?.['marcaId'], subvencionado: !!b?.['subvencionado'], tipoBeneficio: b?.['tipoBeneficio'], tipoBeneficioTexto: TIPOS_BENEFICIO.find(x => x.value === b?.['tipoBeneficio'])?.label }; }
  private redemption(c: Redemption, i: number): Rec {
    return { id: i + 1, ...this.who(c), ...this.promo(c.b), cupon: c.cupon, dispositivo: c.dispositivo, fecha: c.fecha, hora: c.hora, anio: year(c.fecha), mes: month(c.fecha), operador: 'Web', ...this.usage(c) };
  }
  /** Los usos informados, por código. Se arma de nuevo en cada consulta. */
  private usesBy?: Map<string, string>;
  /** Un validador nuestro lo sabe al momento; de los que valida la marca, solo lo que ella informó. */
  private usage(c: Redemption) {
    this.usesBy ??= new Map(this.tables.usos.map(u => [String(u['codigo']), String(u['fechaUso'])]));
    const b = this.find('beneficios', c.b); const fechaUso = c.usado ?? this.usesBy.get(c.cupon) ?? null;
    const uso = fechaUso ? 'usado' : this.expires(c, b) > this.now() ? 'por-usar' : b?.['validador'] === 'nuestro' ? 'vencido' : 'por-confirmar';
    return { uso, fechaUso, usado: fechaUso ? 1 : 0 };
  }
  private expires(c: Redemption, b: Rec | undefined) { return new Date(Date.parse(`${c.fecha}T${c.hora}:00Z`) + Number(b?.['vigenciaCupon'] ?? 0) * (b?.['vigenciaUnidad'] === 'dias' ? 24 : 1) * 36e5).toISOString().slice(0, 16); }
  /** El código como se emitió, aunque llegue en minúsculas. */
  couponCode(codigo: string) { const k = strip(codigo); return this.events.canjes.find(c => strip(c.cupon) === k)?.cupon ?? codigo; }
  /** Por qué un uso que informó la marca no se puede registrar. */
  useProblem(codigo: string, fechaUso: string): { key: string; mensaje: string } | null {
    const at = (key: string, mensaje: string) => ({ key, mensaje }); const k = strip(codigo); const c = this.events.canjes.find(x => strip(x.cupon) === k);
    if (!c) return at('codigo', this.tables.reutilizables.some(x => strip(x['codigo']) === k) ? 'Es un código reutilizable: lo comparten varias personas y no dice quién lo usó.' : this.tables.precarga.some(x => strip(x['codigo']) === k) ? 'Nadie ha generado este cupón.' : 'No existe un cupón con ese código.');
    if (this.find('beneficios', c.b)?.['validador'] === 'nuestro') return at('codigo', 'Lo valida un validador nuestro: su uso se marca solo.');
    return fechaUso > this.today ? at('fechaUso', 'No puede ser una fecha futura.') : fechaUso < c.fecha ? at('fechaUso', `El cupón se generó después, el ${c.fecha.split('-').reverse().join('/')}.`) : null;
  }
  private visited(): Rec[] {
    const m = new Map<string, Visit & { n: number }>();
    for (const v of this.events.visitas) { const k = `${v.p}|${v.b}|${v.fecha.slice(0, 7)}`; const x = m.get(k); if (x) { x.n++; x.fecha = v.fecha; } else m.set(k, { ...v, n: 1 }); }
    return [...m.values()].map((v, i) => ({ id: i + 1, ...this.who(v), ...this.promo(v.b), visitas: v.n, fecha: v.fecha, anio: year(v.fecha), mes: month(v.fecha) }));
  }
  /** Una fila por persona, día y dispositivo. */
  private accesses(): Rec[] {
    const m = new Map<string, Visit & { n: number }>();
    for (const v of this.events.visitas) { const k = `${v.p}|${v.fecha}|${v.dispositivo}`; const x = m.get(k); if (x) x.n++; else m.set(k, { ...v, n: 1 }); }
    return [...m.values()].map((v, i) => ({ id: i + 1, ...this.who(v), dispositivo: v.dispositivo, accesos: v.n, fecha: v.fecha }));
  }
  /** A quienes les falta el VIN (solo dejaron su correo, o participan desde antes de pedirlo), y participantes activos que no ingresan hace `diasSinIngreso` días o más. */
  private toContact(): Rec[] {
    const ago = (d: string) => Math.round((Date.parse(this.today) - Date.parse(d)) / 864e5); const last = new Map(this.events.visitas.map(v => [v.p, v.fecha])); const limit = Number(this.tables.programa[0]['diasSinIngreso'] ?? 60);
    const sinVin = this.tables.registros.map((x): Rec => ({ id: x.id * 2, participanteId: null, email: x['email'], participante: null, nombres: null, apellidoPaterno: null, movil: null, segmento: null, motivo: 'sin-vin', dias: ago(x['fechaRegistro'] as string), ultimoIngreso: null, fechaRegistro: x['fechaRegistro'], consentimiento: 'sin-dato' }));
    const sinIngresar = this.tables.participantes.filter(p => p['estado']).map((p): Rec => {
      const ultimoIngreso = last.get(p.id) ?? null;
      return { id: p.id * 2 + 1, participanteId: p.id, email: p['email'], participante: `${p['nombres']} ${p['apellidoPaterno']}`, nombres: p['nombres'], apellidoPaterno: p['apellidoPaterno'], movil: p['movil'], segmento: this.name('catalogos', p['catalogoId']), motivo: 'sin-ingresar', dias: ago(ultimoIngreso ?? (p['fechaRegistro'] as string)), ultimoIngreso, fechaRegistro: p['fechaRegistro'], consentimiento: p['aceptaDatos'] ? 'si' : 'no', ...(p['vin'] ? {} : { motivo: 'sin-vin', dias: ago(p['fechaRegistro'] as string) }) };
    }).filter(x => x['motivo'] === 'sin-vin' || Number(x['dias']) >= limit);
    return [...sinVin, ...sinIngresar].map(x => ({ ...x, prueba: this.isTest(x['email']), sinVin: Number(x['motivo'] === 'sin-vin'), sinIngresar: Number(x['motivo'] === 'sin-ingresar'), noAcepta: Number(x['consentimiento'] === 'no') }));
  }
  private participants(): Rec[] {
    const last = <T extends Visit>(l: T[]) => { const m = new Map<number, { n: number; v: T }>(); for (const v of l) m.set(v.p, { n: (m.get(v.p)?.n ?? 0) + 1, v }); return m; };
    const vis = last(this.events.visitas); const red = last(this.events.canjes);
    const vins = new Map(this.tables.vin.map(x => [x['vin'], x.id]));
    return this.tables.participantes.map(p => {
      const v = vis.get(p.id); const c = red.get(p.id); const pv = v && this.promo(v.v.b); const pc = c && this.promo(c.v.b); const f = p['fechaRegistro'] as string;
      return {
        ...p, prueba: this.isTest(p['email']), catalogo: this.name('catalogos', p['catalogoId']), vinId: vins.get(p['vin']) ?? null, conVin: !!p['vin'], estadoTexto: p['estado'] ? 'Activo' : 'Inactivo', anioCrea: year(f), mesCrea: month(f), visitas: v?.n ?? 0, anioVisita: year(v?.v.fecha), mesVisita: month(v?.v.fecha), categoriaVisita: pv?.categoria ?? null, marcaVisita: pv?.marca ?? null,
        canjes: c?.n ?? 0, anioCanje: year(c?.v.fecha), mesCanje: month(c?.v.fecha), categoriaCanje: pc?.categoria ?? null, marcaCanje: pc?.marca ?? null,
      };
    });
  }

  // Las situaciones sirven al filtro del listado y a los avisos del Dashboard: el número del aviso es el del listado que abre.
  private recentlyRedeemed() { const from = addDays(this.today, -30); return new Set(this.real.canjes.filter(c => c.fecha > from).map(c => c.b)); }
  private campaign(b: Rec) {
    // Sin fecha de fin, sigue hasta que se desactiva.
    const end = (b['finCampania'] as string | null) ?? '9999-12-31';
    return end < this.today ? 'vencida' : (b['inicioCampania'] as string) > this.today ? 'programada' : end <= addDays(this.today, 30) ? 'por-vencer' : 'vigente';
  }
  /** Los cupones de un solo uso, contados por beneficio. */
  private reserves(): Rec[] {
    const used = new Set(this.events.canjes.filter(c => this.usage(c).usado).map(c => c.cupon));
    const by = new Map<unknown, Rec[]>(); for (const c of this.tables.precarga) by.set(c['beneficioId'], [...(by.get(c['beneficioId']) ?? []), c]);
    return this.tables.beneficios.filter(b => b['precargado'] || by.has(b.id)).map(b => {
      const all = by.get(b.id) ?? []; const of = (s: string) => all.filter(c => c['situacion'] === s).length; const disponibles = of('disponible');
      return { id: b.id, beneficioId: b.id, beneficio: b['titulo'], ficha: 'Ver ficha', imagen: b['imagen'], marca: this.name('marcas', b['marcaId']), marcaId: b['marcaId'], total: all.length, disponibles, canjeados: of('canjeado'), usados: all.filter(c => c['situacion'] === 'canjeado' && used.has(String(c['codigo']))).length, anulados: of('anulado'), situacion: !disponibles ? 'agotado' : disponibles / all.length <= 0.2 ? 'por-agotarse' : 'disponible' };
    });
  }
  /** Cupones que un beneficio todavía puede entregar; `null` si no se le cargan cupones. */
  private couponsLeft(b: Rec): number | null {
    if (!b['canjeable']) return null; const mine = (c: Rec) => c['beneficioId'] === b.id;
    if (b['precargado']) return this.tables.precarga.filter(c => mine(c) && c['situacion'] === 'disponible').length;
    return b['reutilizable'] ? this.tables.reutilizables.filter(c => mine(c) && !c['anulado']).reduce((a, c) => a + Math.max(0, Number(c['limite']) - Number(c['usos'])), 0) : null;
  }
  /** No se guarda: al subir el límite o cargar más cupones, vuelve solo. Una campaña terminada ya no necesita cupones. */
  private outOfStock(b: Rec) { return this.couponsLeft(b) === 0 && this.campaign(b) !== 'vencida'; }
  private stockText(b: Rec) { const n = this.couponsLeft(b); return n !== null ? (n === 1 ? 'Queda 1 cupón' : `Quedan ${n} cupones`) : b['stock'] === null ? 'Ilimitado' : String(b['stock']); }
  private benefitStatus(b: Rec, used: Set<number>): string[] {
    const campaign = this.campaign(b); const off = this.brandOff(b); const live = !!b['estado'] && !off && ['vigente', 'por-vencer'].includes(campaign);
    return [campaign, ...(this.outOfStock(b) && !off ? ['sin-stock'] : []), ...(live && b['canjeable'] && !used.has(b.id) ? ['sin-canjes'] : []), ...(b['estado'] && off ? ['oculta'] : []), ...(b['dondeSeUsa'] !== 'linea' && !this.hasStore(b) ? ['sin-locales'] : []), ...(priceOff(b) ? ['precio-revisar'] : [])];
  }
  private couponStatus(c: Rec) {
    const left = 1 - Number(c['usos']) / Number(c['limite']);
    return c['anulado'] ? 'anulado' : left <= 0 ? 'agotado' : left <= 0.2 ? 'por-agotarse' : 'disponible';
  }
  /** Lo que conviene atender hoy, solo de los módulos que la persona puede ver. */
  alerts(canSee: (module: string) => boolean): { tipo: string; total: number }[] {
    const count = (module: string, tipo: string, test: (r: Rec) => boolean) => ({ tipo, total: canSee(module) ? this.rows(module).filter(test).length : 0 });
    const is = (s: string) => (r: Rec) => (r['situacion'] as string[]).includes(s);
    return [
      count('beneficios', 'campanias-por-vencer', r => is('por-vencer')(r) && !!r['estado']), count('beneficios', 'beneficios-sin-stock', r => is('sin-stock')(r) && !!r['estado']), count('reutilizables', 'cupones-por-agotarse', r => r['disponibilidad'] === 'por-agotarse'),
      count('beneficios', 'beneficios-sin-canjes', is('sin-canjes')), count('beneficios', 'beneficios-sin-locales', r => is('sin-locales')(r) && !!r['estado'] && !r['marcaInactiva']), count('beneficios', 'beneficios-incompletos', r => r['informacion'] === 'incompleta' && !!r['estado']), count('eventos', 'sorteos-pendientes', r => r['situacion'] === 'por-sortear' && !!r['estado']), count('marcas', 'marcas-sin-logo', r => !r['conLogo'] && !!r['estado']),
    ].filter(a => a.total);
  }

  /** Totales del mes y del mismo tramo del mes anterior (el mes en curso se compara hasta el mismo día). */
  summary(ym: string) {
    const n = this.daysOf(ym); const prev = addMonths(`${ym}-01`, -1).slice(0, 7);
    // Un mes completo se compara con el mes anterior completo, aunque tengan distinta cantidad de días.
    const until = n === this.monthDays(ym) ? this.monthDays(prev) : Math.min(n, this.monthDays(prev));
    const to = `${prev}-${String(until).padStart(2, '0')}`;
    return { ...this.totals(`${ym}-01`, `${ym}-${String(n).padStart(2, '0')}`), anterior: { desde: `${prev}-01`, hasta: to, ...this.totals(`${prev}-01`, to) } };
  }
  private totals(from: string, to: string) {
    const inside = (d: unknown) => (d as string) >= from && (d as string) <= to;
    const v = this.real.visitas.filter(x => inside(x.fecha)); const c = this.real.canjes.filter(x => inside(x.fecha));
    return { visitas: v.length, activos: new Set(v.map(x => x.p)).size, beneficios: c.length, participantes: this.real.participantes.filter(p => inside(p['fechaRegistro'])).length };
  }
  daily(ym: string) {
    const prev = addMonths(`${ym}-01`, -1).slice(0, 7); const now = this.dashboard(ym); const n = now.dias.length;
    const { dias: _, ...before } = this.dashboard(prev);
    return { ...now, anterior: Object.fromEntries(Object.entries(before).map(([k, v]) => [k, v.slice(0, n)])) };
  }
  /** Embudo y rankings del mes. */
  breakdown(ym: string) {
    const v = this.real.visitas.filter(x => x.fecha.startsWith(ym)); const c = this.real.canjes.filter(x => x.fecha.startsWith(ym));
    const rank = (key: (x: Redemption) => string | null) => { const m = new Map<string, number>(); for (const x of c) { const k = key(x) ?? 'Sin dato'; m.set(k, (m.get(k) ?? 0) + 1); } return [...m].map(([nombre, canjes]) => ({ nombre, canjes })).sort((a, b) => b.canjes - a.canjes || a.nombre.localeCompare(b.nombre, 'es')); };
    return {
      embudo: { ...this.signups(`${ym}-31`), visitaron: new Set(v.map(x => x.p)).size, canjearon: new Set(c.map(x => x.p)).size },
      beneficios: rank(x => String(x.b)).slice(0, 10).map(r => { const p = this.promo(Number(r.nombre)); return { id: Number(r.nombre), titulo: p.promocion, marca: p.marca, canjes: r.canjes }; }),
      categorias: rank(x => this.promo(x.b).categoria), catalogos: rank(x => this.name('catalogos', this.find('participantes', x.p)?.['catalogoId'])),
    };
  }
  /** Hasta un día: quienes dejaron su correo y, de ellos, quienes completaron el VIN. */
  private signups(until: string) {
    const p = this.real.participantes.filter(x => (x['fechaRegistro'] as string) <= until);
    return { registrados: p.length + this.real.registros.filter(x => (x['fechaRegistro'] as string) <= until).length, completos: p.filter(x => x['vin']).length };
  }
  recommendations(mes: string) {
    const out = (r?: Rec) => (r ? { mes: String(r['mes']), texto: String(r['texto']), version: Number(r['version']), actualizadoEn: String(r['actualizadoEn']), actualizadoPor: String(r['actualizadoPor']) } : null); const l = this.tables.recomendaciones.filter(r => r['texto']);
    return { recomendaciones: out(l.find(r => r['mes'] === mes)), recomendacionesPrevias: out(l.filter(r => String(r['mes']) < mes).sort((a, b) => String(b['mes']).localeCompare(String(a['mes'])))[0]) };
  }
  /** Primer registro del programa. */
  launch() { return [...this.real.participantes, ...this.real.registros].map(x => x['fechaRegistro'] as string).sort()[0] ?? this.today; }
  /** Todo desde el inicio del programa hasta la fecha de corte, comparado con otro corte. */
  monthlyReport(corte: string, comparar: string): MonthlyReport {
    const desde = this.launch(); const until = <X extends Visit>(l: X[], d: string) => l.filter(x => x.fecha <= d);
    const cut = (d: string): Cut => { const c = until(this.real.canjes, d); return { fecha: d, ...this.signups(d), visitaron: new Set(until(this.real.visitas, d).map(x => x.p)).size, canjearon: new Set(c.map(x => x.p)).size, cupones: c.length, visitas: until(this.real.visitas, d).length }; };
    const v = until(this.real.visitas, corte); const c = until(this.real.canjes, corte);
    const group = (key: (x: Visit) => string): Interest[] => {
      const m = new Map<string, Interest>(); const at = (x: Visit) => { const nombre = key(x); if (!m.has(nombre)) m.set(nombre, { nombre, visitas: 0, canjes: 0 }); return m.get(nombre)!; };
      for (const x of v) at(x).visitas++; for (const x of c) at(x).canjes++;
      return [...m.values()].sort((a, b) => b.visitas - a.visitas || a.nombre.localeCompare(b.nombre, 'es'));
    };
    const meses: MonthlyReport['meses'] = []; const count = (l: string[], m: string) => l.filter(d => d.startsWith(m) && d <= corte).length;
    const registros = [...this.real.participantes, ...this.real.registros].map(x => x['fechaRegistro'] as string); const vistas = v.map(x => x.fecha); const usos = c.map(x => x.fecha); let acumulado = 0;
    for (let m = `${desde.slice(0, 7)}-01`; m <= corte; m = addMonths(m, 1)) { const mes = m.slice(0, 7); const n = count(registros, mes); acumulado += n; meses.push({ mes, registros: n, visitas: count(vistas, mes), canjes: count(usos, mes), acumulado }); }
    const top = new Map<number, number>(); for (const x of c) top.set(x.b, (top.get(x.b) ?? 0) + 1);
    return {
      desde, ...cut(corte), anterior: cut(comparar), meses, ...this.recommendations(corte.slice(0, 7)), categorias: group(x => this.promo(x.b).categoria ?? 'Sin categoría'), marcas: group(x => this.promo(x.b).marca ?? 'Sin marca'),
      segmentos: group(x => this.name('catalogos', this.find('participantes', x.p)?.['catalogoId']) ?? 'Sin segmento'),
      beneficios: [...top].map(([id, canjes]) => ({ id, titulo: this.promo(id).promocion as string, marca: this.promo(id).marca as string, canjes })).sort((a, b) => b.canjes - a.canjes || a.titulo.localeCompare(b.titulo, 'es')).slice(0, 10),
    };
  }
  dashboard(ym: string) {
    const by = (dates: string[]) => { const n = this.daysOf(ym); const out = Array<number>(n).fill(0); for (const d of dates) if (d.startsWith(ym)) { const i = Number(d.slice(8, 10)) - 1; if (i < n) out[i]++; } return out; };
    const participantes = by(this.real.participantes.map(p => p['fechaRegistro'] as string)); const beneficios = by(this.real.canjes.map(c => c.fecha)); const visitas = by(this.real.visitas.map(v => v.fecha));
    const activos = Array.from(participantes, () => new Set<number>()); const at = (d: string) => Number(d.slice(8, 10)) - 1;
    for (const v of this.real.visitas) if (v.fecha.startsWith(ym)) activos[at(v.fecha)]?.add(v.p);
    return { dias: participantes.map((_, i) => i + 1), participantes, beneficios, visitas, activos: activos.map(s => s.size) };
  }
  /** El mes en curso llega hasta hoy. */
  private daysOf(ym: string) { return this.today.startsWith(ym) ? Number(this.today.slice(8, 10)) : this.monthDays(ym); }
  private monthDays(ym: string) { return new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate(); }

  menuFor(permisos: Record<string, string[]>) {
    const groups = new Map<string, { id: string; nombre: string }[]>();
    for (const m of [...this.tables.menus].sort((a, b) => Number(a['orden']) - Number(b['orden']))) {
      const id = String(m['modulo']);
      if (!m['estado'] || !permisos[id]?.includes('ver')) continue;
      moduleById(id);
      const g = String(m['grupo']); groups.set(g, [...(groups.get(g) ?? []), { id, nombre: String(m['nombre']) }]);
    }
    return [...groups].map(([modulo, opciones]) => ({ modulo, opciones }));
  }
}
