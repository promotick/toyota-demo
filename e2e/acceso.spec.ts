import { expect, h1, login, test } from './helpers';

test('vuelve a la página pedida después de ingresar y cierra sesión', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/marcas');
  await expect(page).toHaveURL(/\/beneficios\/marcas$/);
  await page.getByRole('button', { name: /Noa Salinas/ }).click();
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/ingresar/);
  await page.goto('/dashboard'); await expect(page).toHaveURL(/ingresar/);
});
test('credenciales incorrectas: mensaje único y el correo se conserva', async ({ page }) => {
  await page.goto('/ingresar');
  await page.getByLabel('Correo').fill('nadie@example.com'); await page.getByRole('textbox', { name: 'Contraseña' }).fill('incorrecta');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByText('El correo o la contraseña no son correctos.')).toBeVisible();
  await expect(page.getByLabel('Correo')).toHaveValue('nadie@example.com');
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
