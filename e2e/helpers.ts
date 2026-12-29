import { Page, expect, test as base } from '@playwright/test';

const TILE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
/** Toda prueba falla si la página registra un error inesperado: código, permisos de contenido (CSP) o recursos. */
export const test = base.extend<{ problems: string[] }>({
  problems: [async ({ page }, use) => {
    const problems: string[] = [];
    // El mapa no sale a internet en las pruebas.
    await page.route('https://tile.openstreetmap.org/**', r => r.fulfill({ contentType: 'image/png', body: TILE }));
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
  '/dashboard', '/administracion/banners', '/administracion/banners/1', '/administracion/banners-bloque', '/administracion/preguntas', '/administracion/preguntas/registrar', '/administracion/preguntas?ficha=4', '/administracion/programa', '/administracion/catalogos', '/administracion/catalogos/registrar', '/beneficios/lista', '/beneficios/lista/registrar', '/beneficios/lista/1', '/beneficios/beneficios-reutilizables', '/beneficios/beneficios-reutilizables/4', '/beneficios/precarga-cupones', '/beneficios/precarga-cupones/21/detalle', '/beneficios/cupones-un-solo-uso', '/beneficios/usos-de-cupones', '/beneficios/usos-de-cupones/importar', '/beneficios/lista?ficha=23',
  '/beneficios/lista/imagenes', '/beneficios/lista/importar?f.informacion=incompleta', '/beneficios/categorias', '/beneficios/marcas', '/beneficios/marcas/importar', '/beneficios/marcas/imagenes', '/administracion/banners/imagenes', '/beneficios/eventos/1/detalle?tab=invitados', '/beneficios/invitados', '/beneficios/marcas/1', '/beneficios/marcas/registrar', '/beneficios/marcas/2/detalle', '/beneficios/marcas/2/detalle?tab=beneficios', '/beneficios/marcas/2/detalle/editar/datos', '/beneficios/marcas?ficha=2', '/beneficios/locales', '/beneficios/locales/registrar', '/beneficios/locales/3', '/beneficios/locales?ficha=3', '/beneficios/eventos', '/beneficios/eventos/registrar', '/beneficios/eventos/1', '/beneficios/eventos?ficha=3', '/beneficios/eventos/3/detalle', '/beneficios/eventos/3/detalle?tab=inscritos', '/beneficios/eventos/3/detalle/editar/lugar', '/beneficios/eventos/importar', '/beneficios/inscripciones', '/beneficios/inscripciones?ficha=1', '/administracion/vin',
  '/participantes/lista', '/participantes/lista/36/detalle', '/participantes/lista/36/detalle?tab=visitas', '/participantes/lista/36/detalle?tab=eventos', '/participantes/lista/importar', '/reportes/mensual', '/reportes/participantes', '/reportes/canjes', '/reportes/cupones-reutilizables', '/reportes/beneficios-visitados', '/reportes/eventos', '/reportes/intentos', '/reportes/visitas',
  '/seguridad/usuarios', '/seguridad/usuarios/registrar', '/seguridad/roles', '/seguridad/roles/2', '/seguridad/menus', '/cuenta', '/no-existe',
];
