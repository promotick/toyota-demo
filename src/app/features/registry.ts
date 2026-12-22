import { ResourceDef } from '../shared/resource/resource.model';
import { BANNERS, CATALOGOS } from './administracion/administracion.def';
import { BENEFICIOS } from './beneficios/beneficios.def';
import { PRECARGA, REUTILIZABLES } from './beneficios/cupones.def';
import { CATEGORIAS, EVENTOS, LOCALES, MARCAS, VIN } from './beneficios/maestros.def';
import { CARGA_PARTICIPANTES, PARTICIPANTES } from './participantes/participantes.def';
import { REPORTES } from './reportes/reportes.def';
import { MENUS, ROLES, USUARIOS } from './seguridad/seguridad.def';

/** Todas las definiciones. Solo la usan la API simulada y las pruebas: las rutas cargan cada dominio por separado. */
export const RESOURCES: readonly ResourceDef[] = [
  BANNERS, CATALOGOS, BENEFICIOS, REUTILIZABLES, PRECARGA, CATEGORIAS, MARCAS, LOCALES, EVENTOS, VIN,
  PARTICIPANTES, CARGA_PARTICIPANTES, ...Object.values(REPORTES), USUARIOS, ROLES, MENUS,
];
