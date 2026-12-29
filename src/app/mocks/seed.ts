import { addDays, addMonths, startOfMonth } from '@zonacards/ui/core';
import { ACTIONS, MODULES, Action } from '../core/access/modules';
import { Permissions } from '../core/auth/session.models';
import { DEMO_INVITED, DEMO_USERS } from './demo-users';

export type Rec = Record<string, unknown> & { id: number };
export interface Tables {
  catalogos: Rec[]; categorias: Rec[]; marcas: Rec[]; locales: Rec[]; eventos: Rec[]; vin: Rec[]; banners: Rec[]; 'banners-bloque': Rec[]; preguntas: Rec[]; programa: Rec[]; beneficios: Rec[]; inscripciones: Rec[];
  reutilizables: Rec[]; precarga: Rec[]; /** Los cupones usados que informó cada marca. */ usos: Rec[]; lotes: Rec[]; participantes: Rec[]; registros: Rec[]; usuarios: Rec[]; roles: Rec[]; menus: Rec[]; /** Texto del reporte mensual, uno por mes. */ recomendaciones: Rec[];
}
export interface Visit { p: number; b: number; fecha: string; hora: string; dispositivo: string }
/** `usado`: el día en que lo marcó un validador nuestro. */
export interface Redemption extends Visit { cupon: string; usado?: string }
/** Un cupón reutilizable que un participante generó, lo haya canjeado o no. */
export interface Generated extends Visit { cuponId: number; codigo: string }
export interface Events { visitas: Visit[]; canjes: Redemption[]; generados: Generated[]; intentos: Rec[] }

/** Generador con semilla: los mismos datos en cada carga, con fechas relativas a hoy. */
function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const img = (id: number) => `demo/${id}.jpg`;
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replaceAll(' ', '-');

/** Los que se usan en línea: [beneficio, dónde, departamentos a los que llega; ninguno es todo el país]. */
const ONLINE: readonly (readonly [number, 'linea' | 'ambos', readonly number[]])[] = [[9, 'ambos', []], [11, 'ambos', []], [12, 'ambos', []], [13, 'linea', []], [20, 'ambos', [15]], [21, 'linea', [15, 7]]];
export const LOCALIZACIONES = ['Amazonas', 'Áncash', 'Apurímac', 'Arequipa', 'Ayacucho', 'Cajamarca', 'Callao', 'Cusco', 'Huancavelica', 'Huánuco', 'Ica', 'Junín', 'La Libertad', 'Lambayeque', 'Lima', 'Loreto', 'Madre de Dios', 'Moquegua', 'Pasco', 'Piura', 'Puno', 'San Martín', 'Tacna', 'Tumbes', 'Ucayali']
  .map((nombre, i) => ({ id: i + 1, nombre }));

const CATS = [['Gastronomía', 1640777], ['Cafés y postres', 312418], ['Bienestar', 3757942], ['Deporte', 841130], ['Entretenimiento', 7991579], ['Viajes', 338504], ['Cuidado del auto', 3807386], ['Mascotas', 1108099], ['Salud', 4173251], ['Compras', 5632402]] as const;
const BRANDS = ['Trattoria Lido', 'Brasa Norte', 'Café Mirador', 'Dulce Alba', 'Spa Serena', 'Gimnasio Vértice', 'Cine Aurora', 'Hotel Costa Clara', 'Ruta Andina', 'Taller Prisma', 'Veterinaria Huella', 'Clínica Sauce', 'Mercado Vivo', 'Pizzería Forno'];
/** Categoría de cada marca, en el orden de arriba. */
const BRAND_CATS = [1, 1, 2, 2, 3, 4, 5, 6, 6, 7, 8, 9, 10, 1];
/** Precios de muestra: [beneficio, regular, con descuento]. Con 0 la webview dice «GRATIS». */
const PRICES: readonly [number, number, number][] = [[2, 78, 39], [4, 16, 13.6], [5, 180, 126], [6, 150, 100], [7, 120, 0], [8, 960, 720], [9, 34, 17], [12, 420, 344.4], [14, 140, 91], [16, 60, 0], [17, 75, 60], [22, 38, 20], [23, 160, 120], [24, 48, 24], [26, 14, 0]];
/** Como lo escribe cada quien: texto libre. */
const HOURS = ['Lun a Dom: 10:00 a 21:00', 'Lun a Vie: 9:00 a 20:00\nSáb: 9:00 a 14:00', 'Todos los días de 11 a. m. a 10 p. m.', null, 'Lun a Sáb: 10:00 a 22:00\nDom y feriados: 12:00 a 20:00'] as const;
const LINKS = ['trattorialido', 'brasanorte', 'cafemirador', 'dulcealba', 'spaserena', 'gimnasiovertice', 'cineaurora', 'hotelcostaclara'];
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
  ['Hamburguesa doble a precio simple', 'Solo en salón', 1, 2, 70497, 'precio', null],
  ['Menú degustación con 22%', 'Cenas de viernes', 1, 1, 1267320, 'porcentaje', 22],
  ['Bowl saludable 2x1', 'Todos los lunes', 1, 3, 1640777, '2x1', null],
  ['Parrilla para dos con S/ 40 menos', 'Reserva con un día', 1, 2, 958545, 'monto', 40],
  ['Latte de cortesía', 'Por tu cumpleaños', 2, 3, 312418, 'regalo', null],
];
/** [título, descripción, foto, días desde hoy, lugar, distrito, inscripción, inscritos]. En sorteo, `dia` es el del sorteo. */
type EventSeed = readonly [string, string, number, number, string, string, { modalidad: 'sorteo' | 'directo'; dia?: number; ganadores?: number; aforo?: number; maxAcompanantes?: number; formatoEntrada?: string; invitados?: { segmentos: number[]; vines: number[]; participantes: number[] }; sorteado?: boolean; /** Días que faltan para publicarlo. */ publica?: number }, number];
const EVENTS: readonly EventSeed[] = [
  ['Concierto al aire libre', 'Una noche con bandas locales y zona preferente para participantes.', 1190297, 26, 'Explanada del estadio', '150101', { modalidad: 'sorteo', dia: 18, ganadores: 20, maxAcompanantes: 1, invitados: { segmentos: [2], vines: [], participantes: [] } }, 46],
  ['Carrera 10K por la ciudad', 'Inscripción gratuita, polo y medalla para quienes completen la ruta.', 2526878, 41, 'Costa Verde', '150122', { modalidad: 'directo', aforo: 150, maxAcompanantes: 0, formatoEntrada: 'codigo', publica: 9 }, 0],
  ['Festival de música', 'Ingreso para dos personas al festival de fin de temporada.', 2263436, 12, 'Parque de exposiciones', '150120', { modalidad: 'sorteo', dia: -1, ganadores: 15, maxAcompanantes: 1 }, 58],
  ['Encuentro de participantes', 'Tarde de networking con activaciones y sorteos.', 2422290, -9, 'Centro de convenciones', '150130', { modalidad: 'directo', aforo: 60, maxAcompanantes: 0 }, 35],
  ['Caminata de montaña', 'Ruta guiada para principiantes, con transporte incluido.', 1271619, -34, 'Lomas de Lúcumo', '150123', { modalidad: 'sorteo', dia: -40, ganadores: 10, maxAcompanantes: 0, sorteado: true }, 24],
  ['Taller de manejo eficiente', 'Aprende a cuidar tu auto y a gastar menos combustible, con prueba de manejo.', 3807386, 19, 'Concesionario La Molina', '150114', { modalidad: 'directo', aforo: 40, maxAcompanantes: 1 }, 17],
  ['Festival parrillero', 'Cortes a la parrilla, música en vivo y exhibición de camionetas.', 1279330, 7, 'Campo ferial', '150115', { modalidad: 'sorteo', dia: -3, ganadores: 12, maxAcompanantes: 3, formatoEntrada: 'pdf', sorteado: true }, 40],
];
/** Dirección, punto y cómo llegar de cada evento. Los que no los tienen muestran la ficha sin mapa. */
const place = (direccion: string | null = null, lat?: number, lng?: number, comoLlegar: string | null = null) => ({ direccion, ubicacion: lat === undefined ? null : { lat, lng }, comoLlegar });
const PLACES = [
  place('Calle José Díaz s/n', -12.0672, -77.0337, 'Ingreso por la puerta norte.\nNo hay estacionamiento: llega en transporte público.'), place('Circuito de playas', -12.1322, -77.0345), place('Av. de la Marina 2355', -12.0776, -77.0865, 'Ingreso por la puerta 2, con tu entrada en el celular.'),
  place('Av. Arqueología 160', -12.0867, -77.0003), place(), place('Av. Javier Prado Este 5268', -12.0727, -76.9547, 'Estacionamiento gratis para asistentes.'), place(),
];
const NAMES = ['Ariel', 'Noa', 'Cruz', 'Sol', 'Alexis', 'Yael', 'Robin', 'Dani', 'Mar', 'Guadalupe', 'Trinidad', 'Andy', 'René', 'Paz', 'Santi', 'Francis', 'Jael', 'Kim', 'Luz', 'Abril'];
const SURNAMES = ['Aguilar', 'Benites', 'Campos', 'Duarte', 'Espino', 'Farfán', 'Garrido', 'Huerta', 'Ibarra', 'Jara', 'Luna', 'Mejía', 'Navarro', 'Olaya', 'Palacios', 'Quiroz', 'Rosales', 'Sotelo', 'Tapia', 'Urrutia'];
/** Cuentas de prueba, por participante: ningún buzón es real. */
const TEST_EMAILS: Record<number, string> = { 12: 'prueba1@promotick.com', 118: 'prueba2@promotick.com', 205: 'prueba3@plazapoints.com' };
/** Participantes de antes de pedir el VIN: les falta completarlo. */
const SIN_VIN = new Set([45, 139, 222]);
const RECOMENDACIONES = '<p>La base crece, pero muchas personas no pasan del registro. Lo que más ayuda es <strong>comunicar de forma constante</strong> con los canales que la marca ya tiene.</p><h3>1. Recordar el registro pendiente</h3><ul><li>Escribir a quienes dejaron su correo y no completaron el VIN, con la indicación de dónde encontrarlo.</li><li>Repetir el mensaje a quienes no lo abran, con otro asunto.</li></ul><h3>2. Dar a conocer los beneficios</h3><ul><li>Enviar un correo al mes con las novedades y las marcas más visitadas.</li><li>Publicar en redes descuentos concretos.</li></ul><h3>3. Reactivar a quienes dejaron de entrar</h3><ul><li>Enviar una campaña cada tres meses con beneficios nuevos.</li></ul>';
const DEVICES = ['Android', 'Android', 'iOS', 'Web', 'Web'];

const all = (ids: readonly string[], actions?: readonly Action[]): Permissions =>
  Object.fromEntries(MODULES.filter(m => ids.includes(m.id)).map(m => [m.id, m.acciones.filter(a => !actions || actions.includes(a))]));
const ALL_IDS = MODULES.map(m => m.id);
const BUSINESS = MODULES.filter(m => !['Seguridad', 'Configuración'].includes(m.grupo)).map(m => m.id);
/** Anular es solo de Administrador. */
const SIN_ANULAR = ACTIONS.filter(a => a !== 'anular');

/** Textos de la pantalla Ayuda, con el formato que da el editor; cambian con el nombre del programa. */
const p = (...l: string[]) => l.map(x => `<p>${x}</p>`).join(''); const lista = (tag: 'ul' | 'ol', ...l: string[]) => `<${tag}>${l.map(x => `<li>${x}</li>`).join('')}</${tag}>`;
const faq = (programa: string, cliente: string): readonly [string, string][] => [
  [`¿Qué es ${programa}?`, p(`Es el programa de beneficios para clientes ${cliente}. Te da acceso a <strong>descuentos y promociones</strong> en comercios aliados de todo el Perú.`, 'No necesitas acumular puntos ni subir de nivel: elige un beneficio y úsalo.')],
  ['¿Qué son los beneficios especiales?', p(`Son beneficios que ${cliente} asigna a un grupo de clientes.`, 'Si tienes acceso, los verás en la sección <strong>Beneficios especiales para ti</strong>.')],
  ['¿Qué significa que un beneficio esté agotado?', p('Algunos beneficios tienen unidades limitadas. Cuando se acaban, no se puede generar un cupón nuevo.', 'Los comercios pueden reponerlas: vuelve a revisar más adelante.')],
  ['¿Cómo uso mi beneficio?', lista('ol', 'Entra al detalle del beneficio.', 'Presiona <strong>Usar beneficio</strong> para generar tu cupón.', 'Muéstralo en el comercio <strong>antes de pagar</strong>.') + p('El comercio puede validar el cupón antes de darte el beneficio.')],
  ['¿Qué pasa si mi cupón vence sin que lo use?', p('Deja de ser válido. Mientras el beneficio siga disponible, puedes generar otro.')],
  ['Consideraciones importantes', lista('ul', 'Los beneficios y cupones son <strong>personales e intransferibles</strong>.', 'Cada beneficio puede tener condiciones, límites de uso y vigencia propios.', `${cliente} puede anular cupones obtenidos de forma fraudulenta.`, `${cliente} puede modificar, suspender o finalizar el programa.`) + p('Al participar aceptas estos términos y condiciones.')],
];
/** Fotos adicionales por ID de beneficio. */
const PHOTOS: Readonly<Record<number, readonly [number, string][]>> = {
  2: [[1279330, 'Plato servido en la mesa del restaurante'], [958545, 'Carne a la parrilla'], [376464, 'Postre de la carta']],
  11: [[258154, 'Piscina y habitaciones del hotel'], [1271619, 'Paisaje de montaña cerca del hotel']],
};
export interface SeedBrand { programa: string; cliente: string }
const TOYOTA: SeedBrand = { programa: 'Toyota Perú Beneficios', cliente: 'Toyota' };
export function seedTables(today: string, { programa: nombre, cliente }: SeedBrand = TOYOTA): Tables {
  const r = rng(20261); const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]; const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const catalogos: Rec[] = ['Clientes', 'Clientes preferentes', 'Colaboradores'].map((nombre, i) => ({ id: i + 1, nombre, estado: true }));
  const categorias: Rec[] = CATS.map(([nombre, foto], i) => ({ id: i + 1, nombre, imagen: img(foto), orden: i + 1, catalogoIds: i % 3 === 0 ? [1, 2, 3] : [1, 2], estado: i !== 8 }));
  const marcas: Rec[] = BRANDS.map((nombre, i) => ({
    id: i + 1, nombre, categoriaId: BRAND_CATS[i], orden: i < 10 ? i + 1 : null, web: LINKS[i] ? `https://example.com/${LINKS[i]}` : null, imagen: i === 3 || i === 11 ? null : `demo/logo-${slug(nombre)}.svg`, estado: i !== 11,
  }));
  const ZONES = [['Miraflores', 'Av. Larco 1301', -12.1286, -77.0299, '150122'], ['San Isidro', 'Calle Las Begonias 415', -12.0931, -77.0243, '150131'], ['Surco', 'Av. Primavera 654', -12.1109, -76.9905, '150140'], ['Arequipa Centro', 'Calle Mercaderes 212', -16.3988, -71.5369, '040101'], ['Trujillo', 'Jr. Pizarro 540', -8.1116, -79.0288, '130101']] as const;
  const locales: Rec[] = marcas.flatMap((m, i) => ZONES.slice(0, 1 + (i % 4)).map(z => ({ nombre: z[0], direccion: z[1], ubicacion: { lat: z[2], lng: z[3] }, ubigeo: z[4], marcaId: m.id, estado: r() > 0.08 }))).map((l, i) => ({
    id: i + 1, ...l, telefono: i % 6 === 5 ? null : `+51900${pad(500 + i, 6)}`, correo: i % 3 === 0 ? `local${i + 1}@example.com` : null, horario: HOURS[i % HOURS.length],
  }));
  const store = (marcaId: number, n = 0) => locales.filter(l => l['marcaId'] === marcaId)[n].id;
  const beneficios: Rec[] = OFFERS.map(([titulo, subtitulo, categoriaId, marcaId, foto, tipoBeneficio, valorBeneficio], i) => {
    const ilimitado = i % 3 === 0; const online = ONLINE.find(o => o[0] === i + 1);
    const canal = (t: 'codigo' | 'qr' | 'web') => (i === 15 ? null : online?.[1] === 'linea' ? 'web' : t === 'web' && !online ? 'codigo' : t);
    return {
      id: i + 1, titulo, subtitulo, catalogoId: 1 + (i % 7 === 3 ? 2 : i % 2), categoriaId, marcaId, dondeSeUsa: online?.[1] ?? 'locales', lineaAlcance: online ? (online[2].length ? 'departamentos' : 'pais') : null, lineaDepartamentoIds: online?.[2].length ? [...online[2]] : null,
      tipoBeneficio, valorBeneficio, ilimitado, stock: ilimitado ? null : int(2, 40) * 25, subvencionado: i % 4 === 1, tope: tipoBeneficio === 'porcentaje' ? Math.max(int(4, 16) * 10, Math.ceil(((PRICES.find(p => p[0] === i + 1)?.[1] ?? 0) * valorBeneficio!) / 1000) * 10) : null, etiquetaTexto: i === 20 ? 'ENVÍO GRATIS' : null,
      canjeable: i !== 15, tipoCanje: canal(pick(['codigo', 'qr', 'web'] as const)), frecuencia: i % 3 === 1 ? 'meses' : 'unica', frecuenciaValor: i % 3 === 1 ? 1 : null, vigenciaCupon: i % 6 === 5 ? 7 : 3, vigenciaUnidad: i % 6 === 5 ? 'dias' : 'horas',
      precioRegular: PRICES.find(p => p[0] === i + 1)?.[1] ?? null, precioDescuento: PRICES.find(p => p[0] === i + 1)?.[2] ?? null, especial: [1, 5, 8, 11, 16].includes(i), localIds: i === 9 ? [store(7), store(7, 1)] : [],
      validador: i % 5 === 2 || i % 5 === 4 ? 'nuestro' : 'marca', precargado: i % 5 === 0, reutilizable: i % 5 === 2, inicioCampania: addDays(today, -int(120, 260)), finCampania: addDays(today, i % 9 === 8 ? -int(5, 30) : int(20, 200)),
      sinFin: false, condiciones: 'Válido presentando el cupón antes de pagar. No se acumula con otras promociones. Un cupón por persona y por compra.', indicaciones: ['Presiona «Usar beneficio» para generar tu cupón.', 'Muéstralo desde tu celular antes de pagar.', 'Espera a que el comercio lo valide.', 'Disfruta tu beneficio.'],
      imagen: img(foto), imagenDetalle: img(foto), fotos: (PHOTOS[i + 1] ?? []).map(([foto, alt]) => ({ src: img(foto), alt })), estado: i % 9 !== 8,
    };
  });
  // Casos para «Requiere tu atención»: dos campañas por terminar y, abajo, cupones por agotarse y un beneficio sin canjes recientes.
  beneficios[4]['finCampania'] = addDays(today, 9); beneficios[11]['finCampania'] = addDays(today, 21);
  // Dos sin fecha de fin.
  for (const i of [0, 6]) Object.assign(beneficios[i], { sinFin: true, finCampania: null });
  // Una campaña que todavía no empieza.
  beneficios[19]['inicioCampania'] = addDays(today, 12); beneficios[19]['finCampania'] = addDays(today, 100);
  const eventos: Rec[] = EVENTS.map(([titulo, descripcion, foto, d, lugar, ubigeo, x], i) => ({
    id: i + 1, titulo, descripcion, imagen: img(foto), publico: x.invitados ? 'privado' : 'masivo', invitados: x.invitados ?? null, fechaHora: `${addDays(today, d)}T${pad(9 + i * 2)}:30`, fechaFin: `${addDays(today, d)}T${pad(Math.min(23, 12 + i * 2))}:30`, fechaPublicacion: x.publica === undefined ? null : addDays(today, x.publica), fechaHistorial: null, lugar, ubigeo, ...PLACES[i], modalidad: x.modalidad,
    fechaSorteo: x.dia === undefined ? null : `${addDays(today, x.dia)}T18:00`, ganadores: x.ganadores ?? null, aforo: x.aforo ?? null, maxAcompanantes: x.maxAcompanantes ?? null, formatoEntrada: x.formatoEntrada ?? 'qr',
    terminos: [x.modalidad === 'sorteo' ? 'La inscripción no garantiza tu entrada: se elige a los ganadores al azar.' : 'Presenta tu entrada en el ingreso.', 'Las entradas son personales e intransferibles.', 'Es indispensable llevar tu documento de identidad.'].join('\n'),
    sorteadoEn: x.sorteado ? `${addDays(today, x.dia!)}T18:20` : null, sorteadoPor: x.sorteado ? DEMO_USERS[1].nombre : null, estado: true,
  }));
  // El orden empieza de nuevo en cada segmento.
  const bannerRows = (l: readonly (readonly [string, number, number])[]): Rec[] => l.map(([nombre, catalogoId, foto], i) => ({ id: i + 1, nombre, catalogoId, imagen: img(foto), orden: l.slice(0, i + 1).filter(x => x[1] === catalogoId).length, url: i % 2 === 0 ? `https://example.com/campanias/${i + 1}` : null, estado: i !== 4 }));
  const banners = bannerRows([['Temporada de sabores', 1, 1279330], ['Escápate a la playa', 1, 338504], ['Cuida tu auto', 2, 3807386], ['Noches de cine', 1, 7991579], ['Vive la música', 3, 1190297], ['Bienestar para ti', 2, 3865676]]);
  const bloques = bannerRows([['Disfruta tus beneficios', 1, 1640777], ['Tu próximo viaje', 2, 338504], ['Días de cine', 1, 7991579], ['Sabores de la semana', 2, 1279330]]);
  const preguntas: Rec[] = faq(nombre, cliente).map(([pregunta, respuesta], i) => ({ id: i + 1, pregunta, respuesta, orden: i + 1, estado: true }));
  const programa: Rec[] = [{
    id: 1, nombre, color: '#EB0A1E', imagenLogo: null, bienvenida: `Beneficios exclusivos para clientes ${cliente}`, etiquetaDescuento: 'off', verBanners: true, verBannersBloque: true, verMarcas: true, verEspeciales: true, verEventos: true, verAyuda: true,
    especialesTitulo: 'Beneficios especiales para ti', especialesTexto: 'Seleccionados exclusivamente para ti', otrosSegmentos: 'ocultar', cuponVigencia: 3, cuponVigenciaUnidad: 'horas', cuponesActivos: 1, cuponesAlcance: 'marca',
    cuponPrefijo: nombre.replace(/[^A-Za-z]/g, '').slice(0, 1).toUpperCase() + (nombre.startsWith('Toyota') ? 'Y' : 'B'), stockBajo: 20, ingreso: 'app', sesionMinutos: 120, intentosMax: null, bloqueoMinutos: null, vinPlazoDias: 30, diasSinIngreso: 60, dominiosPrueba: 'promotick.com, plazapoints.com',
  }];
  const VCH = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';
  const vin: Rec[] = Array.from({ length: 160 }, (_, i) => ({ id: i + 1, vin: 'DEMO' + Array.from({ length: 8 }, () => pick([...VCH])).join('').replace(/O/g, '0') + pad(i + 1, 5), catalogoId: 1 + (i % 3), estado: i % 23 !== 0 }))
    .map(v => ({ ...v, vin: v.vin.replace(/O/g, 'X') }));
  // Uno para cada participante y 20 libres. Salen de otra semilla: así el resto de los datos no cambia.
  const more = rng(77); for (let i = 160; i < 260; i++) vin.push({ id: i + 1, vin: 'DEMX' + Array.from({ length: 8 }, () => VCH[Math.floor(more() * VCH.length)]).join('') + pad(i + 1, 5), catalogoId: 1 + (i % 3), estado: true });
  const participantes: Rec[] = Array.from({ length: 240 }, (_, i) => {
    const nombres = pick(NAMES); const apellidoPaterno = pick(SURNAMES); const usuario = `participante${pad(i + 1, 3)}`;
    // Más registros en los meses recientes.
    const fechaRegistro = addDays(today, -Math.floor(r() ** 1.5 * 300));
    return {
      id: i + 1, nroDocumento: pad(i + 1, 8), tipoDocumento: i % 17 === 0 ? 'CE' : 'DNI', nombres, apellidoPaterno, usuario, email: TEST_EMAILS[i + 1] ?? `${usuario}@example.com`, movil: `900${pad(i + 1, 6)}`,
      vin: SIN_VIN.has(i + 1) ? null : vin[i]['vin'], aceptaTyc: true, aceptaDatos: i % 6 !== 0, fechaRegistro, catalogoId: 1 + (i % 3), estado: i % 19 !== 0,
    };
  });
  // Dejaron su correo y no completaron el VIN: todavía no son participantes. Salen de otra semilla.
  const half = rng(505); const registros: Rec[] = Array.from({ length: 170 }, (_, i) => ({ id: i + 1, email: i === 4 ? 'prueba4@promotick.com' : `registro${pad(i + 1, 3)}@example.com`, fechaRegistro: addDays(today, -Math.floor(half() ** 1.5 * 300)) }));
  // Personas distintas en cada evento. Los números salen de una fórmula y no de `r()`: así el resto de la semilla no cambia.
  const inscripciones: Rec[] = EVENTS.flatMap(([, , , d, , , x, n], e) => Array.from({ length: n }, (_, k) => {
    const acompanantes = (k * 7 + e) % ((x.maxAcompanantes ?? 0) + 1); const last = Math.min(-1, d - 1, (x.dia ?? 0) - 1);
    const situacion = x.modalidad === 'directo' ? 'confirmada' : !x.sorteado ? 'en-sorteo' : k % 2 === 0 && k / 2 < x.ganadores! ? 'ganador' : 'no-seleccionado';
    return { eventoId: e + 1, participanteId: 1 + ((e * 31 + k * 5) % 240), acompanantes, situacion, motivo: null as string | null, fecha: `${addDays(today, last - ((n - k) % 14))}T${pad(8 + (k % 12))}:${pad((k * 13) % 60)}` };
  })).map((x, i) => ({ id: i + 1, codigo: `EV-${((i + 1) * 7919 + 46656).toString(36).toUpperCase().padStart(6, 'X')}`, ...x }));
  // Evento privado: un segmento completo y, uno por uno, los demás inscritos. Suma un VIN que todavía no tiene participante.
  const guests = eventos[0]['invitados'] as { vines: number[]; participantes: number[] }; const invited = inscripciones.filter(x => x['eventoId'] === 1).map(x => participantes[Number(x['participanteId']) - 1]).filter(p => p['catalogoId'] !== 2 && p['estado']).map(p => p.id);
  guests.participantes.push(...invited.slice(4)); guests.vines.push(...invited.slice(0, 4), 245);
  // Una entrada directa y un ganador que avisaron que no irán: el segundo deja un lugar para sortear.
  const seAnula = (e: number, s: string) => inscripciones.find(x => x['eventoId'] === e && x['situacion'] === s)!;
  for (const x of [seAnula(6, 'confirmada'), seAnula(7, 'ganador')]) Object.assign(x, { situacion: 'anulada', motivo: 'Avisó que no podrá asistir.' });
  const coupons = (flag: string, n: number) => beneficios.filter(b => b[flag]).flatMap(b => Array.from({ length: n }, (_, k) => ({ b, k })));
  const reutilizables: Rec[] = coupons('reutilizable', 2).map(({ b, k }, i) => ({ id: i + 1, codigo: `USO-${pad(b.id, 3)}-${k ? 'PLUS' : 'BASE'}`, beneficioId: b.id, usos: [0, i === 3 ? 92 : 0, i === 5 ? 97 : 0, int(3, 70)].find(Boolean), limite: 100 }));
  const precarga: Rec[] = coupons('precargado', 30).filter(({ b, k }) => b.id !== 21 || k < 10).map(({ b, k }, i) => ({ id: i + 1, codigo: `PRE-${pad(b.id, 3)}-${pad(k + 1, 4)}`, beneficioId: b.id, situacion: k < 9 && b['canjeable'] ? 'canjeado' : 'disponible' }));
  // Cada Excel de cupones es un lote. Uno por beneficio y, al final, una ampliación que trae cupones de varios.
  const lotes: Rec[] = []; const addLote = (tabla: string, archivo: string, dias: number) => { lotes.push({ id: lotes.length + 1, tabla, archivo, fecha: `${addDays(today, -dias)}T10:${pad(10 + lotes.length)}` }); return lotes.length; };
  for (const [tabla, rows, propios] of [['precarga', precarga, 20], ['reutilizables', reutilizables, 1]] as const) {
    const first = tabla === 'precarga' ? 'cupones' : 'reutilizables'; const own = new Map<unknown, number>(); const seen = new Map<unknown, number>();
    for (const b of new Set(rows.map(c => c['beneficioId']))) own.set(b, addLote(tabla, `${first}-${pad(Number(b), 3)}.xlsx`, 120)); const extra = addLote(tabla, `${first}-ampliacion.xlsx`, 45);
    for (const c of rows) { const n = seen.get(c['beneficioId']) ?? 0; seen.set(c['beneficioId'], n + 1); c['loteId'] = n < propios ? own.get(c['beneficioId']) : extra; }
  }
  // Dos beneficios que se quedaron sin cupones, uno de cada tipo.
  for (const c of reutilizables.filter(c => c['beneficioId'] === 23)) c['usos'] = c['limite']; for (const c of precarga.filter(c => c['beneficioId'] === 21)) c['situacion'] = 'canjeado';
  // Dos beneficios que llegaron por Excel y aún no se completan, y un cupón anulado.
  categorias[6]['imagen'] = null;
  Object.assign(beneficios[13], { condiciones: null, imagen: null }); beneficios[17]['imagen'] = null;
  Object.assign(precarga[12], { situacion: 'anulado', motivo: 'Código repetido en caja.' });
  const roles: Rec[] = [
    { id: 1, nombre: 'Administrador', descripcion: 'Acceso completo, incluida la seguridad.', permisos: all(ALL_IDS) },
    { id: 2, nombre: 'Marketing', descripcion: 'Gestiona beneficios, contenidos y participantes.', permisos: all(BUSINESS, SIN_ANULAR) },
    { id: 3, nombre: 'Consulta', descripcion: 'Solo ve y descarga.', permisos: all(BUSINESS.filter(x => x !== 'participantes-carga'), ['ver', 'exportar']) },
  ];
  const usuarios: Rec[] = DEMO_USERS.map((u, i) => ({ id: i + 1, nombre: u.nombre, correo: u.correo, rolId: i + 1, estado: true, ultimoIngreso: `${addDays(today, -i)}T09:${pad(10 + i * 7)}` }));
  usuarios.push({ id: 4, nombre: 'Jael Montes', correo: 'jael.montes@example.com', rolId: 2, estado: false, ultimoIngreso: `${addDays(today, -96)}T16:42` });
  usuarios.push({ id: 5, ...DEMO_INVITED, rolId: 3, estado: true, ultimoIngreso: null, invitadoEn: `${addDays(today, -2)}T11:20`, invitadoPor: DEMO_USERS[0].nombre });
  const menus: Rec[] = MODULES.map((m, i) => ({ id: i + 1, modulo: m.id, nombre: m.nombre, grupo: m.grupo, orden: (i + 1) * 10, url: m.path, estado: true }));
  return { catalogos, categorias, marcas, locales, eventos, vin, banners, 'banners-bloque': bloques, preguntas, programa, beneficios, inscripciones, reutilizables, precarga, usos: [], lotes, participantes, registros, usuarios, roles, menus, recomendaciones: [addMonths(`${today.slice(0, 7)}-01`, -1), today].map((d, i) => ({ id: i + 1, mes: d.slice(0, 7), texto: RECOMENDACIONES, version: 1, actualizadoEn: `${i ? today : addDays(`${today.slice(0, 7)}-01`, -1)}T09:20`, actualizadoPor: DEMO_USERS[1].nombre })) };
}

/** Participantes que dejaron de ingresar hace más de dos meses. */
const away = (id: number) => id % 23 === 9;
/** Beneficio que dejó de canjearse. */
const QUIET = 14;
/** Visitas y canjes desde el primer registro: pocos al inicio y, en los últimos 6 meses, el volumen normal. Dashboard, participantes y reportes salen de aquí: las cifras cuadran entre pantallas. */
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
      if (fecha < (b['inicioCampania'] as string) || (!!b['finCampania'] && fecha > (b['finCampania'] as string))) continue;
      vistos.push(v);
      if (b['canjeable'] && r() < 0.24 && !(b.id === QUIET && fecha > addDays(today, -45))) { r(); usados.push(v); } // el número que sobra mantiene igual el resto de la semilla
    }
    // Por hora: así los números de cupón siguen el orden real y no cambian durante el día.
    const until = <X extends Visit>(list: X[]) => list.filter(x => (fecha < today || x.hora <= now) && !(away(x.p) && fecha > addDays(today, -70))).sort((x, y) => x.hora.localeCompare(y.hora));
    visitas.push(...until(vistos));
    for (const c of until(usados)) canjes.push({ ...c, cupon: `CUP-${pad(canjes.length + 1, 6)}` });
  });
  const recent = canjes.slice(); const old = seedLaunch(t, from);
  visitas.unshift(...old.visitas); canjes.unshift(...old.canjes.map(c => ({ ...c, cupon: '' }))); canjes.forEach((c, i) => { c.cupon = `CUP-${pad(i + 1, 6)}`; });
  // Un código cargado por Excel y ya canjeado es el de un canje: los últimos de su beneficio hasta ayer, para que no cambien durante el día. Así se sabe quién lo usó.
  const codes = new Map<number, string[]>(); for (const c of t.precarga) if (c['situacion'] === 'canjeado') { const b = Number(c['beneficioId']); codes.set(b, [...(codes.get(b) ?? []), String(c['codigo'])]); }
  for (const [b, list] of codes) canjes.filter(c => c.b === b && c.fecha < today).slice(-list.length).forEach((c, i) => { c.cupon = list[i]; });
  seedUses(t, canjes, today);
  const intentos = t.participantes.slice(0, 60).map((p, i) => ({ id: i + 1, usuario: p['usuario'], fallidos: Math.floor(r() ** 3 * 9), exitosos: 1 + Math.floor(r() * 30) }));
  // Usuarios que no son de nadie: mal escritos o alguien probando cuentas.
  for (const [usuario, fallidos] of [['admin', 7], ['participante06o', 3], ['partcipante012', 2]] as const) intentos.push({ id: intentos.length + 1, usuario, fallidos, exitosos: 0 });
  return { visitas, canjes, generados: seedGenerated(t, recent, from, today, now), intentos };
}

/** Cuatro de cada cinco cupones se usaron. Las marcas ya informaron hasta el mes pasado; lo de este mes sigue por confirmar. */
function seedUses(t: Tables, canjes: Redemption[], today: string) {
  const r = rng(5150); const month = startOfMonth(today); const own = new Set(t.beneficios.filter(b => b['validador'] === 'nuestro').map(b => b.id)); const usos: Rec[] = [];
  for (const c of canjes) { if (r() >= 0.8 || c.fecha >= today) continue; if (own.has(c.b)) c.usado = c.fecha; else if (c.fecha < month) usos.push({ id: usos.length + 1, codigo: c.cupon, fechaUso: c.fecha }); }
  if (!t.usos.length) t.usos.push(...usos);
}

/** Los primeros meses del programa, antes de `until`. Tiene su propia semilla: así lo reciente no cambia. */
function seedLaunch(t: Tables, until: string) {
  const r = rng(909); const visitas: Visit[] = []; const canjes: Omit<Redemption, 'cupon'>[] = [];
  const first = t.participantes.map(p => p['fechaRegistro'] as string).sort()[0];
  for (let fecha = first; fecha < until; fecha = addDays(fecha, 1)) {
    const pool = t.participantes.filter(p => (p['fechaRegistro'] as string) <= fecha);
    const live = t.beneficios.slice(0, 26).filter(b => (b['inicioCampania'] as string) <= fecha && (!b['finCampania'] || (b['finCampania'] as string) >= fecha));
    const day: Visit[] = [];
    for (let k = Math.round((1 + pool.length / 18) * (0.5 + r())); live.length && k > 0; k--) day.push({ p: pool[Math.floor(r() * pool.length)].id, b: live[Math.floor(r() * live.length)].id, fecha, hora: `${pad(8 + Math.floor(r() * 14))}:${pad(Math.floor(r() * 60))}`, dispositivo: DEVICES[Math.floor(r() * DEVICES.length)] });
    day.sort((a, b) => a.hora.localeCompare(b.hora)); visitas.push(...day);
    for (const v of day) if (live.find(b => b.id === v.b)!['canjeable'] && r() < 0.2) { r(); canjes.push(v); }
  }
  return { visitas, canjes };
}

/** Tantos como los usos de cada cupón. Los canjes del beneficio salen de aquí: primero se genera y después se canjea. */
function seedGenerated(t: Tables, canjes: readonly Redemption[], from: string, today: string, now: string): Generated[] {
  const r = rng(4242); const pick = <X>(a: readonly X[]) => a[Math.floor(r() * a.length)]; const out: Generated[] = [];
  const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
  for (const [i, c] of t.reutilizables.entries()) {
    const b = t.beneficios.find(x => x.id === c['beneficioId'])!; const usos = Number(c['usos']); const cupon = { cuponId: c.id, codigo: String(c['codigo']), b: b.id };
    const used = canjes.filter(x => x.b === b.id).filter((_, k) => k % 2 === i % 2).slice(0, usos);
    for (const x of used) out.push({ ...cupon, p: x.p, fecha: x.fecha, hora: `${pad(Number(x.hora.slice(0, 2)) - 1)}${x.hora.slice(2)}`, dispositivo: x.dispositivo });
    const start = [from, b['inicioCampania'] as string].sort()[1]; const end = [addDays(today, -1), (b['finCampania'] as string | null) ?? today].sort()[0];
    for (let k = used.length; k < usos; k++) {
      const fecha = addDays(start, Math.floor(r() ** 0.8 * (days(start, end) + 1))); const pool = t.participantes.filter(p => (p['fechaRegistro'] as string) <= fecha);
      out.push({ ...cupon, p: pick(pool.length ? pool : t.participantes).id, fecha, hora: `${pad(8 + Math.floor(r() * 14))}:${pad(Math.floor(r() * 60))}`, dispositivo: pick(DEVICES) });
    }
  }
  return out.filter(x => x.fecha < today || x.hora <= now).sort((x, y) => (x.fecha + x.hora).localeCompare(y.fecha + y.hora));
}
