import { ResourceDef } from '../shared/resource/resource.model';
import { BANNERS, CATALOGOS } from './administracion/administracion.def';
import { BENEFICIOS } from './beneficios/beneficios.def';
import { PRECARGA, REUTILIZABLES } from './beneficios/cupones.def';
import { CATEGORIAS, EVENTOS, LOCALES, MARCAS, VIN } from './beneficios/maestros.def';
import { CARGA_PARTICIPANTES, PARTICIPANTES } from './participantes/participantes.def';
import { REPORTES } from './reportes/reportes.def';
import { CAMBIOS, DESCARGAS, IMPORTACIONES, MENUS, ROLES, USUARIOS } from './seguridad/seguridad.def';

/** Todas las definiciones: para abrir la ficha de un módulo desde otro, la API simulada y las pruebas. */
export const RESOURCES: readonly ResourceDef[] = [
  BANNERS, CATALOGOS, BENEFICIOS, REUTILIZABLES, PRECARGA, CATEGORIAS, MARCAS, LOCALES, EVENTOS, VIN,
  PARTICIPANTES, CARGA_PARTICIPANTES, ...Object.values(REPORTES), USUARIOS, ROLES, CAMBIOS, IMPORTACIONES, DESCARGAS, MENUS,
];
