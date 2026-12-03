import { expect, test, type Page } from '@playwright/test';

/** Collect page errors so every test can insist there were none. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

test('boots to the main menu and renders', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.getByRole('dialog', { name: 'Rockfall' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeFocused();
  // The playfield has been drawn: a screenshot of it is not a single flat colour. (Reading a WebGL
  // canvas directly is unreliable across browsers, so decode a screenshot instead.)
  await page.waitForTimeout(500);
  const png = (await page.locator('#game').screenshot()).toString('base64');
  const varied = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 36;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, 64, 36);
    const d = ctx.getImageData(0, 0, 64, 36).data;
    const seen = new Set<number>();
    for (let i = 0; i < d.length; i += 4) seen.add((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!);
    return seen.size;
  }, png);
  expect(varied).toBeGreaterThan(8);
  expect(errors).toEqual([]);
});

test('plays a level with the keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.keyboard.press('Enter'); // Play
  await expect(page.locator('#hLevel')).toHaveText('1-1');
  await page.waitForTimeout(2500); // level intro
  const time = Number(await page.locator('#hTime').textContent());
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(800);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(800);
  await page.keyboard.up('ArrowDown');
  await expect(page.locator('#hScore')).not.toHaveText('');
  await page.keyboard.press('KeyP');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  const paused = await page.locator('#hTime').textContent();
  await page.waitForTimeout(1200);
  await expect(page.locator('#hTime')).toHaveText(paused!);
  expect(Number(paused)).toBeLessThanOrEqual(time);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Paused' })).toBeHidden();
  expect(errors).toEqual([]);
});

test('menus: level select, how to play, settings, controls', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Select level' }).click();
  await expect(page.getByRole('region', { name: 'The Dig Site' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Level 1-1, First Dig/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: /Level 1-2, .*locked/ })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(page.getByRole('dialog', { name: 'How to play' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Controls' }).click();
  await page.getByRole('button', { name: /Light dynamite, Space/ }).click();
  await page.keyboard.press('KeyQ');
  await expect(page.getByRole('button', { name: /Light dynamite, Q/ })).toBeVisible();
  await expect(page.locator('#hint')).toContainText('Q dynamite');
  // Bindings survive a reload.
  await page.reload();
  await expect(page.locator('#hint')).toContainText('Q dynamite');
  expect(errors).toEqual([]);
});

test('level editor opens and play-tests', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Level editor' }).click();
  await expect(page.locator('.editor')).toBeVisible();
  await page.getByRole('button', { name: /Play-test/ }).click();
  await expect(page.locator('#hLevel')).toHaveText('TEST');
  expect(errors).toEqual([]);
});
