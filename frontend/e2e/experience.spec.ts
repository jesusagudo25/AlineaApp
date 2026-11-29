import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
const config: unknown = JSON.parse(readFileSync('../.local/phase02d/runtime.json', 'utf8'));
if (!config || typeof config !== 'object' || !('inboxKey' in config) || typeof config.inboxKey !== 'string') throw new Error('Private local mailbox configuration required.');
const inboxKey = config.inboxKey;

test('inicio real, navegación completa y registro rápido de gasto', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Panama', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [year, month] = today.split('-').map(Number), monthEnd = new Date(Date.UTC(year!, month!, 0)).toISOString().slice(0, 10);
  await register(page, info.project.name === 'desktop' ? '+999000000401' : '+999000000402');
  await expect(page.getByText('Aún no tienes cuentas activas.')).toBeVisible(); await shot(page, info.project.name, 'empty');
  await page.getByRole('button', { name: 'Crear una cuenta', exact: true }).click();
  await page.getByRole('button', { name: 'Añadir cuenta', exact: true }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Cuenta de ensayo'); await page.getByLabel('Saldo inicial (USD)').fill('500.00'); await page.getByLabel('Fecha de apertura').fill(today); await save(page);
  await shot(page, info.project.name, 'accounts');
  await page.getByRole('button', { name: 'Bancos', exact: true }).click();
  await page.getByRole('button', { name: 'Añadir banco', exact: true }).click(); await page.getByLabel('Nombre', { exact: true }).fill('Banco de ensayo'); await save(page); await shot(page, info.project.name, 'banks');
  await page.getByRole('button', { name: 'Categorías', exact: true }).click();
  await page.getByRole('button', { name: 'Añadir categorías iniciales', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Salario', exact: true })).toBeVisible(); await shot(page, info.project.name, 'categories');
  await nav(page, 'Tarjetas'); await page.getByRole('button', { name: 'Añadir tarjeta', exact: true }).click();
  await page.getByLabel('Alias de tarjeta').fill('Crédito de ensayo'); await page.getByLabel('Límite de crédito (USD)').fill('1000.00'); await page.getByLabel('Deuda inicial (USD)').fill('100.00'); await save(page);
  await page.getByRole('button', { name: 'Comprar con Crédito de ensayo', exact: true }).click(); await page.getByLabel('Categoría de compra').selectOption({ label: 'Alimentación' }); await page.getByLabel('Importe de operación (USD)').fill('10.00'); await page.getByLabel('Descripción de operación').fill('Compra de ensayo');
  await page.getByRole('button', { name: 'Registrar operación', exact: true }).click(); await settled(page, 'Operación registrada');
  await page.getByRole('button', { name: 'Pagar Crédito de ensayo', exact: true }).click(); await page.getByLabel('Cuenta para operación').selectOption({ label: 'Cuenta de ensayo' }); await page.getByLabel('Importe de operación (USD)').fill('20.00');
  await page.getByRole('button', { name: 'Registrar operación', exact: true }).click(); await settled(page, 'Operación registrada'); await shot(page, info.project.name, 'cards');
  await nav(page, 'Compromisos');
  for (const [name, kind, amount, category] of [['Servicio previsto', 'expense', '20.00', 'Alimentación'], ['Ingreso futuro', 'income', '1000.00', 'Salario']]) {
    await page.getByRole('button', { name: 'Añadir compromiso', exact: true }).click(); await page.getByLabel('Concepto', { exact: true }).fill(name!); await page.getByLabel('Tipo previsto').selectOption(kind!); await page.getByLabel('Categoría prevista').selectOption({ label: category! }); await page.getByLabel('Importe previsto (USD)').fill(amount!); await page.getByLabel('Próxima fecha').fill(monthEnd); await save(page);
  }
  await shot(page, info.project.name, 'commitments');
  await nav(page, 'Inicio'); await page.getByRole('button', { name: 'Registrar gasto', exact: true }).click();
  await expect(page.getByRole('form', { name: 'Registrar movimiento', exact: true })).toBeVisible(); await expect(page.getByLabel('Tipo de movimiento')).toHaveValue('expense');
  await page.getByRole('button', { name: 'Guardar movimiento', exact: true }).click(); await expect(page.getByRole('alert')).toContainText('Revisa importe');
  await page.getByLabel('Cuenta de origen').selectOption({ label: 'Cuenta de ensayo' }); await page.getByLabel('Categoría del movimiento').selectOption({ label: 'Alimentación' }); await page.getByLabel('Importe (USD)', { exact: true }).fill('25.00'); await page.getByLabel('Descripción', { exact: true }).fill('Gasto rápido de ensayo');
  await shot(page, info.project.name, 'quick-expense');
  const saveMovement = page.getByRole('button', { name: 'Guardar movimiento', exact: true });
  await saveMovement.scrollIntoViewIfNeeded(); await saveMovement.focus(); await expect(saveMovement).toBeFocused();
  if (info.project.name === 'mobile') {
    const box = await saveMovement.boundingBox(), navBox = await page.getByRole('navigation', { name: 'Finanzas', exact: true }).boundingBox();
    expect(box && navBox && box.y + box.height <= navBox.y).toBe(true);
    await page.screenshot({ path: '../docs/evidence/phase02e/quick-expense-save-mobile.png', maskColor: '#dce3dd', mask: [page.locator('.session-header p')] });
  }
  await page.getByRole('button', { name: 'Guardar movimiento', exact: true }).click(); await settled(page, 'Movimiento guardado.');
  await page.getByRole('button', { name: 'Nuevo movimiento', exact: true }).click(); await page.getByLabel('Cuenta de origen').selectOption({ label: 'Cuenta de ensayo' }); await page.getByLabel('Categoría del movimiento').selectOption({ label: 'Salario' }); await page.getByLabel('Importe (USD)', { exact: true }).fill('50.00'); await page.getByLabel('Descripción', { exact: true }).fill('Ingreso de ensayo');
  await page.getByRole('button', { name: 'Guardar movimiento', exact: true }).click(); await settled(page, 'Movimiento guardado.'); await shot(page, info.project.name, 'movements');
  await nav(page, 'Inicio'); await expect(page.getByTestId('dashboard-balance')).toContainText('$505.00');
  await expect(page.getByTestId('dashboard-income')).toContainText('$50.00'); await expect(page.getByTestId('dashboard-expense')).toContainText('$35.00'); await expect(page.getByTestId('dashboard-estimate')).toContainText('$485.00');
  await expect(page.getByText('Crédito disponible', { exact: true })).toBeVisible(); await expect(page.getByText('$910.00', { exact: true })).toBeVisible();
  await expect(page.getByText('Gasto rápido de ensayo', { exact: true })).toBeVisible(); await expect(page.getByText('Servicio previsto', { exact: true })).toBeVisible(); await shot(page, info.project.name, 'dashboard');
  await page.screenshot({ path: `../docs/evidence/phase02e/dashboard-full-${info.project.name}.png`, fullPage: true, maskColor: '#dce3dd', mask: [page.locator('.session-header p')] });
  // Per-period totals change; current balance and independently queried recent movements remain current.
  await page.getByLabel('Desde', { exact: true }).fill('2020-01-01'); await page.getByLabel('Hasta', { exact: true }).fill('2020-01-31'); await page.getByRole('button', { name: 'Consultar período' }).click();
  await expect(page.getByTestId('dashboard-income')).toContainText('$0.00'); await expect(page.getByTestId('dashboard-expense')).toContainText('$0.00'); await expect(page.getByTestId('dashboard-balance')).toContainText('$505.00');
  await expect(page.getByText('Gasto rápido de ensayo', { exact: true })).toBeVisible();
  await page.route('**/api/finance/cards', route => route.abort()); await page.getByRole('button', { name: 'Actualizar', exact: true }).click(); await expect(page.getByRole('alert')).toBeVisible(); await expect(page.getByTestId('dashboard-balance')).toHaveCount(0);
  await shot(page, info.project.name, 'dashboard-error');
  await page.unroute('**/api/finance/cards'); await page.getByRole('button', { name: 'Reintentar', exact: true }).click(); await expect(page.getByTestId('dashboard-balance')).toContainText('$505.00');
  if (info.project.name === 'mobile') {
    await page.setViewportSize({ width: 320, height: 740 }); await nav(page, 'Inicio'); await expect(page.getByTestId('dashboard-expense')).toContainText('$35.00'); await shot(page, 'compact', 'dashboard');
    await page.getByRole('button', { name: 'Registrar gasto', exact: true }).click(); await expect(page.getByLabel('Tipo de movimiento')).toHaveValue('expense'); await shot(page, 'compact', 'quick-expense');
    await nav(page, 'Cuentas'); await page.getByRole('button', { name: 'Bancos', exact: true }).click(); await shot(page, 'compact', 'banks');
    await page.getByRole('button', { name: 'Categorías', exact: true }).click(); await shot(page, 'compact', 'categories');
    await nav(page, 'Tarjetas'); await expect(page.getByRole('heading', { name: 'Crédito de ensayo', exact: true })).toBeVisible(); await shot(page, 'compact', 'cards');
    await nav(page, 'Compromisos'); await expect(page.getByRole('heading', { name: 'Programaciones', exact: true })).toBeVisible(); await shot(page, 'compact', 'commitments');
  }
  expect(errors).toEqual([]);
});
async function nav(page: Page, name: string) { await page.getByRole('navigation', { name: 'Finanzas', exact: true }).getByRole('button', { name, exact: true }).click(); }
async function settled(page: Page, text: string) { await expect(page.getByRole('status').filter({ hasText: text })).toBeVisible(); await expect(page.getByRole('status').filter({ hasText: /^Cargando/ })).toHaveCount(0); }
async function save(page: Page) { await page.getByRole('button', { name: 'Guardar', exact: true }).click(); await settled(page, 'Cambios guardados.'); }
async function shot(page: Page, project: string, name: string) {
  await expect(page.getByRole('status').filter({ hasText: /^Cargando/ })).toHaveCount(0);
  await page.evaluate(async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    document.querySelector('main')?.scrollTo(0, 0); window.scrollTo(0, 0);
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const targets = await page.getByRole('navigation', { name: 'Finanzas', exact: true }).getByRole('button').evaluateAll(buttons => buttons.map(button => { const box = button.getBoundingClientRect(); return { width: box.width, height: box.height }; }));
  expect(targets.every(box => box.width >= 44 && box.height >= 44)).toBe(true);
  await page.screenshot({ path: `../docs/evidence/phase02e/${name}-${project}.png`, fullPage: false, maskColor: '#dce3dd', mask: [page.locator('.session-header p')] });
}
async function register(page: Page, phone: string) {
  await page.goto('/'); await page.getByRole('button', { name: 'Registrarme', exact: true }).click(); await page.getByLabel('Número de teléfono').fill(phone);
  const pending = page.waitForResponse(response => response.url().endsWith('/api/auth/otp/request'));
  await page.getByRole('button', { name: 'Solicitar código' }).click(); const challenge: unknown = await (await pending).json();
  if (!challenge || typeof challenge !== 'object' || !('challengeId' in challenge) || typeof challenge.challengeId !== 'string') throw new Error('Invalid local challenge.');
  const inbox = await page.request.get(`/api/development/sms/${challenge.challengeId}`, { headers: { 'X-Local-Sms-Inbox': inboxKey } });
  if (!inbox.ok()) throw new Error('Local mailbox unavailable.'); const result: unknown = await inbox.json();
  if (!result || typeof result !== 'object' || !('code' in result) || typeof result.code !== 'string') throw new Error('Invalid local code.');
  await page.getByLabel('Código de seis dígitos').fill(result.code); await page.getByRole('button', { name: 'Verificar código', exact: true }).click(); await page.getByRole('button', { name: 'Completar registro', exact: true }).click();
}
