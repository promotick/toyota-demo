import { unsavedChangesGuard } from '@zonacards/ui/unsaved';
import { Routes } from '@angular/router';
import { accessGuard, authGuard, guestGuard, moduleEnabled } from './core/auth/guards';

const system = () => import('./features/sistema/system-page.component').then(m => m.SystemPage);

/** Cada dominio se carga aparte. El permiso por URL se revisa en cada navegación (accessGuard) y la acción en cada ruta hija. */
export const routes: Routes = [
  { path: 'ingresar', title: 'Ingresar', canActivate: [guestGuard], loadComponent: () => import('./features/auth/login.page').then(m => m.LoginPage) },
  { path: 'recuperar', title: 'Recuperar contraseña', canActivate: [guestGuard], loadComponent: () => import('./features/auth/recover.page').then(m => m.RecoverPage) },
  { path: 'restablecer', title: 'Crear contraseña', loadComponent: () => import('./features/auth/reset.page').then(m => m.ResetPage) },
  { path: 'sesion-vencida', title: 'Sesión vencida', data: { kind: 'sesion' }, loadComponent: system },
  {
    path: '',
    canActivate: [authGuard],
    canActivateChild: [accessGuard],
    loadComponent: () => import('./layout/shell.component').then(m => m.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', title: 'Dashboard', loadComponent: () => import('./features/dashboard/dashboard.page').then(m => m.DashboardPage) },
      { path: 'cuenta', title: 'Mi cuenta', loadComponent: () => import('./features/cuenta/account.page').then(m => m.AccountPage) },
      { path: 'sin-acceso', title: 'Sin acceso', data: { kind: '403' }, loadComponent: system },
      { path: 'beneficios', pathMatch: 'full', redirectTo: 'beneficios/lista' },
      // Direcciones del Admin anterior.
      { path: 'beneficios/carga-imagenes', pathMatch: 'full', redirectTo: 'beneficios/lista/imagenes' },
      { path: 'participantes/importar', pathMatch: 'full', redirectTo: 'participantes/lista/importar' },
      { path: 'participantes', pathMatch: 'full', redirectTo: 'participantes/lista' },
      {
        path: 'beneficios/lista/imagenes', title: 'Carga de imágenes', canMatch: [moduleEnabled('imagenes')], canDeactivate: [unsavedChangesGuard],
        loadComponent: () => import('./features/beneficios/image-upload.page').then(m => m.ImageUploadPage),
      },
      { path: '', loadChildren: () => import('./features/domain.routes').then(m => m.DOMAIN_ROUTES) },
    ],
  },
];
