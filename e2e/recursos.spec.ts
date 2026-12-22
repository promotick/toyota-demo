// El paquete viene compilado a medias para Angular: en Node necesita el compilador.
import '@angular/compiler';
import AxeBuilder from '@axe-core/playwright';
import { Page } from '@playwright/test';
import { toXlsx } from '@zonacards/ui/core';
import { expect, h1, login, test } from './helpers';

const expectAccessible = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const pick = async (page: Page, field: string, option: string) => { await page.getByLabel(field).click(); await page.getByRole('option', { name: option, exact: true }).click(); };
/** Completa el primer paso de un beneficio y avanza. */
const stepOne = async (page: Page) => {
  await page.getByRole('textbox', { name: /^Título/ }).fill('Beneficio de prueba');
  await pick(page, 'Catálogo', 'Clientes'); await pick(page, 'Categoría', 'Bienestar'); await pick(page, 'Marca', 'Spa Serena');
  await page.getByLabel('Localización').click(); await page.getByRole('option').first().click(); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Siguiente' }).click();
};

test('crear, buscar, editar y desactivar una marca', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas');
  await page.getByRole('link', { name: 'Nueva marca' }).click();
  await expect(page.getByRole('textbox', { name: /^Nombre/ })).toBeFocused();
  await page.getByRole('button', { name: /^Registrar/ }).click();
  await expect(page.getByRole('link', { name: /^Completa «Nombre/ })).toBeVisible();
  await page.getByRole('textbox', { name: /^Nombre/ }).fill('Brasa Norte');
  await page.locator('input[type=file]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: /^Registrar/ }).click();
  await expect(page.getByRole('link', { name: /Ya existe otro registro/ })).toBeVisible();
  await page.getByRole('textbox', { name: /^Nombre/ }).fill('Marca de prueba');
  await page.getByRole('button', { name: /^Registrar/ }).click();
  await expect(page).toHaveURL(/\/beneficios\/marcas(\?.*)?$/);
  await page.getByRole('searchbox').or(page.getByPlaceholder('Nombre de la marca')).first().fill('prueba');
  await expect(page).toHaveURL(/q=prueba/);
  await expect(page.getByText('1 de 15 marcas').first()).toBeVisible();
  await page.getByRole('button', { name: 'Acciones de marca Marca de prueba' }).click();
  await page.getByRole('menuitem', { name: /Desactivar/ }).click();
  await page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: /Desactivar/ }).click();
  await expect(page.getByRole('cell', { name: 'Inactivo' })).toBeVisible();
  await page.reload(); await expect(page.getByRole('cell', { name: 'Inactivo' })).toBeVisible();
});
test('abrir un registro muestra su detalle y desde ahí se edita', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/banners');
  await page.getByRole('button', { name: 'Ver detalle de banner Cuida tu auto' }).click();
  const panel = page.getByRole('dialog');
  await expect(panel.getByRole('heading', { name: 'Cuida tu auto' })).toBeVisible();
  await expect(page).toHaveURL(/banners$/);
  await panel.getByRole('link', { name: 'Editar banner' }).click();
  await expect(page).toHaveURL(/banners\/3$/);
  await expect(page.getByRole('dialog', { name: 'Editar banner' }).getByRole('textbox', { name: /^Nombre/ })).toHaveValue('Cuida tu auto');
  await page.goto('/beneficios/marcas');
  await page.getByRole('cell').getByRole('button', { name: 'Brasa Norte', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Editar marca' })).toBeVisible();
});
test('un formulario de un solo campo se guarda con Enter', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/catalogos');
  await page.getByRole('link', { name: 'Nuevo catálogo' }).click();
  const modal = page.getByRole('dialog', { name: 'Nuevo catálogo' });
  await expect(modal.getByRole('textbox', { name: /^Nombre/ })).toBeFocused();
  await page.keyboard.type('Flotas'); await page.keyboard.press('Enter');
  await expect(modal).toHaveCount(0); await expect(page).toHaveURL(/catalogos$/);
  await expect(page.getByText('4 catálogos').first()).toBeVisible();
});
test('un archivo que no es imagen se rechaza aunque diga .png', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas/registrar');
  await page.locator('input[type=file]').setInputFiles({ name: 'falso.png', mimeType: 'image/png', buffer: Buffer.from('<script>alert(1)</script>') });
  await expect(page.getByText(/no es una imagen/i)).toBeVisible();
});
test('salir con cambios sin guardar pide confirmación', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/catalogos/1');
  await page.getByRole('textbox', { name: /^Nombre/ }).fill('Otro nombre');
  const panel = page.getByRole('dialog', { name: 'Editar catálogo' }); const ask = page.getByRole('alertdialog');
  await panel.getByRole('button', { name: 'Cerrar' }).click();
  await ask.getByRole('button').first().click();
  await expect(ask).toHaveCount(0); await expect(page).toHaveURL(/catalogos\/1$/);
  await expect(panel.getByRole('textbox', { name: /^Nombre/ })).toHaveValue('Otro nombre');
  await page.keyboard.press('Escape'); await ask.getByRole('button').last().click();
  await expect(panel).toHaveCount(0); await expect(page).toHaveURL(/catalogos$/);
  // Con página propia, el mismo aviso.
  await page.goto('/seguridad/roles/2'); await page.getByRole('textbox', { name: /^Nombre/ }).fill('Otro rol');
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(ask).toBeVisible(); await expect(page).toHaveURL(/roles\/2$/);
});
test('el panel de edición conserva filtros, posición y actualiza el listado', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas?vista=tarjetas&sort=nombre');
  const card = page.getByRole('button', { name: /^Acciones de marca/ }).last(); await card.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY); expect(y).toBeGreaterThan(100);
  await card.click(); await page.getByRole('menuitem', { name: 'Editar marca' }).click();
  const panel = page.getByRole('dialog', { name: 'Editar marca' });
  await panel.getByRole('textbox', { name: /^Nombre/ }).fill('Marca renombrada');
  await panel.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(panel).toHaveCount(0); await expect(page).toHaveURL(/marcas\?vista=tarjetas/);
  await expect(page.getByRole('button', { name: 'Ver detalle de marca Marca renombrada' })).toHaveCount(1);
  expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThan(60);
});
test('los campos del beneficio dependen del tipo y del stock', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/lista/registrar');
  await stepOne(page);
  await expect(page.getByLabel('Valor del beneficio')).toHaveCount(0);
  await pick(page, 'Tipo de beneficio', 'Porcentaje de descuento');
  await expect(page.getByLabel('Valor del beneficio')).toBeVisible();
  await expect(page.locator('zc-field').filter({ hasText: /^\s*Stock\s*[*(]/ })).toBeVisible();
  await page.getByRole('switch', { name: 'Stock ilimitado' }).click();
  await expect(page.locator('zc-field').filter({ hasText: /^\s*Stock\s*[*(]/ })).toHaveCount(0);
});
test('filtros en la URL, sin resultados y limpiar', async ({ page }) => {
  await login(page, 'Consulta', '/beneficios/lista?f.marcaId=5');
  await expect(page.getByText('2 de 26 beneficios').first()).toBeVisible();
  await page.goto('/beneficios/lista?q=zzzz'); await expect(page.getByText('Sin resultados')).toBeVisible();
  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await expect(page.getByText('Latte de cortesía')).toBeVisible();
});
test('la descarga de Excel es un archivo real', async ({ page }) => {
  await login(page, 'Consulta', '/reportes/consumos');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar Excel' }).click();
  const file = await dl; expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
  const chunks: Buffer[] = []; for await (const c of await file.createReadStream()) chunks.push(c as Buffer);
  expect(Buffer.concat(chunks).subarray(0, 2).toString()).toBe('PK');
});
test('importar Excel: revisa, no guarda hasta confirmar y lista las malas', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/vin/importar');
  const x = toXlsx([['VIN *', 'ID catálogo *'], ['JTDBR32E720123456', 1], ['CORTO', 1]]);
  const buffer = Buffer.from(x instanceof Blob ? await x.arrayBuffer() : (x as Uint8Array));
  const choose = () => page.locator('input[type=file]').setInputFiles({ name: 'vin.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer });
  await choose();
  await expect(page.getByText('1 fila lista para importar, 1 con errores')).toBeVisible();
  await expect(page.getByRole('cell', { name: '3', exact: true }).or(page.getByText('Fila 3')).first()).toBeVisible();
  // Salir sin confirmar avisa; cancelar descarta el archivo.
  await page.getByRole('navigation').getByRole('link', { name: 'VIN', exact: true }).first().click();
  await page.getByRole('alertdialog').getByRole('button').first().click();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(page.getByText('vin.xlsx')).toHaveCount(0);
  await page.goto('/administracion/vin?q=JTDBR32E720123456'); await expect(page.getByText('0 de 160 VIN').first()).toBeVisible();
  await page.goto('/administracion/vin/importar'); await choose();
  await page.getByRole('button', { name: 'Importar 1 fila' }).click();
  await expect(page.getByText('1 fila importada, 1 con errores')).toBeVisible();
  await page.goto('/administracion/vin?q=JTDBR32E720123456'); await expect(page.getByText('1 de 161 VIN').first()).toBeVisible();
});
test('cargar imágenes: quitar un archivo lo saca de la revisión y se guarda al confirmar', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/carga-imagenes');
  const img = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });
  await page.locator('input[type=file]').setInputFiles([img('1.png'), img('2.png'), img('999.png')]);
  await expect(page.getByText('2 imágenes listas, 1 con errores')).toBeVisible();
  await page.getByRole('button', { name: /Quitar.*2\.png/ }).click();
  await expect(page.getByText('1 imagen lista, 1 con errores')).toBeVisible();
  await page.getByRole('button', { name: 'Actualizar 1 imagen' }).click();
  await expect(page.getByText('1 imagen actualizada, 1 con errores')).toBeVisible();
});
test('estados: vacío y error con reintento', async ({ page, problems }) => {
  await login(page, 'Administrador');
  await page.goto('/beneficios/marcas?escenario=vacio'); await expect(page.getByText('Aún no hay marcas')).toBeVisible();
  await page.goto('/beneficios/marcas?escenario=error'); await expect(page.getByText('No se pudo cargar: Marcas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
  problems.length = 0; // el 500 es el que se provocó
});
test('quitar un permiso cambia el menú de ese rol', async ({ page }) => {
  await login(page, 'Administrador', '/seguridad/roles/2');
  await page.getByRole('switch', { name: /Marcas/ }).click();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page).toHaveURL(/seguridad\/roles(\?.*)?$/);
  await page.getByRole('button', { name: /Alex Rivas/ }).click(); await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await expect(h1(page)).toHaveText('Ingresar');
  await page.getByRole('button', { name: 'Marketing', exact: true }).click(); await expect(page).toHaveURL(/dashboard/);
  await page.goto('/beneficios/marcas'); await expect(page.getByText('No tienes acceso a esta página')).toBeVisible();
});
test('comparar con el periodo anterior muestra la diferencia y se puede quitar', async ({ page }) => {
  await login(page, 'Administrador', '/reportes/consumos');
  const period = page.getByRole('main').getByLabel('Periodo').first(); const line = page.getByText(/^Comparado con el periodo anterior \(/);
  const compare = async () => { await period.click(); await page.getByText('Comparar con').click(); await page.getByRole('button', { name: 'Aplicar' }).click(); };
  await compare();
  await expect(line).toBeVisible();
  const changes = page.locator('dl[aria-label="Totales del resultado"] dd span'); await expect(changes).toHaveCount(4);
  await expect(changes.nth(1)).toHaveText(/^([+-]?\d+ % )?vs\. S\/\s[\d,.]+$/);
  await expect(page).toHaveURL(/comparar=si/);
  await page.reload(); await expect(line).toBeVisible();
  await compare();
  await expect(line).toHaveCount(0); await expect(changes).toHaveCount(0); await expect(page).not.toHaveURL(/comparar/);
});
test('si el Dashboard no carga, no afirma que no hubo visitas', async ({ page, problems }) => {
  await login(page, 'Administrador');
  await page.goto('/dashboard?escenario=error');
  await expect(page.getByText('No se pudo cargar el gráfico')).toBeVisible();
  await expect(page.getByText(/^Sin visitas/)).toHaveCount(0);
  problems.length = 0; // el 500 es el que se provocó
});
test('Dashboard: el indicador cambia el gráfico y un aviso abre su listado filtrado', async ({ page }) => {
  await login(page, 'Administrador', '/dashboard');
  await page.getByRole('button', { name: /^Descuento otorgado/ }).click();
  await expect(page).toHaveURL(/ver=descuento/);
  await expect(page.getByText(/^Descuento otorgado: .* que en el mismo tramo de/).first()).toBeVisible();
  const alert = page.getByRole('link', { name: /campañas? terminan? en 30 días/ }); const n = (await alert.innerText()).match(/\d+/)![0];
  await alert.click();
  await expect(page).toHaveURL(/f\.situacion=por-vencer/); await expect(page.getByText(`${n} de 26 beneficios`).first()).toBeVisible();
});
test('Dashboard: los canjes se agrupan por categoría o catálogo', async ({ page }) => {
  await login(page, 'Consulta', '/dashboard');
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.getByRole('radio', { name: 'Catálogo' }).click();
  await expect(page.getByText('Beneficios canjeados por catálogo del participante')).toBeVisible();
});
test('Reporte: los totales siguen a los filtros y la barra ocupa una fila', async ({ page }) => {
  await login(page, 'Consulta', '/reportes/consumos');
  const totals = page.locator('dl[aria-label="Totales del resultado"]'); await expect(totals.locator('dd')).toHaveCount(4);
  const before = await totals.innerText();
  await page.getByRole('searchbox').first().fill('masaje');
  await expect(page).toHaveURL(/q=masaje/); await expect(totals).not.toHaveText(before, { useInnerText: true });
  const y = async (name: string | RegExp, role: 'button' | 'radiogroup') => { const b = (await page.getByRole(role, { name }).first().boundingBox())!; return b.y + b.height / 2; };
  expect(Math.abs((await y('Columnas', 'button')) - (await y(/vista/i, 'radiogroup')))).toBeLessThan(3);
  await expect(page.getByRole('columnheader', { name: 'Total a pagar' })).toBeInViewport({ ratio: 1 });
});
test('El menú de columnas largo se desplaza y no se sale de la pantalla', async ({ page }) => {
  await login(page, 'Consulta', '/reportes/participantes');
  await page.getByRole('button', { name: 'Columnas' }).click();
  const menu = page.getByRole('dialog', { name: 'Columnas visibles' }); await expect(menu).toBeVisible();
  const box = (await menu.boundingBox())!; const h = page.viewportSize()!.height;
  expect(box.y).toBeGreaterThanOrEqual(0); expect(box.y + box.height).toBeLessThanOrEqual(h);
  const last = menu.getByRole('checkbox').last(); await last.focus(); await expect(last).toBeInViewport();
});
test('registrar un beneficio paso a paso: valida cada paso y conserva lo escrito al volver', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/lista/registrar');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('link', { name: 'Completa «Título»' })).toBeVisible(); await expect(page.getByRole('link', { name: 'Elige «Marca»' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Inicio de campaña/ })).toHaveCount(0);
  await stepOne(page);
  await expect(page.getByRole('heading', { name: 'Valor y disponibilidad' })).toBeFocused();
  await page.getByRole('button', { name: 'Atrás' }).click();
  await expect(page.getByRole('textbox', { name: /^Título/ })).toHaveValue('Beneficio de prueba');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await pick(page, 'Tipo de beneficio', '2x1'); await page.getByRole('switch', { name: 'Stock ilimitado' }).click(); await pick(page, 'Tipo de canje', 'Código QR');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByLabel('Inicio de campaña').fill('01/01/2027'); await page.getByLabel('Fin de campaña').fill('31/03/2027');
  await page.getByRole('textbox', { name: /^Beneficios/ }).fill('Dos por uno.'); await page.getByRole('textbox', { name: /^Condiciones/ }).fill('De lunes a jueves.');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.locator('section:not([hidden]) input[type=file]').first().setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Registrar beneficio' }).click();
  await expect(page).toHaveURL(/\/beneficios\/lista$/); await expect(page.getByText('Se creó «Beneficio de prueba»').first()).toBeVisible();
  await expect(page.getByText('27 beneficios').first()).toBeVisible();
});
test('la ficha agrupa los datos, muestra la actividad y anota lo que se edita', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/lista?q=carta');
  const open = () => page.getByRole('button', { name: /^Ver detalle de beneficio 20% en toda la carta/ }).click();
  await open(); const panel = page.getByRole('dialog');
  await expect(panel.getByRole('heading', { name: 'La oferta' })).toBeVisible(); await expect(panel.getByText('Ilimitado')).toBeVisible();
  await panel.getByRole('tab', { name: 'Actividad' }).click(); await expect(panel.getByRole('list', { name: 'Actividad más reciente' }).getByRole('listitem')).toHaveCount(10);
  await expectAccessible(page);
  await panel.getByRole('link', { name: 'Editar beneficio' }).click();
  await page.getByRole('textbox', { name: /^Subtítulo/ }).fill('Todos los días'); await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page).toHaveURL(/\/beneficios\/lista\?q=carta$/); await open();
  await panel.getByRole('tab', { name: 'Historial' }).click();
  const first = panel.getByRole('list', { name: 'Historial de cambios' }).getByRole('listitem').first();
  await expect(first).toContainText('Datos editados'); await expect(first).toContainText('Subtítulo'); await expect(first).toContainText('Todos los días'); await expect(first).toContainText('Alex Rivas');
  await expectAccessible(page);
});
test('la búsqueda global abre la ficha de un registro y cerrarla limpia la URL', async ({ page }) => {
  await login(page, 'Administrador', '/dashboard');
  await page.getByRole('button', { name: /^Buscar/ }).click();
  const box = page.getByRole('combobox', { name: /buscar|búsqueda/i }); await box.fill('latte');
  await expect(page.getByRole('option', { name: /Latte de cortesía/ })).toBeVisible();
  await expect(page.getByRole('option', { name: /Buscando/ })).toHaveCount(0);
  await expectAccessible(page);
  await box.press('Enter');
  const panel = page.getByRole('dialog', { name: /Latte de cortesía/ });
  await expect(panel).toBeVisible(); await expect(page).toHaveURL(/lista\?ficha=26$/);
  await panel.getByRole('button', { name: /^Cerrar/ }).first().click(); await expect(page).toHaveURL(/lista$/); await expect(panel).toHaveCount(0);
  await page.goto('/beneficios/lista?ficha=26'); await panel.getByRole('link', { name: 'Editar beneficio' }).click(); await expect(page).toHaveURL(/lista\/26$/);
  await page.goto('/beneficios/lista?ficha=9999'); await expect(page.getByText('No se pudo abrir el registro').first()).toBeVisible(); await expect(page).toHaveURL(/lista$/);
});
test('el menú agrupa por tarea', async ({ page }) => {
  await login(page, 'Administrador', '/dashboard');
  const nav = page.getByRole('navigation').first();
  for (const g of ['Beneficios', 'Cupones', 'Contenidos', 'Participantes', 'Reportes', 'Seguridad']) await expect(nav.getByRole('button', { name: g, exact: true })).toBeVisible();
  await nav.getByRole('button', { name: 'Contenidos', exact: true }).click();
  await nav.getByRole('link', { name: 'Eventos' }).click(); await expect(page).toHaveURL(/beneficios\/eventos$/);
});
test('al editar, el foco va al primer campo; los locales se distinguen por su marca', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas/2');
  await expect(page.getByRole('dialog').getByRole('textbox', { name: /^Nombre/ })).toBeFocused();
  await page.goto('/beneficios/locales?q=arequipa');
  await page.getByRole('button', { name: /^Acciones de local Arequipa Centro · / }).first().click();
  await page.getByRole('menuitem', { name: 'Desactivar' }).click();
  await expect(page.getByText(/¿Desactivar «Arequipa Centro · .+»\?/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Desactivar local' }).click();
  await expect(page.getByText(/Se desactivó «Arequipa Centro · .+»/).first()).toBeVisible();
});
