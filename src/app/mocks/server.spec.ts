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
    expect(alerts.length).toBe(6);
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
  it('desactivar una marca oculta sus beneficios sin tocar su estado, y al activarla vuelven', async () => {
    const list = async () => (await call('POST', '/beneficios/listar', { length: 100, filtros: { marcaId: '4' } })).data.data as any[]; const antes = await list(); const vivos = antes.filter(b => b.estado).length; expect(vivos).toBeGreaterThan(0);
    const ocultos = async () => (await call('POST', '/beneficios/listar', { length: 1, filtros: { marcaId: '4', situacion: 'oculta' } })).data.recordsFiltered;
    expect((await call('POST', '/beneficios/marcas/impacto-estado', { ids: [4] })).data.find((x: any) => x.modulo === 'beneficios').total).toBe(vivos);
    expect((await call('POST', '/beneficios/marcas/actualizar-estado', { id: 4, estado: 0, incluir: ['beneficios'] })).status).toBe(422); expect(await ocultos()).toBe(0);
    await call('POST', '/beneficios/marcas/actualizar-estado', { id: 4, estado: 0 });
    expect((await list()).map(b => b.estado)).toEqual(antes.map(b => b.estado)); expect((await list()).every(b => b.marcaInactiva)).toBe(true); expect(await ocultos()).toBe(vivos);
    expect((await call('POST', '/beneficios/locales/listar', { length: 100, filtros: { marcaId: '4' } })).data.data.every((l: any) => l.marcaInactiva)).toBe(true);
    await call('POST', '/beneficios/marcas/actualizar-estado', { id: 4, estado: 1 }); expect(await list()).toEqual(antes);
  });
  it('anular cupones: solo Administrador, con motivo, solo los disponibles y para siempre', async () => {
    const path = '/beneficios/precarga-cupones'; const by = async (situacion: string) => (await call('POST', path + '/listar', { length: 100, filtros: { situacion } })).data.data as any[];
    const [a, b] = await by('disponible'); const [usado] = await by('canjeado');
    expect((await call('POST', path + '/anular', { ids: [a.id], motivo: '  ' })).status).toBe(422);
    expect((await call('POST', path + '/anular', { ids: [a.id, usado.id, 99999], motivo: 'Lote repetido' })).data).toMatchObject({ actualizados: [a.id], errores: [{ id: usado.id }, { id: 99999 }] });
    expect((await call('GET', `${path}/${a.id}`)).data).toMatchObject({ situacion: 'anulado', motivo: 'Lote repetido' }); expect((await call('GET', `${path}/${usado.id}`)).data.situacion).toBe('canjeado');
    expect((await call('POST', path + '/anular', { ids: [a.id], motivo: 'Otra vez' })).data.actualizados).toEqual([]);
    expect((await call('POST', '/seguridad/cambios/listar', { length: 1, filtros: { accion: 'anular' } })).data.data[0]).toMatchObject({ registro: a.codigo, resumen: 'Motivo: Lote repetido' });
    const re = '/beneficios/beneficios-reutilizables'; const r = (await call('POST', re + '/listar', { length: 1, filtros: { disponibilidad: 'por-agotarse' } })).data.data[0];
    await call('POST', re + '/anular', { ids: [r.id], motivo: 'Campaña cancelada' }); expect((await call('GET', `${re}/${r.id}`)).data).toMatchObject({ disponibilidad: 'anulado', usos: r.usos });
    expect((await call('POST', '/beneficios/marcas/anular', { ids: [1], motivo: 'x' })).status).toBe(403);
    for (const rol of ['Marketing', 'Consulta']) { await login(rol); expect((await call('POST', path + '/anular', { ids: [b.id], motivo: 'x' })).status).toBe(403); }
  });
  it('un beneficio importado queda activo y se encuentra por lo que le falta', async () => {
    const f = new FormData(); const head = ['Título *', 'ID catálogo *', 'ID categoría *', 'ID marca *', 'ID localización *', 'Tipo beneficio *', 'Inicio campaña *', 'Fin campaña *', 'Condiciones'];
    f.append('excelfile', new File([toXlsx([head, ['Con condiciones', 1, 1, 4, 15, '2x1', '2027-01-01', '2027-02-01', 'Un cupón por persona.'], ['Sin condiciones', 1, 1, 4, 15, '2x1', '2027-01-01', '2027-02-01', '']])], 'b.xlsx'));
    expect((await call('POST', '/beneficios/subir-excel', f)).data).toMatchObject({ correctos: 2, conError: 0, guardado: true });
    const found = (await call('POST', '/beneficios/listar', { length: 100, filtros: { informacion: 'incompleta', estado: '1' }, orden: { campo: 'id', desc: true } })).data.data;
    expect(found.slice(0, 2).map((b: any) => [b.titulo, b.estado, b.faltantes])).toEqual([['Sin condiciones', true, ['Beneficios', 'Condiciones', 'Imagen del beneficio']], ['Con condiciones', true, ['Beneficios', 'Imagen del beneficio']]]);
  });
  it('completar con Excel: llena lo que falta, no borra con celdas vacías y avisa lo que no cambia', async () => {
    const send = async (rows: (string | number)[][], validar = false) => { const f = new FormData(); f.append('excelfile', new File([toXlsx([['ID beneficio *', 'Título', 'Beneficios', 'Condiciones', 'Cómo usar mi beneficio'], ...rows])], 'c.xlsx')); if (validar) f.append('validar', '1'); return call('POST', '/beneficios/completar-excel', f); };
    const get = async (id: number) => (await call('GET', '/beneficios/' + id)).data; const antes = await get(14); expect(antes.faltantes).toEqual(['Condiciones', 'Imagen del beneficio']);
    const rows = [[14, 'Otro título', '', 'Un cupón por persona.', ''], [18, 'x', '', '', ''], [9999, 'x', '', 'Algo', ''], [14, 'x', '', 'Repetida', '']];
    expect((await send(rows, true)).data).toMatchObject({ total: 4, correctos: 1, sinCambios: 1, conError: 2, guardado: false }); expect(await get(14)).toEqual(antes);
    expect((await send(rows)).data).toMatchObject({ correctos: 1, guardado: true });
    expect(await get(14)).toMatchObject({ titulo: antes.titulo, beneficios: antes.beneficios, condiciones: 'Un cupón por persona.', faltantes: ['Imagen del beneficio'] });
    expect((await call('GET', '/beneficios/14/historial')).data[0]).toMatchObject({ accion: 'editar', cambios: [{ campo: 'condiciones' }] });
    expect((await call('GET', '/beneficios/descargar-excel-completar')).status).toBe(200); expect((await call('POST', '/seguridad/descargas/listar', { length: 1 })).data.data[0]).toMatchObject({ contenido: 'Beneficios: por completar', filas: 2 });
    expect((await call('GET', '/beneficios/marcas/descargar-excel-completar')).status).toBe(404);
    await login('Consulta'); expect((await send(rows)).status).toBe(403);
  });
  it('desactivar avisa qué depende del registro y solo lo cambia si se pide', async () => {
    const marca = async () => (await call('GET', '/beneficios/categorias/4')).data.estado; const activos = async () => (await call('POST', '/beneficios/listar', { length: 100, filtros: { categoriaId: '4' } })).data.data.filter((b: any) => b.estado).length;
    const n = await activos(); expect(n).toBeGreaterThan(0);
    const impacto = (await call('POST', '/beneficios/categorias/impacto-estado', { ids: [4] })).data; expect(impacto.find((x: any) => x.modulo === 'beneficios').total).toBe(n);
    expect((await call('POST', '/beneficios/categorias/actualizar-estado', { id: 4, estado: 0, incluir: ['usuarios'] })).status).toBe(422); expect(await marca()).toBeTruthy();
    await call('POST', '/beneficios/categorias/actualizar-estado', { id: 4, estado: 0 }); expect(await activos()).toBe(n);
    await call('POST', '/beneficios/categorias/actualizar-estado', { id: 4, estado: 1 });
    await call('POST', '/beneficios/categorias/actualizar-estados', { ids: [4], estado: 0, incluir: ['beneficios'] }); expect(await activos()).toBe(0); expect(await marca()).toBeFalsy();
    await login('Consulta'); expect((await call('POST', '/beneficios/categorias/impacto-estado', { ids: [4] })).status).toBe(403);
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
    const l = (await call('GET', '/beneficios/locales/1')).data; const body = { nombre: l.nombre.toUpperCase(), marcaId: l.marcaId, direccion: 'Calle 1', ubigeo: '150122', ubicacion: { lat: -12.1, lng: -77.1 } };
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

describe('marcas, locales, bloqueos y beneficios como los muestra la webview', () => {
  beforeEach(() => login('Administrador'));
  const get = async (p: string) => (await call('GET', p)).data; const post = (p: string, b: unknown) => call('POST', p, b);
  const list = async (p: string, filtros: Record<string, string>) => (await post(p + '/listar', { length: 100, filtros })).data.data;
  const upload = (p: string, rows: (string | number)[][]) => { const f = new FormData(); f.set('excelfile', new Blob([toXlsx(rows)]), 'a.xlsx'); return post(p + '/subir-excel', f); };

  it('el local hereda el horario de su marca hasta que tiene uno propio', async () => {
    const l = await get('/beneficios/locales/1'); expect(l).toMatchObject({ horarioTexto: 'Lun - Dom: 10:00 - 21:00', horarioOrigen: 'El de la marca', zona: 'Miraflores, Lima', departamentoId: 15 });
    const own = { ...l, horarioPropio: true, horario: [{ dia: 1, abre: '09:00', cierra: '18:00' }, { dia: 2, abre: '09:00', cierra: '18:00' }, { dia: 6, abre: '18:00', cierra: '02:00' }] };
    expect((await post('/beneficios/locales/actualizar', { ...own, horario: [] })).data.campos.horario).toBeTruthy();
    expect((await post('/beneficios/locales/actualizar', own)).status).toBe(200);
    expect((await get('/beneficios/locales/1')).horarioTexto).toBe('Lun - Mar: 09:00 - 18:00 · Sáb: 18:00 - 02:00');
    expect((await get('/beneficios/locales/1/historial'))[0].cambios).toContainEqual({ campo: 'horario', antes: null, despues: 'Lun - Mar: 09:00 - 18:00 · Sáb: 18:00 - 02:00' });
  });
  it('revisa distrito, punto, teléfono y cada contacto', async () => {
    const l = await get('/beneficios/locales/1'); const bad = async (x: object) => (await post('/beneficios/locales/actualizar', { ...l, ...x })).data.campos;
    expect((await bad({ ubigeo: '159999' })).ubigeo).toBeTruthy(); expect((await bad({ ubicacion: { lat: 95, lng: 0 } })).ubicacion).toBeTruthy(); expect((await bad({ telefono: '+5112' })).telefono).toBeTruthy();
    const c = { nombre: 'Noa Luna', cargo: 'Caja', telefono: '+51900111222', correo: 'noa@example.com', canjes: true, liquidaciones: false };
    expect((await bad({ contactos: [c, { ...c, correo: 'noa' }] })).contactos).toBe('Contacto 2, correo: Ingresa un correo válido, ej. ana@empresa.com.');
    expect((await post('/beneficios/locales/actualizar', { ...l, contactos: [c] })).status).toBe(200); expect((await get('/beneficios/locales/1')).contactos).toEqual([c]);
  });
  it('un beneficio o un bloqueo solo admite locales de su marca; sin elegir, son todos', async () => {
    const b = await get('/beneficios/1'); expect(b.locales).toEqual(['Todos los locales']); const ajeno = (await list('/beneficios/locales', { marcaId: '2' }))[0].id;
    expect((await post('/beneficios/guardar', { ...b, localIds: [ajeno] })).data.campos.localIds).toBeTruthy();
    expect((await list('/beneficios/locales', { beneficioId: '1' })).length).toBe((await list('/beneficios/locales', { marcaId: String(b.marcaId) })).length);
    const bloqueo = { motivo: 'Feriado', desde: '2027-05-01', hasta: null, marcaId: 2, localIds: [] as number[] };
    expect((await post('/beneficios/bloqueos/guardar', { ...bloqueo, localIds: [1] })).data.campos.localIds).toBeTruthy(); expect((await post('/beneficios/bloqueos/guardar', { ...bloqueo, hasta: '2027-04-30' })).data.campos.hasta).toBeTruthy();
    expect((await post('/beneficios/bloqueos/guardar', bloqueo)).status).toBe(201); expect((await list('/beneficios/bloqueos', { localId: String(ajeno) })).map((x: any) => x.motivo)).toContain('Feriado');
  });
  it('precios y vigencia: el descuento no supera al regular, 0 es gratis y el cupón vence en horas o días', async () => {
    const b = await get('/beneficios/1'); const bad = async (x: object) => (await post('/beneficios/guardar', { ...b, ...x })).data.campos;
    expect((await bad({ precioRegular: 50, precioDescuento: 60 })).precioDescuento).toContain('mayor'); expect((await bad({ precioRegular: null, precioDescuento: 0 })).precioDescuento).toContain('regular'); expect((await bad({ vigenciaCupon: 400, vigenciaUnidad: 'dias' })).vigenciaCupon).toBeTruthy();
    expect((await post('/beneficios/guardar', { ...b, tipoBeneficio: '3x2', valorBeneficio: null, precioRegular: 50, precioDescuento: 0, especial: true })).status).toBe(200);
    expect(await get('/beneficios/1')).toMatchObject({ valor: '3x2', precio: 'GRATIS (regular S/ 50.00)', vigenciaTexto: '3 horas', webMarca: 'https://example.com/trattorialido' }); expect((await list('/beneficios', { especial: '1' })).some((x: any) => x.id === 1)).toBe(true);
  });
  it('los Excel traen los datos nuevos y dicen qué corregir', async () => {
    const m = await upload('/beneficios/marcas', [['Nombre marca *', 'ID categoría *', 'Página web', 'Orden', 'Horario'], ['Marca uno', 2, 'https://example.com', 3, 'Lun a Vie: 9:00 - 18:00; Sáb: 9:00 - 13:00'], ['Marca dos', 2, 'ejemplo', '', ''], ['Marca tres', 2, '', '', 'todo el día']]);
    expect(m.data.errores.map((e: any) => e.columna)).toEqual(['Página web', 'Horario']); expect((await list('/beneficios/marcas', {})).find((x: any) => x.nombre === 'Marca uno').horarioTexto).toBe('Lun - Vie: 09:00 - 18:00 · Sáb: 09:00 - 13:00');
    const head = ['ID marca *', 'Nombre local *', 'ID distrito *', 'Dirección local *', 'Latitud *', 'Longitud *', 'Teléfono', 'Correo', 'Horario'];
    const l = await upload('/beneficios/locales', [head, [1, 'Chachapoyas', 10101, 'Jr. Uno 1', '-6.23', '-77.87', '987654321', '', ''], [1, 'Otro', 999999, 'Jr. Dos 2', '-6.2', '-77.8', '', '', ''], [1, 'Tercero', 150122, 'Jr. Tres 3', '-12.1', '-77', '123', '', '']]);
    expect(l.data.errores.map((e: any) => e.columna)).toEqual(['ID distrito', 'Teléfono']); expect((await list('/beneficios/locales', { departamentoId: '1' }))[0]).toMatchObject({ telefono: '+51987654321', ubigeo: '010101', departamento: 'Amazonas', horarioPropio: false });
    const b = await upload('/beneficios/bloqueos', [['ID marca *', 'ID local', 'Desde *', 'Hasta', 'Motivo *'], [2, '', '2027-05-01', '', 'Feriado'], [2, 1, '2027-05-01', '', 'Feriado']]); expect(b.data).toMatchObject({ correctos: 1, conError: 1 }); expect(b.data.errores[0].columna).toBe('ID local');
  });
});

describe('preguntas frecuentes y configuración del programa', () => {
  const get = async (p: string) => (await call('GET', p)).data; const post = (p: string, b: unknown) => call('POST', p, b);
  it('las preguntas salen en orden y no se repiten; Marketing las edita', async () => {
    await login('Marketing'); const l = (await post('/administracion/preguntas/listar', { length: 50, orden: { campo: 'orden', desc: false } })).data.data;
    expect(l.map((x: any) => x.orden)).toEqual([1, 2, 3, 4, 5, 6]);
    expect((await post('/administracion/preguntas/guardar', { pregunta: l[0].pregunta.toUpperCase(), respuesta: 'x', orden: 7 })).data.campos.pregunta).toBeTruthy();
    expect((await post('/administracion/preguntas/guardar', { pregunta: '¿Otra?', respuesta: 'Sí.', orden: 7 })).status).toBe(201);
  });
  it('la configuración solo la ve y cambia el Administrador, y no se puede crear otra', async () => {
    for (const rol of ['Marketing', 'Consulta']) { const s = (await login(rol)).data; expect(s.permisos.programa).toBeUndefined(); expect((await call('GET', '/administracion/programa/1')).status).toBe(403); }
    await login('Administrador'); const p = await get('/administracion/programa/1'); const { id, ...copy } = p; expect(id).toBe(1); expect((await post('/administracion/programa/guardar', copy)).status).toBe(403);
  });
  it('revisa color, prefijo y vigencia, y guarda el historial', async () => {
    await login('Administrador'); const p = await get('/administracion/programa/1'); const bad = async (x: object) => (await post('/administracion/programa/guardar', { ...p, ...x })).data.campos;
    expect((await bad({ color: '#FFEE00' })).color).toContain('oscuro'); expect((await bad({ color: 'rojo' })).color).toBeTruthy(); expect((await bad({ cuponPrefijo: 'ty' })).cuponPrefijo).toBeTruthy(); expect((await bad({ cuponVigencia: 400, cuponVigenciaUnidad: 'dias' })).cuponVigencia).toBeTruthy(); expect((await bad({ ingreso: 'documento' })).intentosMax).toBeTruthy();
    expect((await post('/administracion/programa/guardar', { ...p, stockBajo: 10 })).status).toBe(200); expect((await get('/administracion/programa/1/historial'))[0].cambios).toEqual([{ campo: 'stockBajo', antes: 20, despues: 10 }]);
  });
  it('la vigencia inicial llega a los formularios nuevos y al Excel, sin cambiar los beneficios que ya existen', async () => {
    await login('Administrador'); const p = await get('/administracion/programa/1'); const before = await get('/beneficios/1');
    await post('/administracion/programa/guardar', { ...p, cuponVigencia: 2, cuponVigenciaUnidad: 'dias' });
    expect((await get('/auth/sesion')).iniciales).toMatchObject({ cuponVigencia: 2, cuponVigenciaUnidad: 'dias', etiquetaDescuento: 'off' }); expect((await get('/beneficios/1')).vigenciaTexto).toBe(before.vigenciaTexto);
  });
});

describe('eventos, inscritos y sorteo', () => {
  const get = async (p: string) => (await call('GET', p)).data; const post = (p: string, b: unknown = {}) => call('POST', p, b);
  const people = async (eventoId: number, situacion?: string) => (await post('/beneficios/inscripciones/listar', { start: 0, length: 100, filtros: { eventoId: String(eventoId), ...(situacion ? { situacion } : {}) } })).data.data as any[];
  const draw = (id: number) => post(`/beneficios/eventos/${id}/sortear`);
  it('sortea una vez entre los inscritos, sin repetir a nadie, y lo deja en el historial', async () => {
    await login('Marketing'); const before = await get('/beneficios/eventos/3'); expect(before.situacion).toBe('por-sortear');
    const r = await draw(3); expect(r.status).toBe(200); expect(r.data.total).toBe(15); expect(r.data.participaron).toBe(before.candidatos); expect(new Set(r.data.ganadores.map((g: any) => g.codigo)).size).toBe(15);
    const all = await people(3); expect(all.filter(x => x.situacion === 'ganador').map(x => x.codigo).sort()).toEqual(r.data.ganadores.map((g: any) => g.codigo).sort()); expect(all.some(x => x.situacion === 'en-sorteo')).toBe(false);
    expect((await get('/beneficios/eventos/3')).situacion).toBe('sorteado'); expect((await draw(3)).status).toBe(409);
    const [h] = await get('/beneficios/eventos/3/historial'); expect(h.accion).toBe('sortear'); expect(h.cambios[0].despues).toContain('15 ganadores');
  });
  it('no sortea con la inscripción abierta, sin sorteo, con el evento pasado ni sin permiso', async () => {
    await login('Administrador'); for (const id of [1, 2, 4, 5]) expect((await draw(id)).status).toBe(409); expect((await draw(99)).status).toBe(404);
    await login('Consulta'); expect((await draw(3)).status).toBe(403);
  });
  it('anular a un ganador deja un lugar que se cubre con quien no salió elegido', async () => {
    await login('Administrador'); const [w] = await people(7, 'ganador'); const vacantes = (await get('/beneficios/eventos/7')).vacantes; expect(vacantes).toBe(1);
    expect((await post('/beneficios/inscripciones/anular', { ids: [w.id], motivo: 'No irá.' })).data.actualizados).toEqual([w.id]); expect((await get('/beneficios/eventos/7')).vacantes).toBe(2);
    const losers = new Set((await people(7, 'no-seleccionado')).map(x => x.codigo)); const r = await draw(7); expect(r.data.total).toBe(2); expect(r.data.ganadores.every((g: any) => losers.has(g.codigo))).toBe(true);
    expect((await get('/beneficios/eventos/7')).vacantes).toBe(0); expect((await get(`/beneficios/inscripciones/${w.id}`)).situacion).toBe('anulada');
    const [past] = await people(5, 'ganador'); expect((await post('/beneficios/inscripciones/anular', { ids: [past.id], motivo: 'x' })).data.errores).toHaveLength(1);
  });
  it('anular una entrada directa libera sus lugares y Marketing no puede anular', async () => {
    await login('Administrador'); const free = async () => Number(/Quedan (\d+)/.exec((await get('/beneficios/eventos/6')).cupo)![1]); const n = await free(); const x = (await people(6, 'confirmada')).find(p => p.acompanantes === 1);
    await post('/beneficios/inscripciones/anular', { ids: [x.id], motivo: 'No irá.' }); expect(await free()).toBe(n + 2);
    await login('Marketing'); expect((await post('/beneficios/inscripciones/anular', { ids: [x.id + 1], motivo: 'x' })).status).toBe(403);
  });
  it('protege lo que ya no se puede cambiar', async () => {
    await login('Administrador'); const save = async (id: number, x: object) => (await post('/beneficios/eventos/actualizar', { ...(await get(`/beneficios/eventos/${id}`)), ...x }));
    expect((await save(1, { modalidad: 'externo', enlace: 'https://example.com/a' })).data.campos.modalidad).toContain('inscritas'); expect((await save(6, { aforo: 1 })).data.campos.aforo).toContain('entregaron');
    expect((await save(7, { ganadores: 2 })).data.campos.ganadores).toBeTruthy(); expect((await save(7, { fechaSorteo: '2026-01-01T10:00' })).data.campos.fechaSorteo).toBeTruthy();
    expect((await save(1, { fechaSorteo: '2099-01-01T10:00' })).data.campos.fechaSorteo).toContain('antes del evento'); expect((await save(1, { ganadores: 25 })).status).toBe(200);
  });
  it('las fechas nuevas no pueden haber pasado, y las ya guardadas se conservan', async () => {
    await login('Administrador'); const { id: _, ...e } = await get('/beneficios/eventos/6'); const save = (x: object) => post('/beneficios/eventos/actualizar', { ...e, ...x });
    expect((await save({ fechaHora: '2020-01-01T10:00' })).data.campos.fechaHora).toContain('futuras'); expect((await save({ fechaHora: '2099-01-01T10:00' })).status).toBe(201);
    const past = (await post('/beneficios/eventos/listar', { start: 0, length: 50 })).data.data.find((x: any) => x.situacion === 'finalizado'); const old = await get('/beneficios/eventos/' + past.id);
    expect((await post('/beneficios/eventos/actualizar', { ...old, titulo: 'Otro nombre' })).status).toBe(200); expect((await post('/beneficios/eventos/actualizar', { ...old, fechaHora: '2020-01-01T10:00' })).data.campos.fechaHora).toBeTruthy();
    const block = { marcaId: 2, localIds: [], motivo: 'Feriado', desde: '2020-01-01', hasta: null }; expect((await post('/beneficios/bloqueos/guardar', block)).data.campos.desde).toBe('Elige hoy o una fecha futura.');
    const { id: __, ...b } = await get('/beneficios/1'); expect((await post('/beneficios/guardar', { ...b, inicioCampania: '2020-01-01', finCampania: '2020-02-01' })).data.campos).toMatchObject({ finCampania: 'Elige hoy o una fecha futura.' });
  });
  it('sin permiso de Participantes, las inscripciones llegan sin datos personales', async () => {
    await login('Administrador'); const rol = await get('/seguridad/roles/3'); const { participantes: _, ...permisos } = rol.permisos; await post('/seguridad/roles/guardar', { ...rol, permisos });
    await login('Consulta'); const [x] = await people(1); expect(x.codigo).toBeTruthy(); expect([x.participante, x.documento, x.email]).toEqual([null, null, null]);
    expect((await get('/beneficios/eventos/1/relacionados'))[0].registros[0].detalle).toBe('');
  });
});

describe('etiqueta y precio de los beneficios', () => {
  const get = async (p: string) => (await call('GET', p)).data; const save = async (id: number, x: object) => call('POST', '/beneficios/guardar', { ...(await get(`/beneficios/${id}`)), ...x });
  it('el servidor arma la etiqueta y el estilo del programa la cambia en todos, salvo en las propias', async () => {
    await login('Administrador'); const labels = async () => Promise.all([4, 2, 3, 6, 22, 21].map(async id => (await get(`/beneficios/${id}`)).etiqueta));
    expect(await labels()).toEqual(['15% OFF', '2x1', 'GRATIS', 'S/ 50 OFF', 'OFERTA', 'ENVÍO GRATIS']);
    await call('POST', '/administracion/programa/guardar', { ...(await get('/administracion/programa/1')), etiquetaDescuento: 'dscto' });
    expect(await labels()).toEqual(['15% Dscto.', '2x1', 'GRATIS', 'S/ 50 Dscto.', 'OFERTA', 'ENVÍO GRATIS']);
  });
  it('un precio especial pide los dos precios y un regalo no guarda precio final', async () => {
    await login('Administrador'); const p = (await save(1, { tipoBeneficio: 'precio', precioRegular: null, precioDescuento: null })).data.campos; expect(p.precioRegular).toBeTruthy(); expect(p.precioDescuento).toBeTruthy();
    expect((await save(1, { tipoBeneficio: 'regalo', precioRegular: 40, precioDescuento: 30 })).status).toBe(200); expect(await get('/beneficios/1')).toMatchObject({ etiqueta: 'GRATIS', precio: 'GRATIS (regular S/ 40.00)', precioDescuento: 0 });
    expect((await save(1, { etiquetaTexto: 'Demasiado largo' })).data.campos.etiquetaTexto).toContain('14');
  });
  it('el ahorro llega calculado cuando la etiqueta no lo dice', async () => {
    await login('Administrador'); expect((await get('/beneficios/2')).ahorro).toBe(50); expect((await get('/beneficios/4')).ahorro).toBeNull(); expect((await get('/beneficios/7')).ahorro).toBeNull();
    expect((await call('GET', '/opciones/marcas')).data[0]).toMatchObject({ web: expect.stringContaining('https://') });
  });
  it('un precio que no coincide se guarda, se avisa y se puede filtrar', async () => {
    await login('Administrador'); const off = async () => (await call('POST', '/beneficios/listar', { length: 100, filtros: { situacion: 'precio-revisar' } })).data.data.map((x: any) => x.id); expect(await off()).toEqual([23]);
    expect((await get('/beneficios/23')).precioSugerido).toBe('S/ 124.80'); expect((await save(23, { precioDescuento: 124.9 })).status).toBe(200); expect(await off()).toEqual([]);
  });
});

describe('texto con formato, pasos, fotos y mapa', () => {
  beforeEach(async () => { await login('Administrador'); });
  const get = async (p: string) => (await call('GET', p)).data; const post = (p: string, b: unknown) => call('POST', p, b);
  it('la respuesta conserva el formato permitido y pierde lo ejecutable', async () => {
    const respuesta = '<p>Hola <strong>mundo</strong> <a href="https://example.com">aquí</a><a href="javascript:alert(1)">no</a></p><ul><li>Uno</li></ul><script>alert(1)</script><img src=x onerror=alert(1)>';
    const { id } = (await post('/administracion/preguntas/guardar', { pregunta: '¿Con formato?', respuesta, orden: 8 })).data; const saved = (await get('/administracion/preguntas/' + id)).respuesta;
    expect(saved).toContain('<strong>mundo</strong>'); expect(saved).toContain('<li>Uno</li>'); expect(saved).toContain('href="https://example.com"'); expect(saved).not.toMatch(/script|onerror|<img/i);
    expect((await post('/administracion/preguntas/guardar', { pregunta: '¿Vacía?', respuesta: '<p><br></p>', orden: 9 })).data.campos.respuesta).toBeTruthy();
    expect((await post('/administracion/preguntas/guardar', { pregunta: '¿Larga?', respuesta: `<p>${'a'.repeat(2001)}</p>`, orden: 9 })).data.campos.respuesta).toContain('2000');
  });
  it('las respuestas de ejemplo ya están limpias y se buscan por su texto, no por sus etiquetas', async () => {
    const list = async (busqueda: string) => (await post('/administracion/preguntas/listar', { length: 50, busqueda })).data.data;
    for (const x of await list('')) { const r = await post('/administracion/preguntas/guardar', x); expect(r.status).toBe(200); expect((await get('/administracion/preguntas/' + x.id)).respuesta).toBe(x.respuesta); }
    expect(await list('strong')).toHaveLength(0); expect((await list('intransferibles')).length).toBe(1);
  });
  it('los pasos se guardan sin los vacíos, con límites', async () => {
    const b = await get('/beneficios/1'); expect(b.indicaciones).toHaveLength(4);
    expect((await post('/beneficios/guardar', { ...b, indicaciones: [' Uno ', '', 'Dos'] })).status).toBe(200); expect((await get('/beneficios/1')).indicaciones).toEqual(['Uno', 'Dos']);
    expect((await post('/beneficios/guardar', { ...b, indicaciones: Array(11).fill('x') })).data.campos.indicaciones).toContain('10'); expect((await post('/beneficios/guardar', { ...b, indicaciones: ['x', 'a'.repeat(201)] })).data.campos.indicaciones).toContain('Paso 2');
  });
  it('en el Excel va un paso por línea, con o sin su número', async () => {
    const send = async (texto: string) => { const f = new FormData(); f.append('excelfile', new File([toXlsx([['ID beneficio *', 'Cómo usar mi beneficio'], [14, texto]])], 'c.xlsx')); return (await call('POST', '/beneficios/completar-excel', f)).data; };
    expect(await send('1. Genera tu cupón.\n2) Muéstralo.\n- Listo')).toMatchObject({ correctos: 1 }); expect((await get('/beneficios/14')).indicaciones).toEqual(['Genera tu cupón.', 'Muéstralo.', 'Listo']);
    expect(await send(Array(11).fill('x').join('\n'))).toMatchObject({ correctos: 0, conError: 1 });
  });
  it('la galería llega completa y en orden, y solo acepta fotos propias o archivos válidos', async () => {
    const [a, b, c] = (await get('/beneficios/2')).fotos;
    const send = (list: unknown, file?: Blob) => { const f = new FormData(); f.set('id', '2'); f.set('fotos', JSON.stringify(list)); if (file) f.set('fotos.1', file, 'n.png'); return call('POST', '/beneficios/cargar-imagenes', f); };
    expect((await send([{ url: c.src, alt: c.alt }, { url: a.src, alt: 'Otra descripción' }])).status).toBe(204);
    const now = (await get('/beneficios/2')).fotos; expect(now.map((p: any) => p.alt)).toEqual([c.alt, 'Otra descripción']);
    for (const bad of [[{ url: 'https://example.com/x.jpg', alt: 'Ajena' }], [{ url: b.src, alt: 'Ya quitada' }], [{ url: a.src, alt: ' ' }], Array(9).fill({ url: a.src, alt: 'x' }), [{ archivo: 'fotos.7', alt: 'No llegó' }], 'x', [null]]) expect((await send(bad)).data.campos.fotos).toBeTruthy();
    expect((await send([{ archivo: 'fotos.1', alt: 'x' }], new Blob(['<script>']))).data.campos.fotos).toBeTruthy(); expect((await get('/beneficios/2')).fotos).toEqual(now);
    expect((await send([])).status).toBe(204); expect((await get('/beneficios/2')).fotos).toEqual([]);
  });
  it('un evento guarda su punto y su texto para llegar; el mapa es opcional', async () => {
    const { id, ...e } = await get('/beneficios/eventos/6'); const save = (x: object) => post('/beneficios/eventos/actualizar', { ...e, id, ...x });
    expect((await save({ ubicacion: { lat: -12.05, lng: -76.95 }, comoLlegar: 'Puerta 3', direccion: 'Av. Uno 1' })).status).toBe(200); expect(await get('/beneficios/eventos/6')).toMatchObject({ ubicacion: { lat: -12.05, lng: -76.95 }, comoLlegar: 'Puerta 3', direccion: 'Av. Uno 1' });
    expect((await save({ ubicacion: { lat: 95, lng: 0 } })).data.campos.ubicacion).toBeTruthy(); expect((await save({ ubicacion: null })).status).toBe(200);
  });
  it('la ficha del participante trae los eventos en los que se inscribió', async () => {
    const x = (await post('/beneficios/inscripciones/listar', { length: 1 })).data.data[0]; const rel = await get(`/participantes/${x.participanteId}/relacionados`);
    expect(JSON.stringify(rel)).toContain(x.evento);
  });
});

describe('datos fiscales y contactos de la marca', () => {
  const c = { nombre: 'Noa Luna', cargo: 'Finanzas', telefono: '+51900111222', correo: 'noa@example.com', canjes: false, liquidaciones: true };
  beforeEach(async () => { await login('Administrador'); });
  it('valida el RUC, acepta documentos de otro país y permite que dos marcas compartan empresa', async () => {
    const m = (await call('GET', '/beneficios/marcas/2')).data; const save = (x: object) => call('POST', '/beneficios/marcas/actualizar', { ...m, ...x });
    expect((await save({ numeroDocumento: '99123456789' })).data.campos.numeroDocumento).toContain('11 dígitos'); expect((await save({ tipoDocumento: 'otro', numeroDocumento: 'AB-77' })).status).toBeLessThan(300); expect((await call('GET', '/beneficios/marcas/2')).data.documento).toBe('AB-77');
    expect((await save({ tipoDocumento: 'ruc', numeroDocumento: '20000001000' })).status).toBeLessThan(300); expect((await save({ numeroDocumento: null, razonSocial: null })).status).toBeLessThan(300);
  });
  it('guarda los contactos, revisa cada uno y se busca por razón social', async () => {
    const m = (await call('GET', '/beneficios/marcas/2')).data; const save = (contactos: object[]) => call('POST', '/beneficios/marcas/actualizar', { ...m, contactos });
    expect((await save([c, { ...c, correo: 'x' }])).data.campos.contactos).toContain('Contacto 2'); await save([c]); expect((await call('GET', '/beneficios/marcas/2')).data.contactos).toEqual([c]);
    const found = await call('POST', '/beneficios/marcas/listar', { start: 0, length: 10, busqueda: '20000001007', filtros: {}, orden: { campo: 'nombre', desc: false } }); expect(found.data.data.map((x: any) => x.id)).toEqual([2]);
  });
});
