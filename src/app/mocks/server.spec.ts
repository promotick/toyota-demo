import { moduleById } from '../core/access/modules';
import { ALERTS } from '../features/dashboard/dashboard.model';
import { toXlsx } from '@zonacards/ui/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { MODULES } from '../core/access/modules';
import { ProgramConfig } from '../core/config/program-config';
import toyota from '../../../public/config/program.json';
import { listArchive } from './archive';
import { DemoDb } from './db';
import { DEMO_USERS } from './demo-users';
import { seedEvents, seedTables } from './seed';
import { DemoServer } from './server';

const program = toyota as unknown as ProgramConfig;
class Mem { private m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } setItem(k: string, v: string) { this.m.set(k, v); } removeItem(k: string) { this.m.delete(k); } }
let store: Storage; let server: DemoServer;
const user = (rol: string) => DEMO_USERS.find(u => u.rol === rol)!;

async function call(method: string, path: string, body?: unknown, csrf = 'tk') {
  const form = body instanceof FormData;
  const headers: Record<string, string> = { 'X-XSRF-TOKEN': csrf };
  if (body && !form) headers['content-type'] = 'application/json';
  // El FormData de la prueba y el de Request pueden ser de entornos distintos: se entrega tal cual.
  const req = form ? ({ method, url: 'http://localhost/api' + path, headers: new Headers({ ...headers, 'content-type': 'multipart/form-data' }), formData: async () => body } as unknown as Request)
    : new Request('http://localhost/api' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const res = await server.handle(req); const text = await res.clone().text();
  let data: any = null; try { data = JSON.parse(text); } catch { /* archivo o vacío */ }
  return { status: res.status, data };
}
const login = (rol: string) => call('POST', '/auth/ingresar', { correo: user(rol).correo, clave: user(rol).clave });

beforeEach(() => { store = new Mem() as unknown as Storage; server = new DemoServer(program, new DemoDb('America/Lima', store), store, () => 'tk'); });

describe('sesión', () => {
  it('sin sesión responde 401 y sin token CSRF 403', async () => {
    expect((await call('GET', '/opciones/marcas')).status).toBe(401);
    expect((await call('POST', '/auth/ingresar', {}, 'otro')).status).toBe(403);
  });
  it('no revela si el correo existe y limita los intentos', async () => {
    const a = await call('POST', '/auth/ingresar', { correo: user('Consulta').correo, clave: 'x' });
    const b = await call('POST', '/auth/ingresar', { correo: 'nadie@example.com', clave: 'x' });
    expect(a).toEqual(b);
    for (let i = 0; i < 3; i++) await call('POST', '/auth/ingresar', { correo: 'a', clave: 'b' });
    expect((await login('Consulta')).status).toBe(429);
  });
  it('nunca devuelve contraseñas', async () => {
    await login('Administrador');
    const r = await call('POST', '/seguridad/usuarios/listar', { start: 0, length: 10 });
    expect(r.data.recordsTotal).toBe(4);
    expect(JSON.stringify(r.data)).not.toContain('clave');
  });
});

describe('permisos en el servidor', () => {
  for (const u of DEMO_USERS) {
    it(`${u.rol}: cada módulo se lista solo con permiso de ver`, async () => {
      const s = (await login(u.rol)).data;
      for (const m of MODULES.filter(x => x.acciones.includes('ver') && x.id !== 'imagenes' && x.id !== 'participantes-carga')) {
        const r = await call('POST', `${m.path}/${m.id === 'categorias' ? 'listar-categorias' : 'listar'}`, { start: 0, length: 5 });
        expect([m.id, r.status]).toEqual([m.id, s.permisos[m.id]?.includes('ver') ? 200 : 403]);
      }
    });
  }
  it('Consulta no crea, no edita y no importa', async () => {
    await login('Consulta');
    expect((await call('POST', '/administracion/catalogos/guardar', { nombre: 'X' })).status).toBe(403);
    expect((await call('POST', '/administracion/catalogos/guardar', { id: 1, nombre: 'X' })).status).toBe(403);
    expect((await call('POST', '/administracion/catalogos/actualizar-estado', { id: 1, estado: 0 })).status).toBe(403);
    expect((await call('POST', '/beneficios/subir-excel', new FormData())).status).toBe(403);
    expect((await call('GET', '/reportes/consumos/descargar-excel')).status).toBe(200);
  });
  it('un administrador no puede dejarse fuera', async () => {
    await login('Administrador');
    expect((await call('POST', '/seguridad/usuarios/actualizar-estado', { id: 1, estado: 0 })).status).toBe(409);
    const r = await call('POST', '/seguridad/roles/guardar', { id: 1, nombre: 'Administrador', permisos: { banners: ['ver'] } });
    expect(r.status).toBe(422); expect(r.data.campos.permisos).toBeTruthy();
  });
  it('un endpoint desconocido se rechaza', async () => { await login('Administrador'); expect((await call('POST', '/beneficios/borrar-todo', {})).status).toBe(404); });
});

describe('datos', () => {
  beforeEach(async () => { await login('Administrador'); });
  it('valida, guarda, evita duplicados y persiste', async () => {
    expect((await call('POST', '/administracion/catalogos/guardar', { nombre: ' ' })).data.campos.nombre).toBeTruthy();
    expect((await call('POST', '/administracion/catalogos/guardar', { nombre: 'CLIENTES' })).data.campos.nombre).toContain('Ya existe');
    const r = await call('POST', '/administracion/catalogos/guardar', { nombre: 'Aliados', estado: false, intruso: 1 });
    expect(r.status).toBe(201);
    const again = new DemoDb('America/Lima', store).find('catalogos', r.data.id)!;
    expect(again).toEqual({ id: r.data.id, nombre: 'Aliados', estado: true });
  });
  it('busca sin tildes, filtra y pagina', async () => {
    const r = (await call('POST', '/beneficios/listar', { start: 0, length: 3, busqueda: 'cafe', filtros: {}, orden: { campo: 'titulo', desc: false } })).data;
    expect(r.data.length).toBe(3); expect(r.recordsFiltered).toBeGreaterThan(3); expect(r.recordsTotal).toBe(26);
    const f = (await call('POST', '/beneficios/listar', { start: 0, length: 50, filtros: { marcaId: '5' } })).data;
    expect(f.data.every((x: any) => x.marca === 'Spa Serena')).toBe(true);
  });
  it('el dashboard cuadra con el reporte de canjes', async () => {
    const m = new DemoDb('America/Lima', store).today.slice(0, 7);
    const d = (await call('GET', `/obtenerDashboard/${m}`)).data;
    const r = (await call('POST', '/reportes/canjes/listar', { start: 0, length: 1, filtros: { periodo: `${m}-01~${m}-28` } })).data;
    const g = (await call('GET', `/obtenerGraficoVisitas/${m}`)).data;
    expect(g.beneficios.reduce((a: number, b: number) => a + b, 0)).toBe(d.beneficios);
    expect(g.beneficios.slice(0, 28).reduce((a: number, b: number) => a + b, 0)).toBe(r.recordsFiltered);
  });
  it('el dashboard compara el mismo tramo y sus partes cuadran', async () => {
    const today = new DemoDb('America/Lima', store).today; const m = today.slice(0, 7);
    const t = (await call('GET', `/obtenerDashboard/${m}`)).data; const g = (await call('GET', `/obtenerGraficoVisitas/${m}`)).data; const d = (await call('GET', `/obtenerDetalleDashboard/${m}`)).data;
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    expect(Number(t.anterior.hasta.slice(8))).toBeLessThanOrEqual(Number(today.slice(8)) === new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).getUTCDate() ? 31 : Number(today.slice(8)));
    for (const k of ['visitas', 'beneficios', 'participantes']) expect(sum(g[k])).toBe(t[k]);
    expect(sum(g.descuento)).toBeCloseTo(t.descuento, 1); expect(g.anterior.visitas.length).toBeLessThanOrEqual(g.dias.length);
    expect(sum(d.categorias.map((x: any) => x.canjes))).toBe(t.beneficios); expect(sum(d.catalogos.map((x: any) => x.canjes))).toBe(t.beneficios); expect(sum(d.horas.dias.flat())).toBe(t.visitas);
    expect(d.embudo.visitaron).toBe(t.activos); expect(d.embudo.canjearon).toBeLessThanOrEqual(d.embudo.visitaron); expect(d.embudo.visitaron).toBeLessThanOrEqual(d.embudo.registrados);
  });
  it('los totales de cada reporte salen de todo el resultado filtrado y cuadran entre reportes', async () => {
    const m = new DemoDb('America/Lima', store).today.slice(0, 7); const periodo = `${m}-01~${m}-31`;
    const list = async (path: string, filtros: object = { periodo }, length = 1) => (await call('POST', `/reportes/${path}/listar`, { start: 0, length, filtros })).data;
    const dash = (await call('GET', `/obtenerDashboard/${m}`)).data;
    const [canjes, consumos, canjeados, visitados, visitas] = await Promise.all(['canjes', 'consumos', 'beneficios-canjeados', 'beneficios-visitados', 'visitas'].map(p => list(p)));
    expect(canjes.data.length).toBe(1);
    expect([canjes, consumos, canjeados].map(x => x.totales.registros)).toEqual(Array(3).fill(dash.beneficios));
    expect(canjes.totales.montoCupon).toBeCloseTo(dash.descuento, 2); expect(consumos.totales.descuento).toBeCloseTo(dash.descuento, 2);
    expect(consumos.totales.monto - consumos.totales.descuento).toBeCloseTo(consumos.totales.total, 1);
    expect([visitados.totales.visitas, visitas.totales.accesos]).toEqual([dash.visitas, dash.visitas]); expect(visitas.totales.participantes).toBe(dash.activos);
    expect((await call('POST', '/beneficios/lista/listar', { start: 0, length: 1 })).data?.totales).toBeUndefined();
  });
  it('cada aviso tiene el mismo número que el listado que abre y respeta el rol', async () => {
    const alerts = (await call('GET', '/obtenerAvisosDashboard')).data as { tipo: string; total: number }[];
    expect(alerts.length).toBe(4);
    for (const a of alerts) {
      const x = ALERTS[a.tipo]; const filtros = Object.fromEntries(Object.entries(x.query).map(([k, v]) => [k.slice(2), v]));
      expect((await call('POST', `${moduleById(x.module).path}/listar`, { start: 0, length: 1, filtros })).data.recordsFiltered).toBe(a.total);
    }
  });
  it('con validar=1 revisa el Excel y las imágenes sin guardar', async () => {
    const count = async () => (await call('POST', '/administracion/vin/listar', { start: 0, length: 1, filtros: {} })).data.recordsTotal;
    const file = () => { const f = new FormData(); f.append('excelfile', new File([toXlsx([['VIN *', 'ID catálogo *'], ['JTDBR32E720123499', 1], ['CORTO', 1]])], 'a.xlsx')); return f; };
    const before = await count(); const review = file(); review.append('validar', '1');
    expect((await call('POST', '/administracion/vin/subir-excel', review)).data).toMatchObject({ correctos: 1, conError: 1, guardado: false });
    expect(await count()).toBe(before);
    expect((await call('POST', '/administracion/vin/subir-excel', file())).data).toMatchObject({ correctos: 1, conError: 1, guardado: true });
    expect(await count()).toBe(before + 1);
    const imagen = async () => (await call('GET', '/beneficios/1')).data.imagen; const old = await imagen();
    const img = new FormData(); img.append('archivo', new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])], '1.png')); img.append('validar', '1');
    expect((await call('POST', '/beneficios/carga-imagenes/cargar-archivo-imagen', img)).data).toMatchObject({ resultados: [{ ok: true, mensaje: 'Lista' }], guardado: false });
    expect(await imagen()).toBe(old);
  });
  it('cambia el estado de varios: lo que falla vuelve con su motivo y no detiene al resto', async () => {
    const r = await call('POST', '/seguridad/usuarios/actualizar-estados', { ids: [1, 2, 3, 3, 99], estado: 0 });
    expect(r.data.actualizados).toEqual([2, 3]); expect(r.data.errores.map((e: any) => e.id)).toEqual([1, 99]);
    expect((await call('GET', '/seguridad/usuarios/2/historial')).data[0].accion).toBe('desactivar');
    expect((await call('POST', '/seguridad/usuarios/actualizar-estados', { ids: [], estado: 0 })).status).toBe(400);
    expect((await call('POST', '/administracion/vin/actualizar-estados', { ids: Array.from({ length: 501 }, (_, i) => i + 1), estado: 0 })).status).toBe(422);
  });
  it('Consulta no cambia estados en bloque', async () => { await login('Consulta'); expect((await call('POST', '/beneficios/marcas/actualizar-estados', { ids: [1], estado: 0 })).status).toBe(403); });
  it('relacionados: el total es el del listado filtrado y respeta los permisos', async () => {
    const get = async (p: string) => (await call('GET', p + '/relacionados')).data as { grupo: string; total: number; registros: any[] }[];
    const rol = await get('/seguridad/roles/2'); expect(rol[0]).toMatchObject({ grupo: 'usuarios', total: 2 });
    const marca = await get('/beneficios/marcas/4'); const n = (g: string) => marca.find(x => x.grupo === g)!.total;
    expect(n('locales')).toBe((await call('POST', '/beneficios/locales/listar', { length: 1, filtros: { marcaId: '4' } })).data.recordsFiltered);
    expect(n('beneficios')).toBe((await call('GET', '/beneficios/marcas/4')).data.beneficios); expect(marca.every(g => g.registros.length <= 5)).toBe(true);
    const vin = (await call('GET', '/participantes/7')).data.vinId; expect((await get('/administracion/vin/' + vin))[0].registros[0].id).toBe(7);
    expect((await get('/seguridad/usuarios/1'))[0].grupo).toBe('cambios');
    // La ficha de un beneficio no dice quién canjeó.
    expect(JSON.stringify((await get('/beneficios/4')).find(g => g.grupo === 'reporte-canjes'))).not.toMatch(/"P-\d|participante/);
    expect((await call('GET', '/seguridad/menus/1/relacionados')).status).toBe(404);
    await login('Consulta'); expect((await call('GET', '/seguridad/roles/2/relacionados')).status).toBe(403);
  });
  it('desactivar avisa qué depende del registro y solo lo cambia si se pide', async () => {
    const marca = async () => (await call('GET', '/beneficios/marcas/4')).data.estado; const activos = async () => (await call('POST', '/beneficios/listar', { length: 100, filtros: { marcaId: '4' } })).data.data.filter((b: any) => b.estado).length;
    const n = await activos(); expect(n).toBeGreaterThan(0);
    const impacto = (await call('POST', '/beneficios/marcas/impacto-estado', { ids: [4] })).data; expect(impacto.find((x: any) => x.modulo === 'beneficios').total).toBe(n);
    expect((await call('POST', '/beneficios/marcas/actualizar-estado', { id: 4, estado: 0, incluir: ['usuarios'] })).status).toBe(422); expect(await marca()).toBeTruthy();
    await call('POST', '/beneficios/marcas/actualizar-estado', { id: 4, estado: 0 }); expect(await activos()).toBe(n);
    await call('POST', '/beneficios/marcas/actualizar-estado', { id: 4, estado: 1 });
    await call('POST', '/beneficios/marcas/actualizar-estados', { ids: [4], estado: 0, incluir: ['beneficios'] }); expect(await activos()).toBe(0); expect(await marca()).toBeFalsy();
    await login('Consulta'); expect((await call('POST', '/beneficios/marcas/impacto-estado', { ids: [4] })).status).toBe(403);
  });
  it('encuentra participantes por documento y canjes por su cupón', async () => {
    expect((await call('POST', '/participantes/listar', { busqueda: '00000240' })).data.recordsFiltered).toBe(1);
    const hits = (await call('POST', '/buscar', { texto: 'CUP-000300' })).data; expect(hits).toHaveLength(1); expect(hits[0]).toMatchObject({ modulo: 'reporte-canjes', id: 300 }); expect(hits[0].detalle).toContain('CUP-000300');
    // Por nombre de promoción se llega al beneficio, no a cada canje.
    expect((await call('POST', '/buscar', { texto: 'latte' })).data.every((h: any) => h.modulo !== 'reporte-canjes')).toBe(true);
  });
  it('nadie visita ni canjea un beneficio fuera de su campaña', async () => {
    const beneficios = (await call('POST', '/beneficios/listar', { length: 100 })).data.data as any[]; const canjes: any[] = [];
    for (let start = 0, total = 1; start < total; start += 100) { const p = (await call('POST', '/reportes/canjes/listar', { start, length: 100 })).data; total = p.recordsFiltered; canjes.push(...p.data); }
    expect(canjes.length).toBeGreaterThan(50); const by = new Map(beneficios.map(b => [b.id, b]));
    for (const c of canjes) { const b = by.get(c.promocionId); expect(c.fecha >= b.inicioCampania && c.fecha <= b.finCampania).toBe(true); }
  });
  it('la situación de una campaña sale de sus fechas y el filtro coincide con lo que se ve', async () => {
    const list = async (filtros: Record<string, string>) => (await call('POST', '/beneficios/listar', { length: 100, filtros })).data.data as any[];
    const all = await list({}); const today = new DemoDb('America/Lima', store).today;
    for (const s of ['programada', 'vigente', 'por-vencer', 'vencida']) { const some = await list({ situacion: s }); expect(some.length).toBeGreaterThan(0); expect(some.map(b => b.id)).toEqual(all.filter(b => b.campania === s).map(b => b.id)); }
    for (const b of all) expect([b.finCampania < today, b.inicioCampania > today]).toEqual([b.campania === 'vencida', b.campania === 'programada']);
    const aviso = (await call('GET', '/obtenerAvisosDashboard')).data.find((a: any) => a.tipo === 'campanias-por-vencer'); expect(aviso.total).toBe((await list({ situacion: 'por-vencer', estado: '1' })).length);
  });
  it('duplicar conserva las imágenes que no se cambiaron', async () => {
    const { id, ...b } = (await call('GET', '/beneficios/1')).data; const body = { ...b, inicioCampania: '2030-01-01', finCampania: '2030-02-01' };
    const r = await call('POST', '/beneficios/guardar', { ...body, copiaDe: { id, imagenes: ['imagen'] } }); expect(r.status).toBe(201);
    const copy = (await call('GET', '/beneficios/' + r.data.id)).data; expect(copy).toMatchObject({ titulo: b.titulo, imagen: b.imagen, imagenDetalle: null, campania: 'programada' });
    expect((await call('POST', '/beneficios/guardar', { ...body, copiaDe: { id: 9999, imagenes: [] } })).status).toBe(422);
  });
  it('hoy solo tiene lo que ya ocurrió y los cupones no cambian de número durante el día', () => {
    const today = '2026-12-22'; const at = (h: string) => seedEvents(seedTables(today), today, h); const noon = at('12:00'); const night = at('23:59');
    expect(noon.visitas.filter(v => v.fecha === today).every(v => v.hora <= '12:00')).toBe(true); expect(noon.canjes).toEqual(night.canjes.slice(0, noon.canjes.length)); expect(night.visitas.length).toBeGreaterThan(noon.visitas.length);
  });
  it('un local puede repetir nombre entre marcas, no dentro de la misma', async () => {
    const l = (await call('GET', '/beneficios/locales/1')).data; const body = { nombre: l.nombre.toUpperCase(), marcaId: l.marcaId, direccion: 'Calle 1', latitud: '-12.1', longitud: '-77.1' };
    expect((await call('POST', '/beneficios/locales/actualizar', body)).data.campos.nombre).toContain('ya tiene un local');
    expect((await call('POST', '/beneficios/locales/actualizar', { ...body, nombre: 'Sede nueva' })).status).toBe(201);
    expect((await call('POST', '/beneficios/locales/actualizar', { ...l, direccion: 'Otra' })).status).toBe(200);
  });
  it('la búsqueda global encuentra registros sin tildes y solo de lo que cada rol puede ver', async () => {
    const find = async (texto: string) => (await call('POST', '/buscar', { texto })).data as any[];
    expect(await find('latte')).toEqual([{ modulo: 'beneficios', id: 26, titulo: 'Latte de cortesía', detalle: 'Café Mirador', estado: true }]);
    expect((await find('clinica'))[0]).toMatchObject({ modulo: 'marcas', titulo: 'Clínica Sauce', estado: false });
    expect(await find('a')).toEqual([]);
    const many = await find('de'); for (const m of new Set(many.map(h => h.modulo))) expect(many.filter(h => h.modulo === m).length).toBeLessThanOrEqual(5);
    expect((await find('alex')).some(h => h.modulo === 'usuarios')).toBe(true);
    await login('Consulta'); expect((await find('alex')).some(h => h.modulo === 'usuarios')).toBe(false);
  });
  it('el historial anota quién cambió qué, sin repetir ni anotar lo que no cambió', async () => {
    const hist = async (p: string) => (await call('GET', p + '/historial')).data as any[];
    const { data: { id } } = await call('POST', '/administracion/catalogos/guardar', { nombre: 'Aliados' }); const cat = '/administracion/catalogos/' + id;
    await call('POST', '/administracion/catalogos/guardar', { id, nombre: 'Aliados' });
    expect((await hist(cat)).map(h => h.accion)).toEqual(['crear']);
    await call('POST', '/administracion/catalogos/guardar', { id, nombre: 'Socios' });
    for (const estado of [0, 0]) await call('POST', '/administracion/catalogos/actualizar-estado', { id, estado });
    const h = await hist(cat);
    expect(h.map(x => x.accion)).toEqual(['desactivar', 'editar', 'crear']);
    expect(h[1]).toMatchObject({ usuario: user('Administrador').nombre, cambios: [{ campo: 'nombre', antes: 'Aliados', despues: 'Socios' }] });
    // Las relaciones quedan con el nombre que tenían.
    const b = (await call('GET', '/administracion/banners/1')).data;
    await call('POST', '/administracion/banners/actualizar-banner', { ...b, catalogoId: 2 });
    await call('POST', '/administracion/catalogos/guardar', { id: 2, nombre: 'Otro nombre' });
    expect((await hist('/administracion/banners/1'))[0].cambios).toEqual([{ campo: 'catalogoId', antes: 'Clientes', despues: 'Clientes preferentes' }]);
  });
  it('todo historial de muestra va del más nuevo al más antiguo, termina en su alta y no pasa de hoy', async () => {
    const db = new DemoDb('America/Lima', store);
    for (const t of ['beneficios', 'participantes', 'marcas', 'usuarios'] as const) for (const r of db.tables[t]) {
      const h = db.history(t, r); const f = h.map(x => x.fecha);
      expect(h.at(-1)!.accion).toBe('crear'); expect(f).toEqual([...f].sort().reverse()); expect(f[0].slice(0, 10) <= db.today).toBe(true);
    }
  });
  it('el registro de cambios junta todos los módulos, filtra por persona y solo muestra lo que se puede ver', async () => {
    const list = async (filtros: object = {}) => (await call('POST', '/seguridad/cambios/listar', { start: 0, length: 100, filtros })).data;
    const before = (await list()).recordsFiltered;
    await call('POST', '/administracion/catalogos/guardar', { id: 1, nombre: 'Socios' });
    const all = await list(); expect(all.recordsFiltered).toBe(before + 1); const [top] = all.data;
    expect(top).toMatchObject({ accion: 'editar', modulo: 'catalogos', registro: 'Socios', registroId: 1, usuario: user('Administrador').nombre, cambios: [{ campo: 'nombre', antes: 'Clientes', despues: 'Socios' }] });
    expect(all.data.map((x: any) => x.fecha)).toEqual(all.data.map((x: any) => x.fecha).sort().reverse());
    // Una importación es una sola fila y no enlaza a un registro.
    expect((await list({ accion: 'importar' })).data).toMatchObject([{ registro: '12 VIN', registroId: null, modulo: 'vin' }, { registroId: null, modulo: 'precarga' }]);
    // La ficha de una persona cuenta lo mismo que el registro filtrado por ella, aunque cambie de nombre.
    const { data: u } = await call('GET', '/seguridad/usuarios/2'); await call('POST', '/seguridad/usuarios/guardar', { ...u, nombre: 'Otro Nombre' });
    const mine = (await list({ usuarioId: '2' })).recordsFiltered; const rel = (await call('GET', '/seguridad/usuarios/2/relacionados')).data;
    expect(mine).toBeGreaterThan(5); expect(rel.find((g: any) => g.grupo === 'cambios').total).toBe(mine);
    // Quien no ve un módulo tampoco ve sus cambios.
    const { data: r } = await call('GET', '/seguridad/roles/2'); await call('POST', '/seguridad/roles/guardar', { ...r, permisos: { catalogos: ['ver'], cambios: ['ver'] } });
    await login('Marketing'); expect(new Set((await list()).data.map((x: any) => x.modulo))).toEqual(new Set(['catalogos']));
    expect((await call('GET', '/opciones/usuarios')).status).toBe(200); expect((await call('GET', '/seguridad/cambios/descargar-excel')).status).toBe(403);
    await login('Consulta'); expect((await call('POST', '/seguridad/cambios/listar', {})).status).toBe(403); expect((await call('GET', '/opciones/usuarios')).status).toBe(403);
  });
  it('guarda cada importación confirmada con sus errores, y cada quien ve solo las de sus módulos', async () => {
    const send = (validar: boolean) => { const f = new FormData(); f.append('excelfile', new File([toXlsx([['VIN *', 'ID catálogo *'], ['JTDBR32E720123456', 1], ['CORTO', 1]])], 'lote.xlsx')); if (validar) f.append('validar', '1'); return call('POST', '/administracion/vin/subir-excel', f); };
    const past = async () => (await call('GET', '/administracion/vin/importaciones')).data as any[];
    const n = (await past()).length; await send(true); expect(await past()).toHaveLength(n); await send(false);
    const [last] = await past(); expect(last).toMatchObject({ archivo: 'lote.xlsx', total: 2, correctos: 1, conError: 1, usuario: user('Administrador').nombre }); expect(last.errores).toBeUndefined();
    expect((await call('GET', `/administracion/vin/importaciones/${last.id}/errores`)).status).toBe(200);
    // Los errores de una importación no se piden desde otro módulo.
    expect((await call('GET', `/beneficios/marcas/importaciones/${last.id}/errores`)).status).toBe(404);
    const all = (await call('POST', '/seguridad/importaciones/listar', { filtros: { modulo: 'vin' } })).data; expect(all.data[0]).toMatchObject({ archivo: 'lote.xlsx', resultado: 'parcial' }); expect(all.data[0].errores).toBeUndefined();
    expect((await call('GET', '/seguridad/importaciones/' + last.id)).data.errores).toMatchObject([{ fila: 3, columna: 'VIN' }]);
    expect((await call('GET', '/seguridad/importaciones/descargar-errores/' + last.id)).status).toBe(200);
    const { data: r } = await call('GET', '/seguridad/roles/2'); await call('POST', '/seguridad/roles/guardar', { ...r, permisos: { marcas: ['ver', 'importar'], importaciones: ['ver', 'exportar'] } });
    await login('Marketing'); expect((await call('POST', '/seguridad/importaciones/listar', {})).data.data).toEqual([]); expect((await call('GET', '/seguridad/importaciones/descargar-errores/' + last.id)).status).toBe(404);
    expect((await call('GET', '/administracion/vin/importaciones')).status).toBe(403);
    await login('Consulta'); expect((await call('GET', '/administracion/vin/importaciones')).status).toBe(403);
  });
  it('anota cada Excel que sale, con sus filas y filtros, y no lo que se rechaza', async () => {
    const list = async () => (await call('POST', '/seguridad/descargas/listar', { start: 0, length: 100 })).data.data as any[]; const n = (await list()).length;
    await call('GET', '/administracion/vin/descargar-excel?f.catalogoId=1&busqueda=DEMO'); const total = (await call('POST', '/administracion/vin/listar', { busqueda: 'DEMO', filtros: { catalogoId: '1' } })).data.recordsFiltered;
    expect((await list())[0]).toMatchObject({ modulo: 'vin', contenido: 'VIN', filas: total, filtros: 'Búsqueda: «DEMO» · Catálogo: Clientes', usuario: user('Administrador').nombre });
    await call('GET', '/reportes/consumos/descargar-excel?f.periodo=2026-01-01~2026-01-31&f.participanteId=5'); expect((await list())[0]).toMatchObject({ contenido: 'Canjes: montos', filtros: expect.stringMatching(/^Periodo: 01\/01\/2026 al 31\/01\/2026 · Participante: \D+$/) });
    await call('GET', '/beneficios/marcas/descargar-excel?ids=1,2'); expect((await list())[0]).toMatchObject({ filas: 2, filtros: 'Registros elegidos a mano' });
    await call('GET', '/beneficios/descargar-excel-precargado/1'); expect((await list())[0]).toMatchObject({ modulo: 'beneficios', filas: 30, contenido: expect.stringMatching(/^Cupones de un solo uso: /) });
    expect(await list()).toHaveLength(n + 4);
    // Lo que no salió no se anota: sin permiso o con demasiados registros.
    await call('GET', '/beneficios/marcas/descargar-excel?ids=' + Array.from({ length: 501 }, (_, i) => i + 1).join(',')); await login('Consulta'); await call('GET', '/seguridad/descargas/descargar-excel');
    await login('Administrador'); expect(await list()).toHaveLength(n + 4);
    // Descargar este registro también queda anotado.
    await call('GET', '/seguridad/descargas/descargar-excel'); expect((await list())[0]).toMatchObject({ contenido: 'Registro de cambios: descargas', filas: n + 4 });
  });
  it('la actividad cuadra con el listado, no revela participantes y respeta permisos', async () => {
    const p = (await call('POST', '/participantes/listar', { start: 0, length: 1, orden: { campo: 'canjes', desc: true } })).data.data[0];
    const a = (await call('GET', `/participantes/${p.id}/actividad`)).data;
    expect([a.visitas, a.canjes]).toEqual([p.visitas, p.canjes]); expect(a.recientes.length).toBe(10);
    expect(JSON.stringify((await call('GET', '/beneficios/1/actividad')).data)).not.toMatch(/participante\d|@example/);
    expect((await call('GET', '/beneficios/marcas/1/actividad')).status).toBe(404); expect((await call('GET', '/beneficios/9999/historial')).status).toBe(404);
    await login('Consulta');
    expect((await call('GET', '/beneficios/1/historial')).status).toBe(200); expect((await call('GET', '/seguridad/usuarios/1/historial')).status).toBe(403);
  });
  it('importa las filas buenas y explica las malas', async () => {
    const file = async (rows: (string | number)[][]) => { const f = new FormData(); f.append('excelfile', new File([toXlsx(rows)], 'a.xlsx')); return f; };
    const r = await call('POST', '/administracion/vin/subir-excel', await file([['VIN *', 'ID catálogo *'], ['JTDBR32E720123456', 1], ['CORTO', 1], ['JTDBR32E720123457', 99], ['JTDBR32E720123456', 1]]));
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ total: 4, correctos: 1, conError: 3 });
    expect(r.data.errores.map((e: any) => e.fila)).toEqual([3, 4, 5]);
    expect((await call('POST', '/administracion/vin/subir-excel', await file([['Otra']]))).status).toBe(422);
  });
});

describe('comprimidos', () => {
  const bytes = (s: string) => [...new TextEncoder().encode(s)];
  it('lee los nombres de un ZIP', () => {
    const name = bytes('fotos/12-detalle.jpg'); const u16 = (n: number) => [n & 255, n >> 8]; const u32 = (n: number) => [...u16(n & 65535), ...u16(n >>> 16)];
    const local = [...u32(0x04034b50), ...Array(26).fill(0)];
    const cd = [...u32(0x02014b50), ...Array(20).fill(0), ...u32(1234), ...u16(name.length), ...Array(16).fill(0), ...name];
    const zip = new Uint8Array([...local, ...cd, ...u32(0x06054b50), 0, 0, 0, 0, ...u16(1), ...u16(1), ...u32(cd.length), ...u32(local.length), 0, 0]);
    expect(listArchive(zip)).toEqual([{ nombre: 'fotos/12-detalle.jpg', bytes: 1234 }]);
  });
  it('lee los nombres de un RAR 5', () => {
    const name = bytes('7.png'); const body = [2, 0, 0, 5, 0, 0, 1, name.length, ...name];
    const rar = new Uint8Array([0x52, 0x61, 0x72, 0x21, 0x1a, 7, 1, 0, 0, 0, 0, 0, body.length, ...body, 0, 0, 0, 0, 3, 5, 0, 0]);
    expect(listArchive(rar)).toEqual([{ nombre: '7.png', bytes: 5 }]);
  });
  it('rechaza lo que no es un comprimido', () => expect(listArchive(new Uint8Array(40))).toBeNull());
});
