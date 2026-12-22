// El paquete viene compilado a medias para Angular: en Node necesita el compilador.
import '@angular/compiler';
import AxeBuilder from '@axe-core/playwright';
import { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { toXlsx } from '@zonacards/ui/core';
import { expect, h1, login, test } from './helpers';

const expectAccessible = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
/** Una imagen gris válida de esas medidas. */
const png = (w: number, h: number) => {
  const chunk = (type: string, data: Buffer) => { const body = Buffer.concat([Buffer.from(type), data]); const n = Buffer.alloc(4); n.writeUInt32BE(data.length); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body)); return Buffer.concat([n, body, crc]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.alloc((w + 1) * h, 0))), chunk('IEND', Buffer.alloc(0))]);
};
const PNG = png(1600, 1200);
const pick = async (page: Page, field: string, option: string) => { await page.getByRole('combobox', { name: new RegExp(`^${field}( |$)`) }).last().click(); await page.getByRole('listbox').last().getByRole('option', { name: option, exact: true }).click(); };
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
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('link', { name: /^Completa «Nombre/ })).toBeVisible();
  await page.getByRole('textbox', { name: /^Nombre/ }).fill('Brasa Norte'); await pick(page, 'Categoría', 'Gastronomía');
  await page.locator('input[type=file]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('textbox', { name: /^N\.º de identificación/ }).fill('123'); await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('link', { name: /El RUC tiene 11 dígitos/ })).toBeVisible();
  await page.getByRole('textbox', { name: /^N\.º de identificación/ }).fill('20000009999'); await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: /^Registrar/ }).click();
  await expect(page.getByRole('link', { name: /Ya existe otro registro/ })).toBeVisible();
  await page.getByRole('textbox', { name: /^Nombre/ }).fill('Marca de prueba');
  await page.getByRole('button', { name: 'Siguiente' }).click(); await page.getByRole('button', { name: 'Siguiente' }).click(); await page.getByRole('button', { name: /^Registrar/ }).click();
  await expect(page).toHaveURL(/\/beneficios\/marcas(\?.*)?$/);
  await page.getByRole('searchbox').or(page.getByPlaceholder('Marca, razón social o RUC')).first().fill('prueba');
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
  await expect(page).toHaveURL(/banners\?ficha=3$/);
  await panel.getByRole('link', { name: 'Editar banner' }).click();
  await expect(page).toHaveURL(/banners\/3$/);
  await expect(page.getByRole('dialog', { name: 'Editar banner' }).getByRole('textbox', { name: /^Nombre/ })).toHaveValue('Cuida tu auto');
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
  await login(page, 'Administrador', '/beneficios/categorias?vista=tarjetas&sort=nombre');
  const card = page.getByRole('button', { name: /^Acciones de categoría/ }).last(); await card.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY); expect(y).toBeGreaterThan(100);
  await card.click(); await page.getByRole('menuitem', { name: 'Editar categoría' }).click();
  const panel = page.getByRole('dialog', { name: 'Editar categoría' });
  await panel.getByRole('textbox', { name: /^Nombre/ }).fill('Categoría renombrada');
  await panel.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(panel).toHaveCount(0); await expect(page).toHaveURL(/categorias\?vista=tarjetas/);
  await expect(page.getByRole('button', { name: 'Ver detalle de categoría Categoría renombrada' })).toHaveCount(1);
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
  // Queda en las últimas importaciones, con sus errores a mano.
  const past = page.getByRole('region', { name: 'Últimas importaciones' }).getByRole('listitem').first(); await expect(past).toContainText('vin.xlsx'); await expect(past).toContainText('1 fila guardada, 1 con errores');
  const [file] = await Promise.all([page.waitForEvent('download'), past.getByRole('button', { name: /^Descargar errores/ }).click()]); expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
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
  await page.getByRole('main').getByRole('button', { name: /^Beneficios/ }).click(); await page.getByRole('switch', { name: /Marcas/ }).click();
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
  const changes = page.getByRole('group', { name: 'Totales del resultado' }).locator('dd span'); await expect(changes).toHaveCount(4);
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
  const totals = page.getByRole('group', { name: 'Totales del resultado' }); await expect(totals.locator('dd')).toHaveCount(4);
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
  for (const g of ['Beneficios', 'Cupones', 'Contenidos', 'Participantes', 'Reportes', 'Seguridad', 'Configuración']) await expect(nav.getByRole('button', { name: g, exact: true })).toBeVisible();
  await nav.getByRole('button', { name: 'Contenidos', exact: true }).click();
  await nav.getByRole('link', { name: 'Eventos' }).click(); await expect(page).toHaveURL(/beneficios\/eventos$/);
});
test('al editar, el foco va al primer campo; los locales se distinguen por su marca', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/categorias/2');
  await expect(page.getByRole('dialog').getByRole('textbox', { name: /^Nombre/ })).toBeFocused();
  await page.goto('/beneficios/locales?q=arequipa');
  await page.getByRole('button', { name: /^Acciones de local Arequipa Centro · / }).first().click();
  await page.getByRole('menuitem', { name: 'Desactivar' }).click();
  await expect(page.getByText(/¿Desactivar «Arequipa Centro · .+»\?/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Desactivar local' }).click();
  await expect(page.getByText(/Se desactivó «Arequipa Centro · .+»/).first()).toBeVisible();
});
test('selección múltiple en la tabla: se conserva entre páginas, actúa y se vacía al filtrar', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas?filas=10');
  const box = (n: string) => page.getByRole('row', { name: new RegExp(n) }).getByRole('checkbox');
  await box('Brasa Norte').click(); await box('Café Mirador').click();
  await expect(page.getByRole('region', { name: /masivas|selección/i })).toContainText('2'); await expectAccessible(page);
  await page.getByRole('button', { name: /siguiente/i }).click(); await box('Trattoria Lido').click();
  const file = page.waitForEvent('download'); await page.getByRole('button', { name: 'Descargar', exact: true }).click(); await file;
  await expect(page.getByText('Se descargó «3 marcas»').first()).toBeVisible();
  await page.getByRole('button', { name: 'Desactivar', exact: true }).click();
  await expect(page.getByText('¿Desactivar 3 marcas?').first()).toBeVisible();
  await page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: 'Desactivar' }).click();
  await expect(page.getByText('Se desactivaron 3 marcas').first()).toBeVisible();
  await expect(page.getByRole('row', { name: /Trattoria Lido/ })).toContainText('Inactivo');
  await expect(page.getByRole('button', { name: 'Activar', exact: true })).toHaveCount(0);
  await box('Trattoria Lido').click(); await page.getByPlaceholder('Marca, razón social o RUC').fill('spa');
  await expect(page).toHaveURL(/q=spa/); await expect(page.getByRole('button', { name: 'Activar', exact: true })).toHaveCount(0);
});
test('selección múltiple en tarjetas: el modo se activa a pedido y Consulta solo descarga', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await login(page, 'Consulta', '/beneficios/lista');
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('button', { name: 'Más acciones' }).click(); await page.getByRole('menuitem', { name: 'Seleccionar' }).click();
  await page.getByRole('checkbox', { name: /Latte de cortesía/ }).click();
  await expect(page.getByRole('button', { name: 'Descargar', exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Desactivar', exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); await expectAccessible(page);
  await page.getByRole('button', { name: 'Terminar' }).click(); await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Ver detalle de beneficio Latte/ })).toBeVisible();
});
test('relacionados: se abren en el mismo panel y se vuelve a la ficha anterior', async ({ page }) => {
  await login(page, 'Administrador', '/seguridad/roles');
  await page.getByRole('cell').getByRole('button', { name: 'Marketing', exact: true }).click();
  const sheet = page.getByRole('dialog'); await sheet.getByRole('tab', { name: 'Relacionados' }).click();
  await expect(sheet.getByRole('region', { name: 'Usuarios' }).getByRole('listitem')).toHaveCount(2); await expectAccessible(page);
  await sheet.getByRole('link', { name: /Jael Montes/ }).click();
  // Sigue en Roles: cambia la ficha, no el módulo.
  await expect(page).toHaveURL(/seguridad\/roles\?ficha=2~usuarios\.4$/); await expect(sheet.getByRole('heading', { name: 'Jael Montes' })).toBeVisible(); await expect(page.locator('h1')).toHaveText('Roles y permisos');
  await expect(sheet.locator('[data-sheet]')).toBeFocused(); await expectAccessible(page);
  await sheet.getByRole('button', { name: 'Volver a Marketing' }).click();
  await expect(sheet.getByRole('heading', { name: 'Marketing' })).toBeVisible(); await expect(sheet.getByRole('tab', { name: 'Relacionados' })).toHaveAttribute('aria-selected', 'true');
  await sheet.getByRole('link', { name: /Jael Montes/ }).click(); await expect(sheet.getByRole('heading', { name: 'Jael Montes' })).toBeVisible();
  await page.goBack(); await expect(sheet.getByRole('heading', { name: 'Marketing' })).toBeVisible();
  await sheet.getByRole('link', { name: 'Ver todo: Usuarios' }).click();
  await expect(page).toHaveURL(/usuarios\?f\.rolId=2/); await expect(page.getByText('2 de 4 usuarios').first()).toBeVisible(); await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('una ficha apilada se recupera al recargar y se cierra completa', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas?ficha=4~locales.10');
  const sheet = page.getByRole('dialog'); await expect(sheet.getByRole('button', { name: 'Volver' })).toBeVisible(); await expect(sheet.getByRole('link', { name: 'Ir a Locales' })).toBeVisible();
  await sheet.getByRole('button', { name: /^Cerrar/ }).click(); await expect(sheet).toHaveCount(0); await expect(page).toHaveURL(/marcas$/);
});
test('celdas juntas con enlaces: marca del local, cantidades y filtro por participante', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas');
  await page.getByRole('link', { name: 'Locales: ver 4', exact: true }).first().click();
  await expect(page).toHaveURL(/locales\?f\.marcaId=/); await expect(page.getByText(/^4 de 33 locales/).first()).toBeVisible();
  await page.getByRole('cell').getByRole('link').first().click(); await expect(page.getByRole('dialog').getByText('Detalle de marca')).toBeVisible(); await expect(page).toHaveURL(/locales\?.*ficha=marcas\./);
  await page.goto('/reportes/beneficios-canjeados?f.participanteId=1'); await expect(page.getByText(/^Participante: \D/).first()).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Participante' })).toBeVisible(); await expectAccessible(page);
});
test('Consulta no ve enlaces a módulos que no puede abrir', async ({ page }) => {
  await login(page, 'Consulta', '/beneficios/marcas?ficha=4');
  const sheet = page.getByRole('dialog'); await sheet.getByRole('tab', { name: 'Relacionados' }).click();
  await expect(sheet.getByRole('region', { name: 'Locales' })).toBeVisible(); await expect(page.getByRole('link', { name: /Seguridad|Roles/ })).toHaveCount(0);
});
test('pedir la búsqueda antes de que termine de cargar no pierde el clic', async ({ page }) => {
  // Un navegador que nunca llega a estar libre.
  await page.addInitScript(() => { window.requestIdleCallback = () => 0; });
  await login(page, 'Administrador', '/dashboard');
  await page.getByRole('button', { name: /^Buscar/ }).click(); await expect(page.getByRole('combobox', { name: /buscar|búsqueda/i })).toBeFocused();
});
test('desactivar una marca oculta sus beneficios y al activarla vuelven a verse', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas');
  await page.getByRole('button', { name: 'Acciones de marca Café Mirador' }).click(); await page.getByRole('menuitem', { name: 'Desactivar' }).click();
  const ask = page.getByRole('alertdialog'); await expect(ask).toContainText(/3 beneficios.*dejarán de mostrarse/); await expect(ask.getByRole('checkbox')).toHaveCount(0); await expectAccessible(page);
  await ask.getByRole('button', { name: 'Desactivar marca' }).click(); await expect(page.getByText('Se desactivó «Café Mirador»').first()).toBeVisible();
  await page.goto('/beneficios/lista?q=mirador&vista=tabla'); await expect(page.getByRole('row').filter({ hasText: 'Oculto' })).toHaveCount(3);
  await page.goto('/beneficios/lista?ficha=26'); await expect(page.getByRole('dialog')).toContainText('No se muestra a los participantes'); await expectAccessible(page);
});
test('desactivar una categoría permite incluir sus beneficios', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/categorias?vista=tabla');
  const off = async () => { await page.getByRole('button', { name: 'Acciones de categoría Cafés y postres' }).click(); await page.getByRole('menuitem', { name: 'Desactivar' }).click(); };
  await off(); const ask = page.getByRole('alertdialog');
  const also = ask.getByRole('checkbox', { name: /Desactivar también \d+ beneficios/ }); await expect(also).not.toBeChecked(); await expectAccessible(page);
  await ask.getByRole('button', { name: 'Cancelar' }).click(); await expect(ask).toHaveCount(0);
  await off(); await also.click(); await ask.getByRole('button', { name: /^Desactivar/ }).click(); await expect(page.getByText(/También: \d+ beneficios\./).first()).toBeVisible();
});
test('anular un cupón pide el motivo y queda en el registro; Marketing no puede', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/precarga-cupones?f.situacion=disponible&vista=tabla');
  await page.getByRole('button', { name: /^Acciones de cupón/ }).first().click(); await page.getByRole('menuitem', { name: 'Anular cupón' }).click();
  const ask = page.getByRole('alertdialog'); await ask.getByRole('button', { name: 'Anular', exact: true }).click(); await expect(ask).toContainText('Escribe el motivo.'); await expectAccessible(page);
  await ask.getByRole('textbox').fill('Lote repetido'); await ask.getByRole('button', { name: 'Anular', exact: true }).click(); await expect(page.getByText(/^Se anuló «/).first()).toBeVisible();
  await page.goto('/seguridad/cambios?f.accion=anular'); await expect(page.getByText('Motivo: Lote repetido').first()).toBeVisible();
  await page.goto('/beneficios/precarga-cupones?f.situacion=anulado&vista=tabla'); await page.getByRole('button', { name: /^Acciones de cupón/ }).first().click();
  await expect(page.getByRole('menuitem', { name: 'Ver detalle' })).toBeVisible(); await expect(page.getByRole('menuitem', { name: 'Anular cupón' })).toHaveCount(0);
});
test('Marketing no ve la opción de anular', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/precarga-cupones?f.situacion=disponible&vista=tabla');
  await page.getByRole('button', { name: /^Acciones de cupón/ }).first().click(); await expect(page.getByRole('menuitem', { name: 'Ver detalle' })).toBeVisible(); await expect(page.getByRole('menuitem', { name: 'Anular cupón' })).toHaveCount(0);
});
test('el aviso de datos por completar abre los incompletos y la ficha dice qué falta', async ({ page }) => {
  await login(page, 'Administrador', '/dashboard'); await page.getByRole('link', { name: /datos por completar/ }).click();
  await expect(page).toHaveURL(/f\.informacion=incompleta/); await page.getByRole('button', { name: /^Ver detalle de/ }).first().click();
  await expect(page.getByRole('dialog')).toContainText('Faltan datos por completar'); await expectAccessible(page);
});
test('se encuentra a un participante por su documento y un canje por su cupón', async ({ page }) => {
  await login(page, 'Administrador', '/participantes/lista?q=00000240');
  await expect(page.getByText('1 de 240 participantes').first()).toBeVisible();
  await page.goto('/dashboard'); await expect(page.locator('h1')).toBeVisible(); await page.keyboard.press('Control+k');
  const box = page.getByRole('combobox', { name: /buscar|búsqueda/i }); await box.fill('00000240'); await expect(page.getByRole('option', { name: /Participantes/ })).toBeVisible();
  await box.fill('CUP-000300'); await page.getByRole('option', { name: /Canjes · CUP-000300/ }).click();
  await expect(page).toHaveURL(/reportes\/canjes\?ficha=300/); await expect(page.getByRole('dialog').getByText('CUP-000300')).toBeVisible();
});
test('Ctrl K funciona aunque el buscador aún no haya cargado', async ({ page }) => {
  await page.addInitScript(() => { window.requestIdleCallback = () => 0; });
  await login(page, 'Administrador', '/dashboard'); await page.keyboard.press('Control+k');
  await expect(page.getByRole('combobox', { name: /buscar|búsqueda/i })).toBeFocused();
});
test('recargar a mitad de un alta avisa y recupera lo escrito', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/lista/registrar');
  const asked: string[] = []; page.on('dialog', d => { asked.push(d.type()); void d.accept(); });
  const title = page.getByRole('textbox', { name: /^Título/ }); await title.click(); await page.keyboard.type('Promo de verano');
  await page.reload(); expect(asked).toEqual(['beforeunload']);
  await expect(title).toHaveValue('Promo de verano'); await expect(page.getByText('Recuperamos lo que habías escrito')).toBeVisible(); await expectAccessible(page);
  await page.getByRole('button', { name: 'Descartar y empezar de nuevo' }).click(); await expect(title).toHaveValue(''); await expect(page.getByText('Recuperamos lo que habías escrito')).toHaveCount(0);
  await title.fill('Otra'); await page.getByRole('button', { name: 'Cancelar' }).click(); await page.getByRole('button', { name: 'Salir sin guardar' }).click(); await expect(page).toHaveURL(/lista$/);
  await page.getByRole('link', { name: 'Nuevo beneficio' }).click(); await expect(title).toHaveValue('');
});
test('el listado recuerda columnas y vista', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas');
  const id = page.getByRole('columnheader', { name: 'ID', exact: true }); const nav = page.getByRole('navigation').first();
  const toggleId = async () => { await page.getByRole('button', { name: /^Columnas/ }).click(); await page.getByRole('checkbox', { name: 'ID', exact: true }).click(); await page.keyboard.press('Escape'); };
  await toggleId(); await expect(id).toBeVisible();
  await expect(page.getByRole('main').getByRole('radiogroup')).toHaveCount(1); // solo la vista: las filas tienen una sola altura
  await page.getByRole('button', { name: 'Columnas' }).click(); await expect(page.getByRole('dialog', { name: 'Columnas visibles' }).getByRole('radio')).toHaveCount(0); await expectAccessible(page); await page.keyboard.press('Escape');
  await nav.getByRole('link', { name: 'Locales', exact: true }).click(); await expect(page.locator('h1')).toHaveText('Locales'); await expect(id).toHaveCount(0);
  await nav.getByRole('link', { name: 'Marcas', exact: true }).click(); await expect(id).toBeVisible();
  await toggleId(); await expect(id).toHaveCount(0); await page.reload(); await expect(page.getByRole('columnheader', { name: /^Marca/ })).toBeVisible(); await expect(id).toHaveCount(0);
  await page.getByRole('radio', { name: /tarjetas/i }).click(); await page.goto('/beneficios/marcas'); await expect(page.locator('main zc-card').first()).toBeVisible();
});
for (const width of [1360, 375]) test(`volver de editar regresa al mismo registro, ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 }); await login(page, 'Administrador', '/beneficios/lista');
  if (width < 768) await page.getByRole('button', { name: /^Cargar .*más/ }).click();
  const card = page.getByRole('button', { name: /^Ver detalle de beneficio/ }).nth(width < 768 ? 25 : 20); const name = (await card.getAttribute('aria-label'))!;
  await page.getByRole('button', { name: name.replace('Ver detalle', 'Acciones') }).click(); await page.getByRole('menuitem', { name: 'Editar beneficio' }).click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  const back = page.getByRole('button', { name, exact: true }); await expect(back).toBeInViewport(); await expect(back).toBeFocused();
});
test('los reportes muestran el nombre del participante', async ({ page }) => {
  await login(page, 'Administrador', '/reportes/consumos');
  for (const u of ['consumos', 'canjes', 'beneficios-visitados', 'beneficios-canjeados']) {
    await page.goto('/reportes/' + u); await expect(page.getByRole('columnheader', { name: /^Participante/ })).toHaveCount(1);
    await expect(page.getByRole('row').nth(1).getByRole('link', { name: /^\p{Lu}\p{L}+ \p{Lu}\p{L}+$/u }).last()).toBeVisible();
  }
});
test('cada beneficio dice en qué momento está su campaña y se puede filtrar', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/lista?vista=tabla&f.situacion=programada');
  await expect(page.getByText('1 de 26 beneficios').first()).toBeVisible(); await expect(page.getByRole('row').nth(1)).toContainText('Programada');
  await page.goto('/beneficios/lista?f.situacion=vencida'); await expect(page.locator('main zc-card').first()).toContainText(/Vencida.*Hasta/s); await expectAccessible(page);
  await page.goto('/beneficios/lista?f.estado=0&vista=tabla'); await expect(page.getByRole('row').nth(1)).toContainText('Inactivo');
});
for (const width of [1360, 375]) test(`duplicar un beneficio solo pide las fechas nuevas, ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 }); await login(page, 'Administrador', '/beneficios/lista?q=latte');
  await page.getByRole('button', { name: /^Acciones de beneficio Latte/ }).click(); await page.getByRole('menuitem', { name: 'Duplicar beneficio' }).click();
  await expect(page.locator('h1')).toHaveText('Duplicar beneficio'); await expect(page.getByText('Copia de «Latte de cortesía»')).toBeVisible(); await expectAccessible(page);
  await page.getByRole('button', { name: 'Registrar beneficio' }).click();
  await expect(page.getByRole('link', { name: /^Elige «/ })).toHaveCount(2);
  const start = page.getByRole('textbox', { name: /^Inicio de campaña/ }).or(page.getByRole('combobox', { name: /^Inicio de campaña/ })); const end = page.getByRole('textbox', { name: /^Fin de campaña/ }).or(page.getByRole('combobox', { name: /^Fin de campaña/ }));
  await start.fill('01/03/2030'); await start.press('Tab'); await end.fill('30/04/2030'); await end.press('Tab');
  await page.getByRole('button', { name: 'Registrar beneficio' }).click();
  await expect(page).toHaveURL(/lista\?q=latte$/); await expect(page.getByText('2 de 27 beneficios').first()).toBeVisible();
  await expect(page.locator('main zc-card').filter({ hasText: 'Programada' }).locator('img').first()).toBeVisible();
});
test('Consulta no puede duplicar', async ({ page }) => {
  await login(page, 'Consulta', '/beneficios/lista?q=latte'); await page.getByRole('button', { name: /^Acciones de beneficio Latte/ }).click();
  await expect(page.getByRole('menuitem', { name: 'Ver detalle' })).toBeVisible(); await expect(page.getByRole('menuitem', { name: 'Duplicar beneficio' })).toHaveCount(0);
});
test('Canjes: cambiar de vista conserva los filtros y la opción del menú', async ({ page }) => {
  await login(page, 'Administrador', '/reportes/canjes?f.marcaId=5&q=cup'); const views = page.getByRole('navigation', { name: 'Vistas de Canjes' });
  const count = page.getByText(/^\d+ de \d+ registros$/).first(); const text = await count.innerText();
  for (const [name, url, column] of [['Montos', /consumos\?/, 'Total a pagar'], ['Participantes', /beneficios-canjeados\?/, 'VIN'], ['Cupones', /reportes\/canjes\?/, 'Monto del cupón']] as const) {
    await views.getByRole('link', { name }).click(); await expect(page).toHaveURL(url); await expect(page).toHaveURL(/f\.marcaId=5/); await expect(page).toHaveURL(/q=cup/);
    await expect(h1(page)).toHaveText('Canjes'); await expect(views.locator('[aria-current=page]')).toHaveText(name); await expect(page.getByRole('columnheader', { name: column })).toHaveCount(1); await expect(count).toHaveText(text);
    await expect(page.getByRole('navigation', { name: /principal/i }).getByRole('link', { name: 'Canjes', exact: true })).toHaveAttribute('aria-current', 'page');
  }
  await expectAccessible(page);
});
test('el menú tiene una opción por sección y las cargas se abren desde su listado', async ({ page }) => {
  await login(page, 'Administrador', '/participantes/lista'); const nav = page.getByRole('navigation', { name: /principal/i });
  for (const g of ['Beneficios', 'Cupones', 'Contenidos', 'Reportes', 'Seguridad', 'Configuración']) await nav.getByRole('button', { name: g, exact: true }).click();
  await expect(nav.getByRole('link')).toHaveCount(23); // Dashboard y 22 opciones
  await page.getByRole('link', { name: 'Importar Excel' }).click(); await expect(h1(page)).toHaveText('Importar participantes'); await expect(nav.getByRole('link', { name: 'Participantes', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.goto('/beneficios/lista'); await page.getByRole('button', { name: 'Importar' }).click(); await page.getByRole('menuitem', { name: 'Cargar imágenes' }).click();
  await expect(h1(page)).toHaveText('Carga de imágenes'); await expect(page).toHaveURL(/beneficios\/lista\/imagenes$/);
  for (const [old, now] of [['/beneficios/carga-imagenes', /lista\/imagenes$/], ['/participantes/importar', /participantes\/lista\/importar$/]] as const) { await page.goto(old); await expect(page).toHaveURL(now); }
  await page.getByRole('button', { name: /^Buscar/ }).first().click(); await page.getByRole('combobox', { name: /buscar|búsqueda/i }).fill('montos'); await page.getByRole('option', { name: /Canjes: montos/ }).click(); await expect(page).toHaveURL(/reportes\/consumos/);
});
test('Consulta no ve las cargas', async ({ page }) => {
  await login(page, 'Consulta', '/participantes/lista'); await expect(page.getByText('240 participantes').first()).toBeVisible(); await expect(page.getByRole('link', { name: 'Importar Excel' })).toHaveCount(0);
  await page.goto('/participantes/importar'); await expect(page.getByText('No tienes acceso a esta página')).toBeVisible();
});
test('móvil: las acciones secundarias van junto al título y los totales en una fila', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 }); await login(page, 'Administrador', '/reportes/canjes');
  const y = async (l: ReturnType<typeof page.locator>) => { const b = (await l.boundingBox())!; return b.y + b.height / 2; };
  const near = async (name: string) => expect(Math.abs((await y(page.getByRole('main').getByRole('button', { name, exact: true }))) - (await y(h1(page))))).toBeLessThan(24);
  await expect(page.locator('main zc-card').first()).toBeVisible(); await near('Descargar Excel');
  const totals = page.getByRole('group', { name: 'Totales del resultado' }); expect((await totals.boundingBox())!.height).toBeLessThan(90);
  expect((await page.locator('main zc-card').first().boundingBox())!.y).toBeLessThan(460); await expectAccessible(page);
  await page.goto('/beneficios/precarga-cupones'); await expect(page.locator('main zc-card').first()).toBeVisible(); await near('Más acciones');
  await page.goto('/seguridad/menus'); await expect(page.locator('main zc-card').first()).toBeVisible(); await near('Más acciones');
});
test('el orden inicial se entiende y se puede invertir', async ({ page }) => {
  await login(page, 'Administrador', '/seguridad/roles'); await expect(page.getByRole('button', { name: 'Ordenar por: Primeros agregados' })).toBeVisible();
  const first = page.locator('tbody tr').first(); await expect(first).toContainText('Administrador');
  await page.getByRole('button', { name: /^Ordenar por/ }).click(); await page.getByRole('menuitem', { name: 'Últimos agregados' }).or(page.getByRole('menuitemradio', { name: 'Últimos agregados' })).click();
  await expect(page).toHaveURL(/orden=-id/); await expect(first).not.toContainText('Administrador');
});
test('permisos: cada sección se resume, y los atajos cambian todos sus módulos y se guardan', async ({ page }) => {
  await login(page, 'Administrador', '/seguridad/roles/2'); const main = page.getByRole('main');
  const contents = main.getByRole('button', { name: /^Contenidos/ }); await expect(contents).toContainText('4 de 4 con acceso'); await expect(page.locator('[inert]').getByRole('switch', { includeHidden: true })).toHaveCount(30);
  await contents.click(); const quick = page.getByRole('group', { name: 'Acceso rápido a Contenidos' }); await quick.getByRole('button', { name: 'Todo' }).click(); await expect(quick.getByRole('button', { name: 'Todo' })).toHaveAttribute('aria-pressed', 'true'); await expect(contents).toContainText('4 de 4 · Acceso completo');
  await quick.getByRole('button', { name: 'Solo ver' }).click(); await expect(contents).toContainText('4 de 4 · Solo ver'); await expectAccessible(page);
  await page.getByRole('switch', { name: /Banners/ }).click(); await expect(contents).toContainText('3 de 4 con acceso'); await expect(quick.locator('[aria-pressed=true]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Guardar cambios' }).click(); await expect(page).toHaveURL(/seguridad\/roles(\?.*)?$/);
  await page.goto('/seguridad/roles/2'); await expect(contents).toContainText('3 de 4 con acceso');
});
test('editar un beneficio tiene índice y marca la sección elegida', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 800 }); await login(page, 'Administrador', '/beneficios/lista/1');
  const index = page.getByRole('navigation', { name: 'Secciones' }); await expect(index.getByRole('link')).toHaveCount(6);
  await index.getByRole('link', { name: 'Canje' }).click(); await expect(page.getByRole('heading', { name: 'Canje', exact: true })).toBeFocused();
  await page.waitForTimeout(700); await expect(index.getByRole('link', { name: 'Canje' })).toHaveAttribute('aria-current', 'location'); await expectAccessible(page);
  await page.goto('/beneficios/lista/registrar'); await expect(h1(page)).toBeVisible(); await expect(index).toHaveCount(0);
});
test('la búsqueda ofrece acciones según el rol y orienta si no hay coincidencias', async ({ page }) => {
  await login(page, 'Administrador', '/dashboard'); const box = page.getByRole('combobox', { name: /buscar|búsqueda/i });
  await page.getByRole('button', { name: /^Buscar/ }).first().click(); await box.fill('zzzz'); await expect(page.getByText(/^Sin coincidencias\. Prueba con/)).toBeVisible(); // sin revisión de accesibilidad: falla propia de zc-command-palette, punto 22 de docs/SISTEMA-DISENO.md
  await box.fill('importar marcas'); await page.getByRole('option', { name: /Importar marcas/ }).click(); await expect(page).toHaveURL(/marcas\/importar$/);
  await page.keyboard.press('Control+k'); await box.fill('nuevo beneficio'); await page.getByRole('option', { name: /Nuevo beneficio/ }).click(); await expect(page).toHaveURL(/lista\/registrar$/);
});
test('la búsqueda no ofrece crear a quien solo consulta', async ({ page }) => {
  await login(page, 'Consulta', '/dashboard'); await page.getByRole('button', { name: /^Buscar/ }).first().click(); const box = page.getByRole('combobox', { name: /buscar|búsqueda/i });
  await box.fill('beneficio'); await expect(page.getByRole('option', { name: /^Beneficios/ }).first()).toBeVisible(); await expect(page.getByRole('option', { name: /Nuevo|Importar/ })).toHaveCount(0);
});
test('Dashboard en móvil: los avisos van primero y el ranking muestra 5', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 }); await login(page, 'Administrador', '/dashboard');
  const y = async (name: string) => (await page.getByRole('region', { name }).boundingBox())!.y;
  await expect(page.getByRole('link', { name: /campañas? terminan?/ })).toBeVisible(); expect(await y('Requiere tu atención')).toBeLessThan(await y('Indicadores del mes'));
  const items = page.locator('#ranking > li'); await expect(items).toHaveCount(5); const more = page.getByRole('button', { name: 'Ver los 10' });
  await more.click(); await expect(items).toHaveCount(10); await page.getByRole('button', { name: 'Ver solo 5' }).click(); await expect(items).toHaveCount(5); await expectAccessible(page);
});
test('tarjetas con imagen: estado y dato principal van sobre ella y toda la tarjeta sigue abriendo la ficha', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/lista?q=latte'); const card = page.locator('main zc-card').first(); const image = card.locator('app-image').first();
  await expect(card.getByText('Activo', { exact: true })).toBeVisible(); const i = (await image.boundingBox())!;
  for (const text of ['Activo', 'GRATIS']) { const b = (await card.getByText(text, { exact: true }).boundingBox())!; expect(b.y).toBeGreaterThan(i.y); expect(b.y + b.height).toBeLessThan(i.y + i.height / 3); }
  await page.emulateMedia({ colorScheme: 'dark' }); await expect(card.locator('span:has(> app-status)')).toHaveCSS('background-color', /^rgb\(/); // sin transparencia
  await expectAccessible(page); const a = (await card.getByText('Activo', { exact: true }).boundingBox())!;
  await page.mouse.click(a.x + a.width / 2, a.y + a.height / 2); await expect(page.getByRole('dialog', { name: /Latte de cortesía/ })).toBeVisible();
});
test('registro de cambios: dice qué cambió, abre el registro encima y se llega desde la ficha de una persona', async ({ page }) => {
  await login(page, 'Administrador', '/seguridad/cambios?f.modulo=eventos&f.accion=editar'); await expect(page.locator('h1')).toHaveText('Registro de cambios');
  const row = page.locator('tbody tr').first(); await expect(row).toContainText('Concierto al aire libre'); await expect(row).toContainText('Fecha y hora'); await expectAccessible(page);
  await row.getByRole('button', { name: 'Concierto al aire libre', exact: true }).click(); const sheet = page.getByRole('dialog', { name: /Concierto al aire libre/ });
  await expect(sheet.getByRole('region', { name: 'Qué cambió' })).toContainText('→'); await expectAccessible(page);
  await sheet.getByRole('link', { name: 'Concierto al aire libre' }).click(); await expect(page.getByRole('tab', { name: 'Historial' })).toBeVisible(); await expect(page).toHaveURL(/seguridad\/cambios/);
  await page.goto('/seguridad/usuarios?ficha=2'); await page.getByRole('tab', { name: 'Relacionados' }).click();
  await page.getByRole('link', { name: /^Ver todo: Cambios/ }).click(); await expect(page).toHaveURL(/cambios\?.*usuarioId=2/); await expect(page.locator('tbody tr').first()).toBeVisible();
});
test('importaciones: comparte filtros con los cambios y dice qué filas fallaron', async ({ page }) => {
  await login(page, 'Administrador', '/seguridad/cambios?f.modulo=vin'); await page.getByRole('link', { name: 'Importaciones', exact: true }).click(); await expect(page).toHaveURL(/importaciones\?.*modulo=vin/);
  await expect(page.locator('tbody tr')).toHaveCount(1); await expectAccessible(page); await page.getByRole('button', { name: 'vin-nuevos-clientes.xlsx', exact: true }).click();
  const errors = page.getByRole('dialog').getByRole('region', { name: 'Filas con errores' }); await expect(errors.getByRole('listitem')).toHaveCount(2); await expect(errors).toContainText('No existe el ID 8.'); await expectAccessible(page);
});
test('relacionados: cada módulo va en su tarjeta, con miniaturas y el estado inactivo a la vista', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/catalogos?ficha=1'); const sheet = page.getByRole('dialog'); await sheet.getByRole('tab', { name: 'Relacionados' }).click();
  await expect(sheet.getByRole('region', { name: 'Beneficios' }).locator('app-image')).toHaveCount(5); await expect(sheet.getByRole('region', { name: 'VIN' }).locator('app-image')).toHaveCount(0); await expectAccessible(page);
});
test('ficha: los datos van en tarjetas por tema y un historial largo, en una por mes', async ({ page }) => {
  await login(page, 'Administrador', '/reportes/canjes?ficha=300'); const sheet = page.getByRole('dialog');
  for (const [name, text] of [['Beneficio', 'Promoción'], ['Canje', 'Código cupón'], ['Participante', 'Código identificador']]) await expect(sheet.getByRole('region', { name, exact: true })).toContainText(text);
  await expectAccessible(page);
  await page.evaluate(() => {
    const k = Object.keys(sessionStorage).find(x => x.startsWith('demo-db-'))!; const db = JSON.parse(sessionStorage.getItem(k)!);
    for (let i = 0; i < 10; i++) db.tables.historial.push({ id: 9000 + i, tabla: 'marcas', registro: 1, fecha: (i < 4 ? '2026-02' : '2026-01') + '-1' + i + 'T10:00', usuario: 'Prueba', usuarioId: 1, accion: 'activar', cambios: [] });
    sessionStorage.setItem(k, JSON.stringify(db));
  });
  await page.goto('/beneficios/marcas?ficha=1'); await sheet.getByRole('tab', { name: 'Historial' }).click();
  await expect(sheet.getByRole('region', { name: 'Febrero 2026' }).getByRole('listitem')).toHaveCount(4); await expect(sheet.getByRole('region', { name: 'Enero 2026' }).getByRole('listitem')).toHaveCount(6); await expectAccessible(page);
});
test('descargas: un Excel del listado queda anotado con sus filtros', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas?f.estado=1'); await page.getByRole('button', { name: 'Más acciones' }).or(page.getByRole('button', { name: 'Descargar Excel' })).first().waitFor();
  const direct = page.getByRole('button', { name: 'Descargar Excel' }); if (!(await direct.isVisible())) await page.getByRole('button', { name: 'Más acciones' }).first().click();
  await Promise.all([page.waitForEvent('download'), direct.or(page.getByRole('menuitem', { name: 'Descargar Excel' })).first().click()]);
  await page.goto('/seguridad/cambios'); await page.getByRole('link', { name: 'Descargas', exact: true }).click();
  const row = page.locator('tbody tr').first(); await expect(row).toContainText('Marcas'); await expect(row).toContainText('Estado: Activo'); await expectAccessible(page);
});
test('completar beneficios: se descarga, se llena y se sube el mismo Excel', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/lista?f.informacion=incompleta'); await page.getByRole('link', { name: 'Completar con Excel' }).click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar incompletos' }).click()]);
  const up = (buffer: Buffer) => page.locator('input[type=file]').setInputFiles({ name: 'incompletos.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer });
  // El mismo archivo, sin llenar: se lee bien y no hay nada que guardar.
  await up(readFileSync((await file.path())!)); await expect(page.getByText('2 filas sin cambios')).toBeVisible(); await expect(page.getByRole('button', { name: /^Guardar/ })).toHaveCount(0); await page.getByRole('button', { name: 'Quitar archivo' }).click();
  await up(Buffer.from(toXlsx([['ID beneficio *', 'Condiciones'], [14, 'Un cupón por persona.'], [18, '']]))); await expect(page.getByText('1 fila lista para guardar, 1 sin cambios')).toBeVisible(); await expectAccessible(page);
  await page.getByRole('button', { name: 'Guardar 1 fila' }).click(); await expect(page.getByText('1 fila guardada, 1 sin cambios')).toBeVisible();
  await page.getByRole('link', { name: 'Ver incompletos' }).click(); await page.goto('/beneficios/lista?ficha=14'); await expect(page.getByRole('dialog')).toContainText('Un cupón por persona.'); await expect(page.getByRole('dialog').getByText('Imagen del beneficio.', { exact: true })).toBeVisible();
});
test('local: se registra con dirección, punto en el mapa, horario propio y contactos', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/locales/registrar'); const next = page.getByRole('button', { name: 'Siguiente' });
  await page.getByRole('textbox', { name: /^Nombre del local/ }).fill('Local de prueba'); await pick(page, 'Marca', 'Spa Serena'); await page.getByRole('textbox', { name: /^Teléfono/ }).fill('987654321'); await next.click();
  await pick(page, 'Departamento', 'Lima'); await pick(page, 'Provincia', 'Lima'); await pick(page, 'Distrito', 'Miraflores'); await page.getByRole('textbox', { name: /^Dirección completa/ }).fill('Av. Uno 123');
  await next.click(); await expect(page.getByText('Marca el punto en el mapa.').first()).toBeVisible(); await expectAccessible(page);
  await page.locator('.leaflet-container').click(); await expect(page.getByText(/Coordenadas: -12\.1/)).toBeVisible(); await next.click();
  await page.getByRole('switch', { name: /horario propio/ }).click(); await page.getByRole('checkbox', { name: 'Lunes' }).click(); await page.getByRole('checkbox', { name: 'Martes' }).click();
  await page.getByRole('button', { name: 'Agregar contacto' }).click(); const c = page.getByRole('group', { name: 'Contacto 1' }); await expect(c.getByRole('textbox', { name: /^Nombre/ })).toBeFocused();
  await c.getByRole('textbox', { name: /^Nombre/ }).fill('Noa Luna'); await c.getByRole('textbox', { name: /^Cargo/ }).fill('Caja'); await c.getByRole('textbox', { name: /^Teléfono/ }).fill('900111222');
  await page.getByRole('button', { name: /^Registrar/ }).click(); await expect(c.getByText('Ingresa un correo', { exact: false }).first()).toBeVisible(); await expectAccessible(page);
  await c.getByRole('textbox', { name: /^Correo/ }).fill('noa@example.com'); await c.getByRole('switch', { name: /canjes/ }).click(); await page.getByRole('button', { name: /^Registrar/ }).click();
  await expect(page).toHaveURL(/locales(\?.*)?$/); await page.goto('/beneficios/locales?ficha=34'); const sheet = page.getByRole('dialog');
  for (const x of ['+51 987 654 321', 'Miraflores, Lima', 'Lun - Mar: 10:00 - 21:00', 'Propio del local', 'Noa Luna', 'Canjes']) await expect(sheet.getByText(x, { exact: true }).first()).toBeVisible();
  await expectAccessible(page);
});
test('bloqueos: se llega desde Locales y los locales dependen de la marca', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/locales'); const link = page.getByRole('link', { name: 'Bloqueos', exact: true });
  if (await link.isVisible()) await link.click(); else { await page.getByRole('button', { name: 'Más acciones' }).first().click(); await page.getByRole('menuitem', { name: 'Bloqueos' }).click(); }
  await expect(h1(page)).toHaveText('Bloqueos de calendario'); await page.getByRole('link', { name: 'Nuevo bloqueo' }).click(); const sheet = page.getByRole('dialog');
  const stores = sheet.getByRole('combobox', { name: /^Locales/ }); await expect(stores).toBeDisabled(); await sheet.getByRole('textbox', { name: /^Motivo/ }).fill('Feriado'); await sheet.getByRole('textbox', { name: /^Desde/ }).fill('01/05/2027'); await page.keyboard.press('Tab');
  await pick(page, 'Marca', 'Brasa Norte'); await stores.click(); await expect(page.getByRole('option')).toHaveCount(2); await page.getByRole('option').first().click(); await page.keyboard.press('Escape');
  await sheet.getByRole('button', { name: /^Registrar/ }).click(); await expect(sheet).toHaveCount(0); await expect(page.getByText('Feriado').first()).toBeVisible();
});
test('beneficio: el precio con descuento no supera al regular y la ficha lo muestra', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/lista/2'); const sale = page.getByRole('textbox', { name: /^Precio con descuento/ });
  
  // Con Tab, lo que se escribe reemplaza al monto anterior; no se agrega al final.
  const type = async (n: string) => { await page.getByRole('textbox', { name: /^Precio regular/ }).click(); await page.keyboard.press('Tab'); await expect(sale).toBeFocused(); await page.waitForTimeout(150); await page.keyboard.type(n); await expect(sale).toHaveValue(n); };
  await type('90'); await page.getByRole('button', { name: 'Guardar cambios' }).click(); await expect(page.getByText('No puede ser mayor que el precio regular.').first()).toBeVisible();
  await type('0'); await page.getByRole('button', { name: 'Guardar cambios' }).click(); await expect(page).toHaveURL(/lista(\?.*)?$/); await page.goto('/beneficios/lista?ficha=2'); await expect(page.getByRole('dialog')).toContainText('GRATIS (regular S/ 78.00)');
});
test('preguntas frecuentes: se crea con negrita, lista y enlace, y la ficha los muestra', async ({ page }) => {
  await login(page, 'Marketing', '/administracion/preguntas'); await expect(page.getByRole('row')).toHaveCount(7); await page.getByRole('link', { name: 'Nueva pregunta' }).click();
  await page.getByRole('textbox', { name: /^Pregunta/ }).fill('¿Puedo regalar mi cupón?'); await page.getByRole('textbox', { name: /^Respuesta/ }).click(); await page.keyboard.type('No, es '); await page.keyboard.press('Control+b'); await page.keyboard.type('personal'); await page.keyboard.press('Control+b'); await page.keyboard.press('Enter'); await page.getByRole('button', { name: /viñetas|Lista con/i }).first().click(); await page.keyboard.type('Uno'); await expectAccessible(page); await page.getByRole('spinbutton', { name: /^Orden/ }).fill('7');
  await page.getByRole('button', { name: /^Registrar/ }).click(); await expect(page.getByRole('row')).toHaveCount(8);
  await page.goto('/administracion/preguntas?ficha=7'); const sheet = page.getByRole('dialog'); await expect(sheet.locator('.app-prose :is(b, strong)')).toHaveText('personal'); await expect(sheet.locator('.app-prose li')).toHaveText('Uno'); await expectAccessible(page);
});
test('configuración: se guarda, queda en el historial y define la vigencia de un beneficio nuevo', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/programa'); const save = page.getByRole('button', { name: 'Guardar cambios' });
  await page.getByRole('textbox', { name: /^Color principal/ }).fill('#FFEE00'); await save.click(); await expect(page.getByRole('link', { name: /Color principal: Elige un color más oscuro/ })).toBeVisible(); await expectAccessible(page);
  await page.getByRole('textbox', { name: /^Color principal/ }).fill('#1D4ED8'); await page.getByRole('spinbutton', { name: /^Vigencia inicial/ }).fill('5');
  await page.getByRole('switch', { name: 'Eventos' }).click(); await save.click(); await expect(page.getByText('Se guardó la configuración').first()).toBeVisible();
  await page.getByRole('button', { name: 'Historial' }).click(); const sheet = page.getByRole('dialog'); await expect(sheet).toContainText('Color principal'); await expect(sheet).toContainText('Eventos'); await expectAccessible(page); await page.keyboard.press('Escape'); await expect(sheet).toHaveCount(0);
  await page.goto('/administracion/programa'); await expect(page.getByRole('textbox', { name: /^Color principal/ })).toHaveValue('#1D4ED8'); await expect(page.getByRole('switch', { name: 'Eventos' })).not.toBeChecked();
  await page.goto('/beneficios/lista/registrar'); await stepOne(page); await expect(page.getByRole('spinbutton', { name: /^Vigencia del cupón/ })).toHaveValue('5');
});
test('configuración: cancelar vuelve a lo guardado, salir avisa y otros roles no entran', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/programa'); const name = page.getByRole('textbox', { name: /^Nombre del programa/ });
  await name.fill('Otro nombre'); await page.getByRole('button', { name: 'Cancelar' }).click(); await expect(name).toHaveValue('Toyota Perú Beneficios');
  await name.fill('Otro nombre'); await page.getByRole('link', { name: /Toyota|Inicio|Dashboard/ }).first().click(); await expect(page.getByRole('alertdialog')).toBeVisible();
});
test('configuración: Marketing no la ve en el menú ni la abre', async ({ page }) => {
  await login(page, 'Marketing', '/dashboard'); await expect(page.getByRole('button', { name: 'Configuración', exact: true })).toHaveCount(0); await page.goto('/administracion/programa'); await expect(page.getByText('No tienes acceso a esta página')).toBeVisible();
});
test('sorteo: se realiza desde la ficha, muestra a los ganadores y lleva a su listado', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/eventos?ficha=3'); const sheet = page.getByRole('dialog', { name: /Festival de música/ }); await expect(sheet.getByText('Listo para sortear')).toBeVisible();
  await sheet.getByRole('button', { name: 'Realizar sorteo' }).click(); const dialog = page.getByRole('dialog', { name: 'Realizar sorteo' }); await expect(dialog).toContainText('No se puede deshacer'); await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Realizar sorteo' }).click(); await expect(dialog.getByRole('list', { name: 'Ganadores' }).getByRole('listitem')).toHaveCount(15); await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Listo' }).click(); await expect(dialog).toHaveCount(0); await expect(sheet.getByText('Sorteado', { exact: true })).toBeVisible(); await expect(sheet.getByRole('button', { name: 'Realizar sorteo' })).toHaveCount(0);
  await sheet.getByRole('tab', { name: 'Historial' }).click(); await expect(sheet.getByText('Sorteo realizado')).toBeVisible();
});
test('sorteo: «Ver ganadores» abre los inscritos filtrados', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/eventos?f.situacion=por-sortear'); await page.getByRole('button', { name: 'Acciones de evento Festival de música' }).click(); await page.getByRole('menuitem', { name: 'Realizar sorteo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Realizar sorteo' }); await dialog.getByRole('button', { name: 'Realizar sorteo' }).click(); await dialog.getByRole('link', { name: 'Ver ganadores' }).click();
  await expect(h1(page)).toHaveText('Inscritos'); await expect(page).toHaveURL(/f\.situacion=ganador/); await expect(page.getByRole('row')).toHaveCount(16); await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('evento: la modalidad define qué datos se piden', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/eventos/1'); await expect(page.getByRole('spinbutton', { name: /^Ganadores/ })).toHaveValue('20'); await expect(page.getByRole('spinbutton', { name: /^Entradas disponibles/ })).toHaveCount(0);
  await page.goto('/beneficios/eventos/6'); await expect(page.getByRole('spinbutton', { name: /^Entradas disponibles/ })).toHaveValue('40'); await expect(page.getByRole('spinbutton', { name: /^Ganadores/ })).toHaveCount(0);
  await page.goto('/beneficios/eventos/2'); await expect(page.getByRole('textbox', { name: /^Enlace de inscripción/ })).toBeVisible(); await expect(page.getByRole('spinbutton', { name: /^Acompañantes/ })).toHaveCount(0);
});
test('inscritos: se abren desde Eventos y Consulta no puede sortear ni anular', async ({ page }) => {
  await login(page, 'Consulta', '/beneficios/eventos?ficha=3'); const sheet = page.getByRole('dialog', { name: /Festival de música/ }); await expect(sheet.getByText('Listo para sortear')).toBeVisible(); await expect(sheet.getByRole('button', { name: 'Realizar sorteo' })).toHaveCount(0);
  await page.goto('/beneficios/eventos'); await page.getByRole('link', { name: 'Inscritos', exact: true }).click(); await expect(h1(page)).toHaveText('Inscritos'); await page.getByRole('button', { name: /^Acciones de inscripción EV-/ }).first().click(); await expect(page.getByRole('menuitem', { name: 'Ver detalle' })).toBeVisible(); await expect(page.getByRole('menuitem', { name: /Anular/ })).toHaveCount(0);
});
test('beneficio: la etiqueta se ve al escribir y el precio sugerido se usa con un botón', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/lista/23'); const main = page.getByRole('main'); await expect(main.getByText('22% OFF', { exact: true })).toBeVisible(); await expect(main.getByText(/No coincide con el descuento/)).toBeVisible(); await expectAccessible(page);
  await main.getByRole('button', { name: /^Usar S\/.124\.80/ }).click(); await expect(main.getByRole('textbox', { name: /^Precio con descuento/ })).toHaveValue(/^124\.80?$/); await expect(main.getByRole('textbox', { name: /^Precio con descuento/ })).toBeFocused(); await expect(main.getByText(/No coincide/)).toHaveCount(0);
  await main.getByLabel('Texto propio de la etiqueta').fill('Solo viernes'); await expect(main.getByText('Solo viernes', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Guardar cambios' }).click(); await expect(page).toHaveURL(/lista(\?.*)?$/); await page.goto('/beneficios/lista?ficha=23'); await expect(page.getByRole('dialog')).toContainText('Solo viernes'); await expect(page.getByRole('dialog').getByText('Revisa el precio')).toHaveCount(0);
});
test('beneficio: «Precio especial» exige los dos precios y «Gratis o regalo» no pide el final', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/lista/1'); const main = page.getByRole('main');
  await expect(main.getByRole('textbox', { name: /^Precio con descuento/ })).toHaveCount(1); await pick(page, 'Tipo de beneficio', 'Precio especial'); await expect(main.getByText('OFERTA', { exact: true })).toBeVisible(); await page.getByRole('button', { name: 'Guardar cambios' }).click(); await expect(main.getByRole('link', { name: 'Completa «Precio regular»' })).toBeVisible(); await expect(main.getByRole('link', { name: 'Completa «Precio con descuento»' })).toBeVisible();
  await pick(page, 'Tipo de beneficio', 'Gratis o regalo'); await expect(main.getByText('GRATIS', { exact: true })).toBeVisible(); await expect(main.getByRole('textbox', { name: /^Precio con descuento/ })).toHaveCount(0);
});
test('beneficio: la vista previa muestra lo que se está escribiendo, sin guardar', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/lista/2'); await page.getByRole('textbox', { name: /^Título/ }).fill('Pizzas para dos'); await page.getByRole('button', { name: 'Vista previa' }).click();
  const sheet = page.getByRole('dialog', { name: 'Vista previa' }); const detail = sheet.locator('[data-preview=detail]'); await expect(sheet.locator('[data-preview=card]')).toContainText('Pizzas para dos');
  for (const t of ['2x1', 'Pizzas para dos', 'S/', '-50%', 'Válido hasta', 'Canjeo', 'Usar beneficio']) await expect(detail).toContainText(t); await expectAccessible(page);
  await page.emulateMedia({ colorScheme: 'dark' }); await expectAccessible(page); await page.emulateMedia({ colorScheme: 'light' });
  await page.keyboard.press('Escape'); await expect(sheet).toHaveCount(0); await expect(page.getByRole('button', { name: 'Vista previa' })).toBeFocused(); await expect(page.getByRole('textbox', { name: /^Título/ })).toHaveValue('Pizzas para dos');
});
test('beneficio: la vista previa también se abre al registrar, con lo que haya', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 }); await login(page, 'Marketing', '/beneficios/lista/registrar'); await page.getByRole('button', { name: 'Vista previa' }).click();
  const sheet = page.getByRole('dialog', { name: 'Vista previa' }); await expect(sheet.locator('[data-preview=card]')).toContainText('Título del beneficio'); await expect(sheet).not.toContainText('GRATIS'); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); await expectAccessible(page);
});
test('beneficio: los pasos se escriben, se ordenan y salen numerados', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/lista/1'); const steps = page.locator('app-steps-field'); const step = (n: number) => steps.getByRole('textbox', { name: `Paso ${n}`, exact: true });
  await steps.getByRole('button', { name: 'Quitar paso 4' }).click(); await expect(step(3)).toBeFocused(); await step(1).fill('Abre la app'); await step(1).press('Enter'); await expect(step(2)).toBeFocused(); await page.keyboard.type('Busca el beneficio');
  await steps.getByRole('button', { name: 'Subir paso 2' }).click(); await expect(step(1)).toHaveValue('Busca el beneficio'); await expect(steps.getByRole('button', { name: 'Bajar paso 1' })).toBeFocused(); await expectAccessible(page);
  await page.getByRole('button', { name: 'Vista previa' }).click(); await expect(page.locator('[data-preview=detail] ol li')).toHaveCount(4); await expect(page.locator('[data-preview=detail] ol li').first()).toHaveText(/1\s*Busca el beneficio/); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Guardar cambios' }).click(); await expect(page).toHaveURL(/lista(\?.*)?$/); await page.goto('/beneficios/lista?ficha=1'); await expect(page.getByRole('dialog').getByRole('listitem').first()).toHaveText(/1\s*Busca el beneficio/);
});
test('beneficio: la galería pide describir cada foto, se ordena y se guarda', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/lista/1'); const gallery = page.locator('app-gallery-field'); const save = page.getByRole('button', { name: 'Guardar cambios' });
  await gallery.locator('input[type=file]').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: PNG }, { name: 'b.png', mimeType: 'image/png', buffer: PNG }, { name: 'falsa.png', mimeType: 'image/png', buffer: Buffer.from('<script>') }]);
  await expect(gallery.getByRole('listitem').filter({ has: page.getByRole('textbox') })).toHaveCount(2); await expect(gallery.getByText(/No son imágenes válidas: falsa\.png/)).toBeVisible(); await gallery.getByLabel('Qué se ve en la foto 1').fill('Salón');
  await save.click(); await expect(page.getByRole('link', { name: /Describe qué se ve en la foto 2/ })).toBeVisible(); await expectAccessible(page); await gallery.getByLabel('Qué se ve en la foto 2').fill('Terraza'); await gallery.getByRole('button', { name: 'Subir foto 2' }).click(); await expect(gallery.getByLabel('Qué se ve en la foto 1')).toHaveValue('Terraza');
  await page.getByRole('button', { name: 'Vista previa' }).click(); const thumb = page.getByRole('dialog').getByRole('button', { name: 'Foto 2: Terraza' }); await thumb.click(); await expect(thumb).toHaveAttribute('aria-pressed', 'true'); await expectAccessible(page); await page.keyboard.press('Escape');
  await save.click(); await expect(page).toHaveURL(/lista(\?.*)?$/); await page.goto('/beneficios/lista?ficha=1'); await expect(page.getByRole('dialog').getByRole('img', { name: /Salón|Terraza/ })).toHaveCount(2);
});
test('evento: la ficha muestra cómo llegar con su mapa', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/eventos?ficha=1'); const sheet = page.getByRole('dialog', { name: /Concierto/ }); await expect(sheet).toContainText('Ingreso por la puerta norte'); await expect(sheet.locator('zc-geo-map')).toBeVisible();
  await page.goto('/beneficios/eventos?ficha=5'); await expect(page.getByRole('dialog', { name: /Caminata/ })).toContainText('Lomas de Lúcumo'); await expect(page.locator('zc-geo-map')).toHaveCount(0);
});
test('imagen: dice su proporción, avisa lo que se recorta y rechaza la que se vería borrosa', async ({ page }) => {
  await login(page, 'Marketing', '/administracion/banners/registrar'); const main = page.locator('app-image-field'); const choose = (w: number, h: number) => main.locator('input[type=file]').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: png(w, h) });
  await expect(main).toContainText('Proporción 16:7. Ideal: 1600 × 700 px.'); await choose(600, 400); await expect(main.getByText(/Mide 600 × 400 px y se vería borrosa. Usa una de 1200 × 525 px o más/)).toBeVisible(); await expectAccessible(page);
  await choose(1600, 1200); await expect(main.getByText('Se recortará 42 % del alto, arriba y abajo.')).toBeVisible(); await expectAccessible(page);
  await main.getByRole('button', { name: /Cambiar/ }).click(); await choose(1600, 700); await expect(main.getByText('Se subirá al guardar')).toBeVisible(); await expect(main.getByText(/recortará/)).toHaveCount(0);
});
test('carga de imágenes: una muy pequeña se rechaza al revisar', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/lista'); await page.goto('/beneficios/carga-imagenes'); await expect(page.getByRole('main')).toContainText('Proporción 16:10');
  await page.locator('input[type=file]').setInputFiles([{ name: '1.png', mimeType: 'image/png', buffer: png(300, 200) }, { name: '2-detalle.png', mimeType: 'image/png', buffer: PNG }]); await expect(page.getByText('1 imagen lista, 1 con errores')).toBeVisible(); await expect(page.getByRole('main')).toContainText('se vería borrosa');
});
test('marca: su página reúne datos y listados, y vuelve al listado filtrado', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas?q=brasa'); await page.getByRole('cell').getByRole('link', { name: 'Brasa Norte', exact: true }).click();
  await expect(page).toHaveURL(/marcas\/2\/detalle\?q=brasa/); await expect(h1(page)).toHaveText('Brasa Norte'); await expect(page.getByRole('main')).toContainText('Brasa Norte Demo S.A.C. · RUC 20000001007'); const main = page.getByRole('main');
  for (const [t, d] of [['Tipo de identificación fiscal', 'RUC'], ['N.º de identificación fiscal', '20000001007']]) await expect(main.getByRole('term').filter({ hasText: t }).locator('xpath=following-sibling::dd')).toHaveText(d);
  await expect(main.getByRole('term').filter({ hasText: /^(Beneficios|Locales)$/ })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Locales' }).click(); await expect(page).toHaveURL(/tab=locales/); await expect(page.getByText('2 locales')).toBeVisible(); await expectAccessible(page);
  await page.getByRole('link', { name: 'Miraflores', exact: true }).click(); await expect(page.getByRole('dialog', { name: /Miraflores/ })).toBeVisible(); await expect(page).toHaveURL(/ficha=locales\.\d+/);
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0); await expect(page).toHaveURL(/detalle\?q=brasa&tab=locales$/);
});
test('marca: se edita una sola tarjeta y lo demás queda igual', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/marcas/2/detalle'); await page.getByRole('link', { name: 'Editar datos fiscales' }).click();
  const panel = page.getByRole('dialog', { name: 'Editar datos fiscales' }); await expect(panel.getByRole('textbox', { name: /^Nombre de marca/ })).toHaveCount(0); await expectAccessible(page);
  await panel.getByRole('textbox', { name: /^Razón social/ }).fill('Otra Empresa S.A.C.'); await panel.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(panel).toHaveCount(0); await expect(page).toHaveURL(/marcas\/2\/detalle$/); const main = page.getByRole('main'); await expect(main).toContainText('Otra Empresa S.A.C. · RUC'); await expect(main).toContainText('marca2b@example.com');
  await page.getByRole('tab', { name: 'Historial' }).click(); await expect(main.getByText('Razón social').first()).toBeVisible(); await expect(main.getByText('Contactos')).toHaveCount(0);
});
test('marca: registrar un bloqueo y un local desde su página la trae elegida y vuelve a ella', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas/2/detalle?tab=horarios'); await expect(page.getByText('1 bloqueo', { exact: true })).toBeVisible(); await page.getByRole('link', { name: 'Nuevo bloqueo' }).click();
  const panel = page.getByRole('dialog', { name: 'Nuevo bloqueo' }); await expect(panel.getByRole('combobox', { name: /^Marca/ })).toContainText('Brasa Norte');
  await panel.getByRole('textbox', { name: /^Motivo/ }).fill('Feriado'); await panel.getByRole('textbox', { name: /^Desde/ }).fill('01/05/2027'); await panel.getByRole('button', { name: 'Registrar bloqueo' }).click();
  await expect(panel).toHaveCount(0); await expect(page).toHaveURL(/detalle\?tab=horarios$/); await expect(page.getByText('2 bloqueos', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Locales' }).click(); await page.getByRole('link', { name: 'Nuevo local' }).click(); await expect(h1(page)).toHaveText('Nuevo local'); await expect(page.getByRole('combobox', { name: /^Marca/ })).toContainText('Brasa Norte');
  await page.getByRole('button', { name: 'Cancelar' }).click(); await expect(page).toHaveURL(/marcas\/2\/detalle\?tab=locales$/);
});
test('marca: desactivar desde su página avisa qué se oculta', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas/2/detalle'); await page.getByRole('button', { name: 'Desactivar' }).click();
  const ask = page.getByRole('alertdialog'); await expect(ask).toContainText('dejarán de mostrarse'); await ask.getByRole('button', { name: 'Desactivar marca' }).click(); await expect(page.getByRole('button', { name: 'Activar', exact: true })).toBeVisible();
  await page.goto('/beneficios/marcas/999/detalle'); await expect(page.getByText('No se pudo abrir el registro')).toBeVisible();
});
test('marca: con el rol Consulta no se ofrece editar', async ({ page }) => {
  await login(page, 'Consulta', '/beneficios/marcas/2/detalle'); await expect(page.getByRole('tab', { name: 'Locales' })).toBeVisible(); await expect(page.getByRole('link', { name: /^Editar/ })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Desactivar' })).toHaveCount(0);
  await page.goto('/beneficios/marcas/2/detalle/editar/fiscal'); await expect(page.getByText('No tienes acceso a esta página')).toBeVisible();
});
test('menú: en cada grupo va primero lo que se usa más seguido', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas'); const nav = page.getByRole('navigation', { name: /principal/i });
  for (const [group, options] of [['Beneficios', ['Beneficios', 'Marcas', 'Locales', 'Categorías', 'Catálogos']], ['Contenidos', ['Banners', 'Eventos', 'Preguntas frecuentes']], ['Reportes', ['Canjes', 'Beneficios visitados', 'Visitas', 'Registros', 'Intentos de ingreso']]] as const) {
    const button = nav.getByRole('button', { name: group, exact: true }); if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
    await expect(nav.getByRole('link', { name: options.at(-1)!, exact: true })).toBeVisible();
    const all = (await nav.getByRole('link').allInnerTexts()).map(t => t.trim()); const from = all.indexOf(options[0]); expect(all.slice(from, from + options.length)).toEqual([...options]);
  }
});
test('Inscritos y Bloqueos dicen de dónde se abren y permiten volver', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/eventos');
  for (const [parent, path, child] of [['Eventos', '/beneficios/eventos', 'Inscritos'], ['Locales', '/beneficios/locales', 'Bloqueos']] as const) {
    await page.goto(path); await page.getByRole('link', { name: child, exact: true }).click(); await expect(h1(page)).toContainText(child);
    await page.getByRole('main').getByRole('link', { name: parent, exact: true }).click(); await expect(h1(page)).toHaveText(parent);
  }
});
test('marca: cada pestaña dice cuántos tiene, sin repetirlo en la cabecera', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas/2/detalle'); await expect(page.getByRole('tab', { name: /^Locales\s*2$/ })).toBeVisible(); await expect(page.getByRole('tab', { name: /^Beneficios\s*2$/ })).toBeVisible();
  await expect(page.getByRole('main').getByRole('button', { name: /^Locales/ })).toHaveCount(0);
});
test('card de marca: logo o iniciales, locales y beneficios, y sin nombres repetidos en Locales', async ({ page }) => {
  await login(page, 'Consulta', '/beneficios/marcas?vista=tarjetas'); const card = (name: string) => page.locator('main zc-card').filter({ hasText: name });
  await expect(card('Brasa Norte').locator('img[src*="logo-brasa-norte"]')).toBeVisible(); await expect(card('Dulce Alba').getByText('DA', { exact: true })).toBeVisible();
  await expect(card('Brasa Norte').getByRole('term')).toHaveText(['Locales', 'Beneficios']); await expect(card('Brasa Norte')).toContainText('Lima'); await expect(card('Brasa Norte')).not.toContainText('example.com'); await expectAccessible(page);
  await page.setViewportSize({ width: 375, height: 800 }); await expect(card('Dulce Alba').getByText('DA', { exact: true })).toBeVisible();
  await page.goto('/beneficios/locales?vista=tarjetas&q=arequipa'); await expect(page.locator('main zc-card').first()).toBeVisible(); await expect(page.getByRole('main')).not.toContainText('Arequipa, Arequipa');
});
test('tarjetas: logo de la marca en Locales, iniciales en personas y un solo estado en Bloqueos', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/locales?vista=tarjetas'); const cards = page.locator('main zc-card');
  await expect(cards.filter({ hasText: 'Hotel Costa Clara' }).first().locator('img[src*="logo-hotel-costa-clara"]')).toBeVisible(); await expect(cards.filter({ hasText: 'Clínica Sauce' }).first().getByText('CS', { exact: true })).toBeVisible();
  await page.goto('/seguridad/usuarios?vista=tarjetas'); await expect(cards.filter({ hasText: 'Alex Rivas' }).getByText('AR', { exact: true })).toBeVisible(); await expect(cards.filter({ hasText: 'Alex Rivas' }).getByRole('term')).toHaveText(['Rol', 'Último ingreso']);
  await page.goto('/participantes/lista?vista=tarjetas'); await expect(cards.first()).toContainText('Doc.'); await expect(cards.first()).not.toContainText('VIN'); await expectAccessible(page);
  await page.goto('/beneficios/inscripciones?vista=tarjetas'); await expect(cards.first().getByRole('term')).toHaveText(['Código', 'Acompañantes']); await expect(cards.first().getByText(/^EV-/)).toHaveCount(1); await expect(cards.first()).not.toContainText(/^\s*EV-/);
  await page.goto('/beneficios/bloqueos?vista=tarjetas'); const off = cards.filter({ hasText: 'Cierre por temporada' }); await expect(off).toContainText('Inactivo'); await expect(off).not.toContainText('Programado'); await expect(cards.filter({ hasText: 'Capacitación del equipo' })).not.toContainText('Activo');
  await expect(off.getByRole('definition')).toHaveText(/^\d+( \S+)?(, \d{4})? – \d+ \S+, \d{4}$/);
});
test('en celular, una lista que se abre dentro de un panel no lo mueve, y las confirmaciones no dejan un hueco', async ({ page }) => {
  await page.setViewportSize({ width: 450, height: 640 }); await login(page, 'Administrador', '/beneficios/marcas'); await page.getByRole('button', { name: /^Filtros/ }).click(); const sheet = page.getByRole('dialog', { name: 'Filtros' });
  for (const name of [/^Categoría/, /^Estado/]) {
    await sheet.evaluate(el => { const w = window as any; w.moved = 0; const run = () => { w.moved = Math.max(w.moved, el.scrollLeft); w.raf = requestAnimationFrame(run); }; run(); });
    await sheet.getByRole('combobox', { name }).click(); await expect(page.locator('zc-panel').getByRole('option').first()).toBeInViewport(); await page.waitForTimeout(400);
    expect(await page.evaluate(() => { cancelAnimationFrame((window as any).raf); return (window as any).moved; })).toBe(0); await page.locator('zc-panel').getByRole('button').first().click(); await expect(page.locator('zc-panel')).toHaveCount(0);
  }
  await page.goto('/beneficios/marcas/2/detalle/editar/fiscal'); const form = page.getByRole('dialog').first(); await form.getByRole('textbox', { name: /^Razón social/ }).fill('Otra S.A.C.'); await form.getByRole('button', { name: 'Cerrar' }).click();
  const ask = page.getByRole('alertdialog'); await expect(ask).toBeVisible(); await expect(ask.locator('[zcScrollArea]')).toBeHidden(); await expect(ask.getByRole('button', { name: 'Salir sin guardar' })).toBeVisible();
});
test('evento: su página reúne los datos, los inscritos y el sorteo', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/eventos'); await page.getByRole('link', { name: 'Ver detalle de evento Festival de música' }).click(); await expect(page).toHaveURL(/eventos\/3\/detalle$/); await expect(h1(page)).toHaveText('Festival de música');
  const main = page.getByRole('main'); await expect(main.getByText('Listo para sortear')).toHaveCount(1); await expect(main.getByText('Por sortear', { exact: true })).toHaveCount(1); await expect(main.locator('zc-geo-map')).toBeVisible();
  await page.getByRole('link', { name: 'Editar inscripción' }).click(); const form = page.getByRole('dialog', { name: /Editar inscripción/ }); await form.getByRole('spinbutton', { name: /^Ganadores/ }).or(form.getByRole('textbox', { name: /^Ganadores/ })).fill('12'); await form.getByRole('button', { name: 'Guardar cambios' }).click(); await expect(main).toContainText('12 ganadores');
  await page.getByRole('button', { name: 'Realizar sorteo' }).click(); const raffle = page.getByRole('dialog', { name: 'Realizar sorteo' }); await raffle.getByRole('button', { name: 'Realizar sorteo' }).click(); await raffle.getByRole('button', { name: 'Listo' }).click();
  await expect(main.getByText('Sorteado', { exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: 'Realizar sorteo' })).toHaveCount(0);
  await page.getByRole('tab', { name: /^Inscritos/ }).click(); await main.getByRole('combobox', { name: 'Situación' }).click(); await page.getByRole('option', { name: 'Ganador', exact: true }).click(); await expect(main).toContainText('12 inscripciones'); await expectAccessible(page);
  await main.getByRole('row').nth(1).getByRole('link').first().click(); await page.getByRole('dialog').getByRole('button', { name: 'Anular inscripción' }).click(); const ask = page.getByRole('dialog', { name: /¿Anular/ }).or(page.getByRole('alertdialog')); await ask.getByRole('textbox').fill('No podrá asistir'); await ask.getByRole('button', { name: 'Anular', exact: true }).click();
  await expect(main).toContainText('11 inscripciones'); await expect(main.getByText('Faltan ganadores')).toHaveCount(1); await expect(page.locator('app-sheet-panel').getByText('Anulada', { exact: true }).or(page.getByRole('dialog').getByText('Anulada', { exact: true })).first()).toBeVisible();
});
test('evento: con inscripción externa no hay pestaña de inscritos, y Consulta no puede cambiar nada', async ({ page }) => {
  await login(page, 'Consulta', '/beneficios/eventos/2/detalle'); await expect(h1(page)).toHaveText('Carrera 10K por la ciudad'); await expect(page.getByRole('tab')).toHaveText(['General', 'Historial']); await expect(page.getByRole('link', { name: /^Editar/ })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Desactivar' })).toHaveCount(0);
  await page.goto('/beneficios/eventos/3/detalle?tab=inscritos'); await expect(page.getByRole('button', { name: 'Realizar sorteo' })).toHaveCount(0); await page.getByRole('main').getByRole('row').nth(1).getByRole('link').first().click(); await expect(page.getByRole('dialog').getByRole('link', { name: 'Ir a Inscritos' })).toBeVisible(); await expect(page.getByRole('dialog').getByRole('button', { name: /^Anular/ })).toHaveCount(0);
});
test('participante: su página reúne contacto, actividad, canjes, visitas y eventos', async ({ page }) => {
  await login(page, 'Administrador', '/participantes/lista?q=00000036'); const main = page.getByRole('main'); await main.getByRole('link', { name: /Andy/ }).first().click(); await expect(page).toHaveURL(/lista\/36\/detalle/); await expect(h1(page)).toHaveText('Andy Benites');
  await expect(page.getByRole('tab')).toHaveText(['General', 'Canjes', 'Visitas', 'Eventos', 'Historial']); await expect(main.getByRole('list', { name: 'Actividad más reciente' }).getByRole('listitem')).toHaveCount(10); await expect(main.getByText('Visitas acumuladas')).toHaveCount(0); await expect(page.getByRole('link', { name: /^Editar/ })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Canjes' }).click(); await expect(main).toContainText('CUP-000448'); await page.getByRole('tab', { name: 'Visitas' }).click(); await expect(main.getByRole('columnheader', { name: 'Visitado en' })).toBeVisible(); await expect(main.getByRole('row').nth(1)).toContainText(/Noviembre\s+2026/);
  await page.getByRole('tab', { name: 'Eventos' }).click(); await expect(main.getByRole('heading', { name: 'Eventos en los que se inscribió' })).toBeVisible(); await expect(main).toContainText('Concierto al aire libre'); await expectAccessible(page);
  await main.getByRole('button', { name: 'Desactivar' }).click(); await page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: /^Desactivar/ }).click(); await expect(main.getByText('Inactivo', { exact: true })).toBeVisible(); await expect(main.getByRole('button', { name: 'Activar', exact: true })).toBeVisible();
});
test('participante: desde un evento se llega a su página, y Consulta no puede desactivarlo', async ({ page }) => {
  await login(page, 'Consulta', '/beneficios/eventos/1/detalle?tab=inscritos'); await page.getByRole('main').getByRole('row').nth(1).getByRole('link').first().click(); const sheet = page.getByRole('dialog'); await sheet.locator('dd').getByRole('link').first().click();
  await page.goto('/participantes/lista/36/detalle'); await expect(h1(page)).toHaveText('Andy Benites'); await expect(page.getByRole('button', { name: 'Desactivar' })).toHaveCount(0);
});
test('fechas: el calendario no deja elegir días pasados y el error espera a salir del campo', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/eventos/registrar'); const field = page.locator('zc-datetime-field').first(); const open = field.locator('zc-date-field button');
  await open.click(); const sheet = page.locator('zc-panel'); const today = sheet.locator('[aria-current="date"]'); await expect(today).toBeEnabled();
  const now = (await today.getAttribute('data-day'))!; for (const d of await sheet.locator('[data-day]').all()) { const day = (await d.getAttribute('data-day'))!; expect([day, await d.isDisabled()]).toEqual([day, day < now]); }
  expect((await today.boundingBox())!.height).toBeGreaterThanOrEqual(44); await expect(field.locator('[aria-invalid="true"]')).toHaveCount(0); await expectAccessible(page);
  await today.click(); await expect(field.locator('[aria-invalid="true"]')).toHaveCount(0);
  await field.locator('zc-date-field input').fill('01/01/2020'); await field.locator('zc-time-field input').fill('10:00'); await page.getByRole('textbox', { name: /^Lugar/ }).click(); await expect(page.getByText('Elige una fecha y hora futuras.')).toBeVisible();
});
test('mapa: «Usar mi ubicación» está sobre el mapa', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/eventos/registrar'); const map = page.locator('zc-geo-map .zc-mapa'); const use = page.getByRole('button', { name: 'Usar mi ubicación' });
  for (const width of [1280, 375]) { await page.setViewportSize({ width, height: 800 }); await use.scrollIntoViewIfNeeded(); const m = (await map.boundingBox())!; const b = (await use.boundingBox())!; expect(b.y).toBeGreaterThan(m.y); expect(b.y + b.height).toBeLessThan(m.y + m.height); expect(b.x + b.width).toBeLessThan(m.x + m.width); }
  await page.context().grantPermissions(['geolocation']); await page.context().setGeolocation({ latitude: -12.05, longitude: -77.04 }); const lat = page.getByRole('textbox', { name: /^Latitud/ }); await expect(lat).toBeHidden(); await use.click(); await expect(page.locator('zc-location-picker')).toContainText(/-12[.,]05/);
  await page.getByRole('button', { name: 'Escribir coordenadas' }).click(); await expect(lat).toBeFocused(); await expect(lat).toHaveValue(/-12[.,]05/); await expect(page.getByRole('button', { name: 'Escribir coordenadas' })).toHaveCount(0); await map.evaluate(e => e.scrollIntoView({ block: 'center' })); await expectAccessible(page);
});
