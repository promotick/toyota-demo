import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '@zonacards/ui/unsaved';
import { moduleById, routeOf } from '../../core/access/modules';
import { actionGuard, moduleEnabled } from '../../core/auth/guards';
import { ResourceDef } from './resource.model';

/** Rutas de un recurso según lo que su definición tiene: listado, importar, registrar y editar. Registrar y editar conservan su URL aunque se abran en el panel. */
export function resourceRoutes(def: ResourceDef): Routes {
  const id = def.module;
  const form = () => import('./resource-form.page').then(m => m.ResourceFormPage);
  const forms: Routes = def.form ? [
    ...(def.nuevo ? [{ path: 'registrar', title: def.nuevo, canActivate: [actionGuard(id, 'crear')], canDeactivate: [unsavedChangesGuard], loadComponent: form }] : []),
    { path: ':id', title: `Editar ${def.singular}`, canActivate: [actionGuard(id, 'editar')], canDeactivate: [unsavedChangesGuard], loadComponent: form },
  ] : [];
  const list = { path: '', loadComponent: () => import('./resource-list.page').then(m => m.ResourceListPage) };
  return [{
    path: routeOf(moduleById(id)).slice(1),
    title: def.titulo,
    data: { resourceDef: def },
    canMatch: [moduleEnabled(id)],
    children: [
      ...(def.importer ? [{ path: 'importar', title: `Importar ${def.plural}`, canActivate: [actionGuard(id, 'importar')], canDeactivate: [unsavedChangesGuard], loadComponent: () => import('./resource-import.page').then(m => m.ResourceImportPage) }] : []),
      // En panel, el formulario es hijo del listado, que sigue visible detrás; con página propia, es su hermano.
      ...(def.form?.page ? [{ ...list, pathMatch: 'full' as const }, ...forms] : [{ ...list, children: forms }]),
    ],
  }];
}
