import { Routes } from '@angular/router';
import { accessGuard, authGuard, guestGuard } from './core/auth/guards';

const system = () => import('./features/sistema/system-page.component').then(m => m.SystemPage);

/** Cada dominio se carga aparte. El permiso por URL se revisa en cada navegación (accessGuard) y la acción en cada ruta hija. */
export const routes: Routes = [
  { path: 'ingresar', title: 'Ingresar', canActivate: [guestGuard], loadComponent: () => import('./features/auth/login.page').then(m => m.LoginPage) },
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
      { path: 'reportes/beneficios-canjeados', pathMatch: 'full', redirectTo: 'reportes/canjes' },
      { path: 'participantes', pathMatch: 'full', redirectTo: 'participantes/lista' },
      { path: '', loadChildren: () => import('./features/domain.routes').then(m => m.DOMAIN_ROUTES) },
    ],
  },
];
