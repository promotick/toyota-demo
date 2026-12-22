import AxeBuilder from '@axe-core/playwright';
import { SCREENS, expect, login, test } from './helpers';

/** Cada pantalla, en cuatro anchos y dos temas: sin desborde horizontal y sin fallas de WCAG 2.2 AA. */
const VIEWS = [{ width: 375, theme: 'light' }, { width: 768, theme: 'dark' }, { width: 1024, theme: 'light' }, { width: 1440, theme: 'dark' }] as const;
const PART = Math.ceil(SCREENS.length / 4);
for (const v of VIEWS) for (const [i, list] of [0, 1, 2, 3].map(n => SCREENS.slice(n * PART, (n + 1) * PART)).entries()) {
  test(`${v.width}px ${v.theme}, parte ${i + 1}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: v.width, height: 900 });
    await page.emulateMedia({ colorScheme: v.theme, reducedMotion: 'reduce' });
    await login(page, 'Administrador');
    for (const url of list) {
      await page.goto(url);
      await expect(page.locator('h1')).toHaveCount(1);
      // Los gráficos se cargan al verse: se recorre la página para revisarlos también.
      await expect(async () => {
        await page.evaluate(async () => { for (let y = 0; y <= document.documentElement.scrollHeight; y += innerHeight / 2) { scrollTo(0, y); await new Promise(r => setTimeout(r, 30)); } scrollTo(0, 0); });
        await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, { timeout: 1000 });
      }).toPass({ timeout: 15000 });
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${url}: desborde`).toBeLessThanOrEqual(0);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect.soft(violations.map(x => `${x.id}: ${x.nodes.slice(0, 2).map(n => n.html.slice(0, 160)).join(' | ')}`), url).toEqual([]);
    }
  });
}
test('el ingreso y la recuperación también cumplen', async ({ page }) => {
  for (const url of ['/ingresar', '/recuperar', '/restablecer?token=demo']) {
    await page.goto(url); await expect(page.locator('h1')).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect.soft(violations.map(x => x.id + x.nodes[0].html.slice(0, 160)), url).toEqual([]);
  }
});
