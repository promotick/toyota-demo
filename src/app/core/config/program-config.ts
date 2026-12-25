import { ImageSpec, specOk } from '../../shared/resource/image-fit';
import { InjectionToken } from '@angular/core';
import { CountryCode, isScopeCountry } from '@zonacards/ui/core';

/** Ajustes de un recurso (listado y formulario) para un programa, sin tocar código. */
export interface ResourceOverride {
  titulo?: string;
  singular?: string;
  nuevo?: string;
  /** id de columna, filtro o campo → etiqueta. */
  etiquetas?: Record<string, string>;
  /** ids de columnas, filtros o campos que este programa no usa. */
  ocultar?: string[];
  /** id de campo de imagen → proporción y anchos con los que la plataforma la muestra. */
  proporciones?: Record<string, ImageSpec>;
}

/** Todo lo que cambia entre un programa de beneficios y otro. Se lee al arrancar: replicar el Admin no exige recompilar. */
export interface ProgramConfig {
  id: string;
  nombre: string;
  cliente: string;
  /** Quién emite los reportes para el cliente: sale en el pie del PDF. Sin emisor, el pie lleva el nombre del programa. */
  emisor?: string;
  /** monocromo: se pinta con el color de texto del tema (claro u oscuro). srcOscuro: versión para tema oscuro si no es monocromo. */
  logo: { src: string; ancho: number; alto: number; monocromo: boolean; srcOscuro?: string };
  favicon: string;
  /** Marca del sistema de diseño (data-brand) o null para los neutros de Zonacards. */
  marca: string | null;
  region: { pais: CountryCode; zonaHoraria: string };
  api: { base: string };
  sesion: { avisoSegundos: number };
  /** El ingreso es siempre con el correo y un código. `microsoft` suma el botón «Iniciar sesión con Microsoft». */
  acceso: { microsoft: boolean };
  archivos: { imagenMaxMb: number; excelMaxMb: number; comprimidoMaxMb: number; comprimidos: string[] };
  modulos: { desactivados: string[] };
  /** `vinObligatorio`: no hay participante sin un VIN registrado y libre. */
  reglas: { vinObligatorio: boolean };
  recursos: Record<string, ResourceOverride>;
}

export const PROGRAM = new InjectionToken<ProgramConfig>('PROGRAM');

const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const pos = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const list = (v: unknown): v is string[] => Array.isArray(v) && v.every(str);

/** Una API en otro origen debe ir por HTTPS: la sesión viaja en una cookie. */
const apiBaseOk = (v: unknown) => str(v) && (/^\/(?!\/)/.test(v) || /^https:\/\//.test(v));
/** Recursos propios de la app: rutas relativas, nunca javascript: ni otro origen. */
const assetOk = (v: unknown) => str(v) && !/^([a-z]+:|\/\/)/i.test(v);

/** Valida la configuración y devuelve todos los problemas juntos, con la ruta del dato. */
export function programConfigErrors(c: unknown): string[] {
  if (!obj(c)) return ['El archivo no contiene un objeto JSON.'];
  const e: string[] = [];
  const need = (ok: boolean, path: string, what: string) => { if (!ok) e.push(`${path}: ${what}`); };
  need(str(c['id']) && /^[a-z0-9-]+$/.test(c['id']), 'id', 'minúsculas, números y guiones');
  need(str(c['nombre']), 'nombre', 'texto obligatorio');
  need(str(c['cliente']), 'cliente', 'texto obligatorio');
  need(c['emisor'] === undefined || str(c['emisor']), 'emisor', 'texto, o no incluirlo');
  const logo = obj(c['logo']) ? c['logo'] : {};
  need(assetOk(logo['src']), 'logo.src', 'ruta relativa a public/');
  need(pos(logo['ancho']) && pos(logo['alto']), 'logo.ancho / logo.alto', 'números mayores a cero');
  need(typeof logo['monocromo'] === 'boolean', 'logo.monocromo', 'true o false');
  need(assetOk(c['favicon']), 'favicon', 'ruta relativa a public/');
  need(c['marca'] === null || str(c['marca']), 'marca', 'id de marca o null');
  const region = obj(c['region']) ? c['region'] : {};
  need(str(region['pais']) && isScopeCountry(region['pais']), 'region.pais', 'pe, ec, bo, co, cl o mx');
  need(str(region['zonaHoraria']), 'region.zonaHoraria', 'zona IANA, ej. America/Lima');
  need(apiBaseOk(obj(c['api']) ? c['api']['base'] : null), 'api.base', 'ruta que empieza con / o URL https');
  need(pos(obj(c['sesion']) ? c['sesion']['avisoSegundos'] : null), 'sesion.avisoSegundos', 'número mayor a cero');
  need(typeof (obj(c['acceso']) ? c['acceso']['microsoft'] : null) === 'boolean', 'acceso.microsoft', 'true o false');
  const a = obj(c['archivos']) ? c['archivos'] : {};
  need(pos(a['imagenMaxMb']) && pos(a['excelMaxMb']) && pos(a['comprimidoMaxMb']), 'archivos', 'imagenMaxMb, excelMaxMb y comprimidoMaxMb mayores a cero');
  need(list(a['comprimidos']) && a['comprimidos'].every(x => ['.zip', '.rar'].includes(x)), 'archivos.comprimidos', '".zip" y/o ".rar"');
  need(list(obj(c['modulos']) ? c['modulos']['desactivados'] : null), 'modulos.desactivados', 'lista de ids de módulo');
  const vin = obj(c['reglas']) ? c['reglas']['vinObligatorio'] : null; const off = obj(c['modulos']) && list(c['modulos']['desactivados']) ? c['modulos']['desactivados'] : [];
  need(typeof vin === 'boolean', 'reglas.vinObligatorio', 'true o false');
  need(vin !== true || !off.includes('vin'), 'reglas.vinObligatorio', 'no puede ser true con el módulo vin desactivado');
  need(obj(c['recursos']), 'recursos', 'objeto (puede ir vacío)');
  if (obj(c['recursos'])) for (const [k, r] of Object.entries(c['recursos'])) if (obj(r) && r['proporciones'] !== undefined) need(obj(r['proporciones']) && Object.values(r['proporciones']).every(specOk), `recursos.${k}.proporciones`, 'por campo: { "proporcion": "16:9", "minimo": 640, "ideal": 1200 }');
  return e;
}

export class ProgramConfigError extends Error {}

/**
 * Lee la configuración del programa antes de arrancar Angular. En la demo se puede ver otro programa con ?programa=<id>
 * (config/programs/<id>.json); en producción solo existe config/program.json.
 */
export async function loadProgramConfig(demo: boolean): Promise<ProgramConfig> {
  const url = new URL(configPath(demo), document.baseURI);
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new ProgramConfigError(`No se encontró ${url.pathname} (${res.status}).`);
  const json: unknown = await res.json().catch(() => null);
  const errors = programConfigErrors(json);
  if (errors.length) throw new ProgramConfigError(`Configuración del programa inválida. ${errors.join(' · ')}`);
  return json as ProgramConfig;
}

function configPath(demo: boolean): string {
  if (!demo) return 'config/program.json';
  const KEY = 'demo-programa';
  const asked = new URLSearchParams(location.search).get('programa');
  if (asked === 'toyota') sessionStorage.removeItem(KEY);
  else if (asked && /^[a-z0-9-]+$/.test(asked)) sessionStorage.setItem(KEY, asked);
  const id = sessionStorage.getItem(KEY);
  return id ? `config/programs/${id}.json` : 'config/program.json';
}
