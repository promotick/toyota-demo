import { addDays, addMonths, startOfMonth } from '@zonacards/ui/core';
import { MODULES, Action } from '../core/access/modules';
import { Permissions } from '../core/auth/session.models';
import { DEMO_USERS } from './demo-users';

export type Rec = Record<string, unknown> & { id: number };
export interface Tables {
  catalogos: Rec[]; categorias: Rec[]; marcas: Rec[]; locales: Rec[]; eventos: Rec[]; vin: Rec[]; banners: Rec[]; beneficios: Rec[];
  reutilizables: Rec[]; precarga: Rec[]; participantes: Rec[]; usuarios: Rec[]; roles: Rec[]; menus: Rec[];
  /** Cambios hechos desde el panel: {tabla, registro, fecha, usuario, accion, cambios}. */
  historial: Rec[];
  /** Excel importados: {fecha, usuario, modulo, archivo, total, correctos, conError, errores}. */
  importaciones: Rec[];
  /** Excel descargados: {fecha, usuario, modulo, contenido, filas, filtros}. */
  descargas: Rec[];
}
export interface Visit { p: number; b: number; fecha: string; hora: string; dispositivo: string }
export interface Redemption extends Visit { cupon: string; consumo: number }
export interface Events { visitas: Visit[]; canjes: Redemption[]; intentos: Rec[] }

/** Generador con semilla: los mismos datos en cada carga, con fechas relativas a hoy. */
function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const img = (id: number) => `demo/${id}.jpg`;

export const LOCALIZACIONES = ['Amazonas', 'Áncash', 'Apurímac', 'Arequipa', 'Ayacucho', 'Cajamarca', 'Callao', 'Cusco', 'Huancavelica', 'Huánuco', 'Ica', 'Junín', 'La Libertad', 'Lambayeque', 'Lima', 'Loreto', 'Madre de Dios', 'Moquegua', 'Pasco', 'Piura', 'Puno', 'San Martín', 'Tacna', 'Tumbes', 'Ucayali']
  .map((nombre, i) => ({ id: i + 1, nombre }));

const CATS = [['Gastronomía', 1640777], ['Cafés y postres', 312418], ['Bienestar', 3757942], ['Deporte', 841130], ['Entretenimiento', 7991579], ['Viajes', 338504], ['Cuidado del auto', 3807386], ['Mascotas', 1108099], ['Salud', 4173251], ['Compras', 5632402]] as const;
const BRANDS = ['Trattoria Lido', 'Brasa Norte', 'Café Mirador', 'Dulce Alba', 'Spa Serena', 'Gimnasio Vértice', 'Cine Aurora', 'Hotel Costa Clara', 'Ruta Andina', 'Taller Prisma', 'Veterinaria Huella', 'Clínica Sauce', 'Mercado Vivo', 'Pizzería Forno'];
/** [título, subtítulo, categoría, marca, foto, tipo, valor] con posiciones de las listas de arriba. */
const OFFERS: readonly [string, string, number, number, number, string, number | null][] = [
  ['20% en toda la carta', 'Almuerzos de lunes a jueves', 1, 1, 1279330, 'porcentaje', 20],
  ['2x1 en pizzas familiares', 'Martes y miércoles', 1, 14, 315755, '2x1', null],
  ['Postre de regalo', 'Por consumo en salón', 2, 4, 376464, 'regalo', null],
  ['15% en bebidas calientes', 'Todos los locales', 2, 3, 302899, 'porcentaje', 15],
  ['Masaje relajante con 30%', 'Previa reserva', 3, 5, 3757942, 'porcentaje', 30],
  ['S/ 50 en circuito de spa', 'Sesión de 60 minutos', 3, 5, 3865676, 'monto', 50],
  ['Matrícula gratis', 'Plan trimestral', 4, 6, 1552242, 'regalo', null],
  ['25% en plan anual', 'Acceso a todas las sedes', 4, 6, 841130, 'porcentaje', 25],
  ['2x1 en entradas 2D', 'De domingo a jueves', 5, 7, 7991579, '2x1', null],
  ['Combo de estreno', 'Canchita mediana de regalo', 5, 7, 436413, 'regalo', null],
  ['Noche extra en la playa', 'Mínimo 2 noches', 6, 8, 338504, 'regalo', null],
  ['18% en habitaciones', 'Desayuno incluido', 6, 8, 258154, 'porcentaje', 18],
  ['S/ 80 en tours de montaña', 'Salidas de fin de semana', 6, 9, 1271619, 'monto', 80],
  ['Alineamiento con 35%', 'Incluye revisión de frenos', 7, 10, 3807386, 'porcentaje', 35],
  ['Rotación de neumáticos gratis', 'Con mantenimiento preventivo', 7, 10, 3806288, 'regalo', null],
  ['Diagnóstico sin costo', 'Con cita previa', 7, 10, 4489749, 'regalo', null],
  ['Baño y corte con 20%', 'Perros y gatos', 8, 11, 1254140, 'porcentaje', 20],
  ['Primera consulta gratis', 'Mascotas nuevas', 8, 11, 1108099, 'regalo', null],
  ['Chequeo preventivo S/ 60 menos', 'Medicina general', 9, 12, 4173251, 'monto', 60],
  ['10% en frutas y verduras', 'Compras desde S/ 80', 10, 13, 264636, 'porcentaje', 10],
  ['Envío gratis', 'Pedidos en la web', 10, 13, 5632402, 'regalo', null],
  ['Hamburguesa doble a precio simple', 'Solo en salón', 1, 2, 70497, 'monto', 18],
  ['Menú degustación con 22%', 'Cenas de viernes', 1, 1, 1267320, 'porcentaje', 22],
  ['Bowl saludable 2x1', 'Todos los lunes', 1, 3, 1640777, '2x1', null],
  ['Parrilla para dos con S/ 40 menos', 'Reserva con un día', 1, 2, 958545, 'monto', 40],
  ['Latte de cortesía', 'Por tu cumpleaños', 2, 3, 312418, 'regalo', null],
];
const EVENTS: readonly [string, string, number, number][] = [
  ['Concierto al aire libre', 'Una noche con bandas locales y zona preferente para participantes.', 1190297, 26], ['Carrera 10K por la ciudad', 'Inscripción gratuita, polo y medalla para quienes completen la ruta.', 2526878, 41],
  ['Festival de música', 'Ingreso para dos personas al festival de fin de temporada.', 2263436, 12], ['Encuentro de participantes', 'Tarde de networking con activaciones y sorteos.', 2422290, -9], ['Caminata de montaña', 'Ruta guiada para principiantes, con transporte incluido.', 1271619, -34],
];
const NAMES = ['Ariel', 'Noa', 'Cruz', 'Sol', 'Alexis', 'Yael', 'Robin', 'Dani', 'Mar', 'Guadalupe', 'Trinidad', 'Andy', 'René', 'Paz', 'Santi', 'Francis', 'Jael', 'Kim', 'Luz', 'Abril'];
const SURNAMES = ['Aguilar', 'Benites', 'Campos', 'Duarte', 'Espino', 'Farfán', 'Garrido', 'Huerta', 'Ibarra', 'Jara', 'Luna', 'Mejía', 'Navarro', 'Olaya', 'Palacios', 'Quiroz', 'Rosales', 'Sotelo', 'Tapia', 'Urrutia'];
const DEVICES = ['Móvil', 'Móvil', 'Móvil', 'Computadora', 'Tablet'];

const all = (ids: readonly string[], actions?: readonly Action[]): Permissions =>
  Object.fromEntries(MODULES.filter(m => ids.includes(m.id)).map(m => [m.id, m.acciones.filter(a => !actions || actions.includes(a))]));
const ALL_IDS = MODULES.map(m => m.id);
const BUSINESS = MODULES.filter(m => m.grupo !== 'Seguridad').map(m => m.id);

export function seedTables(today: string): Tables {
  const r = rng(20261); const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]; const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const catalogos: Rec[] = ['Clientes', 'Clientes preferentes', 'Colaboradores'].map((nombre, i) => ({ id: i + 1, nombre, estado: true }));
  const categorias: Rec[] = CATS.map(([nombre, foto], i) => ({ id: i + 1, nombre, imagen: img(foto), orden: i + 1, catalogoIds: i % 3 === 0 ? [1, 2, 3] : [1, 2], estado: i !== 8 }));
  const marcas: Rec[] = BRANDS.map((nombre, i) => ({ id: i + 1, nombre, imagen: null, estado: i !== 11 }));
  const ZONES = [['Miraflores', 'Av. Larco 1301', -12.1286, -77.0299], ['San Isidro', 'Calle Las Begonias 415', -12.0931, -77.0243], ['Surco', 'Av. Primavera 654', -12.1109, -76.9905], ['Arequipa Centro', 'Calle Mercaderes 212', -16.3988, -71.5369], ['Trujillo', 'Jr. Pizarro 540', -8.1116, -79.0288]] as const;
  const locales: Rec[] = marcas.flatMap((m, i) => ZONES.slice(0, 1 + (i % 4)).map(z => ({ nombre: z[0], direccion: z[1], latitud: String(z[2]), longitud: String(z[3]), marcaId: m.id, estado: r() > 0.08 }))).map((l, i) => ({ id: i + 1, ...l }));
  const beneficios: Rec[] = OFFERS.map(([titulo, subtitulo, categoriaId, marcaId, foto, tipoBeneficio, valorBeneficio], i) => {
    const ilimitado = i % 3 === 0;
    return {
      id: i + 1, titulo, subtitulo, catalogoId: 1 + (i % 7 === 3 ? 2 : i % 2), categoriaId, marcaId, localizacionIds: i % 4 === 0 ? [15, 7] : i % 5 === 0 ? [15, 4, 13] : [15],
      tipoBeneficio, valorBeneficio, ilimitado, stock: ilimitado ? null : int(2, 40) * 25, subvencionado: i % 4 === 1, tope: tipoBeneficio === 'porcentaje' ? int(4, 16) * 10 : null,
      canjeable: i !== 15, tipoCanje: i === 15 ? null : pick(['codigo', 'qr', 'web']), frecuencia: i % 3 === 1 ? 'meses' : 'unica', frecuenciaValor: i % 3 === 1 ? 1 : null, vigenciaCupon: 30,
      precargado: i % 5 === 0, reutilizable: i % 5 === 2, inicioCampania: addDays(today, -int(120, 260)), finCampania: addDays(today, i % 9 === 8 ? -int(5, 30) : int(20, 200)),
      beneficios: `${titulo}. ${subtitulo}.`, condiciones: 'Válido presentando el cupón antes de pagar. No se acumula con otras promociones. Un cupón por persona y por compra.', indicaciones: 'Muestra el cupón desde tu celular al momento de pagar.',
      imagen: img(foto), imagenDetalle: img(foto), imagenApp: null, estado: i % 9 !== 8,
    };
  });
  // Casos para «Requiere tu atención»: dos campañas por terminar y, abajo, cupones por agotarse y un beneficio sin canjes recientes.
  beneficios[4]['finCampania'] = addDays(today, 9); beneficios[11]['finCampania'] = addDays(today, 21);
  // Una campaña que todavía no empieza.
  beneficios[19]['inicioCampania'] = addDays(today, 12); beneficios[19]['finCampania'] = addDays(today, 100);
  const eventos: Rec[] = EVENTS.map(([titulo, descripcion, foto, d], i) => ({ id: i + 1, titulo, descripcion, fechaHora: `${addDays(today, d)}T${pad(9 + i * 2)}:30`, enlace: `https://example.com/eventos/${i + 1}`, imagen: img(foto), estado: d > 0 }));
  const banners: Rec[] = ([['Temporada de sabores', 1, 1279330], ['Escápate a la playa', 1, 338504], ['Cuida tu auto', 2, 3807386], ['Noches de cine', 1, 7991579], ['Vive la música', 3, 1190297], ['Bienestar para ti', 2, 3865676]] as const)
    .map(([nombre, catalogoId, foto], i) => ({ id: i + 1, nombre, catalogoId, imagen: img(foto), orden: i + 1, url: i % 2 === 0 ? `https://example.com/campanias/${i + 1}` : null, estado: i !== 4 }));
  const VCH = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
  const vin: Rec[] = Array.from({ length: 160 }, (_, i) => ({ id: i + 1, vin: 'DEMO' + Array.from({ length: 8 }, () => pick([...VCH])).join('').replace(/O/g, '0') + pad(i + 1, 5), catalogoId: 1 + (i % 3), estado: i % 23 !== 0 }))
    .map(v => ({ ...v, vin: v.vin.replace(/O/g, 'X') }));
  const participantes: Rec[] = Array.from({ length: 240 }, (_, i) => {
    const nombres = pick(NAMES); const apellidoPaterno = pick(SURNAMES); const usuario = `participante${pad(i + 1, 3)}`;
    // Más registros en los meses recientes.
    const fechaRegistro = addDays(today, -Math.floor(r() ** 1.5 * 300));
    return {
      id: i + 1, nroDocumento: pad(i + 1, 8), tipoDocumento: i % 17 === 0 ? 'CE' : 'DNI', nombres, apellidoPaterno, usuario, email: `${usuario}@example.com`, movil: `900${pad(i + 1, 6)}`,
      vin: i < 160 ? vin[i]['vin'] : null, aceptaTyc: true, aceptaDatos: i % 6 !== 0, fechaRegistro, catalogoId: 1 + (i % 3), estado: i % 19 !== 0,
    };
  });
  const coupons = (flag: string, n: number) => beneficios.filter(b => b[flag]).flatMap(b => Array.from({ length: n }, (_, k) => ({ b, k })));
  const reutilizables: Rec[] = coupons('reutilizable', 2).map(({ b, k }, i) => ({ id: i + 1, codigo: `USO-${pad(b.id, 3)}-${k ? 'PLUS' : 'BASE'}`, beneficioId: b.id, usos: [0, i === 3 ? 92 : 0, i === 5 ? 97 : 0, int(3, 70)].find(Boolean), limite: 100, vence: b['finCampania'] }));
  const precarga: Rec[] = coupons('precargado', 30).map(({ b, k }, i) => ({ id: i + 1, codigo: `PRE-${pad(b.id, 3)}-${pad(k + 1, 4)}`, beneficioId: b.id, situacion: k < 9 ? 'canjeado' : (b['finCampania'] as string) < today ? 'vencido' : 'disponible', vence: b['finCampania'] }));
  const roles: Rec[] = [
    { id: 1, nombre: 'Administrador', descripcion: 'Acceso completo, incluida la seguridad.', permisos: all(ALL_IDS) },
    { id: 2, nombre: 'Marketing', descripcion: 'Gestiona beneficios, contenidos y participantes.', permisos: all(BUSINESS) },
    { id: 3, nombre: 'Consulta', descripcion: 'Solo ve y descarga.', permisos: all(BUSINESS.filter(x => x !== 'participantes-carga' && x !== 'imagenes'), ['ver', 'exportar']) },
  ];
  const usuarios: Rec[] = DEMO_USERS.map((u, i) => ({ id: i + 1, nombre: u.nombre, correo: u.correo, clave: u.clave, rolId: i + 1, estado: true, ultimoIngreso: `${addDays(today, -i)}T09:${pad(10 + i * 7)}` }));
  usuarios.push({ id: 4, nombre: 'Jael Montes', correo: 'jael.montes@example.com', clave: '', rolId: 2, estado: false, ultimoIngreso: `${addDays(today, -96)}T16:42` });
  const menus: Rec[] = MODULES.map((m, i) => ({ id: i + 1, modulo: m.id, nombre: m.nombre, grupo: m.grupo, orden: (i + 1) * 10, url: m.path, estado: true }));
  const data = { catalogos, categorias, marcas, locales, eventos, vin, banners, beneficios, reutilizables, precarga, participantes, usuarios, roles, menus };
  // Algunos cambios de muestra que cuadran con los datos de arriba. El alta de cada registro la completa `DemoDb.history`.
  const historial: Rec[] = []; const [admin, marketing] = usuarios;
  const log = (tabla: string, registro: number, fecha: string, user: Rec, accion: string, cambios: object[] = []) => historial.push({ id: historial.length + 1, tabla, registro, fecha, usuario: user['nombre'], usuarioId: user.id, accion, cambios });
  for (const b of beneficios.filter(x => x['estado'])) {
    const fin = b['finCampania'] as string;
    if (b.id % 3 === 1) log('beneficios', b.id, `${addDays(today, -40 - b.id)}T10:${pad(12 + b.id)}`, marketing, 'editar', [{ campo: 'finCampania', antes: addDays(fin, -30), despues: fin }]);
    if (b['stock']) log('beneficios', b.id, `${addDays(today, -5 - b.id)}T16:${pad(10 + b.id)}`, b.id % 2 ? marketing : admin, 'editar', [{ campo: 'stock', antes: Number(b['stock']) + 100, despues: b['stock'] }, { campo: 'condiciones', antes: null, despues: null }]);
  }
  log('banners', 6, `${addDays(today, -12)}T11:20`, marketing, 'crear'); log('eventos', 1, `${addDays(today, -6)}T15:05`, marketing, 'crear');
  log('eventos', 1, `${addDays(today, -1)}T10:42`, marketing, 'editar', [{ campo: 'fechaHora', antes: `${addDays(today, 19)}T09:30`, despues: eventos[0]['fechaHora'] }]);
  log('roles', 2, `${addDays(today, -3)}T09:18`, admin, 'editar', [{ campo: 'permisos', antes: null, despues: null }]);
  for (const v of vin.slice(-12)) log('vin', v.id, `${addDays(today, -3)}T17:31`, marketing, 'importar');
  for (const c of precarga.slice(-15)) log('precarga', c.id, `${addDays(today, -26)}T09:44`, admin, 'importar');
  const carga = (id: number, days: number, hora: string, user: Rec, modulo: string, archivo: string, correctos: number, errores: object[] = []): Rec => ({ id, fecha: `${addDays(today, -days)}T${hora}`, usuario: user['nombre'], usuarioId: user.id, modulo, archivo, total: correctos + errores.length, correctos, conError: errores.length, errores });
  const importaciones: Rec[] = [
    carga(1, 26, '09:44', admin, 'precarga', 'cupones-un-solo-uso.xlsx', 15),
    carga(2, 3, '17:31', marketing, 'vin', 'vin-nuevos-clientes.xlsx', 12, [{ fila: 5, columna: 'VIN', mensaje: 'Ya está registrado.' }, { fila: 9, columna: 'ID catálogo', mensaje: 'No existe el ID 8.' }]),
  ];
  const baja = (id: number, days: number, hora: string, user: Rec, modulo: string, contenido: string, filas: number, filtros: string | null = null): Rec => ({ id, fecha: `${addDays(today, -days)}T${hora}`, usuario: user['nombre'], usuarioId: user.id, modulo, contenido, filas, filtros });
  const descargas: Rec[] = [
    baja(1, 24, '18:02', admin, 'usuarios', 'Usuarios', 4), baja(2, 9, '11:37', usuarios[2], 'locales', 'Locales', 33), baja(3, 4, '16:20', marketing, 'marcas', 'Marcas', 13, 'Estado: Activo'),
  ];
  // Desactivados en días distintos, después de su alta.
  for (const [tabla, rows] of Object.entries(data)) for (const x of rows) if (x['estado'] === false) {
    const day = addDays(today, -1 - ((x.id * 7) % 24)); const from = tabla === 'participantes' ? String(x['fechaRegistro']) : '';
    log(tabla, x.id, `${day > from ? day : from}T${day > from ? pad(9 + (x.id % 9)) : '07'}:${pad((x.id * 13) % 60)}`, tabla === 'usuarios' || x.id % 2 ? admin : marketing, 'desactivar');
  }
  return { ...data, historial, importaciones, descargas };
}

/** Beneficio que dejó de canjearse. */
const QUIET = 14;
/** Visitas y canjes de los últimos 6 meses. Dashboard, participantes y reportes salen de aquí: las cifras cuadran entre pantallas. */
/** `now`: hora actual, HH:MM. Hoy solo tiene lo que ya ocurrió. */
export function seedEvents(t: Tables, today: string, now = '24:00'): Events {
  const r = rng(777); const pick = <X>(a: readonly X[]) => a[Math.floor(r() * a.length)];
  const from = addMonths(startOfMonth(today), -5);
  const days: string[] = []; for (let d = from; d <= today; d = addDays(d, 1)) days.push(d);
  const visitas: Visit[] = []; const canjes: Redemption[] = [];
  days.forEach((fecha, i) => {
    const weekend = [0, 6].includes(new Date(fecha + 'T00:00:00Z').getUTCDay());
    const n = Math.round((8 + (i / days.length) * 10 + (weekend ? 7 : 0)) * (0.7 + r() * 0.6));
    const pool = t.participantes.slice(0, 240).filter(p => (p['fechaRegistro'] as string) <= fecha);
    const vistos: Visit[] = []; const usados: Omit<Redemption, 'cupon'>[] = [];
    for (let k = 0; pool.length && k < n; k++) {
      const p = pool[Math.floor(r() ** 1.6 * pool.length)]; const b = pick(t.beneficios.slice(0, 26));
      const v: Visit = { p: p.id, b: b.id, fecha, hora: `${pad(8 + Math.floor(r() * 14))}:${pad(Math.floor(r() * 60))}`, dispositivo: pick(DEVICES) };
      // Fuera de su campaña, un beneficio no se ve ni se canjea.
      if (fecha < (b['inicioCampania'] as string) || fecha > (b['finCampania'] as string)) continue;
      vistos.push(v);
      if (b['canjeable'] && r() < 0.24 && !(b.id === QUIET && fecha > addDays(today, -45))) usados.push({ ...v, consumo: Math.round((30 + r() * 220) * 100) / 100 });
    }
    // Por hora: así los números de cupón siguen el orden real y no cambian durante el día.
    const until = <X extends Visit>(list: X[]) => list.filter(x => fecha < today || x.hora <= now).sort((x, y) => x.hora.localeCompare(y.hora));
    visitas.push(...until(vistos));
    for (const c of until(usados)) canjes.push({ ...c, cupon: `CUP-${pad(canjes.length + 1, 6)}` });
  });
  const intentos = t.participantes.slice(0, 60).map((p, i) => ({ id: i + 1, usuario: p['usuario'], fallidos: Math.floor(r() ** 3 * 9), exitosos: 1 + Math.floor(r() * 30) }));
  return { visitas, canjes, intentos };
}
