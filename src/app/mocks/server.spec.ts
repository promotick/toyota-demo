import { moduleById } from '../core/access/modules';
import { ALERTS } from '../features/dashboard/dashboard.model';
import { monthBefore } from '../features/reportes/reporte-mensual.page';
import { niceStep } from '../features/reportes/sheet-chart.component';
import { addDays, readXlsx, toXlsx, todayIso } from '@zonacards/ui/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MODULES } from '../core/access/modules';
import { ProgramConfig } from '../core/config/program-config';
import toyota from '../../../public/config/program.json';
import { listArchive } from './archive';
import { DemoDb } from './db';
import { DEMO_INVITED, DEMO_STRANGER, DEMO_USERS, readCodes } from './demo-users';
import { seedEvents, seedTables } from './seed';
import { DemoServer } from './server';
import { RESOURCES } from '../features/registry';

/** Participantes con correo de un dominio de prueba en la semilla. */
const TEST_IDS = ['12', '118', '205'];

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
/** Filas de un Excel descargado. */
const sheetOf = async (path: string) => { const res = await server.handle(new Request('http://localhost/api' + path, { headers: { 'X-XSRF-TOKEN': 'tk' } })); return { status: res.status, rows: res.ok ? readXlsx(await res.arrayBuffer())[0].rows : [] }; };
/** Entra como en el panel: pide el código y lo usa. */
const codeOf = (correo: string) => readCodes(store)[correo]?.codigo;
const loginAs = async (correo: string) => { await call('POST', '/auth/codigo', { correo }); return call('POST', '/auth/ingresar', { correo, codigo: codeOf(correo) }); };
const login = (rol: string) => loginAs(user(rol).correo);

beforeEach(() => { store = new Mem() as unknown as Storage; server = new DemoServer(program, new DemoDb('America/Lima', store), store, () => 'tk'); });

describe('sesión', () => {
  it('sin sesión responde 401 y sin token CSRF 403', async () => {
    expect((await call('GET', '/opciones/marcas')).status).toBe(401);
    expect((await call('POST', '/auth/ingresar', {}, 'otro')).status).toBe(403);
  });
  it('no revela si el correo existe y limita los intentos por código', async () => {
    const correo = user('Consulta').correo; const nadie = 'nadie@example.com';
    const [a, b] = [await call('POST', '/auth/codigo', { correo }), await call('POST', '/auth/codigo', { correo: nadie })];
    expect(a).toEqual(b); expect(a.data).toEqual({ venceEn: 600, reenvioEn: 30 }); expect(readCodes(store)[nadie].enviado).toBe(false);
    // Ni con el código correcto entra un correo que no es de un usuario.
    expect((await call('POST', '/auth/ingresar', { correo: nadie, codigo: codeOf(nadie) })).status).toBe(422);
    const bad = codeOf(correo) === '000000' ? '111111' : '000000'; const tries: number[] = [];
    for (let i = 0; i < 5; i++) tries.push((await call('POST', '/auth/ingresar', { correo, codigo: bad })).status);
    expect(tries).toEqual([422, 422, 422, 422, 429]);
    expect((await call('POST', '/auth/ingresar', { correo, codigo: codeOf(correo) })).status).toBe(429);
    expect((await call('GET', '/auth/sesion')).status).toBe(401);
  });
  it('el código vence, sirve una sola vez y solo se reenvía pasada la espera', async () => {
    const correo = user('Marketing').correo; vi.useFakeTimers({ toFake: ['Date'] });
    try {
      await call('POST', '/auth/codigo', { correo }); const first = codeOf(correo);
      vi.setSystemTime(Date.now() + 10_000); expect((await call('POST', '/auth/codigo', { correo })).data).toEqual({ venceEn: 590, reenvioEn: 20 }); expect(codeOf(correo)).toBe(first);
      vi.setSystemTime(Date.now() + 601_000); expect((await call('POST', '/auth/ingresar', { correo, codigo: first })).status).toBe(422);
      await call('POST', '/auth/codigo', { correo }); const next = codeOf(correo);
      expect((await call('POST', '/auth/ingresar', { correo: correo.toUpperCase() + ' ', codigo: next })).status).toBe(200);
      expect((await call('POST', '/auth/ingresar', { correo, codigo: next })).status).toBe(422);
    } finally { vi.useRealTimers(); }
  });
  it('un usuario inactivo no recibe código ni entra con Microsoft', async () => {
    const jael = 'jael.montes@example.com'; await call('POST', '/auth/codigo', { correo: jael }); expect(readCodes(store)[jael].enviado).toBe(false);
    for (const correo of [jael, DEMO_STRANGER.correo]) expect((await call('POST', '/auth/demo', { correo })).status).toBe(403);
    expect((await call('POST', '/auth/codigo', { correo: 'sin-arroba' })).status).toBe(422);
  });
  it('un usuario nuevo queda invitado hasta que ingresa', async () => {
    await login('Administrador'); const correo = 'ariel@example.com';
    const { data: { id } } = await call('POST', '/seguridad/usuarios/guardar', { nombre: 'Ariel Campos', correo, rolId: 2 }); const url = '/seguridad/usuarios/' + id;
    expect((await call('GET', url)).data).toMatchObject({ estado: true, invitacion: 'pendiente', ultimoIngreso: null });
    const mail = await call('GET', url + '/invitacion'); expect(mail.data).toMatchObject({ para: correo }); expect(mail.data.cuerpo[1]).toContain('con el rol Marketing');
    expect((await call('POST', url + '/invitar', {})).status).toBe(200);
    await call('POST', '/seguridad/usuarios/actualizar-estado', { id, estado: 0 }); expect((await call('POST', url + '/invitar', {})).status).toBe(409);
    await call('POST', '/seguridad/usuarios/actualizar-estado', { id, estado: 1 });
    expect((await loginAs(correo)).data.usuario.nombre).toBe('Ariel Campos');
    expect((await call('GET', url + '/invitacion')).status).toBe(403);
    await login('Administrador'); expect((await call('GET', url)).data.invitacion).toBe('aceptada'); expect((await call('POST', url + '/invitar', {})).status).toBe(409);
    expect((await call('GET', '/seguridad/usuarios/listar')).status).not.toBe(200);
    const list = await call('POST', '/seguridad/usuarios/listar', { start: 0, length: 10, filtros: { invitacion: 'pendiente' } }); expect(list.data.data.map((u: any) => u.correo)).toEqual([DEMO_INVITED.correo]);
  });
});

describe('permisos en el servidor', () => {
  for (const u of DEMO_USERS) {
    it(`${u.rol}: cada módulo se lista solo con permiso de ver`, async () => {
      const s = (await login(u.rol)).data;
      for (const m of MODULES.filter(x => x.acciones.includes('ver') && !['participantes-carga', 'reporte-mensual'].includes(x.id))) {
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
    expect((await call('GET', '/reportes/canjes/descargar-excel')).status).toBe(200);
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
    expect(g.anterior.visitas.length).toBeLessThanOrEqual(g.dias.length);
    expect(sum(d.categorias.map((x: any) => x.canjes))).toBe(t.beneficios); expect(sum(d.catalogos.map((x: any) => x.canjes))).toBe(t.beneficios);
    expect(d.embudo.visitaron).toBe(t.activos); expect(d.embudo.canjearon).toBeLessThanOrEqual(d.embudo.visitaron); expect(d.embudo.visitaron).toBeLessThanOrEqual(d.embudo.registrados);
  });
  it('el reporte mensual cuadra con los listados y con el Dashboard', async () => {
    const today = new DemoDb('America/Lima', store).today; const before = `${Number(today.slice(0, 4)) - 1}-12-31`; const sum = (l: any[], k: string) => l.reduce((a, x) => a + x[k], 0);
    const r = (await call('GET', `/reportes/mensual/${today}?comparar=${addDays(today, -30)}`)).data;
    const list = async (p: string) => (await call('POST', `/reportes/${p}/listar`, { length: 1, filtros: { periodo: `${r.desde}~${today}` } })).data.totales;
    const canjes = await list('canjes'); const visitas = await list('beneficios-visitados');
    expect([r.cupones, r.canjearon]).toEqual([canjes.registros, canjes.participantes]); expect(r.visitaron).toBe(visitas.participantes);
    for (const k of ['categorias', 'segmentos', 'marcas']) { expect(sum(r[k], 'canjes')).toBe(r.cupones); expect(sum(r[k], 'visitas')).toBe(sum(r.meses, 'visitas')); }
    expect(r.visitas).toBe(sum(r.meses, 'visitas')); expect(r.anterior.visitas).toBeLessThan(r.visitas);
    expect(sum(r.meses, 'registros')).toBe(r.registrados); expect(r.meses.at(-1).acumulado).toBe(r.registrados); expect(r.meses.slice(-6).every((m: any) => m.visitas > 0)).toBe(true);
    expect(r.registrados).toBeGreaterThan(r.completos); expect(r.completos).toBeGreaterThanOrEqual(r.visitaron); expect(r.visitaron).toBeGreaterThanOrEqual(r.canjearon); expect(r.anterior.registrados).toBeLessThan(r.registrados);
    const e = (await call('GET', `/obtenerDetalleDashboard/${today.slice(0, 7)}`)).data.embudo; expect([e.registrados, e.completos]).toEqual([r.registrados, r.completos]);
    expect((await call('GET', `/reportes/mensual/${addDays(today, 1)}?comparar=${before}`)).status).toBe(400); expect((await call('GET', `/reportes/mensual/${today}?comparar=${today}`)).status).toBe(400);
  });
  it('las recomendaciones son por mes, se limpian y no pisan las de otra persona', async () => {
    const today = new DemoDb('America/Lima', store).today; const mes = today.slice(0, 7); const send = (x: object) => call('POST', '/reportes/mensual/recomendaciones', { mes, ...x }); const read = async (corte: string) => (await call('GET', `/reportes/mensual/${corte}?comparar=2020-01-01`)).data;
    const r = await read(today); expect(r.recomendaciones.mes).toBe(mes); expect(r.recomendacionesPrevias.mes < mes).toBe(true); expect((await read(`${mes}-01`)).recomendaciones).toEqual(r.recomendaciones);
    const saved = (await send({ texto: '<p onclick="x()">Hola</p><script>x()</script>', version: 1 })).data.recomendaciones; expect(saved.texto).toContain('Hola'); expect(saved.texto).not.toMatch(/onclick|script/); expect(saved.version).toBe(2);
    expect((await send({ texto: '<p>Otra</p>', version: 1 })).status).toBe(409); expect((await send({ texto: `<p>${'a'.repeat(5001)}</p>`, version: 2 })).status).toBe(422); expect((await send({ mes: '2099-01', texto: 'a' })).status).toBe(400);
    expect((await send({ texto: '<p><br></p>', version: 2 })).data.recomendaciones).toBeNull(); expect((await read(today)).recomendaciones).toBeNull(); expect((await send({ texto: '<p>De nuevo</p>', version: 0 })).status).toBe(200);
  });
  it('los gráficos del PDF eligen una escala redonda que cubre el máximo', () => {
    expect([0, 3, 482, 406, 72, 1000, 9100].map(niceStep)).toEqual([1, 1, 125, 125, 20, 250, 2500]);
  });
  it('sin elegir fecha, el reporte se compara con el mismo día del mes anterior', () => {
    expect(['2026-12-24', '2026-03-31', '2026-01-15', '2028-03-30'].map(monthBefore)).toEqual(['2026-11-24', '2026-02-28', '2025-12-15', '2028-02-29']);
  });
  it('los totales de cada reporte salen de todo el resultado filtrado y cuadran entre reportes', async () => {
    const m = new DemoDb('America/Lima', store).today.slice(0, 7); const periodo = `${m}-01~${m}-31`;
    const list = async (path: string, filtros: object = { periodo }, length = 1) => (await call('POST', `/reportes/${path}/listar`, { start: 0, length, filtros })).data;
    const dash = (await call('GET', `/obtenerDashboard/${m}`)).data;
    const [canjes, visitados, visitas] = await Promise.all(['canjes', 'beneficios-visitados', 'visitas'].map(p => list(p)));
    expect(canjes.data.length).toBe(1);
    expect(canjes.totales.registros).toBe(dash.beneficios);
    expect([visitados.totales.visitas, visitas.totales.accesos]).toEqual([dash.visitas, dash.visitas]); expect(visitas.totales.participantes).toBe(dash.activos);
    expect((await call('POST', '/beneficios/lista/listar', { start: 0, length: 1 })).data?.totales).toBeUndefined();
  });
  it('los reportes cubren lo que daba el Admin anterior: tipo, hora, dispositivo y eventos', async () => {
    const list = async (path: string, filtros: object = {}, length = 100) => (await call('POST', `/reportes/${path}/listar`, { start: 0, length, filtros })).data;
    const canjes = await list('canjes', { tipoBeneficio: '2x1' }); expect(canjes.recordsFiltered).toBeGreaterThan(0); expect(canjes.recordsFiltered).toBeLessThan(canjes.recordsTotal); expect(canjes.data.every((x: any) => x.tipoBeneficioTexto === '2x1' && /^\d\d:\d\d$/.test(x.hora) && x.usuario)).toBe(true);
    const all = await list('visitas', {}, 1000); const keys = all.data.map((x: any) => `${x.participanteId}|${x.fecha}|${x.dispositivo}`); expect(new Set(keys).size).toBe(keys.length);
    const parts = await Promise.all(['Android', 'iOS', 'Web'].map(dispositivo => list('visitas', { dispositivo }, 1))); expect(parts.reduce((n, x) => n + x.totales.accesos, 0)).toBe(all.totales.accesos);
    const eventos = await list('eventos'); const base = (await call('POST', '/beneficios/inscripciones/listar', { start: 0, length: 1 })).data; const test = (await Promise.all(TEST_IDS.map(participanteId => list('eventos', { participanteId })))).map(x => x.totales);
    expect(test.reduce((n, x) => n + x.registros, eventos.totales.registros)).toBe(base.recordsTotal); expect(test.reduce((n, x) => n + x.entradas, eventos.totales.entradas)).toBe(base.totales.entradas);
    expect((await call('POST', '/reportes/beneficios-canjeados/listar', {})).status).toBe(404);
  });
  it('resumen por evento: cuadra con las inscripciones y descarga solo a quienes tienen entrada', async () => {
    const list = async (p: string, filtros: object = {}) => (await call('POST', `/reportes/${p}/listar`, { start: 0, length: 100, filtros })).data; const all = await list('por-evento'); const total = await list('eventos');
    expect(all.recordsTotal).toBe(7); expect([all.totales.inscritos, all.totales.entregadas]).toEqual([total.totales.registros, total.totales.entradas]); expect(all.data.some((x: any) => x.dePrueba > 0)).toBe(true);
    for (const e of all.data) {
      const con = await list('eventos', { eventoId: String(e.id), conEntrada: '1' }); expect([con.recordsFiltered, con.totales.entradas]).toEqual([e.conEntrada, e.entregadas]); expect(e.entregadas + e.dePrueba).toBeLessThanOrEqual(e.totales);
      if (e.modalidad === 'directo') expect(e.disponibles).toBe(e.totales - e.entregadas - e.dePrueba); else expect(e.disponibles).toBeNull();
    }
    expect((await call('GET', '/reportes/eventos/descargar-excel?f.eventoId=4&f.conEntrada=1')).status).toBe(200);
  });
  it('listas para comunicar: registros sin VIN y participantes que dejaron de ingresar', async () => {
    const list = async (filtros: object = {}) => (await call('POST', '/participantes/comunicar/listar', { start: 0, length: 100, filtros })).data; const db = new DemoDb('America/Lima', store); const all = await list();
    const vin = await list({ motivo: 'sin-vin' }); expect(vin.recordsFiltered).toBe(172); // 170 registros menos la cuenta de prueba, y 3 participantes de antes de pedir el VIN
    expect(vin.data.every((x: any) => x.participanteId ? x.consentimiento !== 'sin-dato' : x.consentimiento === 'sin-dato')).toBe(true); const cut = (await call('GET', `/reportes/mensual/${db.today}?comparar=${addDays(db.today, -30)}`)).data; expect(cut.registrados - cut.completos).toBe(172);
    const away = await list({ motivo: 'sin-ingresar' }); expect(away.recordsFiltered).toBeGreaterThan(3); expect(all.totales).toMatchObject({ registros: vin.recordsFiltered + away.recordsFiltered, sinVin: vin.recordsFiltered, sinIngresar: away.recordsFiltered });
    for (const x of away.data) { const p = db.tables.participantes.find(y => y.id === x.participanteId)!; const last = db.events.visitas.filter(v => v.p === p.id).at(-1)?.fecha ?? p['fechaRegistro']; expect(x.dias).toBeGreaterThanOrEqual(60); expect(x.dias).toBe(Math.round((Date.parse(db.today) - Date.parse(last as string)) / 864e5)); expect(p['estado']).toBe(true); }
    const p = (await call('GET', '/administracion/programa/1')).data; expect((await call('POST', '/administracion/programa/guardar', { ...p, diasSinIngreso: 3 })).status).toBe(422);
    expect((await call('POST', '/administracion/programa/guardar', { ...p, diasSinIngreso: 30 })).status).toBe(200); expect((await list({ motivo: 'sin-ingresar' })).recordsFiltered).toBeGreaterThan(away.recordsFiltered);
    expect((await call('GET', '/participantes/comunicar/descargar-excel?f.motivo=sin-ingresar')).status).toBe(200);
  });
  it('las cuentas de prueba no se cuentan, pero siguen en Participantes y en su propia ficha', async () => {
    const total = async (path: string, filtros: object = {}) => (await call('POST', `${path}/listar`, { start: 0, length: 100, filtros })).data; const m = new DemoDb('America/Lima', store).today.slice(0, 7);
    const tests = await total('/participantes', { prueba: '1' }); expect(tests.data.map((x: any) => x.id).sort((a: number, b: number) => a - b)).toEqual([12, 118, 205]); expect(tests.recordsTotal).toBe(240);
    const before = await Promise.all(['participantes', 'canjes', 'visitas', 'beneficios-visitados', 'cupones-reutilizables', 'eventos', 'intentos'].map(p => total('/reportes/' + p))); expect(before[0].recordsTotal).toBe(237); expect(before.flatMap(x => x.data).some((x: any) => x.prueba)).toBe(false);
    expect((await total('/reportes/canjes', { participanteId: '12' })).recordsFiltered).toBe(tests.data.find((x: any) => x.id === 12).canjes); expect(tests.data.find((x: any) => x.id === 12).canjes).toBeGreaterThan(0);
    const dash = (await call('GET', `/obtenerDashboard/${m}`)).data; const p = (await call('GET', '/administracion/programa/1')).data;
    expect((await call('POST', '/administracion/programa/guardar', { ...p, dominiosPrueba: 'https://promotick.com' })).status).toBe(422); expect((await call('POST', '/administracion/programa/guardar', { ...p, dominiosPrueba: null })).status).toBe(200);
    expect((await total('/reportes/participantes')).recordsTotal).toBe(240); expect((await total('/reportes/canjes')).recordsTotal).toBeGreaterThan(before[1].recordsTotal); expect((await call('GET', `/obtenerDashboard/${m}`)).data.visitas).toBeGreaterThan(dash.visitas);
  });
  it('cada aviso tiene el mismo número que el listado que abre y respeta el rol', async () => {
    const alerts = (await call('GET', '/obtenerAvisosDashboard')).data as { tipo: string; total: number }[];
    expect(alerts.length).toBe(8);
    for (const a of alerts) {
      const x = ALERTS[a.tipo]; const filtros = Object.fromEntries(Object.entries(x.query).map(([k, v]) => [k.slice(2), v]));
      expect((await call('POST', `${moduleById(x.module).path}/listar`, { start: 0, length: 1, filtros })).data.recordsFiltered).toBe(a.total);
    }
  });
  it('con validar=1 revisa el Excel sin guardar', async () => {
    const count = async () => (await call('POST', '/administracion/vin/listar', { start: 0, length: 1, filtros: {} })).data.recordsTotal;
    const file = () => { const f = new FormData(); f.append('excelfile', new File([toXlsx([['VIN *', 'ID segmento *'], ['JTDBR32E720123499', 1], ['CORTO', 1]])], 'a.xlsx')); return f; };
    const before = await count(); const review = file(); review.append('validar', '1');
    expect((await call('POST', '/administracion/vin/subir-excel', review)).data).toMatchObject({ correctos: 1, conError: 1, guardado: false });
    expect(await count()).toBe(before);
    expect((await call('POST', '/administracion/vin/subir-excel', file())).data).toMatchObject({ correctos: 1, conError: 1, guardado: true });
    expect(await count()).toBe(before + 1);
  });
  it('imágenes: el nombre dice el registro y el campo, y lo que no se reconoce vuelve con su motivo', async () => {
    const match = async (base: string, archivos: string[]) => (await call('POST', base + '/asignar-imagenes', { archivos })).data.resultados as any[];
    const r = await match('/beneficios', ['1.jpg', 'fotos/18-DETALLE.PNG', '1-otra.jpg', 'promo.jpg', '9999.webp']);
    expect(r[0]).toMatchObject({ id: 1, campo: 'imagen', reemplaza: true, motivo: '' }); expect(r[0].registro).not.toBe(''); expect(r[1]).toMatchObject({ id: 18, campo: 'imagenDetalle' });
    expect(r.slice(2).map(x => x.id)).toEqual([null, null, null]); expect(r.slice(2).map(x => x.motivo)).toEqual([expect.stringContaining('pero el nombre dice otra cosa.'), 'El nombre no coincide con ningún beneficio.', 'No existe el ID 9999.']);
    for (const base of ['/beneficios/marcas', '/beneficios/categorias', '/administracion/banners', '/beneficios/eventos']) expect((await match(base, ['1.png', '1-qqq.png'])).map(x => x.campo)).toEqual(['imagen', null]);
    const [a, b] = await match('/beneficios', ['Latte_de_cortesia_FINAL.jpg', 'latte.jpg']); expect(a).toMatchObject({ campo: 'imagen', registro: 'Latte de cortesía', por: 'nombre', sugerencias: [] }); expect(b.id).toBeNull(); expect(b.sugerencias[0]).toMatchObject({ id: a.id, registro: 'Latte de cortesía', detalle: 'Café Mirador' });
    expect((await call('POST', '/beneficios/asignar-imagenes', { archivos: Array(501).fill('1.jpg') })).status).toBe(422);
    await login('Consulta'); expect((await call('POST', '/beneficios/asignar-imagenes', { archivos: ['1.jpg'] })).status).toBe(403);
  });
  it('imágenes: cada módulo filtra los registros que no tienen', async () => {
    for (const d of RESOURCES.filter(x => x.images)) {
      const m = d.images!.missing; const rows = (await call('POST', `${moduleById(d.module).path}/${d.module === 'categorias' ? 'listar-categorias' : 'listar'}`, { start: 0, length: 500, filtros: { [m.id]: m.value } })).data;
      expect(rows.data.every((x: any) => !x.imagen)).toBe(true); expect(rows.recordsFiltered, d.module).toBe(({ beneficios: 2, marcas: 2, categorias: 1, banners: 0, 'banners-bloque': 0, eventos: 0 } as Record<string, number>)[d.module]);
    }
  });
  it('un RAR se revisa y se guarda con sus asignaciones; el que se repite o no está se rechaza', async () => {
    const zip = (names: string[]) => { const parts = names.map(n => { const b = new Uint8Array(46 + n.length); const v = new DataView(b.buffer); v.setUint32(0, 0x02014b50, true); v.setUint16(28, n.length, true); b.set(new TextEncoder().encode(n), 46); return b; }); const head = new Uint8Array(4); new DataView(head.buffer).setUint32(0, 0x04034b50, true); const end = new Uint8Array(22); const v = new DataView(end.buffer); v.setUint32(0, 0x06054b50, true); v.setUint16(10, names.length, true); v.setUint32(16, 4, true); return new File([head, ...parts, end], 'a.zip'); };
    const open = new FormData(); open.set('archivo', zip(['1.jpg', 'leeme.txt', 'b/foto.png'])); expect((await call('POST', '/beneficios/revisar-comprimido', open)).data).toEqual({ archivos: ['1.jpg', 'b/foto.png'] });
    const save = new FormData(); save.set('archivo', zip(['1.jpg', 'b/foto.png'])); save.set('asignaciones', JSON.stringify([{ nombre: '1.jpg', id: 1, campo: 'imagen' }, { nombre: 'b/foto.png', id: 1, campo: 'imagen' }, { nombre: 'x.jpg', id: 2, campo: 'imagen' }, { nombre: '1.jpg', id: 2, campo: 'titulo' }]));
    expect((await call('POST', '/beneficios/cargar-comprimido', save)).data.resultados.map((x: any) => x.ok)).toEqual([true, false, false, false]);
    const none = new FormData(); none.set('archivo', zip(['leeme.txt'])); expect((await call('POST', '/beneficios/revisar-comprimido', none)).status).toBe(422);
  });
  it('cambia el estado de varios: lo que falla vuelve con su motivo y no detiene al resto', async () => {
    const r = await call('POST', '/seguridad/usuarios/actualizar-estados', { ids: [1, 2, 3, 3, 99], estado: 0 });
    expect(r.data.actualizados).toEqual([2, 3]); expect(r.data.errores.map((e: any) => e.id)).toEqual([1, 99]);
    expect((await call('GET', '/seguridad/usuarios/2')).data.estado).toBe(false);
    expect((await call('POST', '/seguridad/usuarios/actualizar-estados', { ids: [], estado: 0 })).status).toBe(400);
    expect((await call('POST', '/administracion/vin/actualizar-estados', { ids: Array.from({ length: 501 }, (_, i) => i + 1), estado: 0 })).status).toBe(422);
  });
  it('los intentos de ingreso dicen de quién son solo a quien puede ver participantes', async () => {
    const list = async () => (await call('POST', '/reportes/intentos/listar', { length: 100 })).data.data as any[]; const of = (l: any[], u: string) => l.find(x => x.usuario === u);
    await login('Administrador'); const l = await list(); expect(of(l, 'participante060')).toMatchObject({ participanteId: 60, participante: expect.stringContaining(' ') }); expect(of(l, 'admin')).toMatchObject({ participanteId: null, participante: null });
    const rol = (await call('GET', '/seguridad/roles/3')).data; const { participantes, ...permisos } = rol.permisos; expect(participantes).toBeTruthy(); expect((await call('POST', '/seguridad/roles/guardar', { ...rol, permisos })).status).toBeLessThan(300);
    await login('Consulta'); const m = await list(); expect(of(m, 'participante060')).toMatchObject({ participanteId: null, participante: 'participante060', documento: null }); expect(of(m, 'admin').participante).toBeNull();
  });
  it('Consulta no cambia estados en bloque', async () => { await login('Consulta'); expect((await call('POST', '/beneficios/marcas/actualizar-estados', { ids: [1], estado: 0 })).status).toBe(403); });
  it('relacionados: el total es el del listado filtrado y respeta los permisos', async () => {
    const get = async (p: string) => (await call('GET', p + '/relacionados')).data as { grupo: string; total: number; registros: any[] }[];
    const rol = await get('/seguridad/roles/2'); expect(rol[0]).toMatchObject({ grupo: 'usuarios', total: 2 });
    const marca = await get('/beneficios/marcas/4'); const n = (g: string) => marca.find(x => x.grupo === g)!.total;
    expect(n('locales')).toBe((await call('POST', '/beneficios/locales/listar', { length: 1, filtros: { marcaId: '4' } })).data.recordsFiltered);
    expect(n('beneficios')).toBe((await call('GET', '/beneficios/marcas/4')).data.beneficios); expect(marca.every(g => g.registros.length <= 5)).toBe(true);
    const vin = (await call('GET', '/participantes/7')).data.vinId; expect((await call('GET', '/administracion/vin/' + vin)).data).toMatchObject({ participanteId: 7, asignacion: 'asignado' });
    // La ficha de un beneficio no dice quién canjeó.
    expect(JSON.stringify((await get('/beneficios/4')).find(g => g.grupo === 'reporte-canjes'))).not.toMatch(/"P-\d|participante/);
    expect((await call('GET', '/seguridad/menus/1/relacionados')).status).toBe(404); expect((await call('GET', '/seguridad/usuarios/1/relacionados')).status).toBe(404);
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
    const path = '/beneficios/cupones-un-solo-uso'; const by = async (situacion: string) => (await call('POST', path + '/listar', { length: 100, filtros: { situacion } })).data.data as any[];
    const [a, b] = await by('disponible'); const [usado] = await by('canjeado');
    expect((await call('POST', path + '/anular', { ids: [a.id], motivo: '  ' })).status).toBe(422);
    expect((await call('POST', path + '/anular', { ids: [a.id, usado.id, 99999], motivo: 'Lote repetido' })).data).toMatchObject({ actualizados: [a.id], errores: [{ id: usado.id }, { id: 99999 }] });
    expect((await call('GET', `${path}/${a.id}`)).data).toMatchObject({ situacion: 'anulado', motivo: 'Lote repetido' }); expect((await call('GET', `${path}/${usado.id}`)).data.situacion).toBe('canjeado');
    expect((await call('POST', path + '/anular', { ids: [a.id], motivo: 'Otra vez' })).data.actualizados).toEqual([]);
    const re = '/beneficios/beneficios-reutilizables'; const r = (await call('POST', re + '/listar', { length: 1, filtros: { disponibilidad: 'por-agotarse' } })).data.data[0];
    await call('POST', re + '/anular', { ids: [r.id], motivo: 'Campaña cancelada' }); expect((await call('GET', `${re}/${r.id}`)).data).toMatchObject({ disponibilidad: 'anulado', usos: r.usos });
    expect((await call('POST', '/beneficios/marcas/anular', { ids: [1], motivo: 'x' })).status).toBe(403);
    for (const rol of ['Marketing', 'Consulta']) { await login(rol); expect((await call('POST', path + '/anular', { ids: [b.id], motivo: 'x' })).status).toBe(403); }
  });
  it('sin stock: se marca al agotarse y vuelve solo al subir el límite o cargar más cupones', async () => {
    const get = async (p: string) => (await call('GET', p)).data; const sin = async () => (await call('POST', '/beneficios/listar', { length: 100, filtros: { situacion: 'sin-stock', estado: '1' } })).data; const aviso = async () => (await get('/obtenerAvisosDashboard')).find((a: any) => a.tipo === 'beneficios-sin-stock')?.total ?? 0;
    const antes = await sin(); expect(antes.data.map((b: any) => b.id).sort()).toEqual([21, 23]); expect(await aviso()).toBe(2); expect(antes.data.every((b: any) => b.sinStock && b.stockTexto === 'Quedan 0 cupones')).toBe(true);
    const re = '/beneficios/beneficios-reutilizables'; const c = (await call('POST', re + '/listar', { length: 1, filtros: { beneficioId: '23' } })).data.data[0]; expect(c).toMatchObject({ disponibilidad: 'agotado', usos: 100 });
    const bajo = await call('POST', re + '/guardar', { id: c.id, limite: 99 }); expect(bajo.status).toBe(422); expect(bajo.data.campos.limite).toContain('100 veces');
    expect((await call('POST', re + '/guardar', { id: c.id, limite: 150, codigo: 'OTRO', usos: 0 })).status).toBe(200); expect(await get(`${re}/${c.id}`)).toMatchObject({ limite: 150, usos: 100, codigo: c.codigo, disponibilidad: 'disponible' }); expect((await get('/beneficios/23')).stockTexto).toBe('Quedan 50 cupones');
    const f = new FormData(); f.append('excelfile', new File([toXlsx([['ID beneficio *', 'Código *'], [21, 'NUEVO-01']])], 'c.xlsx')); expect((await call('POST', '/beneficios/precarga-cupones/subir-excel', f)).data).toMatchObject({ correctos: 1, guardado: true });
    expect((await get('/beneficios/21')).sinStock).toBe(false); expect((await sin()).data).toEqual([]); expect(await aviso()).toBe(0);
    await call('POST', re + '/anular', { ids: [c.id], motivo: 'Fin' }); expect((await call('POST', re + '/guardar', { id: c.id, limite: 200 })).status).toBe(409); expect((await get('/beneficios/23')).sinStock).toBe(true);
    await login('Consulta'); expect((await call('POST', re + '/guardar', { id: c.id, limite: 200 })).status).toBe(403);
  });
  it('un solo uso: una fila por beneficio, con la suma de sus cupones', async () => {
    const grupos = (await call('POST', '/beneficios/precarga-cupones/listar', { length: 100 })).data.data as any[]; expect(grupos.length).toBeLessThan(10);
    for (const g of grupos) {
      const n = async (filtros: object) => (await call('POST', '/beneficios/cupones-un-solo-uso/listar', { length: 1, filtros: { beneficioId: String(g.id), ...filtros } })).data.recordsFiltered;
      expect([g.total, g.disponibles, g.canjeados, g.anulados]).toEqual(await Promise.all([n({}), n({ situacion: 'disponible' }), n({ situacion: 'canjeado' }), n({ situacion: 'anulado' })])); expect(g.disponibles + g.canjeados + g.anulados).toBe(g.total);
    }
    expect((await call('POST', '/beneficios/precarga-cupones/anular', { ids: [1], motivo: 'x' })).status).not.toBe(200);
  });
  it('reporte de reutilizables: tantos generados como usos, dentro de la campaña, y sin nombre para quien no ve participantes', async () => {
    const list = async (filtros: object, start = 0) => (await call('POST', '/reportes/cupones-reutilizables/listar', { start, length: 100, filtros })).data; const total = await list({}); let suma = 0;
    const cupones = (await call('POST', '/beneficios/beneficios-reutilizables/listar', { length: 100 })).data.data as any[]; const beneficios = new Map((await call('POST', '/beneficios/listar', { length: 100 })).data.data.map((b: any) => [b.id, b])) as Map<number, any>;
    for (const c of cupones) { const g = await list({ cuponId: String(c.id) }); expect([c.codigo, g.recordsFiltered]).toEqual([c.codigo, c.usos]); suma += c.usos; for (const x of g.data) { const b = beneficios.get(c.beneficioId); expect(x).toMatchObject({ codigo: c.codigo, promocionId: b.id, marca: b.marca }); expect(x.participante && x.documento && x.fecha >= b.inicioCampania && (b.sinFin || x.fecha <= b.finCampania)).toBe(true); } }
    const test = (await Promise.all(TEST_IDS.map(participanteId => list({ participanteId })))).reduce((n, x) => n + x.recordsFiltered, 0);
    expect(total.recordsTotal).toBe(suma - test); expect(total.totales.registros).toBe(suma - test); expect((await call('GET', '/reportes/cupones-reutilizables/descargar-excel')).status).toBe(200);
  });
  it('un beneficio importado queda activo y se encuentra por lo que le falta', async () => {
    const f = new FormData(); const head = ['Título *', 'ID segmento *', 'ID categoría *', 'ID marca *', 'Dónde se usa', 'Tipo beneficio *', 'Inicio campaña *', 'Fin campaña *', 'Condiciones'];
    f.append('excelfile', new File([toXlsx([head, ['Con condiciones', 1, 1, 4, '', '2x1', '2027-01-01', '2027-02-01', 'Un cupón por persona.'], ['Sin condiciones', 1, 1, 4, 'linea', '2x1', '2027-01-01', '2027-02-01', '']])], 'b.xlsx'));
    expect((await call('POST', '/beneficios/subir-excel', f)).data).toMatchObject({ correctos: 2, conError: 0, guardado: true });
    const found = (await call('POST', '/beneficios/listar', { length: 100, filtros: { informacion: 'incompleta', estado: '1' }, orden: { campo: 'id', desc: true } })).data.data;
    expect(found.slice(0, 2).map((b: any) => [b.titulo, b.estado, b.faltantes])).toEqual([['Sin condiciones', true, ['Condiciones', 'Imagen del beneficio']], ['Con condiciones', true, ['Imagen del beneficio']]]);
  });
  describe('dónde se usa un beneficio', () => {
    const post = (p: string, b: object) => call('POST', p, b); const get = async (p: string) => (await call('GET', p)).data;
    const total = async (p: string, filtros: object) => (await post(p + '/listar', { start: 0, length: 100, filtros })).data.data as any[];
    it('los departamentos salen de sus locales activos y de hasta dónde llega en línea', async () => {
      const b = await get('/beneficios/1'); const locales = (await total('/beneficios/locales', {})).filter(l => l.marcaId === b.marcaId); const suyos = [...new Set(locales.filter(l => l.estado).map(l => l.departamentoId))].sort((x: any, y: any) => x - y);
      const save = async (x: object) => { const r = await post('/beneficios/guardar', { ...b, ...x }); return r.status === 200 ? get('/beneficios/1') : r.data; };
      expect(await save({ dondeSeUsa: 'locales', localIds: [], tipoCanje: 'codigo' })).toMatchObject({ departamentoIds: suyos, canales: ['locales'], locales: ['Todos los locales'], sinLocales: false });
      expect(await save({ dondeSeUsa: 'linea', lineaAlcance: 'departamentos', lineaDepartamentoIds: [7, 15], tipoCanje: 'web' })).toMatchObject({ departamentoIds: [7, 15], departamentos: ['Callao', 'Lima'], canales: ['linea'], locales: null, localIds: null });
      expect((await total('/beneficios', { departamentoId: '7', canal: 'linea' })).some(x => x.id === 1)).toBe(true); expect((await total('/beneficios', { departamentoId: '7', canal: 'locales' })).some(x => x.id === 1)).toBe(false);
      expect((await total('/beneficios/marcas', { departamentoId: '7' })).some(m => m.id === b.marcaId)).toBe(true);
      expect(await save({ dondeSeUsa: 'ambos', lineaAlcance: 'pais', tipoCanje: 'codigo' })).toMatchObject({ departamentos: ['Todo el país'], lineaDepartamentoIds: null, canales: ['locales', 'linea'] });
      expect((await save({ dondeSeUsa: 'linea', lineaAlcance: 'departamentos', lineaDepartamentoIds: [], tipoCanje: 'web' }))).toMatchObject({ campos: { lineaDepartamentoIds: expect.any(String) } });
      expect((await save({ dondeSeUsa: 'locales', tipoCanje: 'web' }))).toMatchObject({ campos: { tipoCanje: expect.any(String) } });
    });
    it('sin locales activos no se puede elegir «En locales», y el que ya estaba avisa sin impedir corregir otro dato', async () => {
      const b = await get('/beneficios/1'); await post('/beneficios/guardar', { ...b, dondeSeUsa: 'locales', localIds: [], tipoCanje: 'codigo' });
      for (const l of (await total('/beneficios/locales', {})).filter(x => x.marcaId === b.marcaId && x.estado)) await post('/beneficios/locales/actualizar-estado', { id: l.id, estado: 0 });
      const now = await get('/beneficios/1'); expect(now).toMatchObject({ sinLocales: true, departamentoIds: [] }); expect((await total('/beneficios', { situacion: 'sin-locales' })).some(x => x.id === 1)).toBe(true);
      expect((await post('/beneficios/guardar', { ...now, titulo: 'Otro título' })).status).toBe(200);
      const { id: _, ...copia } = now; expect(await post('/beneficios/guardar', copia)).toMatchObject({ status: 422, data: { campos: { dondeSeUsa: expect.stringContaining('no tiene locales activos') } } });
    });
    it('el origen de los cupones llena precargado y reutilizable', async () => {
      const b = await get('/beneficios/2'); for (const [origenCupon, precargado, reutilizable] of [['precargados', true, false], ['reutilizables', false, true], ['generados', false, false]]) { expect((await post('/beneficios/guardar', { ...b, origenCupon })).status).toBe(200); expect(await get('/beneficios/2')).toMatchObject({ origenCupon, precargado, reutilizable }); }
    });
    it('en Excel: vacío es en locales, y al pasar a en línea el canje pasa a compra en la web', async () => {
      const send = async (rows: (string | number)[][]) => { const f = new FormData(); f.append('excelfile', new File([toXlsx(rows)], 'b.xlsx')); return (await call('POST', '/beneficios/subir-excel', f)).data; };
      expect(await send([['ID', 'Dónde se usa', 'ID departamentos en línea'], [1, 'linea', '15; 7']])).toMatchObject({ actualizados: 1, conError: 0 }); expect(await get('/beneficios/1')).toMatchObject({ dondeSeUsa: 'linea', tipoCanje: 'web', departamentoIds: [7, 15] });
      expect(await send([['ID', 'Dónde se usa'], [1, 'locales']])).toMatchObject({ actualizados: 1, conError: 0 }); expect(await get('/beneficios/1')).toMatchObject({ dondeSeUsa: 'locales', tipoCanje: 'codigo', canales: ['locales'] });
      expect((await send([['ID', 'ID departamentos en línea'], [1, '15']])).errores[0].mensaje).toContain('Solo va si se usa en línea');
    });
  });
  describe('un solo Excel crea y actualiza', () => {
    const send = async (path: string, rows: (string | number)[][], validar = false) => { const f = new FormData(); f.append('excelfile', new File([toXlsx(rows)], 'c.xlsx')); if (validar) f.append('validar', '1'); return call('POST', path + '/subir-excel', f); };
    const get = async (path: string, id: number) => (await call('GET', `${path}/${id}`)).data;
    it('completar: llena lo que falta, no borra con celdas vacías y avisa lo que no cambia', async () => {
      const antes = await get('/beneficios', 14); expect(antes.faltantes).toEqual(['Condiciones', 'Imagen del beneficio']);
      const rows = [['ID beneficio', 'Subtítulo', 'Condiciones', 'Cómo usar mi beneficio'], [14, '', 'Un cupón por persona.', ''], [18, '', '', ''], [9999, '', 'Algo', ''], [14, '', 'Repetida', '']];
      const r = (await send('/beneficios', rows, true)).data; expect(r).toMatchObject({ total: 4, correctos: 1, creados: 0, actualizados: 1, sinCambios: 1, conError: 2, guardado: false });
      expect(r.cambios).toEqual([{ fila: 2, id: 14, registro: antes.titulo, dato: 'Condiciones', antes: '', ahora: 'Un cupón por persona.' }]); expect(await get('/beneficios', 14)).toEqual(antes);
      expect((await send('/beneficios', rows)).data).toMatchObject({ actualizados: 1, guardado: true });
      expect(await get('/beneficios', 14)).toEqual({ ...antes, condiciones: 'Un cupón por persona.', faltantes: ['Imagen del beneficio'] });
      expect((await send('/beneficios', rows)).data).toMatchObject({ correctos: 0, sinCambios: 2, conError: 2 });
      await login('Consulta'); expect((await send('/beneficios', rows)).status).toBe(403); expect((await call('GET', '/beneficios/descargar-excel-actualizar')).status).toBe(403);
    });
    it('lo que se descarga para actualizar vuelve sin cambios en todos los módulos', async () => {
      for (const p of ['/beneficios', '/beneficios/marcas', '/beneficios/locales', '/beneficios/categorias', '/beneficios/eventos', '/administracion/vin', '/beneficios/beneficios-reutilizables', '/beneficios/precarga-cupones', '/participantes/importar']) {
        const { status, rows } = await sheetOf(p + '/descargar-excel-actualizar'); expect([p, status]).toEqual([p, 200]);
        expect(rows[0][0]).toBe('ID'); expect(rows.length).toBeGreaterThan(1);
        const r = (await send(p, rows, true)).data; expect([p, r.correctos, r.errores, r.sinCambios]).toEqual([p, 0, [], rows.length - 1]);
      }
    });
    it('respeta los filtros del listado al descargar', async () => {
      const rows = async (q: string) => (await sheetOf('/beneficios/descargar-excel-actualizar' + q)).rows.length - 1;
      expect(await rows('?f.informacion=incompleta')).toBe(2); expect(await rows('')).toBe((await call('POST', '/beneficios/listar', { length: 1 })).data.recordsTotal);
    });
    it('crea y actualiza en el mismo archivo, y sin ID exige lo obligatorio', async () => {
      const total = (await call('POST', '/beneficios/marcas/listar', { length: 1 })).data.recordsTotal; const antes = await get('/beneficios/marcas', 2); const otra = await get('/beneficios/marcas', 3);
      const r = (await send('/beneficios/marcas', [['ID', 'Nombre marca *', 'ID categoría *', 'Página web'], ['', 'Marca del Excel', 1, ''], [2, '', '', 'https://nueva.example.com'], ['', '', 1, ''], [3, antes.nombre, '', '']])).data;
      expect(r).toMatchObject({ creados: 1, actualizados: 1, conError: 2 }); expect(r.errores.map((e: any) => [e.fila, e.mensaje])).toEqual([[4, 'Falta el dato.'], [5, 'Ya está registrado.']]);
      expect(await get('/beneficios/marcas', 2)).toEqual({ ...antes, web: 'https://nueva.example.com' }); expect(await get('/beneficios/marcas', 3)).toEqual(otra);
      expect((await call('POST', '/beneficios/marcas/listar', { length: 1 })).data.recordsTotal).toBe(total + 1);
      expect((await send('/beneficios/marcas', [['ID', 'Página web'], ['', 'https://x.example.com']])).status).toBe(422);
    });
    it('una marca acepta varios segmentos en su categoría', async () => {
      expect((await send('/beneficios/categorias', [['ID', 'ID segmento'], [1, '3; 1']])).data).toMatchObject({ conError: 0 }); expect((await get('/beneficios/categorias', 1)).catalogoIds).toEqual([3, 1]);
      expect((await send('/beneficios/categorias', [['ID', 'ID segmento'], [1, '1; x'], [2, '1; 99']], true)).data.errores.map((e: any) => e.mensaje)).toEqual(['Escribe los IDs separados por punto y coma, ej. 1; 2.', 'No existe el ID 99.']);
    });
    it('no se salta las reglas de editar: cupones usados, VIN y eventos con inscritos', async () => {
      const cupon = await get('/beneficios/beneficios-reutilizables', 4); const limite = (n: number, extra: (string | number)[] = []) => send('/beneficios/beneficios-reutilizables', [['ID', 'Límite de usos', ...(extra.length ? ['Código'] : [])], [4, n, ...extra]]);
      expect((await limite(cupon.usos - 1)).data.errores[0].mensaje).toMatch(/^Ya se usó/); expect((await limite(cupon.usos + 5, ['OTRO-1'])).data.errores[0].mensaje).toMatch(/no se puede cambiar/);
      expect((await limite(cupon.usos + 5)).data.actualizados).toBe(1); expect((await get('/beneficios/beneficios-reutilizables', 4)).usos).toBe(cupon.usos);
      expect((await send('/administracion/vin', [['ID', 'VIN'], [1, 'JTDBR32E720123456']])).data.errores[0].columna).toBe('VIN');
      const evento = (await call('POST', '/beneficios/eventos/listar', { length: 100 })).data.data.find((e: any) => e.inscripciones > 0 && e.modalidad === 'sorteo');
      expect((await send('/beneficios/eventos', [['ID', 'Modalidad'], [evento.id, 'directo']])).data.errores[0].mensaje).toMatch(/inscritas/);
    });
    it('un rol que importa pero no edita solo puede crear', async () => {
      await login('Administrador'); const rol = await get('/seguridad/roles', 2); await call('POST', '/seguridad/roles/guardar', { ...rol, permisos: { ...rol.permisos, marcas: ['ver', 'crear', 'importar'] } }); await login('Marketing');
      const r = (await send('/beneficios/marcas', [['ID', 'Nombre marca', 'ID categoría'], ['', 'Solo nueva', 1], [2, 'Cambiada', '']])).data; expect(r).toMatchObject({ creados: 1, actualizados: 0, conError: 1 }); expect(r.errores[0].mensaje).toMatch(/no permite actualizar/);
    });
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
    for (const c of canjes) { const b = by.get(c.promocionId); expect(c.fecha >= b.inicioCampania && (b.sinFin || c.fecha <= b.finCampania)).toBe(true); }
  });
  it('la situación de una campaña sale de sus fechas y el filtro coincide con lo que se ve', async () => {
    const list = async (filtros: Record<string, string>) => (await call('POST', '/beneficios/listar', { length: 100, filtros })).data.data as any[];
    const all = await list({}); const today = new DemoDb('America/Lima', store).today;
    for (const s of ['programada', 'vigente', 'por-vencer', 'vencida']) { const some = await list({ situacion: s }); expect(some.length).toBeGreaterThan(0); expect(some.map(b => b.id)).toEqual(all.filter(b => b.campania === s).map(b => b.id)); }
    for (const b of all) expect([!b.sinFin && b.finCampania < today, b.inicioCampania > today]).toEqual([b.campania === 'vencida', b.campania === 'programada']);
    const aviso = (await call('GET', '/obtenerAvisosDashboard')).data.find((a: any) => a.tipo === 'campanias-por-vencer'); expect(aviso.total).toBe((await list({ situacion: 'por-vencer', estado: '1' })).length);
  });
  it('anular un lote: cuenta antes, solo toca lo disponible y cada Excel es un lote nuevo', async () => {
    const path = '/beneficios/cupones-un-solo-uso'; const of = async (loteId: number) => (await call('POST', path + '/listar', { length: 100, filtros: { loteId: String(loteId) } })).data.data as any[];
    const { loteId } = (await call('GET', path + '/1')).data; const antes = await of(loteId); const libres = antes.filter(c => c.situacion === 'disponible').length; expect(libres).toBeGreaterThan(0); expect(libres).toBeLessThan(antes.length);
    expect((await call('POST', path + '/anular-lote', { lote: loteId, validar: true })).data).toEqual({ total: antes.length, anulables: libres, grupos: 1, anulado: false }); expect(await of(loteId)).toEqual(antes);
    expect((await call('POST', path + '/anular-lote', { lote: loteId })).status).toBe(422); expect((await call('POST', path + '/anular-lote', { lote: 9999, motivo: 'x' })).status).toBe(404);
    expect((await call('POST', path + '/anular-lote', { lote: loteId, motivo: 'Lote mal cargado' })).data).toMatchObject({ anulables: libres, anulado: true });
    const luego = await of(loteId); expect(luego.filter(c => c.situacion === 'disponible')).toEqual([]); expect(luego.filter(c => c.situacion === 'canjeado')).toEqual(antes.filter(c => c.situacion === 'canjeado')); expect(luego.filter(c => c.motivo === 'Lote mal cargado')).toHaveLength(libres);
    const f = new FormData(); f.append('excelfile', new File([toXlsx([['ID beneficio *', 'Código *'], [1, 'NUEVO-1'], [6, 'NUEVO-2']])], 'navidad.xlsx')); expect((await call('POST', '/beneficios/precarga-cupones/subir-excel', f)).data).toMatchObject({ creados: 2 });
    const nuevos = (await call('POST', path + '/listar', { length: 2, orden: { campo: 'id', desc: true } })).data.data; expect(nuevos[0].lote).toMatch(/^navidad\.xlsx · \d\d\/\d\d\/\d{4} \d\d:\d\d$/); expect(nuevos[0].loteId).toBe(nuevos[1].loteId);
    await login('Marketing'); expect((await call('POST', path + '/anular-lote', { lote: nuevos[0].loteId, motivo: 'x' })).status).toBe(403);
  });
  it('sin fecha de fin: sigue vigente, y la fecha se exige si no se marca', async () => {
    const get = async () => (await call('GET', '/beneficios/3')).data; const b = await get(); const save = (x: object) => call('POST', '/beneficios/guardar', { ...b, ...x });
    expect((await save({ sinFin: false, finCampania: null })).data.campos).toHaveProperty('finCampania');
    expect((await save({ sinFin: true, finCampania: null })).status).toBe(200); expect(await get()).toMatchObject({ sinFin: true, finCampania: null, campania: 'vigente' });
    const send = (rows: (string | number)[][]) => { const f = new FormData(); f.append('excelfile', new File([toXlsx(rows)], 'b.xlsx')); return call('POST', '/beneficios/subir-excel', f); };
    expect((await send([['ID', 'Fin campaña'], [3, '2040-05-01']])).data).toMatchObject({ actualizados: 1 }); expect(await get()).toMatchObject({ sinFin: false, finCampania: '2040-05-01' });
    expect((await send([['Título *', 'ID segmento *', 'ID categoría *', 'ID marca *', 'Tipo beneficio *', 'Inicio campaña *', 'Fin campaña'], ['Sin fin', 1, 1, 4, '2x1', '2020-01-01', '']])).data).toMatchObject({ creados: 1 });
    const nuevo = (await call('POST', '/beneficios/listar', { length: 1, orden: { campo: 'id', desc: true } })).data.data[0]; expect(nuevo).toMatchObject({ titulo: 'Sin fin', sinFin: true, campania: 'vigente' });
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
  it('lo que se quitó ya no responde: registro de cambios, historial, importaciones, descargas y montos', async () => {
    for (const p of ['/seguridad/cambios', '/seguridad/importaciones', '/seguridad/descargas', '/reportes/consumos']) expect([p, (await call('POST', p + '/listar', {})).status]).toEqual([p, 404]);
    for (const p of ['/beneficios/1/historial', '/administracion/vin/importaciones', '/opciones/usuarios']) expect([p, (await call('GET', p)).status]).toEqual([p, 404]);
  });
  it('la actividad cuadra con el listado, no revela participantes y respeta permisos', async () => {
    const p = (await call('POST', '/participantes/listar', { start: 0, length: 1, orden: { campo: 'canjes', desc: true } })).data.data[0];
    const a = (await call('GET', `/participantes/${p.id}/actividad`)).data;
    expect([a.visitas, a.canjes]).toEqual([p.visitas, p.canjes]); expect(a.recientes.length).toBe(10);
    expect(JSON.stringify((await call('GET', '/beneficios/1/actividad')).data)).not.toMatch(/participante\d|@example/);
    expect((await call('GET', '/beneficios/marcas/1/actividad')).status).toBe(404); expect((await call('GET', '/beneficios/9999/actividad')).status).toBe(404);
    await login('Consulta');
    expect((await call('GET', '/beneficios/1/actividad')).status).toBe(200);
  });
  it('importa las filas buenas y explica las malas', async () => {
    const file = async (rows: (string | number)[][]) => { const f = new FormData(); f.append('excelfile', new File([toXlsx(rows)], 'a.xlsx')); return f; };
    const r = await call('POST', '/administracion/vin/subir-excel', await file([['VIN *', 'ID segmento *'], ['JTDBR32E720123456', 1], ['CORTO', 1], ['JTDBR32E720123457', 99], ['JTDBR32E720123456', 1]]));
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ total: 4, correctos: 1, conError: 3 });
    expect(r.data.errores.map((e: any) => e.fila)).toEqual([3, 4, 5]);
    expect((await call('POST', '/administracion/vin/subir-excel', await file([['Otra']]))).status).toBe(422);
  });
});

describe('segmentos, VIN, banners e invitados', () => {
  beforeEach(async () => { await login('Administrador'); });
  const send = (path: string, rows: (string | number)[][], field = 'excelfile') => { const f = new FormData(); f.append(field, new File([toXlsx(rows)], 'a.xlsx')); return call('POST', path, f); };
  const list = async (path: string, filtros = {}, length = 100) => (await call('POST', path + '/listar', { start: 0, length, filtros })).data;
  const HEAD = ['ID', 'Tipo documento', 'Nro documento', 'Nombres', 'Apellido paterno', 'Email', 'ID segmento', 'VIN'];
  const person = (doc: string, vin: string) => ['', 'DNI', doc, 'Ana', 'Ruiz', `p${doc}@example.com`, 1, vin];

  it('sin un VIN registrado y libre no hay participante', async () => {
    const free = (await list('/administracion/vin', { asignacion: 'disponible' })).data.map((x: any) => x.vin); const used = (await call('GET', '/participantes/7')).data.vin;
    const r = await send('/participantes/importar/subir-excel', [HEAD, person('90000001', free[0]), person('90000002', ''), person('90000003', 'JTDBR32E720123456'), person('90000004', used), person('90000005', free[0].toLowerCase()), person('90000006', free[1])]);
    expect(r.data.creados).toBe(2); expect(r.data.errores.map((e: any) => [e.fila, e.columna, e.mensaje])).toEqual([[3, 'VIN', 'Falta el dato.'], [4, 'VIN', 'No existe en el módulo VIN. Regístralo primero.'], [5, 'VIN', 'Ya es de otro participante.'], [6, 'VIN', 'Está repetido en el archivo.']]);
    expect((await list('/administracion/vin', { asignacion: 'disponible' })).recordsFiltered).toBe(free.length - 2);
    // Conservar el propio no es un error; tomar el de otro, sí.
    expect((await send('/participantes/importar/subir-excel', [HEAD, [7, '', '', 'Nuevo nombre', '', '', '', used]])).data).toMatchObject({ actualizados: 1, conError: 0 });
    expect((await send('/participantes/importar/subir-excel', [['ID', 'VIN'], [8, used]])).data.errores[0].mensaje).toBe('Ya es de otro participante.');
  });
  it('ningún VIN se repite, y quienes no lo tienen se encuentran con un filtro', async () => {
    const vins = server.db.tables.participantes.map(p => p['vin']).filter(Boolean); expect(new Set(vins).size).toBe(vins.length);
    const none = await list('/participantes', { conVin: '0' }); expect(none.recordsFiltered).toBe(240 - vins.length); expect(none.data.length && none.data.every((x: any) => !x.vin)).toBe(true); expect((await list('/participantes', { conVin: '1' })).recordsFiltered).toBe(vins.length);
    expect((await list('/reportes/participantes', { conVin: '0' })).recordsFiltered).toBe(none.recordsFiltered); expect((await call('GET', '/reportes/participantes/descargar-excel?f.conVin=0')).status).toBe(200);
    // Al recibir su VIN toma su segmento, aunque el archivo diga otro.
    const free = (await list('/administracion/vin', { asignacion: 'disponible', catalogoId: '3' })).data[0]; const id = none.data[0].id;
    expect((await send('/participantes/importar/subir-excel', [['ID', 'VIN', 'ID segmento'], [id, free.vin, 1]])).data).toMatchObject({ actualizados: 1, conError: 0 }); expect((await call('GET', '/participantes/' + id)).data).toMatchObject({ vin: free.vin, catalogoId: 3 });
  });
  it('el segmento del participante es el de su VIN: al crear, y cuando el VIN cambia', async () => {
    const free = (await list('/administracion/vin', { asignacion: 'disponible', catalogoId: '2' })).data[0]; const doc = '90000077';
    expect((await send('/participantes/importar/subir-excel', [['Tipo documento', 'Nro documento', 'Nombres', 'Apellido paterno', 'Email', 'VIN'], ['DNI', doc, 'Ana', 'Ruiz', 'p77@example.com', free.vin]])).data).toMatchObject({ creados: 1, conError: 0 });
    const mine = () => server.db.tables.participantes.find(p => p['nroDocumento'] === doc)!; expect(mine()['catalogoId']).toBe(2);
    expect((await send('/administracion/vin/subir-excel', [['ID', 'ID segmento'], [free.id, 3]])).data).toMatchObject({ actualizados: 1, conError: 0 }); expect(mine()['catalogoId']).toBe(3);
  });
  it('las cuentas de prueba se inscriben, pero no entran en el sorteo', async () => {
    const tests = new Set(server.db.tables.participantes.filter(p => /@(promotick|plazapoints)\.com$/.test(String(p['email']))).map(p => p.id)); const e = server.db.tables.eventos.find(x => x.id === 3)!;
    const waiting = server.db.tables.inscripciones.filter(x => x['eventoId'] === 3 && x['situacion'] === 'en-sorteo'); const inside = waiting.filter(x => tests.has(Number(x['participanteId']))); expect(inside.length).toBeGreaterThan(0);
    const pool = server.db.candidates(e); expect(pool.some(x => tests.has(Number(x['participanteId'])))).toBe(false); expect(pool.length).toBeLessThan(waiting.length);
  });
  it('el encabezado anterior «ID catálogo» se sigue leyendo', async () => {
    expect((await send('/administracion/vin/subir-excel', [['VIN', 'ID catálogo'], ['JTDBR32E720123456', 2]])).data).toMatchObject({ creados: 1, conError: 0 });
  });
  it('hay dos módulos de banners y cada segmento tiene su propio orden', async () => {
    for (const [base, n] of [['/administracion/banners', 6], ['/administracion/banners-bloque', 4]] as const) {
      const all = (await list(base)).data as any[]; expect(all).toHaveLength(n); expect(all.every(b => !('ubicacion' in b))).toBe(true);
      expect(all.map(b => [b.catalogoId, b.orden])).toEqual([...all].map(b => [b.catalogoId, b.orden]).sort((a, b) => a[0] - b[0] || a[1] - b[1]));
      for (const s of new Set(all.map(b => b.catalogoId))) expect(all.filter(b => b.catalogoId === s).map(b => b.orden)).toEqual(all.filter(b => b.catalogoId === s).map((_, i) => i + 1));
    }
  });
  it('las marcas sin orden van después de las numeradas, de la A a la Z, en los dos sentidos', async () => {
    const m = server.db.tables.marcas; m.forEach((x, i) => { x['orden'] = i < 3 ? i + 1 : null; });
    for (const desc of [false, true]) {
      const rows = (await call('POST', '/beneficios/marcas/listar', { start: 0, length: 100, orden: { campo: 'orden', desc } })).data.data as any[];
      expect(rows.slice(0, 3).map(x => x.orden)).toEqual(desc ? [3, 2, 1] : [1, 2, 3]); const rest = rows.slice(3).map(x => x.nombre); expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b, 'es')));
    }
  });
  it('cada cupón de un solo uso canjeado dice quién lo canjeó, y es el mismo canje del reporte', async () => {
    const all = (await list('/beneficios/cupones-un-solo-uso')).data as any[]; const used = all.filter(c => c.situacion === 'canjeado'); expect(used.length).toBeGreaterThan(20);
    expect(used.filter(c => !c.participante || !c.documento || !c.fechaCanje)).toEqual([]); expect(all.filter(c => c.situacion !== 'canjeado' && c.participante)).toEqual([]);
    const x = used[0]; const hit = (await call('POST', '/reportes/canjes/listar', { start: 0, length: 5, busqueda: x.codigo })).data.data; expect(hit).toHaveLength(1); expect(hit[0]).toMatchObject({ participanteId: x.participanteId, promocionId: x.beneficioId });
  });
  it('uso de cupones: lo que valida la marca se confirma con su Excel, y lo nuestro se marca solo', async () => {
    const rows = (await Promise.all(['usado', 'por-confirmar', 'vencido', 'por-usar'].flatMap(uso => ['1', '6', '3', '5'].map(beneficioId => list('/reportes/canjes', { uso, beneficioId }))))).flatMap(x => x.data) as any[]; const by = new Map(((await list('/beneficios')).data as any[]).map(b => [b.id, b]));
    expect(new Set(rows.map(r => r.uso))).toEqual(new Set(['usado', 'por-confirmar', 'vencido', ...(rows.some(r => r.uso === 'por-usar') ? ['por-usar'] : [])]));
    for (const r of rows) { expect(!!r.fechaUso).toBe(r.uso === 'usado'); if (r.uso === 'por-confirmar') expect(by.get(r.promocionId).validador).toBe('marca'); if (r.uso === 'vencido') expect(by.get(r.promocionId).validador).toBe('nuestro'); }
    const libre = rows.find(r => r.uso === 'por-confirmar' && r.fecha < new Date(Date.now() - 864e5 * 2).toISOString().slice(0, 10))!; const nuestro = rows.find(r => r.uso === 'vencido')!; const usado = rows.find(r => r.uso === 'usado' && by.get(r.promocionId).validador === 'marca')!;
    const reut = ((await list('/beneficios/beneficios-reutilizables')).data as any[])[0]; const nadie = ((await list('/beneficios/cupones-un-solo-uso')).data as any[]).find(c => c.situacion === 'disponible');
    const up = async (filas: unknown[][], validar = false) => { const f = new FormData(); f.append('excelfile', new File([toXlsx([['Código *', 'Fecha de uso *'], ...filas] as any)], 'marca.xlsx')); if (validar) f.append('validar', '1'); return (await call('POST', '/beneficios/usos-de-cupones/subir-excel', f)).data; };
    const r = await up([[libre.cupon.toLowerCase(), libre.fecha], [nuestro.cupon, nuestro.fecha], [usado.cupon, usado.fechaUso], [reut.codigo, libre.fecha], [nadie.codigo, libre.fecha], ['NO-EXISTE', libre.fecha]]);
    expect(r).toMatchObject({ creados: 1, conError: 5 }); expect(r.errores.map((e: any) => e.mensaje).join(' ')).toMatch(/marca solo.*Ya está registrado.*reutilizable.*Nadie ha generado.*No existe/);
    const otro = ((await list('/reportes/canjes')).data as any[]).find(x => x.uso === 'por-confirmar' && x.fecha < new Date(Date.now() - 864e5 * 2).toISOString().slice(0, 10)); expect((await up([[otro.cupon, '2020-01-01']], true)).errores[0].mensaje).toContain('se generó después'); expect((await up([[otro.cupon, '2099-01-01']], true)).errores[0].mensaje).toContain('futura');
    expect((await call('POST', '/reportes/canjes/listar', { start: 0, length: 5, busqueda: libre.cupon })).data.data[0]).toMatchObject({ uso: 'usado', fechaUso: libre.fecha });
    const u = (await call('POST', '/beneficios/usos-de-cupones/listar', { start: 0, length: 5, busqueda: libre.cupon })).data.data; expect(u).toHaveLength(1); expect(u[0]).toMatchObject({ codigo: libre.cupon, beneficioId: libre.promocionId });
    for (const g of (await call('POST', '/beneficios/precarga-cupones/listar', { length: 100 })).data.data as any[]) expect(g.usados).toBeLessThanOrEqual(g.canjeados);
  });
  it('el Excel de beneficios indica la vigencia de cada cupón y quién lo valida', async () => {
    const up = async (...filas: unknown[][]) => { const f = new FormData(); f.append('excelfile', new File([toXlsx([['Título *', 'ID segmento *', 'ID categoría *', 'ID marca *', 'Tipo beneficio *', 'Inicio campaña *', 'Vigencia del cupón', 'Unidad de la vigencia', 'Quién valida el cupón'], ...filas.map((x, i) => ['Vigencia ' + i, 1, 1, 1, '2x1', '2027-01-01', ...x])] as any)], 'b.xlsx')); return (await call('POST', '/beneficios/subir-excel', f)).data; };
    expect(await up([72, '', ''], [2, 'dias', 'nuestro'], ['', '', ''])).toMatchObject({ creados: 3, conError: 0 });
    const all = ((await list('/beneficios')).data as any[]).filter(b => /^Vigencia \d/.test(b.titulo)).sort((a, b) => a.id - b.id); expect(all.map(b => [b.vigenciaTexto, b.validador])).toEqual([['72 horas', 'marca'], ['2 días', 'nuestro'], ['3 horas', 'marca']]);
    const bad = await up([400, 'dias', ''], ['', 'dias', ''], [0, 'horas', '']); expect(bad.conError).toBe(3); expect(bad.errores.map((e: any) => e.columna)).toEqual(['Vigencia del cupón', 'Vigencia del cupón', 'Vigencia del cupón']);
    const f = new FormData(); f.append('excelfile', new File([toXlsx([['ID', 'Vigencia del cupón'], [all[0].id, 48]] as any)], 'b.xlsx')); expect((await call('POST', '/beneficios/subir-excel', f)).data).toMatchObject({ actualizados: 1 }); expect((await call('GET', '/beneficios/' + all[0].id)).data.vigenciaTexto).toBe('48 horas');
  });
  it('ningún módulo habla de montos descontados ni del código identificador', async () => {
    for (const d of RESOURCES.filter(x => x.module.startsWith('reporte-'))) expect(JSON.stringify([d.columns, d.totals, d.card])).not.toMatch(/monto|identificador/i);
    expect(Object.keys((await call('GET', '/reportes/canjes/1')).data).filter(k => /monto|identificador|consumo/i.test(k))).toEqual([]);
  });
  it('el pin y el distrito no se contradicen: ni en el formulario ni en el Excel', async () => {
    const l = (await call('GET', '/beneficios/locales/1')).data; const save = (x: object) => call('POST', '/beneficios/locales/actualizar', { ...l, ...x });
    const bad = await save({ ubigeo: '150122', ubicacion: { lat: -16.399, lng: -71.535 } }); expect(bad.status).toBe(422); expect(bad.data.campos.ubicacion).toContain('Arequipa'); expect((await save({})).status).toBe(200);
    const x = await send('/beneficios/locales/subir-excel', [['Nombre', 'ID marca', 'Dirección', 'ID distrito', 'Latitud', 'Longitud'], ['Local lejano', 1, 'Calle 1', 150122, '-16.399', '-71.535']]);
    expect(x.data.errores.map((e: any) => e.mensaje).join()).toContain('Arequipa');
  });
  it('los invitados se combinan sin repetir personas', async () => {
    const count = async (invitados: unknown, eventoId?: number) => (await call('POST', '/beneficios/eventos/contar-invitados', { invitados, eventoId })).data;
    const seg = await count({ segmentos: [2], vines: [], participantes: [] }); const inside = server.db.tables.participantes.find(p => p['catalogoId'] === 2 && p['estado'])!; const out = server.db.tables.participantes.find(p => p['catalogoId'] === 1 && p['estado'])!;
    const vin = (await call('GET', '/participantes/' + inside.id)).data.vinId;
    expect(await count({ segmentos: [2], vines: [vin, 250], participantes: [inside.id, out.id] })).toEqual({ total: seg.total + 1, repetidos: 1, sinParticipante: 1, inscritosFuera: 0 });
    expect((await count({ segmentos: [], vines: [], participantes: [out.id] }, 1)).inscritosFuera).toBeGreaterThan(30);
  });
  it('un evento privado exige invitados, y su lista cuadra con el total', async () => {
    const e = (await call('GET', '/beneficios/eventos/1')).data; expect(e.publico).toBe('privado'); expect((await list('/beneficios/invitados', { eventoId: '1' })).recordsFiltered).toBe(e.personasTotal); expect(e.personasTotal).toBeGreaterThanOrEqual(e.invitadosTotal);
    const total = async (f: object) => (await list('/beneficios/invitados', { eventoId: '1', ...f })).recordsFiltered; expect(await total({ situacion: 'en-sorteo' })).toBe(e.inscripciones); expect(await total({ origen: 'ninguno' })).toBe(e.personasTotal - e.invitadosTotal);
    expect((await list('/beneficios/invitados', { eventoId: '1', situacion: 'en-sorteo' })).recordsFiltered).toBeGreaterThan(0); expect((await call('POST', '/beneficios/eventos/contar-invitados', { invitados: e.invitados, eventoId: 1 })).data).toMatchObject({ total: e.invitadosTotal, inscritosFuera: 0 });
    const none = await call('POST', '/beneficios/eventos/actualizar', { ...e, invitados: { segmentos: [], vines: [], participantes: [] } }); expect([none.status, Object.keys(none.data.campos)]).toEqual([422, ['invitados']]);
    expect((await call('POST', '/beneficios/eventos/actualizar', { ...e, invitados: { segmentos: [], vines: [9999], participantes: [] } })).status).toBe(422);
    expect((await call('POST', '/beneficios/eventos/actualizar', { ...e, publico: 'masivo' })).status).toBe(200); expect(server.db.find('eventos', 1)!['invitados']).toBeNull(); expect((await list('/beneficios/invitados', { eventoId: '1' })).recordsFiltered).toBe(0);
    expect(JSON.stringify((await list('/beneficios/eventos')).data)).not.toContain('"invitados":');
  });
  it('la lista en Excel reconoce VIN y documentos, y explica lo que no', async () => {
    const vin = (await call('GET', '/participantes/7')).data.vin; const off = server.db.tables.participantes.find(p => !p['estado'])!;
    const r = await send('/beneficios/eventos/leer-invitados', [['VIN', 'Nro documento'], [vin, ''], ['', '00000008'], ['NOEXISTE', ''], ['', String(off['nroDocumento'])]]);
    expect([r.data.vines.length, r.data.participantes.map((x: any) => x.id)]).toEqual([1, [8]]); expect(r.data.errores.map((e: any) => [e.fila, e.mensaje])).toEqual([[4, 'No existe ese VIN.'], [5, 'Está inactivo.']]);
    expect((await send('/beneficios/eventos/leer-invitados', [['Nombre'], ['Ana']])).status).toBe(422);
    await login('Consulta'); expect((await call('POST', '/beneficios/eventos/contar-invitados', { invitados: {} })).status).toBe(403);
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

describe('marcas, locales y beneficios como los muestra la webview', () => {
  beforeEach(() => login('Administrador'));
  const get = async (p: string) => (await call('GET', p)).data; const post = (p: string, b: unknown) => call('POST', p, b);
  const list = async (p: string, filtros: Record<string, string>) => (await post(p + '/listar', { length: 100, filtros })).data.data;
  const upload = (p: string, rows: (string | number)[][]) => { const f = new FormData(); f.set('excelfile', new Blob([toXlsx(rows)]), 'a.xlsx'); return post(p + '/subir-excel', f); };

  it('el horario del local es un texto libre y opcional', async () => {
    const l = await get('/beneficios/locales/1'); expect(l).toMatchObject({ horario: 'Lun a Dom: 10:00 a 21:00', zona: 'Miraflores, Lima', departamentoId: 15 }); const save = (horario: string | null) => post('/beneficios/locales/actualizar', { ...l, horario });
    expect((await save('x'.repeat(201))).data.campos.horario).toBeTruthy(); expect((await save('Lun a Vie: 9 a 6\nFeriados: cerrado')).status).toBe(200); expect((await get('/beneficios/locales/1')).horario).toBe('Lun a Vie: 9 a 6\nFeriados: cerrado');
    expect((await save(null)).status).toBe(200); expect((await get('/beneficios/locales/1')).horario).toBeNull();
  });
  it('revisa distrito, punto y teléfono', async () => {
    const l = await get('/beneficios/locales/1'); const bad = async (x: object) => (await post('/beneficios/locales/actualizar', { ...l, ...x })).data.campos;
    expect((await bad({ ubigeo: '159999' })).ubigeo).toBeTruthy(); expect((await bad({ ubicacion: { lat: 95, lng: 0 } })).ubicacion).toBeTruthy(); expect((await bad({ telefono: '+5112' })).telefono).toBeTruthy();
  });
  it('un beneficio solo admite locales de su marca; sin elegir, son todos', async () => {
    const b = await get('/beneficios/1'); expect(b.locales).toEqual(['Todos los locales']); const ajeno = (await list('/beneficios/locales', { marcaId: '2' }))[0].id;
    expect((await post('/beneficios/guardar', { ...b, localIds: [ajeno] })).data.campos.localIds).toBeTruthy();
    expect((await list('/beneficios/locales', { beneficioId: '1' })).length).toBe((await list('/beneficios/locales', { marcaId: String(b.marcaId) })).length);
  });
  it('precios y vigencia: el descuento no supera al regular, 0 es gratis y el cupón vence en horas o días', async () => {
    const b = await get('/beneficios/1'); const bad = async (x: object) => (await post('/beneficios/guardar', { ...b, ...x })).data.campos;
    expect((await bad({ precioRegular: 50, precioDescuento: 60 })).precioDescuento).toContain('mayor'); expect((await bad({ precioRegular: null, precioDescuento: 0 })).precioDescuento).toContain('regular'); expect((await bad({ vigenciaCupon: 400, vigenciaUnidad: 'dias' })).vigenciaCupon).toBeTruthy();
    expect((await post('/beneficios/guardar', { ...b, tipoBeneficio: '3x2', valorBeneficio: null, precioRegular: 50, precioDescuento: 0, especial: true })).status).toBe(200);
    expect(await get('/beneficios/1')).toMatchObject({ valor: '3x2', precio: 'GRATIS (regular S/ 50.00)', vigenciaTexto: '3 horas', webMarca: 'https://example.com/trattorialido' }); expect((await list('/beneficios', { especial: '1' })).some((x: any) => x.id === 1)).toBe(true);
  });
  it('los Excel traen los datos nuevos y dicen qué corregir', async () => {
    const m = await upload('/beneficios/marcas', [['Nombre marca *', 'ID categoría *', 'Página web', 'Orden'], ['Marca uno', 2, 'https://example.com', 3], ['Marca dos', 2, 'ejemplo', ''], ['Marca tres', 2, '', '']]);
    expect(m.data.errores.map((e: any) => e.columna)).toEqual(['Página web']); expect((await list('/beneficios/marcas', {})).find((x: any) => x.nombre === 'Marca uno')).toMatchObject({ web: 'https://example.com', orden: 3, estado: true });
    const head = ['ID marca *', 'Nombre local *', 'ID distrito *', 'Dirección local *', 'Latitud *', 'Longitud *', 'Teléfono', 'Correo', 'Horario'];
    const l = await upload('/beneficios/locales', [head, [1, 'Chachapoyas', 10101, 'Jr. Uno 1', '-6.23', '-77.87', '987654321', '', 'Todo el día'], [1, 'Otro', 999999, 'Jr. Dos 2', '-6.2', '-77.8', '', '', ''], [1, 'Tercero', 150122, 'Jr. Tres 3', '-12.1', '-77', '123', '', '']]);
    expect(l.data.errores.map((e: any) => e.columna)).toEqual(['ID distrito', 'Teléfono']); expect((await list('/beneficios/locales', { departamentoId: '1' }))[0]).toMatchObject({ telefono: '+51987654321', ubigeo: '010101', departamento: 'Amazonas', horario: 'Todo el día' });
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
  it('revisa color, prefijo y vigencia, y guarda lo que cambia', async () => {
    await login('Administrador'); const p = await get('/administracion/programa/1'); const bad = async (x: object) => (await post('/administracion/programa/guardar', { ...p, ...x })).data.campos;
    expect((await bad({ color: '#FFEE00' })).color).toContain('oscuro'); expect((await bad({ color: 'rojo' })).color).toBeTruthy(); expect((await bad({ cuponPrefijo: 'ty' })).cuponPrefijo).toBeTruthy(); expect((await bad({ cuponVigencia: 400, cuponVigenciaUnidad: 'dias' })).cuponVigencia).toBeTruthy(); expect((await bad({ ingreso: 'documento' })).intentosMax).toBeTruthy();
    expect((await post('/administracion/programa/guardar', { ...p, stockBajo: 10 })).status).toBe(200); expect(await get('/administracion/programa/1')).toEqual({ ...p, stockBajo: 10 });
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
  it('sortea una vez entre los inscritos, sin repetir a nadie, y dice quién y cuándo', async () => {
    await login('Marketing'); const before = await get('/beneficios/eventos/3'); expect(before.situacion).toBe('por-sortear');
    const r = await draw(3); expect(r.status).toBe(200); expect(r.data.total).toBe(15); expect(r.data.participaron).toBe(before.candidatos); expect(new Set(r.data.ganadores.map((g: any) => g.codigo)).size).toBe(15);
    const all = await people(3); expect(all.filter(x => x.situacion === 'ganador').map(x => x.codigo).sort()).toEqual(r.data.ganadores.map((g: any) => g.codigo).sort()); expect(all.some(x => x.situacion === 'en-sorteo')).toBe(false);
    expect((await get('/beneficios/eventos/3')).situacion).toBe('sorteado'); expect((await draw(3)).status).toBe(409);
    expect(await get('/beneficios/eventos/3')).toMatchObject({ sorteadoPor: user('Marketing').nombre, sorteadoEn: expect.any(String) });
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
    expect((await save(1, { modalidad: 'directo', aforo: 50 })).data.campos.modalidad).toContain('inscritas'); expect((await save(6, { aforo: 1 })).data.campos.aforo).toContain('entregaron');
    expect((await save(7, { ganadores: 2 })).data.campos.ganadores).toBeTruthy(); expect((await save(7, { fechaSorteo: '2026-01-01T10:00' })).data.campos.fechaSorteo).toBeTruthy();
    expect((await save(1, { fechaSorteo: '2099-01-01T10:00' })).data.campos.fechaSorteo).toContain('antes del evento'); expect((await save(1, { ganadores: 25 })).status).toBe(200);
  });
  it('las fechas nuevas no pueden haber pasado, y las ya guardadas se conservan', async () => {
    await login('Administrador'); const { id: _, ...e } = await get('/beneficios/eventos/6'); const save = (x: object) => post('/beneficios/eventos/actualizar', { ...e, ...x });
    expect((await save({ fechaHora: '2020-01-01T10:00' })).data.campos.fechaHora).toContain('futuras'); expect((await save({ fechaHora: '2099-01-01T10:00' })).data.campos.fechaFin).toContain('después de empezar'); expect((await save({ fechaHora: '2099-01-01T10:00', fechaFin: '2099-01-01T12:00' })).status).toBe(201);
    const past = (await post('/beneficios/eventos/listar', { start: 0, length: 50 })).data.data.find((x: any) => x.situacion === 'finalizado'); const old = await get('/beneficios/eventos/' + past.id);
    expect((await post('/beneficios/eventos/actualizar', { ...old, titulo: 'Otro nombre' })).status).toBe(200); expect((await post('/beneficios/eventos/actualizar', { ...old, fechaHora: '2020-01-01T10:00' })).data.campos.fechaHora).toBeTruthy();
    const { id: __, ...b } = await get('/beneficios/1'); expect((await post('/beneficios/guardar', { ...b, sinFin: false, inicioCampania: '2020-01-01', finCampania: '2020-02-01' })).data.campos).toMatchObject({ finCampania: 'Elige hoy o una fecha futura.' });
  });
  it('un evento se publica, transcurre y pasa al historial en sus fechas', async () => {
    await login('Administrador'); const e = await get('/beneficios/eventos/6'); const save = (x: object) => post('/beneficios/eventos/actualizar', { ...e, ...x }); const day = (n: number) => addDays(todayIso('America/Lima'), n);
    expect((await get('/beneficios/eventos/2')).situacion).toBe('programado'); expect(e.pasaHistorial).toBe(addDays(e.fechaFin.slice(0, 10), 1));
    expect((await save({ fechaPublicacion: day(3) })).status).toBe(200); expect((await get('/beneficios/eventos/6')).situacion).toBe('programado');
    expect((await save({ fechaPublicacion: day(0) })).status).toBe(200); expect((await get('/beneficios/eventos/6')).situacion).toBe('abierta');
    expect((await save({ fechaPublicacion: e.fechaHora.slice(0, 10) })).data.campos.fechaPublicacion).toContain('antes'); expect((await save({ fechaHistorial: e.fechaFin.slice(0, 10) })).data.campos.fechaHistorial).toContain('después'); expect((await save({ fechaFin: null })).data.campos.fechaFin).toBeTruthy();
    const row = server.db.tables.eventos.find(x => x.id === 6)!; const start = row['fechaHora']; row['fechaHora'] = `${day(-1)}T10:00`; row['fechaFin'] = `${day(1)}T10:00`; expect((await get('/beneficios/eventos/6')).situacion).toBe('en-curso'); row['fechaFin'] = `${day(-1)}T12:00`; expect((await get('/beneficios/eventos/6')).situacion).toBe('finalizado'); row['fechaHora'] = start;
  });
  it('sin permiso de Participantes, las inscripciones llegan sin datos personales', async () => {
    await login('Administrador'); const rol = await get('/seguridad/roles/3'); const { participantes: _, ...permisos } = rol.permisos; await post('/seguridad/roles/guardar', { ...rol, permisos });
    await login('Consulta'); const [x] = await people(1); expect(x.codigo).toBeTruthy(); expect([x.participante, x.documento, x.email]).toEqual([null, null, null]);
    expect((await get('/beneficios/eventos/3/relacionados'))[0].registros[0].detalle).toBe('');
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
    const send = async (texto: string) => { const f = new FormData(); f.append('excelfile', new File([toXlsx([['ID beneficio *', 'Cómo usar mi beneficio'], [14, texto]])], 'c.xlsx')); return (await call('POST', '/beneficios/subir-excel', f)).data; };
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
