import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '@zonacards/ui/unsaved';
import { moduleById, routeOf } from '../../core/access/modules';
import { actionGuard, moduleEnabled } from '../../core/auth/guards';
import { ResourceDef } from './resource.model';

/** Rutas de un recurso según lo que su definición tiene: listado, importar, registrar y editar. */
export function resourceRoutes(def: ResourceDef): Routes {
  const id = def.module;
  return [{
    path: routeOf(moduleById(id)).slice(1),
    title: def.titulo,
    data: { resourceDef: def },
    canMatch: [moduleEnabled(id)],
    children: [
      { path: '', loadComponent: () => import('./resource-list.page').then(m => m.ResourceListPage) },
      ...(def.importer ? [{ path: 'importar', title: `Importar ${def.plural}`, canActivate: [actionGuard(id, 'importar')], loadComponent: () => import('./resource-import.page').then(m => m.ResourceImportPage) }] : []),
      ...(def.form && def.nuevo ? [{ path: 'registrar', title: def.nuevo, canActivate: [actionGuard(id, 'crear')], canDeactivate: [unsavedChangesGuard], loadComponent: () => import('./resource-form.page').then(m => m.ResourceFormPage) }] : []),
      ...(def.form ? [{ path: ':id', title: `Editar ${def.singular}`, canActivate: [actionGuard(id, 'editar')], canDeactivate: [unsavedChangesGuard], loadComponent: () => import('./resource-form.page').then(m => m.ResourceFormPage) }] : []),
    ],
  }];
}
