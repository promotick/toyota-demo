import { addDays, addMonths, todayIso } from '@zonacards/ui/core';
import ubigeo from '@zonacards/tokens/assets/geo/ubigeo-pe.json';
import { moduleById } from '../core/access/modules';
import { offerLabel, priceOff, savings, suggestedPrice } from '../features/beneficios/oferta';
import { BENEFICIOS, TIPOS_BENEFICIO, TIPOS_CANJE } from '../features/beneficios/beneficios.def';
import { scheduleText } from '../shared/resource/field-values';
import { ActivitySummary, ChangeAction, ChangeEntry, FieldChange } from '../shared/resource/resource.model';
import { missingFields } from '../shared/resource/resource.util';
import { DEMO_USERS } from './demo-users';
import { Events, LOCALIZACIONES, Rec, Redemption, Tables, Visit, seedEvents, seedTables, SeedBrand } from './seed';

const KEY = 'demo-db-v19';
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
  save() { try { this.storage?.setItem(KEY, JSON.stringify({ today: this.today, tables: this.tables })); } catch { /* sin espacio: los cambios duran hasta recargar */ } }

  /** Fecha y hora en la zona del programa, sin importar la del equipo. */
  now() { return `${this.today}T${new Intl.DateTimeFormat('en-GB', { timeZone: this.zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())}`; }
  /** Anota un cambio. Guardar los datos y subir sus imágenes son dos envíos pero una sola acción de la persona: se juntan. */
  log(tabla: keyof Tables, registro: number, user: Rec, accion: ChangeAction, cambios: FieldChange[] = []) {
    const last = this.tables.historial.at(-1); const images = cambios.every(c => /^(imagen|fotos)/.test(c.campo)) && cambios.length > 0;
    if (images && last?.['tabla'] === tabla && last['registro'] === registro && last['usuarioId'] === user.id && (last['accion'] === 'crear' || last['accion'] === 'editar') && Date.now() - Number(last['ms']) < 30_000) {
      if (last['accion'] === 'editar') (last['cambios'] as FieldChange[]).push(...cambios);
      return;
    }
    this.tables.historial.push({ id: this.nextId('historial'), tabla, registro, fecha: this.now(), usuario: user['nombre'], usuarioId: user.id, accion, cambios, ms: Date.now() });
  }
  history(tabla: keyof Tables, r: Rec): ChangeEntry[] {
    const list = this.tables.historial.filter(h => h['tabla'] === tabla && h['registro'] === r.id).map(h => ({ id: h.id, fecha: String(h['fecha']), usuario: String(h['usuario']), accion: h['accion'] as ChangeAction, cambios: h['cambios'] as FieldChange[] }));
    // Los registros de muestra no pasaron por el panel: su alta sale de sus propias fechas.
    if (!list.some(h => h.accion === 'crear' || h.accion === 'importar')) {
      const from = tabla === 'participantes' ? String(r['fechaRegistro']) : tabla === 'inscripciones' ? String(r['fecha']).slice(0, 10) : tabla === 'beneficios' ? (String(r['inicioCampania']) < this.today ? addDays(String(r['inicioCampania']), -7) : addDays(this.today, -60)) : addDays(this.today, -280 + (r.id % 40));
      list.push({ id: 0, fecha: `${from < this.today ? from : this.today}T07:00`, usuario: tabla === 'participantes' || tabla === 'inscripciones' ? 'Registro en la plataforma' : tabla === 'menus' ? 'Sistema' : DEMO_USERS[0].nombre, accion: 'crear', cambios: [] });
    }
    return list.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id).slice(0, 50);
  }
  /** Visitas y canjes de un beneficio (sin decir de quién) o de un participante. */
  activity(tabla: 'beneficios' | 'participantes', id: number): ActivitySummary {
    const mine = (v: Visit) => (tabla === 'beneficios' ? v.b : v.p) === id;
    const v = this.events.visitas.filter(mine); const c = this.events.canjes.filter(mine);
    const item = (tipo: 'visita' | 'canje', x: Visit, own: string) => ({ tipo, fecha: `${x.fecha}T${x.hora}`, detalle: tabla === 'beneficios' ? own : String(this.find('beneficios', x.b)?.['titulo'] ?? '') });
    return {
      desde: this.events.visitas[0]?.fecha ?? this.today, visitas: v.length, canjes: c.length, descuento: this.cents(c.reduce((a, x) => a + this.discount(x), 0)),
      recientes: [...c.map(x => item('canje', x, x.cupon)), ...v.map(x => item('visita', x, x.dispositivo))].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 10),
    };
  }

  find(t: keyof Tables, id: unknown) { return this.tables[t].find(x => x.id === Number(id)); }
  district(code: unknown) { return DISTRITOS.get(String(code)); }
  private name(t: keyof Tables, id: unknown, k = 'nombre') { return (this.find(t, id)?.[k] as string | undefined) ?? null; }
  nextId(t: keyof Tables) { return Math.max(0, ...this.tables[t].map(x => x.id)) + 1; }

  lookup(name: string): { value: number; label: string; padre?: number; web?: string | null }[] | null {
    const list = (rows: readonly Rec[], k = 'nombre') => rows.map(x => ({ value: x.id, label: String(x[k]) }));
    if (name === 'localizaciones') return LOCALIZACIONES.map(l => ({ value: l.id, label: l.nombre }));
    if (name === 'beneficios') return this.tables.beneficios.map(b => ({ value: b.id, label: `${b['titulo']} (${this.name('marcas', b['marcaId'])})` }));
    if (name === 'eventos') return list([...this.tables.eventos].sort((a, b) => String(b['fechaHora']).localeCompare(String(a['fechaHora']))), 'titulo');
    if (name === 'locales') return this.tables.locales.map(l => ({ value: l.id, label: `${l['nombre']} (${this.name('marcas', l['marcaId'])})`, padre: Number(l['marcaId']) }));
    if (name === 'distritos') return [...DISTRITOS].map(([codigo, d]) => ({ value: Number(codigo), label: d.zona }));
    if (name === 'marcas') return this.tables.marcas.map(m => ({ value: m.id, label: String(m['nombre']), web: (m['web'] as string | null) ?? null }));
    if (name === 'catalogos' || name === 'categorias' || name === 'roles' || name === 'usuarios') return list(this.tables[name]);
    return null;
  }

  /** Tabla que guarda un módulo, si es editable. */
  tableOf(module: string): keyof Tables | null { return module in this.tables ? (module as keyof Tables) : module === 'participantes-carga' ? 'participantes' : null; }

  /** Filas de un módulo con los nombres de sus relaciones ya resueltos. */
  rows(module: string): Rec[] {
    const t = this.tables; const count = (k: string, id: number) => t.beneficios.filter(b => b[k] === id).length;
    switch (module) {
      case 'catalogos': return t.catalogos.map(c => ({ ...c, beneficios: count('catalogoId', c.id) }));
      case 'categorias': return t.categorias.map(c => ({ ...c, catalogos: (c['catalogoIds'] as number[]).map(i => this.name('catalogos', i)), beneficios: count('categoriaId', c.id) }));
      case 'marcas': return t.marcas.map(m => ({
        ...m, conLogo: !!m['imagen'], tipoDocumentoTexto: m['numeroDocumento'] ? (m['tipoDocumento'] === 'ruc' ? 'RUC' : 'Documento de otro país') : null, documento: m['numeroDocumento'] ? `${m['tipoDocumento'] === 'ruc' ? 'RUC ' : ''}${m['numeroDocumento']}` : null, categoria: this.name('categorias', m['categoriaId']), horarioTexto: scheduleText(m['horario']) || null, departamentos: [...new Set(t.locales.filter(l => l['marcaId'] === m.id && l['estado']).map(l => DISTRITOS.get(String(l['ubigeo']))?.departamento))].filter(Boolean).sort(), beneficios: count('marcaId', m.id), locales: t.locales.filter(l => l['marcaId'] === m.id).length,
      }));
      case 'locales': return t.locales.map(l => this.store(l));
      case 'programa': return t.programa.map(p => ({ ...p, cuponVigenciaTexto: this.span(p['cuponVigencia'], p['cuponVigenciaUnidad']) }));
      case 'bloqueos': return t.bloqueos.map(b => { const locales = this.scope(b); return { ...b, marca: this.name('marcas', b['marcaId']), alcance: locales.map(l => l.id), aplicaA: this.scopeText(b), situacion: String(b['hasta'] ?? b['desde']) < this.today ? 'terminado' : String(b['desde']) > this.today ? 'programado' : 'en-curso' }; });
      case 'vin': case 'banners': return t[module].map(x => ({ ...x, catalogo: this.name('catalogos', x['catalogoId']) }));
      case 'eventos': return t.eventos.map(e => this.event(e));
      case 'inscripciones': return t.inscripciones.map(x => this.registration(x));
      case 'preguntas': return t.preguntas;
      case 'beneficios': { const used = this.recentlyRedeemed(); return t.beneficios.map(b => ({ ...this.benefit(b), campania: this.campaign(b), situacion: this.benefitStatus(b, used) })); }
      case 'reutilizables': return t.reutilizables.map(c => ({ ...c, disponibilidad: this.couponStatus(c), beneficio: this.name('beneficios', c['beneficioId'], 'titulo') }));
      case 'precarga': return t.precarga.map(c => ({ ...c, beneficio: this.name('beneficios', c['beneficioId'], 'titulo') }));
      case 'participantes': case 'reporte-participantes': return this.participants();
      case 'usuarios': return t.usuarios.map(u => ({ id: u.id, nombre: u['nombre'], correo: u['correo'], rolId: u['rolId'], rol: this.name('roles', u['rolId']), estado: u['estado'], ultimoIngreso: u['ultimoIngreso'] }));
      case 'roles': return t.roles.map(r => ({ ...r, usuarios: t.usuarios.filter(u => u['rolId'] === r.id).length, modulos: Object.keys(r['permisos'] as object).length }));
      case 'menus': return t.menus.map(m => { const p = moduleById(String(m['modulo'])).dentroDe; return { ...m, dentroDe: p ? t.menus.find(x => x['modulo'] === p)?.['nombre'] : null }; });
      case 'reporte-consumos': return this.events.canjes.map((c, i) => this.redemption(c, i, true));
      case 'reporte-canjes': case 'reporte-canjeados': return this.events.canjes.map((c, i) => this.redemption(c, i, false));
      case 'reporte-visitados': return this.visited();
      case 'reporte-visitas': return this.accesses();
      case 'reporte-intentos': return this.events.intentos;
      default: return [];
    }
  }
  /** Locales a los que aplica un beneficio o un bloqueo: los elegidos o, sin elegir, todos los de la marca. */
  private scope(r: Rec) { const ids = (r['localIds'] as number[] | null) ?? []; return this.tables.locales.filter(l => l['marcaId'] === r['marcaId'] && (!ids.length || ids.includes(l.id))); }
  private scopeText(r: Rec) { return (r['localIds'] as number[] | null)?.length ? this.scope(r).map(l => String(l['nombre'])) : ['Todos los locales']; }
  /** Entradas que ya tienen dueño: la de cada persona y las de sus acompañantes. */
  taken(eventoId: number) { return this.tables.inscripciones.filter(x => x['eventoId'] === eventoId && (x['situacion'] === 'confirmada' || x['situacion'] === 'ganador')).reduce((a, x) => a + 1 + Number(x['acompanantes']), 0); }
  /** Quienes entran al sorteo o, si ya se hizo, a los reemplazos. Una cuenta inactiva no participa. */
  candidates(e: Rec) { const from = e['sorteadoEn'] ? 'no-seleccionado' : 'en-sorteo'; return this.tables.inscripciones.filter(x => x['eventoId'] === e.id && x['situacion'] === from && this.find('participantes', x['participanteId'])?.['estado']); }
  event(e: Rec): Rec {
    const now = this.now(); const mine = this.tables.inscripciones.filter(x => x['eventoId'] === e.id); const raffle = e['modalidad'] === 'sorteo'; const free = Math.max(0, Number(e['aforo']) - this.taken(e.id));
    const winners = mine.filter(x => x['situacion'] === 'ganador').length;
    const situacion = String(e['fechaHora']) <= now ? 'finalizado' : e['sorteadoEn'] ? 'sorteado' : raffle ? (String(e['fechaSorteo']) <= now ? 'por-sortear' : 'abierta') : e['modalidad'] === 'directo' && !free ? 'agotado' : 'abierta';
    return {
      ...e, zona: DISTRITOS.get(String(e['ubigeo']))?.zona ?? null, situacion, inscripciones: e['modalidad'] === 'externo' ? null : mine.length, candidatos: raffle ? this.candidates(e).length : 0, vacantes: raffle ? Math.max(0, Number(e['ganadores']) - winners) : 0,
      cupo: raffle ? `${e['ganadores']} ${e['ganadores'] === 1 ? 'ganador' : 'ganadores'}` : e['modalidad'] === 'directo' ? `Quedan ${free} de ${e['aforo']}` : null,
    };
  }
  private registration(x: Rec): Rec {
    const e = this.find('eventos', x['eventoId']); const p = this.find('participantes', x['participanteId']); const holds = x['situacion'] === 'confirmada' || x['situacion'] === 'ganador';
    return { ...x, evento: e?.['titulo'], participante: p ? `${p['nombres']} ${p['apellidoPaterno']}` : null, documento: p?.['nroDocumento'] ?? null, email: p?.['email'] ?? null, entradas: holds ? 1 + Number(x['acompanantes']) : null, vigente: !!e && String(e['fechaHora']) > this.now() };
  }
  private span(n: unknown, unit: unknown) { return `${n} ${unit === 'dias' ? 'día' : 'hora'}${n === 1 ? '' : 's'}`; }
  private store(l: Rec): Rec {
    const zone = DISTRITOS.get(String(l['ubigeo'])); const brand = this.find('marcas', l['marcaId']); const own = !!l['horarioPropio']; const point = l['ubicacion'] as { lat: number; lng: number } | null;
    return {
      ...l, ...zone, departamentoId: Number(String(l['ubigeo']).slice(0, 2)) || null, latitud: point?.lat ?? null, longitud: point?.lng ?? null, marca: brand?.['nombre'] ?? null, marcaImagen: brand?.['imagen'] ?? null, marcaInactiva: this.brandOff(l),
      horarioTexto: scheduleText(own ? l['horario'] : brand?.['horario']) || null, horarioOrigen: own ? 'Propio del local' : 'El de la marca', beneficioIds: this.tables.beneficios.filter(b => this.scope(b).some(x => x.id === l.id)).map(b => b.id),
    };
  }
  private brandOff(r: Rec) { return !this.find('marcas', r['marcaId'])?.['estado']; }
  private benefit(b: Rec): Rec {
    const v = b['valorBeneficio']; const faltantes = missingFields(this.benefitDef, b);
    return {
      ...b, faltantes, informacion: faltantes.length ? 'incompleta' : 'completa', marcaInactiva: this.brandOff(b), catalogo: this.name('catalogos', b['catalogoId']), categoria: this.name('categorias', b['categoriaId']), marca: this.name('marcas', b['marcaId']),
      localizacion: (b['localizacionIds'] as number[]).map(i => LOCALIZACIONES[i - 1]?.nombre ?? String(i)), tipoBeneficioTexto: TIPOS_BENEFICIO.find(x => x.value === b['tipoBeneficio'])?.label,
      tipoCanjeTexto: TIPOS_CANJE.find(x => x.value === b['tipoCanje'])?.label ?? null, alcance: this.scope(b).map(l => l.id), locales: this.scopeText(b), webMarca: this.find('marcas', b['marcaId'])?.['web'] ?? null, precio: this.price(b),
      vigenciaTexto: b['vigenciaCupon'] ? this.span(b['vigenciaCupon'], b['vigenciaUnidad']) : null, valor: b['tipoBeneficio'] === 'porcentaje' ? `${v} %` : b['tipoBeneficio'] === 'monto' ? `S/ ${Number(v).toFixed(2)}` : b['tipoBeneficio'] === '2x1' || b['tipoBeneficio'] === '3x2' ? b['tipoBeneficio'] : null,
      etiqueta: offerLabel(b, this.tables.programa[0]['etiquetaDescuento'], soles), ahorro: savings(b), precioSugerido: priceOff(b) ? soles(suggestedPrice(b)!) : null, precioDescuento: b['tipoBeneficio'] === 'regalo' && b['precioRegular'] ? 0 : b['precioDescuento'],
    };
  }
  /** Como lo lee el participante: «S/ 65.00 (regular S/ 83.20)» o «GRATIS». */
  private price(b: Rec): string | null {
    const regular = b['precioRegular']; const sale = b['tipoBeneficio'] === 'regalo' ? 0 : b['precioDescuento'];
    if (!regular) return null; if (sale === null || sale === undefined) return soles(regular);
    return `${sale === 0 ? 'GRATIS' : soles(sale)} (regular ${soles(regular)})`;
  }
  private who(v: Visit) { const p = this.find('participantes', v.p); return { participanteId: v.p, participante: p ? `${p['nombres']} ${p['apellidoPaterno']}` : null, documento: p?.['nroDocumento'], vin: p?.['vin'] ?? null, usuario: p?.['usuario'], nombres: p?.['nombres'], apellidos: p?.['apellidoPaterno'], email: p?.['email'], identificador: `P-${String(v.p).padStart(5, '0')}`, segmento: this.name('catalogos', p?.['catalogoId']), estadoTexto: p?.['estado'] ? 'Activo' : 'Inactivo' }; }
  private promo(id: number) { const b = this.find('beneficios', id); return { promocionId: id, promocion: b?.['titulo'], categoria: this.name('categorias', b?.['categoriaId']), marca: this.name('marcas', b?.['marcaId']), marcaId: b?.['marcaId'], subvencionado: !!b?.['subvencionado'] }; }
  private redemption(c: Redemption, i: number, spend: boolean): Rec {
    const b = this.find('beneficios', c.b); const v = Number(b?.['valorBeneficio'] ?? 0); const promo = this.promo(c.b);
    const raw = b?.['tipoBeneficio'] === 'porcentaje' ? (c.consumo * v) / 100 : b?.['tipoBeneficio'] === 'monto' ? v : c.consumo * 0.15;
    const descuento = Math.round(Math.min(raw, c.consumo, Number(b?.['tope'] ?? Infinity) || Infinity) * 100) / 100;
    const base = { id: i + 1, ...this.who(c), ...promo, cupon: c.cupon, dispositivo: c.dispositivo, fecha: c.fecha, hora: c.hora, anio: year(c.fecha), mes: month(c.fecha) };
    if (!spend) return { ...base, montoCupon: descuento, operador: 'Web' };
    return { ...base, local: (this.tables.locales.find(l => l['marcaId'] === promo.marcaId)?.['nombre'] as string | undefined) ?? 'Web', monto: c.consumo, porcentaje: Math.round((descuento / c.consumo) * 1000) / 10, descuento, total: Math.round((c.consumo - descuento) * 100) / 100 };
  }
  private visited(): Rec[] {
    const m = new Map<string, Visit & { n: number }>();
    for (const v of this.events.visitas) { const k = `${v.p}|${v.b}|${v.fecha.slice(0, 7)}`; const x = m.get(k); if (x) { x.n++; x.fecha = v.fecha; } else m.set(k, { ...v, n: 1 }); }
    return [...m.values()].map((v, i) => ({ id: i + 1, ...this.who(v), ...this.promo(v.b), visitas: v.n, fecha: v.fecha, anio: year(v.fecha), mes: month(v.fecha) }));
  }
  private accesses(): Rec[] {
    const m = new Map<string, Visit & { n: number }>();
    for (const v of this.events.visitas) { const k = `${v.p}|${v.fecha}`; const x = m.get(k); if (x) x.n++; else m.set(k, { ...v, n: 1 }); }
    return [...m.values()].map((v, i) => ({ id: i + 1, ...this.who(v), dispositivo: v.dispositivo, accesos: v.n, fecha: v.fecha }));
  }
  private participants(): Rec[] {
    const last = <T extends Visit>(l: T[]) => { const m = new Map<number, { n: number; v: T }>(); for (const v of l) m.set(v.p, { n: (m.get(v.p)?.n ?? 0) + 1, v }); return m; };
    const vis = last(this.events.visitas); const red = last(this.events.canjes);
    const vins = new Map(this.tables.vin.map(x => [x['vin'], x.id]));
    return this.tables.participantes.map(p => {
      const v = vis.get(p.id); const c = red.get(p.id); const pv = v && this.promo(v.v.b); const pc = c && this.promo(c.v.b); const f = p['fechaRegistro'] as string;
      return {
        ...p, catalogo: this.name('catalogos', p['catalogoId']), vinId: vins.get(p['vin']) ?? null, estadoTexto: p['estado'] ? 'Activo' : 'Inactivo', anioCrea: year(f), mesCrea: month(f), visitas: v?.n ?? 0, anioVisita: year(v?.v.fecha), mesVisita: month(v?.v.fecha), categoriaVisita: pv?.categoria ?? null, marcaVisita: pv?.marca ?? null,
        canjes: c?.n ?? 0, anioCanje: year(c?.v.fecha), mesCanje: month(c?.v.fecha), categoriaCanje: pc?.categoria ?? null, marcaCanje: pc?.marca ?? null,
      };
    });
  }

  // Las situaciones sirven al filtro del listado y a los avisos del Dashboard: el número del aviso es el del listado que abre.
  private recentlyRedeemed() { const from = addDays(this.today, -30); return new Set(this.events.canjes.filter(c => c.fecha > from).map(c => c.b)); }
  private campaign(b: Rec) {
    const end = b['finCampania'] as string;
    return end < this.today ? 'vencida' : (b['inicioCampania'] as string) > this.today ? 'programada' : end <= addDays(this.today, 30) ? 'por-vencer' : 'vigente';
  }
  private benefitStatus(b: Rec, used: Set<number>): string[] {
    const campaign = this.campaign(b); const off = this.brandOff(b); const live = !!b['estado'] && !off && ['vigente', 'por-vencer'].includes(campaign);
    return [campaign, ...(live && b['canjeable'] && !used.has(b.id) ? ['sin-canjes'] : []), ...(b['estado'] && off ? ['oculta'] : []), ...(priceOff(b) ? ['precio-revisar'] : [])];
  }
  private couponStatus(c: Rec) {
    const left = 1 - Number(c['usos']) / Number(c['limite']);
    return c['anulado'] ? 'anulado' : (c['vence'] as string) < this.today ? 'vencido' : left <= 0 ? 'agotado' : left <= 0.2 ? 'por-agotarse' : 'disponible';
  }
  /** Lo que conviene atender hoy, solo de los módulos que la persona puede ver. */
  alerts(canSee: (module: string) => boolean): { tipo: string; total: number }[] {
    const count = (module: string, tipo: string, test: (r: Rec) => boolean) => ({ tipo, total: canSee(module) ? this.rows(module).filter(test).length : 0 });
    const is = (s: string) => (r: Rec) => (r['situacion'] as string[]).includes(s);
    return [
      count('beneficios', 'campanias-por-vencer', r => is('por-vencer')(r) && !!r['estado']), count('reutilizables', 'cupones-por-agotarse', r => r['disponibilidad'] === 'por-agotarse'),
      count('beneficios', 'beneficios-sin-canjes', is('sin-canjes')), count('beneficios', 'beneficios-incompletos', r => r['informacion'] === 'incompleta' && !!r['estado']), count('eventos', 'sorteos-pendientes', r => r['situacion'] === 'por-sortear' && !!r['estado']), count('marcas', 'marcas-sin-logo', r => !r['conLogo'] && !!r['estado']),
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
    const v = this.events.visitas.filter(x => inside(x.fecha)); const c = this.events.canjes.filter(x => inside(x.fecha));
    return { visitas: v.length, activos: new Set(v.map(x => x.p)).size, beneficios: c.length, descuento: this.cents(c.reduce((a, x) => a + this.discount(x), 0)), participantes: this.tables.participantes.filter(p => inside(p['fechaRegistro'])).length };
  }
  private discount(c: Redemption) { return Number(this.redemption(c, 0, false)['montoCupon']); }
  private cents(n: number) { return Math.round(n * 100) / 100; }
  daily(ym: string) {
    const prev = addMonths(`${ym}-01`, -1).slice(0, 7); const now = this.dashboard(ym); const n = now.dias.length;
    const { dias: _, ...before } = this.dashboard(prev);
    return { ...now, anterior: Object.fromEntries(Object.entries(before).map(([k, v]) => [k, v.slice(0, n)])) };
  }
  /** Embudo, rankings y horarios del mes. */
  breakdown(ym: string) {
    const v = this.events.visitas.filter(x => x.fecha.startsWith(ym)); const c = this.events.canjes.filter(x => x.fecha.startsWith(ym));
    const rank = (key: (x: Redemption) => string | null) => { const m = new Map<string, number>(); for (const x of c) { const k = key(x) ?? 'Sin dato'; m.set(k, (m.get(k) ?? 0) + 1); } return [...m].map(([nombre, canjes]) => ({ nombre, canjes })).sort((a, b) => b.canjes - a.canjes || a.nombre.localeCompare(b.nombre, 'es')); };
    const visits = new Map<number, number>(); for (const x of v) visits.set(x.b, (visits.get(x.b) ?? 0) + 1);
    const FIRST = 8; const horas = Array.from({ length: 7 }, () => Array<number>(14).fill(0));
    for (const x of v) { const h = Number(x.hora.slice(0, 2)) - FIRST; if (h >= 0 && h < 14) horas[(new Date(x.fecha + 'T00:00:00Z').getUTCDay() + 6) % 7][h]++; }
    return {
      embudo: { registrados: this.tables.participantes.filter(p => (p['fechaRegistro'] as string).slice(0, 7) <= ym).length, visitaron: new Set(v.map(x => x.p)).size, canjearon: new Set(c.map(x => x.p)).size },
      beneficios: rank(x => String(x.b)).slice(0, 10).map(r => { const p = this.promo(Number(r.nombre)); return { id: Number(r.nombre), titulo: p.promocion, marca: p.marca, canjes: r.canjes, visitas: visits.get(Number(r.nombre)) ?? 0 }; }),
      categorias: rank(x => this.promo(x.b).categoria), catalogos: rank(x => this.name('catalogos', this.find('participantes', x.p)?.['catalogoId'])),
      horas: { desde: FIRST, dias: horas },
    };
  }
  dashboard(ym: string) {
    const by = (dates: string[]) => { const n = this.daysOf(ym); const out = Array<number>(n).fill(0); for (const d of dates) if (d.startsWith(ym)) { const i = Number(d.slice(8, 10)) - 1; if (i < n) out[i]++; } return out; };
    const participantes = by(this.tables.participantes.map(p => p['fechaRegistro'] as string)); const beneficios = by(this.events.canjes.map(c => c.fecha)); const visitas = by(this.events.visitas.map(v => v.fecha));
    const activos = Array.from(participantes, () => new Set<number>()); const descuento = participantes.map(() => 0); const at = (d: string) => Number(d.slice(8, 10)) - 1;
    for (const v of this.events.visitas) if (v.fecha.startsWith(ym)) activos[at(v.fecha)]?.add(v.p);
    for (const c of this.events.canjes) if (c.fecha.startsWith(ym) && at(c.fecha) < descuento.length) descuento[at(c.fecha)] += this.discount(c);
    return { dias: participantes.map((_, i) => i + 1), participantes, beneficios, visitas, activos: activos.map(s => s.size), descuento: descuento.map(n => this.cents(n)) };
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
