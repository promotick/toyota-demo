import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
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
  // La página del registro, y sobre ella editar una de sus tarjetas o registrar algo suyo.
  const hub: Routes = def.hub ? [{
    path: ':id/detalle', title: `Detalle de ${def.singular}`, loadComponent: () => import('./resource-hub.page').then(m => m.ResourceHubPage),
    children: [
      { path: 'editar/:seccion', title: `Editar ${def.singular}`, canActivate: [actionGuard(id, 'editar')], canDeactivate: [unsavedChangesGuard], loadComponent: form },
      // Un alta no hereda el ID de la página.
      ...def.hub.tabs.flatMap(t => { const child = t.list?.create?.form?.(); return child ? [{ path: `${child.module}/registrar`, title: child.nuevo, data: { resourceDef: child, id: undefined }, canMatch: [moduleEnabled(child.module)], canActivate: [actionGuard(child.module, 'crear')], canDeactivate: [unsavedChangesGuard], loadComponent: form }] : []; }),
    ],
  }] : [];
  const list = { path: '', loadComponent: () => import('./resource-list.page').then(m => m.ResourceListPage) };
  return [{
    path: routeOf(moduleById(id)).slice(1),
    title: def.titulo,
    data: { resourceDef: def },
    canMatch: [moduleEnabled(id)],
    children: [
      ...(def.importer ? [{ path: 'importar', title: `Importar ${def.plural}`, canActivate: [actionGuard(id, 'importar')], canDeactivate: [unsavedChangesGuard], loadComponent: () => import('./resource-import.page').then(m => m.ResourceImportPage) }] : []),
      ...(def.images ? [{ path: 'imagenes', title: `Imágenes de ${def.plural}`, canActivate: [actionGuard(id, 'editar')], canDeactivate: [unsavedChangesGuard], loadComponent: () => import('./resource-images.page').then(m => m.ResourceImagesPage) }] : []),
      // La dirección anterior de «Completar» lleva a la misma pantalla de importar, con los incompletos elegidos.
      ...(def.complete ? [{ path: 'completar', pathMatch: 'full' as const, redirectTo: () => inject(Router).createUrlTree([routeOf(moduleById(id)), 'importar'], { queryParams: { ['f.' + def.complete!.filter.id]: def.complete!.filter.value } }) }] : []),
      ...hub,
      // En panel, el formulario es hijo del listado, que sigue visible detrás; con página propia, es su hermano.
      ...(def.form?.page ? [{ ...list, pathMatch: 'full' as const }, ...forms] : [{ ...list, children: forms }]),
    ],
  }];
}
