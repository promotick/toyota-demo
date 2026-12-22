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
