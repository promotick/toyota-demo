import { Page, expect, test as base } from '@playwright/test';

/** Toda prueba falla si la página registra un error inesperado: código, permisos de contenido (CSP) o recursos. */
export const test = base.extend<{ problems: string[] }>({
  problems: [async ({ page }, use) => {
    const problems: string[] = [];
    page.on('pageerror', e => problems.push(e.message));
    // Los 4xx esperados (sin sesión, validación) los registra el navegador, no la aplicación.
    page.on('console', m => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) problems.push(m.text()); });
    await use(problems);
    expect(problems).toEqual([]);
  }, { auto: true }],
});
export { expect };

export type Rol = 'Administrador' | 'Marketing' | 'Consulta';
export async function login(page: Page, rol: Rol, url = '/ingresar') {
  await page.goto(url);
  await page.getByRole('button', { name: rol, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page).not.toHaveURL(/ingresar/);
}
export const h1 = (page: Page) => page.getByRole('heading', { level: 1 });

export const SCREENS = [
  '/dashboard', '/administracion/banners', '/administracion/banners/1', '/administracion/catalogos', '/administracion/catalogos/registrar', '/beneficios/lista', '/beneficios/lista/registrar', '/beneficios/lista/1', '/beneficios/beneficios-reutilizables', '/beneficios/precarga-cupones',
  '/beneficios/lista/imagenes', '/beneficios/categorias', '/beneficios/marcas', '/beneficios/marcas/importar', '/beneficios/locales', '/beneficios/eventos', '/beneficios/eventos/1', '/administracion/vin',
  '/participantes/lista', '/participantes/lista/importar', '/reportes/participantes', '/reportes/consumos', '/reportes/canjes', '/reportes/beneficios-visitados', '/reportes/beneficios-canjeados', '/reportes/intentos', '/reportes/visitas',
  '/seguridad/usuarios', '/seguridad/usuarios/registrar', '/seguridad/roles', '/seguridad/roles/2', '/seguridad/cambios', '/seguridad/importaciones', '/seguridad/descargas', '/seguridad/menus', '/cuenta', '/no-existe',
];
