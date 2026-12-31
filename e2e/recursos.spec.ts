// El paquete viene compilado a medias para Angular: en Node necesita el compilador.
import '@angular/compiler';
import AxeBuilder from '@axe-core/playwright';
import { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { toXlsx } from '@zonacards/ui/core';
import { expect, h1, login, test } from './helpers';

/** A media animación los colores aún no son los finales. */
const settled = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => null))).then(() => null));
const expectAccessible = async (page: Page) => { await settled(page); expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]); };
/** Una imagen gris válida de esas medidas. */
const png = (w: number, h: number) => {
  const chunk = (type: string, data: Buffer) => { const body = Buffer.concat([Buffer.from(type), data]); const n = Buffer.alloc(4); n.writeUInt32BE(data.length); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body)); return Buffer.concat([n, body, crc]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.alloc((w + 1) * h, 0))), chunk('IEND', Buffer.alloc(0))]);
};
const PNG = png(1600, 1200);
const pick = async (page: Page, field: string, option: string) => { await page.getByRole('combobox', { name: new RegExp(`^${field}( |$)`) }).last().click(); await page.getByRole('listbox').last().getByRole('option', { name: option, exact: true }).click(); };
/** Marca una de las opciones a la vista. */
const choose1 = (page: Page, field: string, option: string) => page.getByRole('radiogroup', { name: new RegExp(`^${field}`) }).getByText(option, { exact: true }).click();
/** Completa el primer paso de un beneficio y avanza. */
const stepOne = async (page: Page) => {
  await page.getByRole('textbox', { name: /^Título/ }).fill('Beneficio de prueba');
  await pick(page, 'Segmento', 'Clientes'); await pick(page, 'Categoría', 'Bienestar'); await pick(page, 'Marca', 'Spa Serena');
  await page.getByRole('button', { name: 'Siguiente' }).click();
};

test('crear, buscar, editar y desactivar una marca', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas');
  await page.getByRole('link', { name: 'Nueva marca' }).click(); const panel = page.getByRole('dialog', { name: 'Nueva marca' }); const send = panel.getByRole('button', { name: 'Registrar marca' }); await send.click();
  await expect(page.getByRole('link', { name: /^Completa «Nombre/ })).toBeVisible();
  await page.getByRole('textbox', { name: /^Nombre/ }).fill('Brasa Norte'); await pick(page, 'Categoría', 'Gastronomía');
  await page.locator('input[type=file]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
  await send.click();
  await expect(page.getByRole('link', { name: /Ya existe otro registro/ })).toBeVisible();
  await page.getByRole('textbox', { name: /^Nombre/ }).fill('Marca de prueba'); await send.click(); await expect(panel).toHaveCount(0);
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
  await expect(page).toHaveURL(/banners\?ficha=3$/);
  await panel.getByRole('link', { name: 'Editar banner' }).click();
  await expect(page).toHaveURL(/banners\/3$/);
  await expect(page.getByRole('dialog', { name: 'Editar banner' }).getByRole('textbox', { name: /^Nombre/ })).toHaveValue('Cuida tu auto');
});
test('un formulario de un solo campo se guarda con Enter', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/catalogos');
  await page.getByRole('link', { name: 'Nuevo segmento' }).click();
  const modal = page.getByRole('dialog', { name: 'Nuevo segmento' });
  await expect(modal.getByRole('textbox', { name: /^Nombre/ })).toBeFocused();
  await page.keyboard.type('Flotas'); await page.keyboard.press('Enter');
  await expect(modal).toHaveCount(0); await expect(page).toHaveURL(/catalogos$/);
  await expect(page.getByText('4 segmentos').first()).toBeVisible();
});
test('un archivo que no es imagen se rechaza aunque diga .png', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas/registrar');
  await page.locator('input[type=file]').setInputFiles({ name: 'falso.png', mimeType: 'image/png', buffer: Buffer.from('<script>alert(1)</script>') });
  await expect(page.getByText(/no es una imagen/i)).toBeVisible();
});
test('salir con cambios sin guardar pide confirmación', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/catalogos/1');
  await page.getByRole('textbox', { name: /^Nombre/ }).fill('Otro nombre');
  const panel = page.getByRole('dialog', { name: 'Editar segmento' }); const ask = page.getByRole('alertdialog');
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
  const tops = () => page.locator('section:not([hidden]) :is(h2, app-resource-field)').evaluateAll(l => l.map(e => Math.round(e.getBoundingClientRect().top + scrollY))); const at = await tops();
  await expect(page.getByLabel('Valor del beneficio')).toBeDisabled(); await expect(page.getByText('Solo para porcentaje o monto de descuento.')).toBeVisible();
  await pick(page, 'Tipo de beneficio', 'Porcentaje de descuento');
  await expect(page.getByLabel('Valor del beneficio')).toBeEnabled();
  const stock = page.locator('zc-field').filter({ hasText: /^\s*Stock/ }).locator('input'); await expect(stock).toBeEnabled();
  await page.getByRole('switch', { name: 'Stock ilimitado' }).click();
  await expect(stock).toBeDisabled(); await page.getByRole('switch', { name: /Disponible para canje/ }).click(); await expect(page.getByText('No está disponible para canje.').first()).toBeVisible();
  // Nada cambia de lugar.
  expect(await tops()).toEqual(at); await expectAccessible(page);
});
test('filtros en la URL, sin resultados y limpiar', async ({ page }) => {
  await login(page, 'Consulta', '/beneficios/lista?f.marcaId=5');
  await expect(page.getByText('2 de 26 beneficios').first()).toBeVisible();
  await page.goto('/beneficios/lista?q=zzzz'); await expect(page.getByText('Sin resultados')).toBeVisible();
  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await expect(page.getByText('Latte de cortesía')).toBeVisible();
});
test('la descarga de Excel es un archivo real', async ({ page }) => {
  await login(page, 'Consulta', '/reportes/canjes');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar Excel' }).click();
  const file = await dl; expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
  const chunks: Buffer[] = []; for await (const c of await file.createReadStream()) chunks.push(c as Buffer);
  expect(Buffer.concat(chunks).subarray(0, 2).toString()).toBe('PK');
});
test('importar Excel: revisa, no guarda hasta confirmar y lista las malas', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/vin/importar');
  const x = toXlsx([['VIN *', 'ID segmento *'], ['JTDBR32E720123456', 1], ['CORTO', 1]]);
  const buffer = Buffer.from(x instanceof Blob ? await x.arrayBuffer() : (x as Uint8Array));
  const choose = () => page.locator('input[type=file]').setInputFiles({ name: 'vin.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer });
  await choose();
  await expect(page.getByText('1 nuevo, 1 con errores')).toBeVisible();
  await expect(page.getByRole('cell', { name: '3', exact: true }).or(page.getByText('Fila 3')).first()).toBeVisible();
  // Salir sin confirmar avisa; cancelar descarta el archivo.
  await page.getByRole('navigation').getByRole('link', { name: 'VIN', exact: true }).first().click();
  await page.getByRole('alertdialog').getByRole('button').first().click();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(page.getByText('vin.xlsx')).toHaveCount(0);
  await page.goto('/administracion/vin?q=JTDBR32E720123456'); await expect(page.getByText('0 de 260 VIN').first()).toBeVisible();
  await page.goto('/administracion/vin/importar'); await choose();
  await page.getByRole('button', { name: 'Guardar 1 fila' }).click();
  await expect(page.getByText('1 creado, 1 con errores')).toBeVisible();
  await page.goto('/administracion/vin?q=JTDBR32E720123456'); await expect(page.getByText('1 de 261 VIN').first()).toBeVisible();
});
test('cargar imágenes: se asignan por su nombre o a mano, y se guardan solo las resueltas', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/lista?f.conImagen=0'); await page.getByRole('link', { name: 'Cargar imágenes' }).click(); await expect(h1(page)).toHaveText('Imágenes de beneficios');
  const img = (name: string, buffer = PNG) => ({ name, mimeType: 'image/png', buffer }); const main = page.getByRole('main'); const row = (t: string) => main.getByRole('listitem').filter({ hasText: t });
  await expect(main.getByText('Sin imagen: 2 beneficios')).toBeVisible();
  await page.locator('input[type=file]').first().setInputFiles([img('1.png'), img('2-detalle.png'), img('promo.png'), img('3.png', png(300, 200))]);
  await expect(main.getByRole('group', { name: 'Asignadas 2' })).toBeVisible(); await expect(row('1.png')).toContainText('Reemplaza la imagen actual.'); await expect(row('3.png')).toContainText('se vería borrosa'); await expect(row('promo.png')).toContainText('El nombre no coincide con ningún beneficio.'); await expectAccessible(page);
  await page.getByRole('button', { name: 'Asignar promo.png' }).click(); const dialog = page.getByRole('dialog', { name: 'Asignar a un beneficio' }); await expect(dialog.getByRole('listitem')).toHaveCount(2); await expectAccessible(page);
  await dialog.getByRole('listitem').filter({ hasText: 'ID 18' }).getByRole('button').click(); await expect(main.getByRole('group', { name: 'Asignadas 3' })).toBeVisible(); await expect(row('Asignada, sin guardar')).toContainText('ID 18');
  await page.getByRole('button', { name: 'Quitar 2-detalle.png' }).click(); await page.getByRole('button', { name: 'Guardar 2 imágenes' }).click();
  await expect(main.getByText('2 imágenes guardadas, 1 sin guardar')).toBeVisible(); await expect(main.getByText('Sin imagen: 1 beneficio')).toBeVisible();
  await page.getByRole('button', { name: 'Quitar 3.png' }).click(); await page.goto('/beneficios/lista?f.conImagen=0'); await expect(page.getByText(/^1 de \d+ beneficios/).first()).toBeVisible();
});
test('cargar imágenes: reconoce el nombre del beneficio y, con dudas, sugiere', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/lista'); await page.goto('/beneficios/lista/imagenes'); const main = page.getByRole('main'); const img = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });
  await expect(main.getByRole('heading', { level: 2 }).first()).toHaveText('Sin imagen: 2 beneficios');
  await page.locator('input[type=file]').first().setInputFiles([img('Latte_Cortesía_FINAL.png'), img('pizza familiar.png'), img('IMG_26.png')]);
  await expect(main.getByRole('group', { name: 'Asignadas 1' })).toContainText('Por nombre'); await expect(main.getByRole('group', { name: 'Por resolver 2' })).toContainText('El nombre no dice de qué registro es.'); await expectAccessible(page);
  await main.getByRole('group', { name: 'Sugerencias para pizza familiar.png' }).getByRole('button', { name: /2x1 en pizzas familiares/ }).click(); await expect(main.getByRole('group', { name: 'Asignadas 2' })).toContainText('2x1 en pizzas familiares');
  await page.setViewportSize({ width: 375, height: 812 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); await expect(page.getByRole('button', { name: 'Guardar 2 imágenes' })).toBeInViewport();
  await page.getByRole('button', { name: 'Guardar 2 imágenes' }).click(); await expect(main.getByText('2 imágenes guardadas, 1 sin guardar')).toBeVisible();
});
test('cargar imágenes: dos al mismo lugar se avisan, y salir sin guardar pregunta', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas/imagenes'); const main = page.getByRole('main'); const img = (name: string) => ({ name, mimeType: 'image/png', buffer: png(512, 512) });
  await page.locator('input[type=file]').first().setInputFiles([img('1.png'), img('1.jpg')]); await expect(main.getByText('Otra imagen va al mismo lugar. Cambia o quita una.')).toHaveCount(2); await expect(page.getByRole('button', { name: 'Guardar imágenes' })).toBeDisabled();
  await page.getByRole('button', { name: 'Cambiar destino de 1.jpg' }).click(); const dialog = page.getByRole('dialog'); await dialog.getByRole('button', { name: 'Todos' }).click(); await dialog.getByRole('searchbox').fill('dulce'); await expect(dialog.getByRole('listitem')).toHaveCount(1); await dialog.getByRole('listitem').getByRole('button').click();
  await expect(main.getByRole('group', { name: 'Asignadas 2' })).toBeVisible(); await main.getByRole('link', { name: 'Marcas' }).click(); await expect(page.getByRole('alertdialog').or(page.getByRole('dialog'))).toContainText('sin guardar');
});
test('cargar imágenes: está en todos los módulos con imágenes y Consulta no entra', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/categorias/imagenes'); await expect(page.getByText('Sin imagen: 1 categoría')).toBeVisible();
  for (const [path, title] of [['/administracion/banners', 'Imágenes de banners'], ['/beneficios/eventos', 'Imágenes de eventos'], ['/beneficios/marcas', 'Imágenes de marcas']]) { await page.goto(path + '/imagenes'); await expect(h1(page)).toHaveText(title); }
  await page.getByRole('button', { name: /Alex Rivas/ }).click(); await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click(); await expect(page).toHaveURL(/ingresar/); await login(page, 'Consulta', '/beneficios/lista'); await page.goto('/beneficios/lista/imagenes'); await expect(page.getByText('No tienes acceso a esta página')).toBeVisible();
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
  await login(page, 'Administrador', '/reportes/canjes');
  const period = page.getByRole('main').getByLabel('Periodo').first(); const line = page.getByText(/^Comparado con el periodo anterior \(/);
  const compare = async () => { await period.click(); await page.getByText('Comparar con').click(); await page.getByRole('button', { name: 'Aplicar' }).click(); };
  await compare();
  await expect(line).toBeVisible();
  const changes = page.getByRole('group', { name: 'Totales del resultado' }).locator('dd span'); await expect(changes).toHaveCount(4);
  await expect(changes.nth(1)).toHaveText(/^([+-]?\d+ % )?vs\. [\d,.]+$/);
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
  await page.getByRole('button', { name: /^Beneficios canjeados/ }).click();
  await expect(page).toHaveURL(/ver=beneficios/);
  await expect(page.getByText(/^Beneficios canjeados: .* que en el mismo tramo de/).first()).toBeVisible();
  const alert = page.getByRole('link', { name: /campañas? terminan? en 30 días/ }); const n = (await alert.innerText()).match(/\d+/)![0];
  await alert.click();
  await expect(page).toHaveURL(/f\.situacion=por-vencer/); await expect(page.getByText(`${n} de 26 beneficios`).first()).toBeVisible();
});
test('Dashboard: los canjes se agrupan por categoría o segmento', async ({ page }) => {
  await login(page, 'Consulta', '/dashboard');
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.getByRole('radio', { name: 'Segmento' }).click();
  await expect(page.getByText('Beneficios canjeados por segmento del participante')).toBeVisible();
});
test('Reporte: los totales siguen a los filtros y la barra ocupa una fila', async ({ page }) => {
  await login(page, 'Consulta', '/reportes/canjes');
  const totals = page.getByRole('group', { name: 'Totales del resultado' }); await expect(totals.locator('dd')).toHaveCount(4);
  const before = await totals.innerText();
  await page.getByRole('searchbox').first().fill('masaje');
  await expect(page).toHaveURL(/q=masaje/); await expect(totals).not.toHaveText(before, { useInnerText: true });
  const y = async (name: string | RegExp, role: 'button' | 'radiogroup') => { const b = (await page.getByRole(role, { name }).first().boundingBox())!; return b.y + b.height / 2; };
  expect(Math.abs((await y('Columnas', 'button')) - (await y(/vista/i, 'radiogroup')))).toBeLessThan(3);
  await expect(page.getByRole('columnheader', { name: '¿Subvencionado?' })).toBeInViewport({ ratio: 1 });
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
  await expect(page.getByRole('heading', { name: 'Oferta y precios' })).toBeFocused();
  await page.getByRole('button', { name: 'Atrás' }).click();
  await expect(page.getByRole('textbox', { name: /^Título/ })).toHaveValue('Beneficio de prueba');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await pick(page, 'Tipo de beneficio', '2x1'); await page.getByRole('switch', { name: 'Stock ilimitado' }).click(); await pick(page, 'Tipo de canje', 'Código QR');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByLabel('Inicio de campaña').fill('01/01/2027'); await page.getByLabel('Fin de campaña').fill('31/03/2027');  await expect(page.getByRole('button', { name: /^(Subir|Bajar|Quitar) paso/ })).toHaveCount(0); await page.getByRole('button', { name: 'Agregar paso' }).click();
  await page.getByRole('textbox', { name: /^Condiciones/ }).fill('De lunes a jueves.');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.locator('section:not([hidden]) input[type=file]').first().setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Registrar beneficio' }).click();
  await expect(page).toHaveURL(/\/beneficios\/lista$/); await expect(page.getByText('Se creó «Beneficio de prueba»').first()).toBeVisible();
  await expect(page.getByText('27 beneficios').first()).toBeVisible();
});
test('la ficha agrupa los datos, muestra la actividad y se actualiza al editar', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/lista?q=carta');
  const open = () => page.getByRole('button', { name: /^Ver detalle de beneficio 20% en toda la carta/ }).click();
  await open(); const panel = page.getByRole('dialog');
  await expect(panel.getByRole('heading', { name: 'La oferta' })).toBeVisible(); await expect(panel.getByText(/^Quedan \d+ cupones$/)).toBeVisible();
  await panel.getByRole('tab', { name: 'Actividad' }).click(); await expect(panel.getByRole('list', { name: 'Actividad más reciente' }).getByRole('listitem')).toHaveCount(10);
  await expectAccessible(page);
  await panel.getByRole('link', { name: 'Editar beneficio' }).click();
  await page.getByRole('textbox', { name: /^Subtítulo/ }).fill('Todos los días'); await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page).toHaveURL(/\/beneficios\/lista\?q=carta$/); await open();
  await expect(panel).toContainText('Todos los días'); await expect(panel.getByRole('tab', { name: 'Historial' })).toHaveCount(0);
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
  await box('Trattoria Lido').click(); await page.getByPlaceholder('Nombre de la marca').fill('spa');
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
  await expect(page).toHaveURL(/usuarios\?f\.rolId=2/); await expect(page.getByText('2 de 5 usuarios').first()).toBeVisible(); await expect(page.getByRole('dialog')).toHaveCount(0);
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
  await page.goto('/reportes/canjes?f.participanteId=1'); await expect(page.getByText(/^Participante: \D/).first()).toBeVisible();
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
  await page.goto('/beneficios/lista?q=mirador&ficha=26'); await expect(page.getByRole('dialog')).toContainText('No se muestra a los participantes'); await expectAccessible(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Activar marca' }).click(); await page.getByRole('alertdialog').getByRole('button', { name: 'Activar marca' }).click(); await expect(page.getByText('Se activó «Café Mirador»').first()).toBeVisible();
  await expect(page.getByText('No se muestra a los participantes')).toHaveCount(0); await expect(page.getByText('Oculto: marca inactiva')).toHaveCount(0);
});
test('desactivar una categoría permite incluir sus beneficios', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/categorias?vista=tabla');
  const off = async () => { await page.getByRole('button', { name: 'Acciones de categoría Cafés y postres' }).click(); await page.getByRole('menuitem', { name: 'Desactivar' }).click(); };
  await off(); const ask = page.getByRole('alertdialog');
  const also = ask.getByRole('checkbox', { name: /Desactivar también \d+ beneficios/ }); await expect(also).not.toBeChecked(); await expectAccessible(page);
  await ask.getByRole('button', { name: 'Cancelar' }).click(); await expect(ask).toHaveCount(0);
  await off(); await also.click(); await ask.getByRole('button', { name: /^Desactivar/ }).click(); await expect(page.getByText(/También: \d+ beneficios\./).first()).toBeVisible();
});
test('anular un cupón pide el motivo y se ve en su ficha; Marketing no puede', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/cupones-un-solo-uso?f.situacion=disponible&vista=tabla');
  await page.getByRole('button', { name: /^Acciones de cupón/ }).first().click(); await page.getByRole('menuitem', { name: 'Anular cupón' }).click();
  const ask = page.getByRole('alertdialog'); await ask.getByRole('button', { name: 'Anular', exact: true }).click(); await expect(ask).toContainText('Escribe el motivo.'); await expectAccessible(page);
  await ask.getByRole('textbox').fill('Lote repetido'); await ask.getByRole('button', { name: 'Anular', exact: true }).click(); await expect(page.getByText(/^Se anuló «/).first()).toBeVisible();
  await page.goto('/beneficios/cupones-un-solo-uso?f.situacion=anulado&vista=tabla'); await page.getByRole('button', { name: /^Acciones de cupón/ }).first().click();
  await expect(page.getByRole('menuitem', { name: 'Anular cupón' })).toHaveCount(0); await page.getByRole('menuitem', { name: 'Ver detalle' }).click(); await expect(page.getByRole('dialog').getByText('Motivo', { exact: false }).first()).toBeVisible();
});
test('anular un lote: dice cuántos cupones son antes de confirmar', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/precarga-cupones/1/detalle'); const main = page.getByRole('main'); await main.getByRole('button', { name: 'Acciones de cupón PRE-001-0030' }).click(); await page.getByRole('menuitem', { name: 'Anular todo el lote' }).click();
  const ask = page.getByRole('alertdialog'); await expect(ask).toContainText(/50 cupones del lote «cupones-ampliacion\.xlsx.*de 5 beneficios/); await expectAccessible(page); await ask.getByRole('textbox').fill('Archivo equivocado'); await ask.getByRole('button', { name: 'Anular 50 cupones' }).click();
  await expect(page.getByText('Se anularon 50 cupones').first()).toBeVisible(); await expect(main.locator('dl > div', { hasText: 'Anulados' }).locator('dd')).toHaveText('11');
});
test('campaña sin fecha de fin: el campo queda en su sitio y no se muestra «Válido hasta»', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/lista/2'); const end = page.getByLabel('Fin de campaña').first(); await end.scrollIntoViewIfNeeded(); const y = (await end.boundingBox())!.y;
  await page.getByRole('switch', { name: 'Sin fecha de fin' }).click(); await expect(end).toBeDisabled(); expect(Math.abs((await end.boundingBox())!.y - y)).toBeLessThanOrEqual(1); await expectAccessible(page);
  await page.getByRole('button', { name: 'Vista previa' }).click(); await expect(page.locator('[data-preview=detail]')).toContainText('Stock'); await expect(page.locator('[data-preview=detail]')).not.toContainText('Válido hasta'); await page.keyboard.press('Escape');
});
test('Marketing no ve la opción de anular', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/cupones-un-solo-uso?f.situacion=disponible&vista=tabla');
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
  const box = page.getByRole('combobox', { name: /buscar|búsqueda/i }); await box.fill('00000240'); await expect(page.getByRole('option', { name: /Participantes · / })).toBeVisible();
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
  await login(page, 'Administrador', '/reportes/canjes');
  for (const u of ['canjes', 'beneficios-visitados', 'eventos']) {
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
test('Canjes: una sola tabla con la hora y el tipo, y la dirección anterior lleva a ella', async ({ page }) => {
  await login(page, 'Administrador', '/reportes/beneficios-canjeados'); await expect(page).toHaveURL(/reportes\/canjes/); const main = page.getByRole('main'); const row = main.getByRole('row').nth(1);
  await expect(main.getByRole('columnheader', { name: 'Tipo de beneficio' })).toHaveCount(1); await expect(row).toContainText(/\d\d:\d\d/);
  await page.goto('/reportes/canjes?f.tipoBeneficio=2x1'); await expect(page.getByText('Tipo de beneficio: 2x1').first()).toBeVisible(); await expect(row).toContainText('2x1'); await expectAccessible(page);
});
test('reporte de eventos: solo consulta, y sale del menú de Reportes', async ({ page }) => {
  await login(page, 'Administrador', '/reportes/visitas'); await expect(h1(page)).toHaveText('Ingresos a la plataforma'); await page.getByRole('navigation', { name: /principal/i }).getByRole('link', { name: 'Inscripciones a eventos', exact: true }).click(); await expect(h1(page)).toHaveText('Inscripciones a eventos');
  const main = page.getByRole('main'); await expect(page.getByRole('group', { name: 'Totales del resultado' }).locator('dd')).toHaveCount(4); await main.getByRole('row').nth(1).getByRole('button', { name: /^Acciones/ }).click(); await expect(page.getByRole('menuitem', { name: 'Ver detalle' })).toBeVisible(); await expect(page.getByRole('menuitem', { name: /Anular/ })).toHaveCount(0);
});
test('el menú tiene una opción por sección y las cargas se abren desde su listado', async ({ page }) => {
  await login(page, 'Administrador', '/participantes/lista'); const nav = page.getByRole('navigation', { name: /principal/i });
  for (const g of ['Beneficios', 'Cupones', 'Contenidos', 'Reportes', 'Seguridad', 'Configuración']) await nav.getByRole('button', { name: g, exact: true }).click();
  await expect(nav.getByRole('link')).toHaveCount(29); // Dashboard y 27 opciones
  await page.getByRole('link', { name: 'Importar Excel' }).click(); await expect(h1(page)).toHaveText('Importar participantes'); await expect(nav.getByRole('link', { name: 'Participantes', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.goto('/beneficios/lista'); await page.getByRole('button', { name: 'Importar' }).click(); await page.getByRole('menuitem', { name: 'Cargar imágenes' }).click();
  await expect(h1(page)).toHaveText('Imágenes de beneficios'); await expect(page).toHaveURL(/beneficios\/lista\/imagenes$/);
  for (const [old, now] of [['/beneficios/carga-imagenes', /lista\/imagenes$/], ['/participantes/importar', /participantes\/lista\/importar$/]] as const) { await page.goto(old); await expect(page).toHaveURL(now); }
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
  const contents = main.getByRole('button', { name: /^Contenidos/ }); await expect(contents).toContainText('6 de 6 con acceso'); await expect(page.locator('[inert]').getByRole('switch', { includeHidden: true })).toHaveCount(32);
  await contents.click(); const quick = page.getByRole('group', { name: 'Acceso rápido a Contenidos' }); await quick.getByRole('button', { name: 'Todo' }).click(); await expect(quick.getByRole('button', { name: 'Todo' })).toHaveAttribute('aria-pressed', 'true'); await expect(contents).toContainText('6 de 6 · Acceso completo');
  await quick.getByRole('button', { name: 'Solo ver' }).click(); await expect(contents).toContainText('6 de 6 · Solo ver'); await expectAccessible(page);
  await page.getByRole('switch', { name: /Banners del slider/ }).click(); await expect(contents).toContainText('5 de 6 con acceso'); await expect(quick.locator('[aria-pressed=true]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Guardar cambios' }).click(); await expect(page).toHaveURL(/seguridad\/roles(\?.*)?$/);
  await page.goto('/seguridad/roles/2'); await expect(contents).toContainText('5 de 6 con acceso');
});
test('editar un beneficio tiene índice y marca la sección elegida', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 800 }); await login(page, 'Administrador', '/beneficios/lista/1');
  const index = page.getByRole('navigation', { name: 'Secciones' }); await expect(index.getByRole('link')).toHaveCount(9);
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
test('relacionados: cada módulo va en su tarjeta, con miniaturas y el estado inactivo a la vista', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/catalogos?ficha=1'); const sheet = page.getByRole('dialog'); await sheet.getByRole('tab', { name: 'Relacionados' }).click();
  await expect(sheet.getByRole('region', { name: 'Beneficios' }).locator('app-image')).toHaveCount(5); await expect(sheet.getByRole('region', { name: 'VIN' }).locator('app-image')).toHaveCount(0); await expectAccessible(page);
});
test('ficha: los datos van en tarjetas por tema', async ({ page }) => {
  await login(page, 'Administrador', '/reportes/canjes?ficha=300'); const sheet = page.getByRole('dialog');
  for (const [name, text] of [['Beneficio', 'Promoción'], ['Canje', 'Código cupón'], ['Participante', 'Nro. documento']]) await expect(sheet.getByRole('region', { name, exact: true })).toContainText(text);
  await expectAccessible(page);
});
test('completar beneficios: se descarga, se llena y se sube el mismo Excel', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/lista?f.informacion=incompleta'); await page.getByRole('link', { name: 'Importar Excel' }).click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar incompletos' }).click()]);
  const up = (buffer: Buffer) => page.locator('input[type=file]').setInputFiles({ name: 'incompletos.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer });
  // El mismo archivo, sin llenar: se lee bien y no hay nada que guardar.
  await up(readFileSync((await file.path())!)); await expect(page.getByText('2 sin cambios', { exact: true })).toBeVisible(); await expect(page.getByRole('button', { name: /^Guardar/ })).toHaveCount(0); await page.getByRole('button', { name: 'Quitar archivo' }).click();
  await up(Buffer.from(toXlsx([['ID beneficio *', 'Condiciones'], [14, 'Un cupón por persona.'], [18, '']]))); await expect(page.getByText('1 con cambios, 1 sin cambios')).toBeVisible(); await expectAccessible(page);
  await page.getByRole('button', { name: 'Guardar 1 fila' }).click(); await expect(page.getByText('1 actualizado, 1 sin cambios')).toBeVisible();
  await page.getByRole('link', { name: 'Ver incompletos' }).click(); await page.goto('/beneficios/lista?ficha=14'); await expect(page.getByRole('dialog')).toContainText('Un cupón por persona.'); await expect(page.getByRole('dialog').getByText('Imagen del beneficio.', { exact: true })).toBeVisible();
});
test('importar beneficios: un solo acceso, que también ofrece los incompletos', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/lista'); await page.getByRole('button', { name: 'Importar', exact: true }).click(); await expect(page.getByRole('menuitem')).toHaveText(['Importar Excel', 'Cargar imágenes']);
  await page.getByRole('menuitem', { name: 'Importar Excel' }).click(); const pending = page.getByRole('button', { name: /^Descargar incompletos \(\d+\)$/ }); await expect(pending).toBeVisible(); await expect(page.getByRole('main')).toContainText('Datos por completar'); await expectAccessible(page);
  const file = page.waitForEvent('download'); await pending.click(); expect((await file).suggestedFilename()).toMatch(/\.xlsx$/);
});
test('los listados que hablan de un beneficio o una marca muestran su imagen', async ({ page }) => {
  await login(page, 'Administrador', '/reportes/canjes'); const main = page.getByRole('main');
  for (const url of ['/reportes/canjes', '/reportes/beneficios-visitados', '/reportes/cupones-reutilizables', '/beneficios/cupones-un-solo-uso', '/beneficios/beneficios-reutilizables']) for (const vista of ['tabla', 'tarjetas']) {
    await page.goto(`${url}?vista=${vista}`); await expect(main.locator('app-image img').first(), `${url} ${vista}`).toBeVisible();
  }
});
test('«Imagen» en Columnas oculta la foto de la primera columna, y no hay otra columna igual', async ({ page }) => {
  await login(page, 'Administrador', '/reportes/cupones-reutilizables?vista=tabla'); const main = page.getByRole('main'); const photos = main.locator('td app-image'); await expect(photos.first()).toBeVisible();
  const toggle = async () => { await page.getByRole('button', { name: 'Columnas' }).click(); const box = page.getByRole('checkbox', { name: 'Imagen', exact: true }); await expect(box).toHaveCount(1); await box.click(); await page.keyboard.press('Escape'); };
  await toggle(); await expect(photos).toHaveCount(0); await expect(page.getByRole('columnheader', { name: 'Imagen', exact: true })).toHaveCount(0);
  await page.reload(); await expect(main.getByRole('row').nth(1)).toBeVisible(); await expect(photos).toHaveCount(0);
  await toggle(); await expect(photos.first()).toBeVisible(); await expect(page.getByRole('columnheader', { name: 'Imagen', exact: true })).toHaveCount(0);
});
test('Columnas: cada casilla controla el dato donde se ve; si su celda se oculta, pasa a su columna', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/locales?vista=tabla'); const main = page.getByRole('main'); const first = main.getByRole('row').nth(1).getByRole('cell').nth(1); await expect(first.locator('app-image')).toBeVisible(); await expect(first.getByRole('link')).toBeVisible();
  // El panel tarda un instante en irse: abrirlo de nuevo antes deja dos a la vez.
  const close = async () => { await page.keyboard.press('Escape'); await expect(page.getByRole('checkbox', { name: 'Zona', exact: true })).toHaveCount(0); };
  const set = async (...names: string[]) => { await page.getByRole('button', { name: 'Columnas' }).click(); for (const n of names) await page.getByRole('checkbox', { name: n, exact: true }).click(); await close(); };
  const header = (name: string) => page.getByRole('columnheader', { name: new RegExp('^' + name) });
  await page.getByRole('button', { name: 'Columnas' }).click(); await expect(page.getByRole('checkbox', { name: 'Marca', exact: true })).toBeChecked(); await expect(page.getByRole('checkbox', { name: 'Zona', exact: true })).toBeChecked(); await expectAccessible(page); await close();
  await set('Marca'); await expect(first.getByRole('link')).toHaveCount(0); await expect(header('Marca')).toHaveCount(0);
  await expect(header('Zona')).toHaveCount(0); await set('Dirección'); await expect(header('Dirección')).toHaveCount(0); await expect(header('Zona')).toBeVisible();
  await page.reload(); await expect(header('Zona')).toBeVisible(); await expect(first.getByRole('link')).toHaveCount(0);
  await set('Marca', 'Dirección'); await expect(first.getByRole('link')).toBeVisible(); await expect(header('Dirección')).toBeVisible(); await expect(header('Zona')).toHaveCount(0);
});
test('intentos de ingreso: dice quién es, abre su ficha ahí mismo y distingue a quien no está registrado', async ({ page }) => {
  await login(page, 'Administrador', '/reportes/intentos?q=participante060'); const main = page.getByRole('main'); const row = main.getByRole('row').nth(1);
  const name = row.getByRole('button', { name: /^\p{Lu}\p{L}+ \p{Lu}\p{L}+$/u }).first(); await expect(name).toBeVisible(); await expect(row).toContainText('participante060');
  const who = await name.innerText(); await name.click(); await expect(page.getByRole('dialog')).toContainText(who); await expect(page).toHaveURL(/\/reportes\/intentos.*ficha=.*participantes/); await expectAccessible(page);
  await page.goto('/reportes/intentos?q=' + encodeURIComponent(who)); await expect(main.getByRole('row').filter({ hasText: 'participante060' })).toHaveCount(1);
  await page.goto('/reportes/intentos?vista=tarjetas&q=admin'); await expect(main.locator('zc-card')).toHaveCount(1); await expect(main.locator('zc-card')).toContainText('Usuario no registrado'); await expectAccessible(page);
});
test('local: se registra con dirección, punto en el mapa y horario como texto libre', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/locales/registrar'); const next = page.getByRole('button', { name: 'Siguiente' });
  await page.getByRole('textbox', { name: /^Nombre del local/ }).fill('Local de prueba'); await pick(page, 'Marca', 'Spa Serena'); await page.getByRole('textbox', { name: /^Teléfono/ }).fill('987654321'); await page.getByRole('textbox', { name: /^Horario/ }).fill('Lun y mar: 10 a 9'); await next.click();
  await pick(page, 'Departamento', 'Lima'); await pick(page, 'Provincia', 'Lima'); await pick(page, 'Distrito', 'Miraflores'); await page.getByRole('textbox', { name: /^Dirección completa/ }).fill('Av. Uno 123');
  const send = page.getByRole('button', { name: 'Registrar local' }); await send.click(); await expect(page.getByText('Marca el punto en el mapa.').first()).toBeVisible(); await expectAccessible(page);
  await page.locator('.leaflet-container').click(); await expect(page.getByText(/Coordenadas: -12\.1/)).toBeVisible(); await send.click();
  await expect(page).toHaveURL(/locales(\?.*)?$/); await page.goto('/beneficios/locales?ficha=34'); const sheet = page.getByRole('dialog');
  for (const x of ['+51 987 654 321', 'Miraflores, Lima', 'Lun y mar: 10 a 9']) await expect(sheet.getByText(x, { exact: true }).first()).toBeVisible();
  await expectAccessible(page);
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
test('configuración: se guarda y define la vigencia de un beneficio nuevo', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/programa'); const save = page.getByRole('button', { name: 'Guardar cambios' });
  await page.getByRole('textbox', { name: /^Color principal/ }).fill('#FFEE00'); await save.click(); await expect(page.getByRole('link', { name: /Color principal: Elige un color más oscuro/ })).toBeVisible(); await expectAccessible(page);
  await page.getByRole('textbox', { name: /^Color principal/ }).fill('#1D4ED8'); await page.getByRole('spinbutton', { name: /^Vigencia inicial/ }).fill('5');
  await page.getByRole('switch', { name: 'Eventos' }).click(); await save.click(); await expect(page.getByText('Se guardó la configuración').first()).toBeVisible();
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
});
test('sorteo: «Ver ganadores» abre los inscritos filtrados', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/eventos?f.situacion=por-sortear'); await page.getByRole('button', { name: 'Acciones de evento Festival de música' }).click(); await page.getByRole('menuitem', { name: 'Realizar sorteo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Realizar sorteo' }); await dialog.getByRole('button', { name: 'Realizar sorteo' }).click(); await dialog.getByRole('link', { name: 'Ver ganadores' }).click();
  await expect(h1(page)).toHaveText('Inscritos'); await expect(page).toHaveURL(/f\.situacion=ganador/); await expect(page.getByRole('row')).toHaveCount(16); await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('evento: la modalidad define qué datos se piden', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/eventos/1'); await expect(page.getByRole('spinbutton', { name: /^Ganadores/ })).toHaveValue('20'); await expect(page.getByRole('spinbutton', { name: /^Entradas disponibles/ })).toHaveCount(0);
  await page.goto('/beneficios/eventos/6'); await expect(page.getByRole('spinbutton', { name: /^Entradas disponibles/ })).toHaveValue('40'); await expect(page.getByRole('spinbutton', { name: /^Ganadores/ })).toHaveCount(0);
  await page.goto('/beneficios/eventos/registrar'); const form = page.getByRole('main'); await expect(form.getByText('En otra página')).toHaveCount(0);
  await page.goto('/beneficios/eventos/2'); const radios = (name: string) => page.getByRole('radiogroup', { name }).getByRole('radio');
  await expect(radios('Modalidad')).toHaveCount(2); await expect(radios('Modalidad').first()).toHaveAccessibleName(/^Entrada directa/); await expect(radios('Formato de la entrada')).toHaveCount(3); await expect(radios('Formato de la entrada').last()).toHaveAccessibleName(/^Código/);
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
  await pick(page, 'Tipo de beneficio', 'Gratis o regalo'); await expect(main.getByText('GRATIS', { exact: true })).toBeVisible(); await expect(main.getByRole('textbox', { name: /^Precio con descuento/ })).toBeDisabled();
});
test('beneficio: se elige dónde se usa, por departamento, y los departamentos se calculan', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/lista/registrar'); await pick(page, 'Marca', 'Hotel Costa Clara'); const by = page.getByRole('group', { name: 'Elegir por departamento' });
  await expect(page.getByText('Por sus locales aparece en Lima y Arequipa.')).toBeVisible(); await by.getByRole('button', { name: /^Arequipa/ }).click(); await expect(by.getByRole('button', { name: /^Arequipa/ })).toHaveAttribute('aria-pressed', 'true'); await expect(page.getByText('Por sus locales aparece en Arequipa.')).toBeVisible();
  await choose1(page, '¿Dónde se usa', 'En línea'); await expect(by).toHaveCount(0); await choose1(page, 'En línea, ¿hasta', 'Solo algunos departamentos'); await expect(page.getByRole('combobox', { name: /^Departamentos en línea/ })).toBeVisible(); await expectAccessible(page);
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
test('carga de imágenes: una tabla dice cómo nombrar cada archivo y su medida', async ({ page }) => {
  await login(page, 'Marketing', '/administracion/banners'); await page.goto('/administracion/banners/imagenes'); const table = page.getByRole('table', { name: 'Ejemplo con el ID 125 o con el nombre' });
  await expect(table.getByRole('row', { name: /125\.jpg.* Imagen 1600 × 700 px/ })).toBeVisible(); await expectAccessible(page);
  await page.setViewportSize({ width: 375, height: 812 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test('ficha de evento: con tres botones, ninguno se corta en celular', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 }); await login(page, 'Administrador', '/beneficios/eventos?ficha=3'); const sheet = page.getByRole('dialog', { name: /Festival/ }); await expect(sheet.getByRole('button', { name: 'Realizar sorteo' })).toBeVisible();
  for (const b of [sheet.getByRole('link', { name: 'Ver página completa' }), sheet.getByRole('link', { name: 'Editar evento' }), sheet.getByRole('button', { name: 'Realizar sorteo' })]) expect(await b.evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
});
test('carga de imágenes: una muy pequeña se rechaza al revisar', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/lista'); await page.goto('/beneficios/carga-imagenes'); await expect(page.getByRole('main')).toContainText('16:10');
  await page.locator('input[type=file]').first().setInputFiles([{ name: '1.png', mimeType: 'image/png', buffer: png(300, 200) }, { name: '2-detalle.png', mimeType: 'image/png', buffer: PNG }]); await expect(page.getByRole('heading', { name: 'Por resolver 1' })).toBeVisible(); await expect(page.getByRole('heading', { name: 'Asignadas 1' })).toBeVisible(); await expect(page.getByRole('main')).toContainText('se vería borrosa');
});
test('marca: su página reúne datos y listados, y vuelve al listado filtrado', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas?q=brasa'); await page.getByRole('cell').getByRole('link', { name: 'Brasa Norte', exact: true }).click();
  await expect(page).toHaveURL(/marcas\/2\/detalle\?q=brasa/); await expect(h1(page)).toHaveText('Brasa Norte'); const main = page.getByRole('main'); await expect(main.getByText('Gastronomía')).toHaveCount(1); await expect(page.getByRole('tab')).toHaveText([/^General/, /^Locales/, /^Beneficios/, /^Canjes/]);
  await expect(main.getByRole('term').filter({ hasText: /^(Beneficios|Locales)$/ })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Locales' }).click(); await expect(page).toHaveURL(/tab=locales/); await expect(page.getByText('2 locales')).toBeVisible(); await expectAccessible(page);
  await page.getByRole('link', { name: 'Miraflores', exact: true }).click(); await expect(page.getByRole('dialog', { name: /Miraflores/ })).toBeVisible(); await expect(page).toHaveURL(/ficha=locales\.\d+/);
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0); await expect(page).toHaveURL(/detalle\?q=brasa&tab=locales$/);
});
test('marca: se edita en el panel, sobre su página', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/marcas/2/detalle?tab=locales'); await page.getByRole('link', { name: 'Editar marca' }).click(); await expect(page).toHaveURL(/detalle\/editar\/datos\?tab=locales$/);
  const panel = page.getByRole('dialog', { name: 'Editar datos de la marca' }); await expectAccessible(page); await panel.getByRole('textbox', { name: /^Nombre de marca/ }).fill('Brasa Sur'); await panel.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(panel).toHaveCount(0); await expect(page).toHaveURL(/marcas\/2\/detalle\?tab=locales$/); await expect(h1(page)).toHaveText('Brasa Sur'); await expect(page.getByText('2 locales')).toBeVisible();
});
test('marca: registrar un local desde su página la trae elegida y vuelve a ella', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas/2/detalle');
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
  await page.goto('/beneficios/marcas/2/detalle/editar/datos'); await expect(page.getByText('No tienes acceso a esta página')).toBeVisible();
});
test('menú: en cada grupo va primero lo que se usa más seguido', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas'); const nav = page.getByRole('navigation', { name: /principal/i });
  for (const [group, options] of [['Beneficios', ['Beneficios', 'Marcas', 'Locales', 'Categorías', 'Segmentos']], ['Contenidos', ['Banners del slider', 'Banners en bloque', 'Eventos', 'Preguntas frecuentes']], ['Reportes', ['Canjes', 'Reutilizables generados', 'Beneficios visitados', 'Ingresos a la plataforma', 'Resumen por evento', 'Inscripciones a eventos', 'Registros', 'Intentos de ingreso']]] as const) {
    const button = nav.getByRole('button', { name: group, exact: true }); if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
    await expect(nav.getByRole('link', { name: options.at(-1)!, exact: true })).toBeVisible();
    const all = (await nav.getByRole('link').allInnerTexts()).map(t => t.trim()); const from = all.indexOf(options[0]); expect(all.slice(from, from + options.length)).toEqual([...options]);
  }
});
test('Inscritos dice de dónde se abre y permite volver', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/eventos');
  for (const [parent, path, child] of [['Eventos', '/beneficios/eventos', 'Inscritos']] as const) {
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
test('tarjetas: logo de la marca en Locales, iniciales en personas', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/locales?vista=tarjetas'); const cards = page.locator('main zc-card');
  await expect(cards.filter({ hasText: 'Hotel Costa Clara' }).first().locator('img[src*="logo-hotel-costa-clara"]')).toBeVisible(); await expect(cards.filter({ hasText: 'Clínica Sauce' }).first().getByText('CS', { exact: true })).toBeVisible();
  await page.goto('/seguridad/usuarios?vista=tarjetas'); await expect(cards.filter({ hasText: 'Alex Rivas' }).getByText('AR', { exact: true })).toBeVisible(); await expect(cards.filter({ hasText: 'Alex Rivas' }).getByRole('term')).toHaveText(['Rol', 'Último ingreso']);
  await page.goto('/participantes/lista?vista=tarjetas'); await expect(cards.first()).toContainText('Doc.'); await expect(cards.first()).not.toContainText('VIN'); await expectAccessible(page);
  await page.goto('/beneficios/inscripciones?vista=tarjetas'); await expect(cards.first().getByRole('term')).toHaveText(['Código', 'Acompañantes']); await expect(cards.first().getByText(/^EV-/)).toHaveCount(1); await expect(cards.first()).not.toContainText(/^\s*EV-/);
});
test('en celular, una lista que se abre dentro de un panel no lo mueve, y las confirmaciones no dejan un hueco', async ({ page }) => {
  await page.setViewportSize({ width: 450, height: 640 }); await login(page, 'Administrador', '/beneficios/marcas'); await page.getByRole('button', { name: /^Filtros/ }).click(); const sheet = page.getByRole('dialog', { name: 'Filtros' });
  for (const name of [/^Categoría/, /^Estado/]) {
    await sheet.evaluate(el => { const w = window as any; w.moved = 0; const run = () => { w.moved = Math.max(w.moved, el.scrollLeft); w.raf = requestAnimationFrame(run); }; run(); });
    await sheet.getByRole('combobox', { name }).click(); await expect(page.locator('zc-panel').getByRole('option').first()).toBeInViewport(); await page.waitForTimeout(400);
    expect(await page.evaluate(() => { cancelAnimationFrame((window as any).raf); return (window as any).moved; })).toBe(0); await page.locator('zc-panel').getByRole('button').first().click(); await expect(page.locator('zc-panel')).toHaveCount(0);
  }
  await page.goto('/beneficios/marcas/2/detalle/editar/datos'); const form = page.getByRole('dialog').first(); await form.getByRole('textbox', { name: /^Nombre de marca/ }).fill('Otra marca'); await form.getByRole('button', { name: 'Cerrar' }).click();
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
test('evento: el masivo tiene la pestaña de inscritos y no la de invitados, y Consulta no puede cambiar nada', async ({ page }) => {
  await login(page, 'Consulta', '/beneficios/eventos/2/detalle'); await expect(h1(page)).toHaveText('Carrera 10K por la ciudad'); await expect(page.getByRole('tab', { name: /^Inscritos/ })).toBeVisible(); await expect(page.getByRole('tab', { name: /^Invitados/ })).toHaveCount(0); await expect(page.getByRole('tab', { name: 'General' })).toBeVisible(); await expect(page.getByRole('link', { name: /^Editar/ })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Desactivar' })).toHaveCount(0);
  await page.goto('/beneficios/eventos/3/detalle?tab=inscritos'); await expect(page.getByRole('button', { name: 'Realizar sorteo' })).toHaveCount(0); await page.getByRole('main').getByRole('row').nth(1).getByRole('link').first().click(); await expect(page.getByRole('dialog').getByRole('link', { name: 'Ir a Inscritos' })).toBeVisible(); await expect(page.getByRole('dialog').getByRole('button', { name: /^Anular/ })).toHaveCount(0);
});
test('participante: su página reúne contacto, actividad, canjes, visitas y eventos', async ({ page }) => {
  await login(page, 'Administrador', '/participantes/lista?q=00000031'); const main = page.getByRole('main'); await main.getByRole('link', { name: /Francis/ }).first().click(); await expect(page).toHaveURL(/lista\/31\/detalle/); await expect(h1(page)).toHaveText('Francis Benites');
  await expect(page.getByRole('tab')).toHaveText(['General', 'Canjes', 'Visitas', 'Eventos']); await expect(main.getByRole('list', { name: 'Actividad más reciente' }).getByRole('listitem')).toHaveCount(10); await expect(main.getByText('Visitas acumuladas')).toHaveCount(0); await expect(page.getByRole('link', { name: /^Editar/ })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Canjes' }).click(); await expect(main).toContainText(/CUP-\d{6}/); await page.getByRole('tab', { name: 'Visitas' }).click(); await expect(main.getByRole('columnheader', { name: 'Visitado en' })).toBeVisible(); await expect(main.getByRole('row').nth(1)).toContainText(/[A-Z][a-z]+\s+20\d\d/);
  await page.getByRole('tab', { name: 'Eventos' }).click(); await expect(main.getByRole('heading', { name: 'Eventos en los que se inscribió' })).toBeVisible(); await expect(main).toContainText('Concierto al aire libre'); await expectAccessible(page);
  await main.getByRole('button', { name: 'Desactivar' }).click(); await page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: /^Desactivar/ }).click(); await expect(main.getByText('Inactivo', { exact: true })).toBeVisible(); await expect(main.getByRole('button', { name: 'Activar', exact: true })).toBeVisible();
});
test('participante: desde un evento se llega a su página, y Consulta no puede desactivarlo', async ({ page }) => {
  await login(page, 'Consulta', '/beneficios/eventos/3/detalle?tab=inscritos'); await page.getByRole('main').getByRole('row').nth(1).getByRole('link').first().click(); const sheet = page.getByRole('dialog'); await sheet.locator('dd').getByRole('link').first().click();
  await page.goto('/participantes/lista/31/detalle'); await expect(h1(page)).toHaveText('Francis Benites'); await expect(page.getByRole('button', { name: 'Desactivar' })).toHaveCount(0);
});
test('fechas: el calendario no deja elegir días pasados y el error espera a salir del campo', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/eventos/registrar'); const field = page.locator('zc-datetime-field').first(); const open = field.locator('zc-date-field button');
  await open.click(); const sheet = page.locator('zc-panel'); const today = sheet.locator('[aria-current="date"]'); await expect(today).toBeEnabled();
  const now = (await today.getAttribute('data-day'))!; for (const d of await sheet.locator('[data-day]').all()) { const day = (await d.getAttribute('data-day'))!; expect([day, await d.isDisabled()]).toEqual([day, day < now]); }
  expect(Math.round((await today.boundingBox())!.height)).toBeGreaterThanOrEqual(44); await expect(field.locator('[aria-invalid="true"]')).toHaveCount(0); await expectAccessible(page);
  await today.click(); await expect(field.locator('[aria-invalid="true"]')).toHaveCount(0);
  await field.locator('zc-date-field input').fill('01/01/2020'); await field.locator('zc-time-field input').fill('10:00'); await page.getByRole('textbox', { name: /^Lugar/ }).click(); await expect(page.getByText('Elige una fecha y hora futuras.')).toBeVisible();
});
test('mapa: «Usar mi ubicación» está sobre el mapa', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/eventos/registrar'); const map = page.locator('zc-geo-map .zc-mapa'); const use = page.getByRole('button', { name: 'Usar mi ubicación' });
  for (const width of [1280, 375]) { await page.setViewportSize({ width, height: 800 }); await use.scrollIntoViewIfNeeded(); const m = (await map.boundingBox())!; const b = (await use.boundingBox())!; expect(b.y).toBeGreaterThan(m.y); expect(b.y + b.height).toBeLessThan(m.y + m.height); expect(b.x + b.width).toBeLessThan(m.x + m.width); }
  await page.context().grantPermissions(['geolocation']); await page.context().setGeolocation({ latitude: -12.05, longitude: -77.04 }); const lat = page.getByRole('textbox', { name: /^Latitud/ }); await expect(lat).toBeHidden(); await use.click(); await expect(page.locator('zc-location-picker')).toContainText(/-12[.,]05/);
  const typeBtn = page.getByRole('button', { name: /^(Escribir|Ocultar) coordenadas$/ }); await expect(typeBtn).toHaveAttribute('aria-expanded', 'false'); await expect(typeBtn).toHaveText('Escribir coordenadas'); await typeBtn.click(); await expect(typeBtn).toHaveAttribute('aria-expanded', 'true'); await expect(typeBtn).toHaveText('Ocultar coordenadas'); await expect(lat).toBeVisible(); await expect(lat).toHaveValue(/-12[.,]05/); await map.evaluate(e => e.scrollIntoView({ block: 'center' })); await expectAccessible(page);
});
test('usuario nuevo: queda invitado, se ve su correo y se puede reenviar', async ({ page }) => {
  await login(page, 'Administrador', '/seguridad/usuarios/registrar');
  await page.getByLabel('Nombre completo').fill('Ariel Campos'); await page.getByLabel('Correo').fill('ariel.campos@example.com');
  await page.getByRole('combobox', { name: 'Rol' }).last().click(); await page.getByRole('option', { name: 'Marketing' }).click();
  await page.getByRole('button', { name: 'Registrar usuario' }).click();
  const mail = page.getByRole('dialog', { name: 'Invitación' }); await expect(mail).toContainText('ariel.campos@example.com'); await expect(mail).toContainText('Alex Rivas te invitó al panel de administración de Toyota Beneficios con el rol Marketing.');
  await expectAccessible(page);
  await mail.getByRole('button', { name: 'Reenviar invitación' }).click(); await expect(mail.getByRole('status')).toContainText('Se envió de nuevo'); await expect(mail.getByRole('button', { name: 'Reenviada' })).toBeDisabled();
  await mail.getByRole('button', { name: 'Cerrar', exact: true }).last().click(); await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('row', { name: /Ariel Campos/ })).toContainText('Invitado');
  await page.goto('/seguridad/usuarios?f.invitacion=pendiente'); await expect(page.getByText('2 de 6 usuarios').first()).toBeVisible();
  await page.getByRole('button', { name: /^Acciones de usuario Ariel Campos/ }).click(); await expect(page.getByRole('menuitem', { name: 'Reenviar invitación' })).toBeVisible();
  await page.goto('/seguridad/usuarios'); await page.getByRole('button', { name: /^Acciones de usuario Alex Rivas/ }).click(); await expect(page.getByRole('menuitem', { name: 'Reenviar invitación' })).toHaveCount(0);
});
test('el mapa dice de qué sitio viene: sin eso, OpenStreetMap lo bloquea', async ({ page }) => {
  await login(page, 'Administrador'); const tile = page.waitForRequest(/tile\.openstreetmap\.org/); await page.goto('/beneficios/locales/1');
  // Solo el dominio: la página que se está viendo no se comparte.
  expect((await (await tile).allHeaders())['referer']).toBe(new URL('/', page.url()).href);
});
test('un beneficio sin stock vuelve solo al subir el límite de su cupón', async ({ page }) => {
  await login(page, 'Administrador', '/dashboard'); await page.getByRole('link', { name: /2 beneficios activos sin stock/ }).click(); await expect(page.getByText('2 de 26 beneficios').first()).toBeVisible();
  await page.goto('/beneficios/lista?ficha=23'); const sheet = page.getByRole('dialog'); await expect(sheet).toContainText('Sus cupones reutilizables llegaron a su límite'); await expect(sheet).toContainText('Quedan 0 cupones');
  await page.goto('/beneficios/beneficios-reutilizables?f.beneficioId=23&vista=tabla'); await page.getByRole('button', { name: /^Acciones de cupón/ }).first().click(); await page.getByRole('menuitem', { name: 'Editar cupón' }).click();
  const box = page.getByRole('dialog').getByRole('spinbutton'); await box.fill('90'); await expect(page.getByRole('dialog')).toContainText('Ya se usó 100 veces'); await page.getByRole('button', { name: 'Guardar cambios' }).click(); await expect(box).toHaveAttribute('aria-invalid', 'true'); await expectAccessible(page);
  await box.fill('120'); await expect(page.getByRole('dialog')).toContainText('Quedarán 20'); await page.getByRole('button', { name: 'Guardar cambios' }).click(); await expect(page.getByText(/^Se guardó «USO-023/).first()).toBeVisible(); await expect(page.getByText('100 de 120')).toBeVisible();
  await page.goto('/beneficios/lista?ficha=23'); await expect(sheet).toContainText('Quedan 20 cupones'); await expect(sheet.getByText('Sin stock')).toHaveCount(0);
});
test('cupones de un solo uso: se abren por beneficio, se filtran y se anulan ahí mismo', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/precarga-cupones?vista=tabla'); await expect(page.getByText('6 beneficios').first()).toBeVisible();
  await page.getByRole('link', { name: 'Noche extra en la playa' }).first().click(); await expect(page).toHaveURL(/precarga-cupones\/11\/detalle/); const main = page.getByRole('main'); await expect(main.getByText('30 cupones')).toBeVisible();
  await main.getByRole('combobox', { name: 'Situación' }).click(); await page.getByRole('option', { name: 'Disponible' }).click(); await expect(main.getByText('21 cupones')).toBeVisible();
  await main.getByRole('link', { name: /^PRE-011/ }).first().click(); await page.getByRole('dialog').getByRole('button', { name: 'Anular cupón' }).click();
  const ask = page.getByRole('alertdialog'); await ask.getByRole('textbox').fill('Lote repetido'); await ask.getByRole('button', { name: 'Anular', exact: true }).click(); await expect(main.getByText('20 cupones')).toBeVisible();
});
test('cupones de un beneficio: cifras, búsqueda, selección y descarga sin salir de su página', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/precarga-cupones/1/detalle'); const main = page.getByRole('main'); const url = page.url();
  await expect(main.getByRole('link', { name: /^Ver todo/ })).toHaveCount(0); const figure = (label: string) => main.locator('dl > div', { hasText: label }).locator('dd'); await expect(figure('Anulados')).toHaveText('1'); await expectAccessible(page);
  await main.getByRole('searchbox', { name: 'Buscar cupones' }).fill('0029'); await expect(main.getByText('1 cupón', { exact: true })).toBeVisible(); await main.getByRole('searchbox').fill('no-existe'); await main.getByRole('button', { name: 'Limpiar filtros' }).click(); await expect(main.getByText('30 cupones')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Seleccionar cupón PRE-001-0029' }).click(); await page.getByRole('checkbox', { name: 'Seleccionar cupón PRE-001-0028' }).click(); await expect(page.getByRole('region', { name: 'Acciones masivas' })).toBeVisible(); await expectAccessible(page);
  const file = page.waitForEvent('download'); await main.getByRole('button', { name: 'Descargar', exact: true }).click(); expect((await file).suggestedFilename()).toMatch(/\.xlsx$/);
  await main.getByRole('button', { name: 'Anular', exact: true }).click(); const ask = page.getByRole('alertdialog'); await ask.getByRole('textbox').fill('Lote repetido'); await ask.getByRole('button', { name: 'Anular', exact: true }).click();
  await expect(page.getByText('Se anularon 2 cupones').first()).toBeVisible(); await expect(figure('Anulados')).toHaveText('3'); await expect(figure('Disponibles')).toHaveText('18'); expect(page.url()).toBe(url);
  await main.getByRole('link', { name: 'Ver beneficio' }).click(); await expect(page.getByRole('dialog').getByText('Detalle de beneficio')).toBeVisible();
});
test('cupones de un beneficio en celular: una fila por cupón, se eligen y se anulan', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 }); await login(page, 'Administrador', '/beneficios/precarga-cupones/1/detalle'); const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Seleccionar cupones' }).click(); await main.getByRole('checkbox', { name: 'Seleccionar cupón PRE-001-0030' }).click(); await expect(page.getByRole('region', { name: 'Acciones masivas' })).toBeVisible(); await expectAccessible(page);
  await main.getByRole('button', { name: 'Seleccionar cupones' }).click(); await main.getByRole('button', { name: 'Acciones de cupón PRE-001-0030' }).click(); await page.getByRole('menuitem', { name: 'Anular cupón' }).click();
  await page.getByRole('alertdialog').getByRole('textbox').fill('Repetido'); await page.getByRole('alertdialog').getByRole('button', { name: 'Anular', exact: true }).click(); await expect(main.getByRole('listitem').filter({ hasText: 'PRE-001-0030' })).toContainText('Anulado');
});
test('Consulta ve los cupones de un beneficio, pero no los anula', async ({ page }) => {
  await login(page, 'Consulta', '/beneficios/precarga-cupones/1/detalle'); const main = page.getByRole('main'); await main.getByRole('button', { name: /^Acciones de cupón/ }).first().click();
  await expect(page.getByRole('menuitem', { name: 'Ver detalle' })).toBeVisible(); await expect(page.getByRole('menuitem', { name: 'Anular cupón' })).toHaveCount(0);
});
test('reporte de cupones reutilizables: se filtra por marca y se descarga', async ({ page }) => {
  await login(page, 'Consulta', '/reportes/cupones-reutilizables?vista=tabla'); await expect(page.getByText('Cupones generados')).toBeVisible();
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: /Descargar/ }).first().click(); expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);
});
test('un solo Excel crea y actualiza: descarga lo filtrado, muestra el antes y el después, y guarda', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/marcas/2/detalle'); const id = 2; const before = (await h1(page).textContent())!.trim();
  await page.goto('/beneficios/marcas?f.estado=1'); await page.getByRole('button', { name: 'Importar' }).click(); await page.getByRole('menuitem', { name: 'Importar Excel' }).click(); await expect(h1(page)).toHaveText('Importar marcas');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar los filtrados' }).click()]);
  expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
  await page.locator('input[type=file]').setInputFiles({ name: 'marcas.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(toXlsx([['ID', 'Nombre marca *', 'ID categoría *'], [id, before + ' Lima', ''], ['', 'Marca del Excel', 1], [9999, 'No existe', 1]])) });
  await expect(page.getByText('1 nuevo, 1 con cambios, 1 con errores')).toBeVisible(); const table = page.getByRole('table', { name: /Qué cambia/ }); await expect(table.getByRole('row', { name: new RegExp(before + ' Lima') })).toContainText('Nombre marca'); await expectAccessible(page);
  await page.getByRole('button', { name: 'Guardar 2 filas' }).click(); await expect(page.getByText('1 creado, 1 actualizado, 1 con errores')).toBeVisible();
  await page.goto('/beneficios/marcas?ficha=' + id); await expect(page.getByRole('dialog').getByText(before + ' Lima').first()).toBeVisible();
  // La dirección anterior de «Completar» sigue sirviendo.
  await page.goto('/beneficios/lista/completar'); await expect(page).toHaveURL(/importar\?f\.informacion=incompleta/); await expect(page.getByRole('button', { name: 'Descargar incompletos' })).toBeVisible();
});

test('evento privado: se eligen invitados, se ve el total y la página muestra a los invitados', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/eventos/6'); const field = page.locator('app-guests-field'); await expect(field).toHaveCount(0);
  await choose1(page, 'Quién puede verlo', 'Privado'); await expect(field.getByRole('status').last()).toContainText('0 personas invitadas');
  await page.getByRole('button', { name: 'Guardar cambios' }).click(); await expect(field.getByRole('alert')).toContainText('Elige al menos un segmento');
  await field.getByPlaceholder(/Busca por nombre/).fill('00000009'); await page.getByRole('option').first().click(); await expect(field.getByRole('list', { name: 'Participantes elegidos' }).getByRole('listitem')).toHaveCount(1); await expect(field.getByPlaceholder(/Busca por nombre/)).toHaveValue('');
  await expect(field).toContainText('1 persona invitada'); await expect(field).toContainText('no están entre los invitados');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Guardar cambios' }).click(); await expect(page).toHaveURL(/eventos(\?.*)?$/); await page.goto('/beneficios/eventos/6/detalle?tab=invitados'); await expect(page.getByRole('tab')).toHaveText([/^General/, /^Invitados e inscritos/]); await expect(page.getByText('Sin invitación').first()).toBeVisible(); await expectAccessible(page);
});
test('banners: cada tipo tiene su módulo, con su medida', async ({ page }) => {
  await login(page, 'Marketing', '/administracion/banners/registrar'); await expect(page.getByRole('dialog', { name: 'Nuevo banner' })).toContainText('Proporción 16:7');
  await page.goto('/administracion/banners-bloque/registrar'); await expect(page.getByRole('dialog', { name: 'Nuevo banner' })).toContainText('Proporción 7:5. Ideal: 1400 × 1000 px.'); await expect(page.getByText('Dónde se muestra')).toHaveCount(0); await expectAccessible(page);
});
test('mapa: el pin y el distrito se siguen, y se puede deshacer', async ({ page }) => {
  await login(page, 'Marketing', '/beneficios/locales/1'); const map = page.getByRole('group', { name: 'Ubicación en el mapa' }); const note = map.locator('div[role="status"]'); const place = page.getByRole('group', { name: 'Departamento, provincia y distrito' });
  await expect(page.getByRole('group', { name: 'Ubicación en el mapa', exact: true })).toHaveCount(1); const link = await map.getByRole('button', { name: 'Escribir coordenadas' }).evaluate(e => { const r = document.createRange(); r.selectNodeContents(e); return Math.round(e.closest('zc-location-picker')!.getBoundingClientRect().right - r.getBoundingClientRect().right); }); expect(link).toBe(0);
  await expect(place).toContainText('Miraflores'); await map.getByRole('button', { name: 'Escribir coordenadas' }).click(); const lat = map.getByRole('textbox', { name: /Latitud/ }); const lng = map.getByRole('textbox', { name: /Longitud/ }); const old = await lat.inputValue();
  await lat.fill('-16.399'); await lng.fill('-71.535'); await expect(place).toContainText('Miraflores'); await lng.press('Tab');
  await expect(note).toContainText('Cambiamos el distrito a Arequipa'); await expect(place).not.toContainText('Miraflores'); await expectAccessible(page);
  await map.getByRole('button', { name: 'Deshacer' }).click(); await expect(place).toContainText('Miraflores'); await expect(note).toHaveText(''); await map.getByRole('button', { name: 'Escribir coordenadas' }).click(); await expect(lat).toHaveValue(old);
});
test('cupón canjeado: la tabla y la ficha dicen quién lo canjeó', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/cupones-un-solo-uso?f.situacion=canjeado'); await expect(page.getByRole('columnheader', { name: 'Lo canjeó' })).toBeVisible();
  await page.goto('/beneficios/cupones-un-solo-uso?ficha=1'); const canje = page.getByRole('dialog').getByRole('region', { name: 'Canje' }); await expect(canje).toContainText('Lo canjeó'); await expect(canje).toContainText('Fecha de canje'); await expectAccessible(page);
});
test('programa: la vista previa muestra bloqueados los beneficios de otros segmentos', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/programa'); await page.getByRole('button', { name: 'Vista previa' }).click(); const sheet = page.getByRole('dialog', { name: 'Vista previa' });
  await expect(sheet.getByRole('list', { name: 'Beneficios' }).getByRole('listitem')).toHaveCount(2); await expect(sheet).not.toContainText('Solo para'); await page.keyboard.press('Escape'); await expect(sheet).toHaveCount(0);
  await choose1(page, 'Beneficios de otros segmentos', 'Se muestra bloqueado'); await page.getByRole('button', { name: 'Vista previa' }).click(); await expect(sheet.getByText(/^Solo para /)).toHaveCount(2); await expectAccessible(page);
});
test('ventanas: el margen de abajo es el mismo que el de los lados', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/catalogos/registrar');
  for (const width of [1280, 800]) {
    await page.setViewportSize({ width, height: 800 }); const box = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!; const modal = page.getByRole('dialog', { name: 'Nuevo segmento' });
    await expect(async () => { const m = await box(modal); const b = await box(modal.getByRole('button', { name: 'Registrar segmento' })); expect(Math.abs((m.y + m.height - b.y - b.height) - (m.x + m.width - b.x - b.width))).toBeLessThanOrEqual(1); }).toPass({ timeout: 5000 });
  }
});
test('formularios: 20 px entre campos, tengan o no mensaje', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 }); await login(page, 'Administrador', '/beneficios/eventos/registrar'); await expect(page.locator('zc-ubigeo-select')).toBeVisible();
  const gaps = await page.evaluate(() => {
    const field = (label: string) => [...document.querySelectorAll('zc-field')].find(f => f.textContent!.trim().startsWith(label))!;
    const end = (f: Element) => Math.max(...[...f.children].filter(c => c.tagName !== 'P' || c.textContent!.trim()).map(c => c.getBoundingClientRect().bottom));
    return [['Título', 'Descripción'], ['Lugar', 'Dirección'], ['Dirección', 'Departamento'], ['Departamento', 'Provincia'], ['Provincia', 'Distrito']].map(([a, b]) => Math.round(field(b).getBoundingClientRect().top - end(field(a))));
  });
  expect(gaps).toEqual([20, 20, 20, 20, 20]);
});

test('el reporte mensual cambia de corte, avisa una fecha que no sirve y se prepara para el PDF en claro', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' }); await page.addInitScript(() => { window.print = () => { (window as any).impreso = { oscuro: document.documentElement.classList.contains('dark'), titulo: document.title }; window.dispatchEvent(new Event('afterprint')); }; });
  await login(page, 'Consulta', '/reportes/mensual'); const total = page.getByRole('region', { name: 'Indicadores acumulados' }); await expect(total).toContainText('Registros con VIN'); const now = await total.innerText();
  const before = page.getByLabel('Comparar con'); const cut = page.getByLabel('Fecha de corte'); const today = await cut.inputValue();
  await before.fill(today); await before.blur(); await expect(page.getByText('Debe ser anterior a la fecha de corte.')).toBeVisible(); expect(await total.innerText()).toBe(now);
  const [d, m, y] = today.split('/').map(Number); const old = new Date(Date.UTC(y, m - 1, d - 60)).toISOString().slice(0, 10); await cut.fill(old.split('-').reverse().join('/')); await cut.blur();
  await expect(page).toHaveURL(new RegExp('corte=' + old)); await expect(async () => expect(await total.innerText()).not.toBe(now)).toPass();
  await page.getByRole('radio', { name: 'Canjes' }).or(page.getByRole('button', { name: 'Canjes', exact: true })).last().click(); await expect(page.getByRole('heading', { name: 'Las marcas más canjeadas' })).toBeVisible();
  await page.getByRole('button', { name: 'Guardar en PDF' }).click(); await expect.poll(() => page.evaluate(() => (window as any).impreso)).toMatchObject({ oscuro: false, titulo: expect.stringContaining(old) });
  await expect(page.locator('html')).toHaveClass(/dark/); await expect(page).toHaveTitle(/Reporte mensual ·/);
});
test('cuentas de prueba: se eligen por dominio y se encuentran en Participantes', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/programa'); const field = page.getByRole('textbox', { name: /^Dominios de correo/ }); await expect(field).toHaveValue('promotick.com, plazapoints.com');
  await field.fill('persona@promotick.com'); await field.press('Tab'); await expect(page.getByText('Escribe solo dominios, separados con comas').first()).toBeVisible(); await expectAccessible(page);
  await field.fill('plazapoints.com'); await page.getByRole('button', { name: 'Guardar cambios' }).click(); await expect(page.getByText('Se guardó la configuración').first()).toBeVisible();
  await page.goto('/participantes/lista?f.prueba=1'); await expect(page.getByText('1 de 240 participantes').first()).toBeVisible(); await expect(page.getByText('Cuenta de prueba: Sí').first()).toBeVisible();
});
test('listas para comunicar: se filtran por motivo, se descargan y llevan al participante', async ({ page }) => {
  await login(page, 'Marketing', '/participantes/comunicar'); await page.goto('/participantes/comunicar?f.motivo=sin-ingresar'); await expect(h1(page)).toHaveText('Listas para comunicar'); const row = page.getByRole('row').nth(1); await expect(row).toContainText('Sin ingresar'); await expectAccessible(page);
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar Excel' }).first().click()]); expect(file.suggestedFilename()).toContain('.xlsx');
  await row.getByRole('button', { name: /^Acciones/ }).click(); await page.getByRole('menuitem', { name: 'Ver detalle' }).click(); const panel = page.getByRole('dialog'); await expect(panel).toContainText('Días transcurridos'); await expectAccessible(page);
  await panel.getByRole('link').first().click(); await expect(page.getByRole('dialog').last()).toContainText('Visitas');
  await page.goto('/participantes/comunicar?f.motivo=sin-vin'); await expect(page.getByRole('row').nth(1)).toContainText('Sin VIN'); await expect(page.getByRole('row').nth(1)).toContainText('Nunca');
});
test('resumen por evento: lleva a sus inscripciones y descarga a sus asistentes', async ({ page }) => {
  await login(page, 'Consulta', '/reportes/por-evento'); await expect(h1(page)).toHaveText('Resumen por evento'); const row = page.getByRole('row', { name: /Encuentro de participantes/ }); await expectAccessible(page);
  await row.getByRole('button', { name: /^Acciones/ }).click(); const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Descargar asistentes' }).click()]); expect(file.suggestedFilename()).toMatch(/asistentes.*encuentro/i);
  const link = row.getByRole('link', { name: /^Inscritos: ver/ }); const n = (await link.innerText()).trim(); await link.click(); await expect(h1(page)).toHaveText('Inscripciones a eventos'); await expect(page).toHaveURL(/f\.eventoId=4/); await expect(page.getByText(new RegExp('^' + n + ' (de \\d+ )?inscripciones')).first()).toBeVisible();
});
test('evento: hora de fin y fechas de publicación e historial', async ({ page }) => {
  await login(page, 'Administrador', '/beneficios/eventos/2/detalle'); await expect(page.getByRole('main')).toContainText('Programado'); await expect(page.getByText('Todavía no se publica')).toBeVisible(); await expect(page.getByRole('main')).toContainText('Pasa al historial'); await expectAccessible(page);
  await page.goto('/beneficios/eventos/2'); const main = page.getByRole('main'); for (const label of ['Empieza', 'Termina', 'Se publica', 'Pasa al historial']) await expect(main).toContainText(label); await expectAccessible(page);
});
test('recomendaciones del reporte mensual: se escriben ahí mismo, avisan antes de perderse y Consulta solo las lee', async ({ page }) => {
  await login(page, 'Marketing', '/reportes/mensual'); const box = page.getByRole('region', { name: 'Recomendaciones' }); const editor = box.getByRole('textbox'); await expect(box).toContainText('Recordar el registro pendiente');
  await box.getByRole('button', { name: 'Editar recomendaciones' }).click(); await expect(editor).toBeFocused(); await expectAccessible(page);
  await editor.fill('Texto a medias'); await box.getByRole('button', { name: 'Cancelar' }).click(); await page.getByRole('button', { name: 'Seguir editando' }).click(); await expect(editor).toContainText('Texto a medias');
  await editor.fill(''); await box.getByRole('button', { name: 'Guardar recomendaciones' }).click(); await expect(box).toContainText('Aún no hay texto para este mes');
  await box.getByRole('button', { name: 'Escribir recomendaciones' }).click(); await box.getByRole('button', { name: /^Empezar con las de/ }).click(); await expect(editor).toContainText('Recordar el registro pendiente');
  await editor.fill('Plan nuevo del mes'); await box.getByRole('button', { name: 'Guardar recomendaciones' }).click(); await expect(box.getByRole('button', { name: 'Editar recomendaciones' })).toBeFocused(); await page.reload(); await expect(box).toContainText('Plan nuevo del mes');
});
test('recomendaciones: Consulta las lee sin poder editarlas', async ({ page }) => {
  await login(page, 'Consulta', '/reportes/mensual'); const box = page.getByRole('region', { name: 'Recomendaciones' }); await expect(box).toContainText('Recordar el registro pendiente'); await expect(box.getByRole('button')).toHaveCount(0);
});
test('el PDF del reporte es un documento aparte que solo existe al imprimir', async ({ page }) => {
  await login(page, 'Marketing', '/reportes/mensual'); const sheet = page.locator('app-report-sheet'); await expect(page.getByRole('region', { name: 'Recomendaciones' })).toBeVisible(); await expect(sheet).toHaveCount(0);
  await page.getByRole('button', { name: 'Editar recomendaciones' }).click(); await page.getByRole('region', { name: 'Recomendaciones' }).getByRole('textbox').fill('Sin guardar');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint'))); await page.emulateMedia({ media: 'print' }); await expect(sheet).toBeVisible(); await expect(sheet).toContainText('Recordar el registro pendiente'); await expect(sheet).not.toContainText('Sin guardar');
  await expect(page.locator('h1:visible')).toHaveCount(1); await expect(sheet.locator('svg polyline')).toHaveCount(4); await expect(page.getByRole('button', { name: 'Guardar recomendaciones' })).toBeHidden(); expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--pie'))).toContain('Generado por Promotick para Toyota · Corte al');
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint'))); await page.emulateMedia({ media: 'screen' }); await expect(sheet).toHaveCount(0); await expect(page.getByRole('region', { name: 'Recomendaciones' }).getByRole('textbox')).toContainText('Sin guardar');
});
test('sin VIN: se filtran en Participantes y se descargan desde su reporte', async ({ page }) => {
  await login(page, 'Administrador', '/participantes/lista?f.conVin=0'); const rows = page.getByRole('main').getByRole('row'); await expect(rows).toHaveCount(4); await expect(rows.nth(1)).toContainText('Sin VIN'); await expectAccessible(page);
  await page.goto('/reportes/participantes?f.conVin=0&f.periodo=2020-01-01~2099-12-31'); await expect(rows).toHaveCount(4); await expect(page.getByRole('button', { name: /Excel/ }).first()).toBeEnabled();
});
test('reporte mensual: la tasa de canje se lee en pantalla y en el PDF', async ({ page }) => {
  await login(page, 'Consulta', '/reportes/mensual'); const line = page.getByText(/canjes en .* visitas a beneficios/); await expect(line).toBeVisible(); await expect(page.getByText('Tasa de canje', { exact: true })).toBeVisible();
  const text = await line.locator('xpath=ancestor::p').innerText(); expect(text).toMatch(/^Tasa de canje \d/); const [canjes, visitas] = text.match(/([\d,]+) canjes en ([\d,]+)/)!.slice(1).map(x => Number(x.replace(/,/g, ''))); expect(text).toContain(`${Math.round((canjes / visitas) * 1000) / 10} %`);
});
test('programa: el límite de cupones se puede contar por cada marca', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/programa'); await expect(page.getByRole('main')).toContainText('Por cada marca');
});

test('usos informados: se importa el reporte de la marca y el canje queda como usado', async ({ page }) => {
  await login(page, 'Administrador', '/reportes/canjes?f.uso=por-confirmar'); const main = page.getByRole('main'); await expect(main.getByText('Por confirmar').first()).toBeVisible();
  const row = main.getByRole('row').nth(1); const code = (await row.innerText()).match(/(CUP|PRE)-[\d-]+/)![0]; const date = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
  await page.goto('/beneficios/usos-de-cupones/importar'); await expect(main.getByRole('heading', { level: 1 })).toHaveText('Importar usos'); await expect(main.getByText('Para el reporte mensual de cada marca')).toBeVisible();
  await main.locator('input[type=file]').setInputFiles({ name: 'marca.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(toXlsx([['Código *', 'Fecha de uso *'], [code, date]])) });
  await expect(main.getByText('1 nuevo')).toBeVisible(); await main.getByRole('button', { name: 'Guardar 1 fila' }).click(); await main.getByRole('link', { name: 'Ver usos informados' }).click(); await page.goto('/beneficios/usos-de-cupones?q=' + code); await expect(main.getByText(code).first()).toBeVisible();
  await page.goto('/reportes/canjes?q=' + code); await expect(main.getByText('Usado', { exact: true }).first()).toBeVisible();
});
test('beneficio: se elige quién valida el cupón y el programa define el plazo del VIN', async ({ page }) => {
  await login(page, 'Administrador', '/administracion/programa'); const main = page.getByRole('main'); await expect(main.getByLabel(/Plazo para completar el VIN/)).toHaveValue('30'); await page.goto('/beneficios/lista/1'); await expect(main.getByRole('radio', { name: /^La marca/ })).toBeChecked(); await main.getByRole('radio', { name: /^Un validador nuestro/ }).check({ force: true }); await expect(main.getByRole('radio', { name: /^Un validador nuestro/ })).toBeChecked();
});
