import { IconName } from '@zonacards/ui/icon';

export type Action = 'ver' | 'crear' | 'editar' | 'importar' | 'exportar' | 'anular';
export const ACTIONS: readonly Action[] = ['ver', 'crear', 'editar', 'importar', 'exportar', 'anular'];

export interface AppModule {
  id: string;
  /** Prefijo de sus endpoints y de sus URLs (url_menu en la BD). */
  path: string;
  /** Ruta de la pantalla cuando el prefijo también lo comparten otros módulos (/beneficios y /beneficios/marcas). */
  ruta?: string;
  grupo: string;
  /** Módulo desde cuya pantalla se llega a este: si la persona ve aquel en el menú, este no ocupa una opción. Conserva su URL y sus permisos. */
  dentroDe?: string;
  nombre: string;
  /** «Nuevo beneficio»: lo ofrece la búsqueda global a quien puede crear. */
  alta?: string;
  icon: IconName;
  activeIcon?: IconName;
  /** Acciones que existen en el módulo: lo que se puede conceder a un rol. */
  acciones: readonly Action[];
}

/** Ícono y etiqueta corta (riel) de cada grupo del menú. */
export const GROUP_LOOK: Record<string, { icon: IconName; activeIcon?: IconName; short: string }> = {
  Beneficios: { icon: 's:gift', activeIcon: 's:gift-bold', short: 'Beneficios' },
  Cupones: { icon: 's:ticket', short: 'Cupones' },
  Contenidos: { icon: 's:gallery', short: 'Contenidos' },
  Participantes: { icon: 's:users-group-rounded', short: 'Participantes' },
  Reportes: { icon: 's:chart-2', short: 'Reportes' },
  Seguridad: { icon: 's:shield-keyhole', short: 'Seguridad' },
  Configuración: { icon: 's:settings', activeIcon: 's:settings-bold', short: 'Configuración' },
};

/** Los grupos siguen la tarea de quien usa el panel; las URLs conservan las del Admin anterior y no tienen que coincidir. */
const G = { ben: 'Beneficios', cup: 'Cupones', con: 'Contenidos', par: 'Participantes', rep: 'Reportes', seg: 'Seguridad', cfg: 'Configuración' };
const CRUD: readonly Action[] = ['ver', 'crear', 'editar'];
const ALL: readonly Action[] = [...CRUD, 'importar', 'exportar'];
const CUPONES: readonly Action[] = ['ver', 'importar', 'exportar', 'anular'];
const REPORT: readonly Action[] = ['ver', 'exportar'];

/**
 * Registro único de módulos: de aquí salen las rutas, la matriz de permisos y los valores iniciales del menú.
 * El menú que ve cada persona lo entrega el servidor según su rol. Dashboard no está: entra cualquier persona con sesión.
 */
export const MODULES: readonly AppModule[] = [
  { id: 'beneficios', path: '/beneficios', ruta: '/beneficios/lista', grupo: G.ben, nombre: 'Beneficios', alta: 'Nuevo beneficio', icon: 's:gift', activeIcon: 's:gift-bold', acciones: ALL },
  { id: 'marcas', path: '/beneficios/marcas', grupo: G.ben, nombre: 'Marcas', alta: 'Nueva marca', icon: 's:shop-2', acciones: ALL },
  { id: 'locales', path: '/beneficios/locales', grupo: G.ben, nombre: 'Locales', alta: 'Nuevo local', icon: 's:map-point', acciones: ALL },
  { id: 'bloqueos', path: '/beneficios/bloqueos', dentroDe: 'locales', grupo: G.ben, nombre: 'Bloqueos de calendario', alta: 'Nuevo bloqueo', icon: 's:calendar', acciones: ALL },
  { id: 'categorias', path: '/beneficios/categorias', grupo: G.ben, nombre: 'Categorías', alta: 'Nueva categoría', icon: 's:tag', acciones: ALL },
  { id: 'catalogos', path: '/administracion/catalogos', grupo: G.ben, nombre: 'Catálogos', alta: 'Nuevo catálogo', icon: 's:layers', acciones: CRUD },
  { id: 'imagenes', path: '/beneficios/carga-imagenes', ruta: '/beneficios/lista/imagenes', dentroDe: 'beneficios', grupo: G.ben, nombre: 'Carga de imágenes', icon: 's:cloud-upload', acciones: ['ver', 'importar'] },

  { id: 'reutilizables', path: '/beneficios/beneficios-reutilizables', grupo: G.cup, nombre: 'Cupones reutilizables', icon: 's:refresh', acciones: CUPONES },
  { id: 'precarga', path: '/beneficios/precarga-cupones', grupo: G.cup, nombre: 'Cupones de un solo uso', icon: 's:ticket', acciones: CUPONES },

  { id: 'banners', path: '/administracion/banners', grupo: G.con, nombre: 'Banners', alta: 'Nuevo banner', icon: 's:gallery', acciones: CRUD },
  { id: 'eventos', path: '/beneficios/eventos', grupo: G.con, nombre: 'Eventos', alta: 'Nuevo evento', icon: 's:calendar', acciones: ALL },
  { id: 'inscripciones', path: '/beneficios/inscripciones', dentroDe: 'eventos', grupo: G.con, nombre: 'Inscritos', icon: 's:checklist-minimalistic', acciones: ['ver', 'exportar', 'anular'] },
  { id: 'preguntas', path: '/administracion/preguntas', grupo: G.con, nombre: 'Preguntas frecuentes', alta: 'Nueva pregunta', icon: 's:question-circle', acciones: CRUD },

  { id: 'participantes', path: '/participantes', ruta: '/participantes/lista', grupo: G.par, nombre: 'Participantes', icon: 's:users-group-rounded', acciones: ['ver', 'editar'] },
  { id: 'participantes-carga', path: '/participantes/importar', ruta: '/participantes/lista/importar', dentroDe: 'participantes', grupo: G.par, nombre: 'Carga de participantes', icon: 's:upload-minimalistic', acciones: ['ver', 'importar'] },
  { id: 'vin', path: '/administracion/vin', grupo: G.par, nombre: 'VIN', alta: 'Nuevo VIN', icon: 's:qr-code', activeIcon: 's:qr-code-bold', acciones: ALL },

  // Tres vistas de una misma pantalla. Cada una tiene su permiso: se puede mostrar los cupones sin los montos.
  { id: 'reporte-canjes', path: '/reportes/canjes', grupo: G.rep, nombre: 'Canjes', icon: 's:ticket-sale', acciones: REPORT },
  { id: 'reporte-consumos', path: '/reportes/consumos', dentroDe: 'reporte-canjes', grupo: G.rep, nombre: 'Canjes: montos', icon: 's:bill-list', acciones: REPORT },
  { id: 'reporte-canjeados', path: '/reportes/beneficios-canjeados', dentroDe: 'reporte-canjes', grupo: G.rep, nombre: 'Canjes: participantes', icon: 's:check-circle', acciones: REPORT },
  { id: 'reporte-visitados', path: '/reportes/beneficios-visitados', grupo: G.rep, nombre: 'Beneficios visitados', icon: 's:eye', acciones: REPORT },
  { id: 'reporte-visitas', path: '/reportes/visitas', grupo: G.rep, nombre: 'Visitas', icon: 's:chart-2', acciones: REPORT },
  { id: 'reporte-participantes', path: '/reportes/participantes', grupo: G.rep, nombre: 'Registros', icon: 's:user-check', acciones: REPORT },
  { id: 'reporte-intentos', path: '/reportes/intentos', grupo: G.rep, nombre: 'Intentos de ingreso', icon: 's:shield-warning', acciones: REPORT },

  { id: 'usuarios', path: '/seguridad/usuarios', grupo: G.seg, nombre: 'Usuarios', alta: 'Nuevo usuario', icon: 's:user-rounded', acciones: CRUD },
  { id: 'roles', path: '/seguridad/roles', grupo: G.seg, nombre: 'Roles y permisos', alta: 'Nuevo rol', icon: 's:shield-keyhole', acciones: CRUD },
  // Se llama «cambios» y no «actividad»: esa pestaña de las fichas son visitas y canjes.
  { id: 'cambios', path: '/seguridad/cambios', grupo: G.seg, nombre: 'Registro de cambios', icon: 's:history', acciones: REPORT },
  { id: 'importaciones', path: '/seguridad/importaciones', dentroDe: 'cambios', grupo: G.seg, nombre: 'Registro de importaciones', icon: 's:upload-minimalistic', acciones: REPORT },
  { id: 'descargas', path: '/seguridad/descargas', dentroDe: 'cambios', grupo: G.seg, nombre: 'Registro de descargas', icon: 's:download-minimalistic', acciones: REPORT },

  { id: 'programa', path: '/administracion/programa', grupo: G.cfg, nombre: 'Configuración del programa', icon: 's:tuning-2', acciones: ['ver', 'editar'] },
  { id: 'menus', path: '/seguridad/menus', grupo: G.cfg, nombre: 'Menú', icon: 's:hamburger-menu', acciones: ['ver', 'editar'] },
];

/**
 * Módulo que gobierna una URL: gana la coincidencia más larga y solo por segmentos completos. Corrige el Admin anterior, donde
 * /beneficios podía gobernar /beneficios/categorias según el orden de la BD.
 */
export function moduleForUrl(url: string, modules: readonly AppModule[] = MODULES): AppModule | null {
  const path = '/' + url.split(/[?#]/)[0].split('/').filter(Boolean).join('/');
  let best: AppModule | null = null;
  let length = 0;
  for (const m of modules) for (const p of [m.path, ...(m.ruta ? [m.ruta] : [])]) {
    if ((path === p || path.startsWith(p + '/')) && p.length > length) { best = m; length = p.length; }
  }
  return best;
}

/** URL de la pantalla principal del módulo. */
export const routeOf = (m: AppModule) => m.ruta ?? m.path;

export const moduleById = (id: string): AppModule => {
  const m = MODULES.find(x => x.id === id);
  if (!m) throw new Error(`Módulo desconocido: ${id}`);
  return m;
};
