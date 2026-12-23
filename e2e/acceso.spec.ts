import { Page } from '@playwright/test';
import { expect, h1, login, test } from './helpers';

test('vuelve a la página pedida después de ingresar y cierra sesión', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/marcas');
  await expect(page).toHaveURL(/\/beneficios\/marcas$/);
  await page.getByRole('button', { name: /Noa Salinas/ }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/ingresar/);
  await page.goto('/dashboard'); await expect(page).toHaveURL(/ingresar/);
});
const ask = async (page: Page, correo: string) => { await page.goto('/ingresar'); await page.getByLabel('Correo').fill(correo); await page.getByRole('button', { name: 'Enviar código' }).click(); await expect(h1(page)).toHaveText('Revisa tu correo'); };
test('ingresa con el código que llega al correo', async ({ page }) => {
  await ask(page, 'marketing@example.com');
  const boxes = page.getByRole('group', { name: 'Código de verificación' }).getByRole('textbox'); await expect(boxes).toHaveCount(6); await expect(boxes.first()).toBeFocused();
  const code = (await page.locator('[data-codigo]').textContent())!; expect(code).toMatch(/^\d{6}$/);
  await expect(page.getByRole('button', { name: /^Reenviar en/ })).toBeDisabled();
  // Un código equivocado se borra y deja escribir otro.
  await page.keyboard.type(code === '000000' ? '111111' : '000000'); await expect(page.getByText('El código no es correcto o ya venció.')).toBeVisible(); await expect(boxes.first()).toBeFocused(); await expect(boxes.first()).toHaveValue('');
  await page.keyboard.type(code); await expect(page).toHaveURL(/dashboard/); await expect(page.getByRole('button', { name: /Noa Salinas/ })).toBeVisible();
});
test('un correo sin acceso ve lo mismo y se puede cambiar', async ({ page }) => {
  await ask(page, 'nadie@example.com'); await expect(page.getByText(/tiene acceso al panel, le enviamos un código/)).toBeVisible(); await expect(page.locator('[data-codigo]')).toHaveCount(0);
  await page.keyboard.type('123456'); await expect(page.getByText('El código no es correcto o ya venció.')).toBeVisible();
  await page.getByRole('button', { name: 'Usar otro correo' }).click(); await expect(h1(page)).toHaveText('Ingresar'); await expect(page.getByLabel('Correo')).toHaveValue('nadie@example.com'); await expect(page.getByLabel('Correo')).toBeFocused();
});
test('Microsoft simulado: entra quien es usuario, también quien estaba invitado, y nadie más', async ({ page }) => {
  await page.goto('/ingresar?volver=/beneficios/marcas'); const sso = page.getByRole('button', { name: /Microsoft/ }); await sso.click();
  await page.getByRole('dialog').getByRole('button', { name: /Gael Torres/ }).click(); await expect(page.getByText(/no tiene acceso a este panel/)).toBeVisible();
  await sso.click(); await page.getByRole('dialog').getByRole('button', { name: /Dani Quispe/ }).click(); await expect(page).toHaveURL(/beneficios\/marcas$/);
  await page.goto('/ingresar?error=sin-acceso'); await expect(page).toHaveURL(/dashboard/);
});
test('el ingreso dice por qué Microsoft no dejó entrar', async ({ page }) => {
  await page.goto('/ingresar?error=sin-acceso'); await expect(page.getByText(/no tiene acceso a este panel/)).toBeVisible();
  await page.goto('/ingresar?error=otro'); await expect(page.getByText('No se completó el ingreso con Microsoft. Inténtalo de nuevo.')).toBeVisible();
  await page.goto('/ingresar?programa=ejemplo'); await expect(h1(page)).toHaveText('Ingresar'); await expect(page.getByRole('button', { name: /Microsoft/ })).toHaveCount(0);
});
test('Marketing no ve Seguridad ni entra por URL', async ({ page }) => {
  await login(page, 'Marketing');
  await expect(page.getByRole('button', { name: 'Seguridad' })).toHaveCount(0);
  await page.goto('/seguridad/usuarios');
  await expect(page.getByText('No tienes acceso a esta página')).toBeVisible();
});
test('Consulta solo ve y descarga', async ({ page }) => {
  await login(page, 'Consulta', '/beneficios/lista');
  await expect(page.getByText('Latte de cortesía')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Nuevo beneficio' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Importar Excel' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Descargar Excel' })).toBeVisible();
  for (const u of ['/beneficios/lista/registrar', '/beneficios/lista/1', '/beneficios/marcas/importar']) { await page.goto(u); await expect(page.getByText('No tienes acceso a esta página')).toBeVisible(); }
});
test('otro programa con la misma compilación', async ({ page }) => {
  await login(page, 'Administrador', '/ingresar?programa=ejemplo');
  await expect(page).toHaveTitle(/Club Andino/);
  await page.goto('/administracion/vin'); await expect(page.getByText('No encontramos esta página')).toBeVisible();
  await page.goto('/beneficios/eventos'); await expect(page.getByText('No encontramos esta página')).toBeVisible();
  await page.goto('/participantes/lista'); await expect(h1(page)).toBeVisible();
  await expect(page.getByText('Toyota')).toHaveCount(0);
});
test('cierra sesión desde el Dashboard', async ({ page }) => {
  await login(page, 'Administrador');
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole('button', { name: /Alex Rivas/ }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/ingresar/);
  await page.goto('/dashboard'); await expect(page).toHaveURL(/ingresar/);
});
