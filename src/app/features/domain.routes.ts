import { unsavedChangesGuard } from '@zonacards/ui/unsaved';
import { Routes } from '@angular/router';
import { actionGuard, moduleEnabled } from '../core/auth/guards';
import { resourceRoutes } from '../shared/resource/resource.routes';
import { BANNERS, CATALOGOS, PREGUNTAS } from './administracion/administracion.def';
import { BENEFICIOS } from './beneficios/beneficios.def';
import { PRECARGA, REUTILIZABLES } from './beneficios/cupones.def';
import { BLOQUEOS, CATEGORIAS, LOCALES, MARCAS, VIN } from './beneficios/maestros.def';
import { EVENTOS, INSCRIPCIONES } from './eventos/eventos.def';
import { PROGRAMA } from './configuracion/configuracion.def';
import { CARGA_PARTICIPANTES, PARTICIPANTES } from './participantes/participantes.def';
import { REPORTES } from './reportes/reportes.def';
import { CAMBIOS, DESCARGAS, IMPORTACIONES, MENUS, ROLES, USUARIOS } from './seguridad/seguridad.def';

export const DOMAIN_ROUTES: Routes = [
  {
    path: 'participantes/lista/importar', title: 'Importar participantes', data: { resourceDef: CARGA_PARTICIPANTES, listModule: 'participantes' },
    canMatch: [moduleEnabled('participantes-carga')], canActivate: [actionGuard('participantes-carga', 'importar')], canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('../shared/resource/resource-import.page').then(m => m.ResourceImportPage),
  },
  {
    path: 'administracion/programa', title: 'Configuración del programa', data: { resourceDef: PROGRAMA }, canMatch: [moduleEnabled('programa')], canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./configuracion/program-settings.page').then(m => m.ProgramSettingsPage),
  },
  ...[BANNERS, PREGUNTAS, CATALOGOS, BENEFICIOS, REUTILIZABLES, PRECARGA, CATEGORIAS, MARCAS, LOCALES, BLOQUEOS, EVENTOS, INSCRIPCIONES, VIN, PARTICIPANTES, ...Object.values(REPORTES), USUARIOS, ROLES, CAMBIOS, IMPORTACIONES, DESCARGAS, MENUS].flatMap(resourceRoutes),
  { path: '**', title: 'No encontrada', data: { kind: '404' }, loadComponent: () => import('./sistema/system-page.component').then(m => m.SystemPage) },
];
