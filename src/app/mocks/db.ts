import { todayIso } from '@zonacards/ui/core';
import { moduleById } from '../core/access/modules';
import { TIPOS_BENEFICIO, TIPOS_CANJE } from '../features/beneficios/beneficios.def';
import { Events, LOCALIZACIONES, Rec, Redemption, Tables, Visit, seedEvents, seedTables } from './seed';

const KEY = 'demo-db-v1';
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const year = (d?: string) => (d ? Number(d.slice(0, 4)) : null);
const month = (d?: string) => (d ? MONTHS[Number(d.slice(5, 7)) - 1] : null);

/** Base en memoria. Los cambios duran lo que la pestaña (sessionStorage); las visitas y canjes se regeneran con la semilla. */
export class DemoDb {
  readonly today: string;
  tables: Tables;
  readonly events: Events;
  constructor(zone: string, private readonly storage: Storage | null) {
    this.today = todayIso(zone);
    const saved = this.load();
    const seed = seedTables(this.today);
    this.events = seedEvents(seed, this.today);
    this.tables = saved ?? seed;
  }
  private load(): Tables | null {
    try { const v = JSON.parse(this.storage?.getItem(KEY) ?? 'null') as { today: string; tables: Tables } | null; return v?.today === this.today ? v.tables : null; } catch { return null; }
  }
  save() { try { this.storage?.setItem(KEY, JSON.stringify({ today: this.today, tables: this.tables })); } catch { /* sin espacio: los cambios duran hasta recargar */ } }

  find(t: keyof Tables, id: unknown) { return this.tables[t].find(x => x.id === Number(id)); }
  private name(t: keyof Tables, id: unknown, k = 'nombre') { return (this.find(t, id)?.[k] as string | undefined) ?? null; }
  nextId(t: keyof Tables) { return Math.max(0, ...this.tables[t].map(x => x.id)) + 1; }

  lookup(name: string): { value: number; label: string }[] | null {
    const list = (rows: readonly Rec[], k = 'nombre') => rows.map(x => ({ value: x.id, label: String(x[k]) }));
    if (name === 'localizaciones') return LOCALIZACIONES.map(l => ({ value: l.id, label: l.nombre }));
    if (name === 'beneficios') return this.tables.beneficios.map(b => ({ value: b.id, label: `${b['titulo']} (${this.name('marcas', b['marcaId'])})` }));
    if (name === 'catalogos' || name === 'categorias' || name === 'marcas' || name === 'roles') return list(this.tables[name]);
    return null;
  }

  /** Tabla que guarda un módulo, si es editable. */
  tableOf(module: string): keyof Tables | null { return module in this.tables ? (module as keyof Tables) : module === 'participantes-carga' ? 'participantes' : null; }

  /** Filas de un módulo con los nombres de sus relaciones ya resueltos. */
  rows(module: string): Rec[] {
    const t = this.tables; const count = (k: string, id: number) => t.beneficios.filter(b => b[k] === id).length;
    switch (module) {
      case 'catalogos': return t.catalogos.map(c => ({ ...c, beneficios: count('catalogoId', c.id) }));
      case 'categorias': return t.categorias.map(c => ({ ...c, catalogos: (c['catalogoIds'] as number[]).map(i => this.name('catalogos', i)) }));
      case 'marcas': return t.marcas.map(m => ({ ...m, beneficios: count('marcaId', m.id) }));
      case 'locales': return t.locales.map(l => ({ ...l, marca: this.name('marcas', l['marcaId']) }));
      case 'vin': case 'banners': return t[module].map(x => ({ ...x, catalogo: this.name('catalogos', x['catalogoId']) }));
      case 'eventos': return t.eventos;
      case 'beneficios': return t.beneficios.map(b => this.benefit(b));
      case 'reutilizables': return t.reutilizables.map(c => ({ ...c, beneficio: this.name('beneficios', c['beneficioId'], 'titulo') }));
      case 'precarga': return t.precarga.map(c => ({ ...c, beneficio: this.name('beneficios', c['beneficioId'], 'titulo'), situacionTexto: ({ disponible: 'Disponible', canjeado: 'Canjeado', vencido: 'Vencido' } as Record<string, string>)[String(c['situacion'])] }));
      case 'participantes': case 'reporte-participantes': return this.participants();
      case 'usuarios': return t.usuarios.map(u => ({ id: u.id, nombre: u['nombre'], correo: u['correo'], rolId: u['rolId'], rol: this.name('roles', u['rolId']), estado: u['estado'], ultimoIngreso: u['ultimoIngreso'] }));
      case 'roles': return t.roles.map(r => ({ ...r, usuarios: t.usuarios.filter(u => u['rolId'] === r.id).length, modulos: Object.keys(r['permisos'] as object).length }));
      case 'menus': return t.menus;
      case 'reporte-consumos': return this.events.canjes.map((c, i) => this.redemption(c, i, true));
      case 'reporte-canjes': case 'reporte-canjeados': return this.events.canjes.map((c, i) => this.redemption(c, i, false));
      case 'reporte-visitados': return this.visited();
      case 'reporte-visitas': return this.accesses();
      case 'reporte-intentos': return this.events.intentos;
      default: return [];
    }
  }
  private benefit(b: Rec): Rec {
    const v = b['valorBeneficio'];
    return {
      ...b, catalogo: this.name('catalogos', b['catalogoId']), categoria: this.name('categorias', b['categoriaId']), marca: this.name('marcas', b['marcaId']),
      localizacion: (b['localizacionIds'] as number[]).map(i => LOCALIZACIONES[i - 1]?.nombre ?? String(i)), tipoBeneficioTexto: TIPOS_BENEFICIO.find(x => x.value === b['tipoBeneficio'])?.label,
      tipoCanjeTexto: TIPOS_CANJE.find(x => x.value === b['tipoCanje'])?.label ?? null, valor: b['tipoBeneficio'] === 'porcentaje' ? `${v} %` : b['tipoBeneficio'] === 'monto' ? `S/ ${Number(v).toFixed(2)}` : b['tipoBeneficio'] === '2x1' ? '2x1' : 'Regalo',
    };
  }
  private who(v: Visit) { const p = this.find('participantes', v.p); return { documento: p?.['nroDocumento'], vin: p?.['vin'] ?? null, usuario: p?.['usuario'], nombres: p?.['nombres'], apellidos: p?.['apellidoPaterno'], email: p?.['email'], identificador: `P-${String(v.p).padStart(5, '0')}`, segmento: this.name('catalogos', p?.['catalogoId']), estadoTexto: p?.['estado'] ? 'Activo' : 'Inactivo' }; }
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
    return this.tables.participantes.map(p => {
      const v = vis.get(p.id); const c = red.get(p.id); const pv = v && this.promo(v.v.b); const pc = c && this.promo(c.v.b); const f = p['fechaRegistro'] as string;
      return {
        ...p, estadoTexto: p['estado'] ? 'Activo' : 'Inactivo', anioCrea: year(f), mesCrea: month(f), visitas: v?.n ?? 0, anioVisita: year(v?.v.fecha), mesVisita: month(v?.v.fecha), categoriaVisita: pv?.categoria ?? null, marcaVisita: pv?.marca ?? null,
        canjes: c?.n ?? 0, anioCanje: year(c?.v.fecha), mesCanje: month(c?.v.fecha), categoriaCanje: pc?.categoria ?? null, marcaCanje: pc?.marca ?? null,
      };
    });
  }

  dashboard(ym: string) {
    const by = (dates: string[]) => { const n = this.daysOf(ym); const out = Array<number>(n).fill(0); for (const d of dates) if (d.startsWith(ym)) { const i = Number(d.slice(8, 10)) - 1; if (i < n) out[i]++; } return out; };
    const participantes = by(this.tables.participantes.map(p => p['fechaRegistro'] as string)); const beneficios = by(this.events.canjes.map(c => c.fecha)); const visitas = by(this.events.visitas.map(v => v.fecha));
    return { dias: participantes.map((_, i) => i + 1), participantes, beneficios, visitas };
  }
  /** El mes en curso llega hasta hoy. */
  private daysOf(ym: string) { return this.today.startsWith(ym) ? Number(this.today.slice(8, 10)) : new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate(); }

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
