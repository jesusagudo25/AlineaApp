import { test, expect, type Page } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
function isRecord(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === 'object'; }
const privateConfig: unknown = JSON.parse(readFileSync('../.local/phase02d/runtime.json', 'utf8'));
if (!isRecord(privateConfig) || typeof privateConfig.browser !== 'string' || !privateConfig.browser.includes('Database=alinea02d_browser_') || typeof privateConfig.inboxKey !== 'string') throw new Error('Isolated database and mailbox required.');
const inboxKey = privateConfig.inboxKey;
const evidence = '../docs/evidence/ui-v2';
mkdirSync(evidence, { recursive: true });

test('UI V2: Inicio y gasto real aislado, responsive, vacío y error', async ({ page, baseURL }) => {
  expect(baseURL).toBe('http://127.0.0.1:5174');
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.name));
  await page.goto('/'); await page.getByRole('button', { name: 'Registrarme', exact: true }).click();
  await page.getByLabel('Número de teléfono').fill(process.env.UI_V2_RECAPTURE === '1' ? '+999000000402' : '+999000000401');
  const pending = page.waitForResponse(r => r.url().endsWith('/api/auth/otp/request'));
  await page.getByRole('button', { name: 'Solicitar código', exact: true }).click();
  const request = await pending, challenge: unknown = await request.json();
  expect(request.request().postDataJSON().purpose).toBe('register');
  if (!isRecord(challenge) || typeof challenge.challengeId !== 'string') throw new Error('Invalid challenge.');
  const inbox = await page.request.get(`/api/development/sms/${challenge.challengeId}`, { headers: { 'X-Local-Sms-Inbox': inboxKey } });
  expect(inbox.status()).toBe(200); const otp: unknown = await inbox.json();
  if (!isRecord(otp) || typeof otp.code !== 'string') throw new Error('Invalid mailbox.');
  await page.getByLabel('Código de seis dígitos').fill(otp.code); await page.getByRole('button', { name: 'Verificar código', exact: true }).click();
  await page.getByRole('button', { name: 'Completar registro', exact: true }).click();
  await expect(page.getByTestId('dashboard-balance')).toContainText('$0.00');
  await expect(page.getByRole('button', { name: 'Crear una cuenta', exact: true })).toBeVisible();
  await shot(page, 'inicio-vacio-mobile');
  await page.getByRole('button', { name: 'Registrar gasto', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Configurar categorías' })).toBeVisible();
  await shot(page, 'gasto-vacio-mobile');
  await page.getByRole('button', { name: 'Cerrar registro' }).click();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Panama', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const account = await post(page, 'accounts', { name: 'Principal', kind: 'cash', bankId: null, currency: 'USD', openingBalance: '1500.00', openingDate: today });
  if (typeof account.id !== 'string') throw new Error('Invalid account.');
  const categoryIds: string[] = [];
  for (const name of ['Compras', 'Comida', 'Transporte', 'Hogar', 'Salud', 'Otros']) { const row = await post(page, 'categories', { name, kind: 'expense' }); if (typeof row.id !== 'string') throw new Error('Invalid category.'); categoryIds.push(row.id); }
  for (const [description, amount, categoryId] of [['Supermercado', '42.80', categoryIds[0]], ['Combustible', '30.00', categoryIds[2]], ['Café', '4.50', categoryIds[1]]]) {
    await post(page, 'transactions', { requestId: crypto.randomUUID(), kind: 'expense', accountId: account.id, categoryId, amount, date: today, description });
  }
  await page.reload(); await expect(page.getByTestId('dashboard-balance')).toContainText('$1,422.70');
  const measurements = [];
  for (const [name, width, height] of [['mobile', 390, 844], ['compact', 320, 740], ['desktop', 1440, 900]] as const) {
    await page.setViewportSize({ width, height }); await expect(page.getByTestId('dashboard-balance')).toBeVisible();
    await shot(page, `inicio-${name}`);
    const cta = await page.getByRole('button', { name: 'Registrar gasto', exact: true }).boundingBox();
    expect(cta && cta.y >= 0 && cta.y + cta.height < height - (width < 1100 ? 80 : 0)).toBeTruthy();
    const tokens = await page.locator('.balance-card').evaluate(e => ({ background: getComputedStyle(e).backgroundColor, font: getComputedStyle(e).fontFamily, radius: getComputedStyle(e).borderRadius }));
    expect(tokens.background).toBe('rgb(6, 115, 204)'); expect(tokens.font).toContain('Plus Jakarta Sans');
    await page.getByRole('button', { name: 'Registrar gasto', exact: true }).click();
    await expect(page.getByLabel('Medio de pago')).toHaveValue(`account:${account.id}`);
    await expect(page.getByRole('button', { name: 'Gasto', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByLabel('Importe del gasto').fill('4.50'); await page.getByRole('button', { name: 'Comida', exact: true }).click();
    await expect(page.getByLabel('Concepto / nota (opcional)')).toHaveValue('Comida');
    await shot(page, `nuevo-gasto-${name}`);
    const grid = await page.locator('.category-grid').evaluate(e => getComputedStyle(e).gridTemplateColumns.split(' ').length); expect(grid).toBe(3);
    const save = await page.getByRole('button', { name: 'Guardar gasto', exact: true }).boundingBox();
    expect(save && save.height >= 52).toBeTruthy();
    expect(await page.getByRole('navigation', { name: 'Finanzas' }).count()).toBe(0);
    measurements.push({ name, viewport: { width, height }, cta, save, tokens, categoryColumns: grid });
    if (width === 320) {
      await page.getByLabel('Concepto / nota (opcional)').focus();
      await page.getByLabel('Concepto / nota (opcional)').scrollIntoViewIfNeeded();
      const field = await page.getByLabel('Concepto / nota (opcional)').boundingBox();
      const footer = await page.locator('.quick-save').boundingBox();
      expect(field && footer && field.y + field.height <= footer.y).toBeTruthy();
    }
    await page.getByRole('button', { name: 'Cerrar registro' }).click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Registrar gasto', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 500 });
  await page.getByLabel('Concepto / nota (opcional)').focus(); await page.getByLabel('Concepto / nota (opcional)').scrollIntoViewIfNeeded();
  const reducedField = await page.getByLabel('Concepto / nota (opcional)').boundingBox(), reducedFooter = await page.locator('.quick-save').boundingBox();
  expect(reducedField && reducedFooter && reducedField.y + reducedField.height <= reducedFooter.y).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 844 }); await page.getByRole('button', { name: 'Cerrar registro' }).click();
  // Four principal actions with one unambiguous account: open, amount, category, save.
  await page.getByRole('button', { name: 'Registrar gasto', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Comida', exact: true })).toBeVisible();
  await page.getByLabel('Importe del gasto').fill('4.50'); await page.getByRole('button', { name: 'Comida', exact: true }).click();
  const saved = page.waitForResponse(r => r.url().endsWith('/api/finance/transactions') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Guardar gasto', exact: true }).click(); expect((await saved).status()).toBe(201);
  await expect(page.getByTestId('dashboard-balance')).toContainText('$1,418.20');
  await expect(page.locator('.recent-movements').getByText('Comida', { exact: true })).toBeVisible();
  const server = await page.request.get('/api/finance/transactions?pageSize=20'); const rows: unknown = await server.json();
  expect(isRecord(rows) && Array.isArray(rows.items) && rows.items.filter((v: unknown) => isRecord(v) && v.description === 'Comida' && v.amount === '4.50').length).toBe(1);
  await shot(page, 'gasto-guardado-mobile');
  await page.route('**/api/finance/accounts', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }));
  await page.reload(); await expect(page.getByRole('alert')).toBeVisible(); expect(await page.getByTestId('dashboard-balance').count()).toBe(0);
  await shot(page, 'inicio-error-mobile');
  await page.unroute('**/api/finance/accounts'); await page.getByRole('button', { name: 'Reintentar' }).click(); await expect(page.getByTestId('dashboard-balance')).toContainText('$1,418.20');
  expect(errors).toEqual([]);
  writeFileSync(`${evidence}/geometry.json`, JSON.stringify({ isolated: true, measurements, savedExpense: '4.50', beforeBalance: '1422.70', afterBalance: '1418.20', uniqueSavedMovement: true, pageErrors: errors }, null, 2));
});
async function post(page: Page, path: string, body: unknown): Promise<Record<string, unknown>> {
  const csrf: unknown = await (await page.request.get('/api/auth/csrf')).json(); if (!isRecord(csrf) || typeof csrf.token !== 'string') throw new Error('Invalid CSRF.');
  const response = await page.request.post(`/api/finance/${path}`, { headers: { 'X-CSRF-TOKEN': csrf.token }, data: body }); expect(response.ok()).toBeTruthy();
  const value: unknown = await response.json(); if (!isRecord(value)) throw new Error('Invalid financial response.'); return value;
}
async function shot(page: Page, name: string) {
  await page.evaluate(async () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); window.scrollTo(0, 0); await document.fonts.ready; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `${evidence}/${name}.png`, fullPage: false });
}
