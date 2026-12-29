import { ResourceDef } from '../shared/resource/resource.model';
import { BANNERS, BANNERS_BLOQUE, CATALOGOS, PREGUNTAS } from './administracion/administracion.def';
import { BENEFICIOS } from './beneficios/beneficios.def';
import { CUPONES_UNICOS, PRECARGA, REUTILIZABLES, USOS } from './beneficios/cupones.def';
import { CATEGORIAS, LOCALES, MARCAS, VIN } from './beneficios/maestros.def';
import { EVENTOS, INSCRIPCIONES, INVITADOS } from './eventos/eventos.def';
import { PROGRAMA } from './configuracion/configuracion.def';
import { CARGA_PARTICIPANTES, PARTICIPANTES } from './participantes/participantes.def';
import { REPORTES } from './reportes/reportes.def';
import { MENUS, ROLES, USUARIOS } from './seguridad/seguridad.def';

/** Todas las definiciones: para abrir la ficha de un módulo desde otro, la API simulada y las pruebas. */
export const RESOURCES: readonly ResourceDef[] = [
  BANNERS, BANNERS_BLOQUE, PREGUNTAS, CATALOGOS, BENEFICIOS, REUTILIZABLES, PRECARGA, CUPONES_UNICOS, USOS, CATEGORIAS, MARCAS, LOCALES, EVENTOS, INSCRIPCIONES, INVITADOS, VIN,
  PARTICIPANTES, CARGA_PARTICIPANTES, ...Object.values(REPORTES), USUARIOS, ROLES, PROGRAMA, MENUS,
];
