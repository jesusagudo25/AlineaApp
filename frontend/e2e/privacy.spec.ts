import { test, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';
const inboxKey = process.env.ALINEA_TEST_INBOX_KEY;
if (!inboxKey) throw new Error('Isolated development mailbox required.');
test('privacidad temporal, cuentas enmascaradas y operaciones 03.2B intactas', async ({ page, context, baseURL }, info) => {
  expect(baseURL).toBe('http://127.0.0.1:5179');
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.name));
  const phone = info.project.name === 'desktop' ? '+999000000601' : '+999000000602';
  const evidence = '../docs/evidence/phase031';
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Panama', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const nav = async (name: string) => page.getByRole('navigation', { name: 'Finanzas', exact: true }).getByRole('button', { name, exact: true }).click();
  const setting = async (name: string) => { await nav('Ajustes'); await page.locator('.settings-row').filter({ hasText: name }).click(); };
  const shot = async (name: string) => { await page.evaluate(async () => { await document.fonts.ready; }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); await page.screenshot({ path: `${evidence}/${name}-${info.project.name}.png`, fullPage: false }); };
  const hidden = async () => {
    expect(await page.evaluate(() => [...document.querySelectorAll('.private-amount')].every(el => el.textContent === '••••••' && el.getAttribute('aria-label') === 'Monto oculto' && !el.getAttribute('title')))).toBe(true);
  };
  await page.goto('/'); await page.getByRole('button', { name: 'Registrarme', exact: true }).click(); await page.locator('#phone').fill(phone);
  const requested = page.waitForResponse(r => r.url().endsWith('/api/auth/otp/request')); await page.locator('#phone').press('Enter');
  const requestedAt = Date.now(), challenge = await (await requested).json() as { challengeId: string };
  async function verify(id: string) {
    const inbox = await context.request.get(`/api/development/sms/${id}`, { headers: { 'X-Local-Sms-Inbox': inboxKey! } }); expect(inbox.status()).toBe(200);
    const code = await inbox.json() as { code: string }; await page.locator('#code').fill(code.code); await page.locator('#code').press('Enter');
  }
  await verify(challenge.challengeId); await page.getByRole('button', { name: 'Completar registro', exact: true }).click(); await expect(page.getByTestId('dashboard-balance')).toContainText('••••••');
  async function write(path: string, body: object) {
    const csrf = await (await context.request.get('/api/auth/csrf')).json() as { token: string };
    const response = await context.request.post(`/api/finance/${path}`, { headers: { 'X-CSRF-TOKEN': csrf.token }, data: body }); expect(response.status()).toBe(201); return await response.json() as { id: string };
  }
  const bank = await write('banks', { name: 'Banco de ensayo' });
  const originalName = 'Principal 0000000012347624';
  const account = await write('accounts', { name: originalName, kind: 'bank', bankId: bank.id, openingBalance: '1000.00', currency: 'USD', openingDate: today });
  await write('accounts', { name: 'Reserva 0000000088882897', kind: 'bank', bankId: bank.id, openingBalance: '100.00', currency: 'USD', openingDate: today });
  const category = await write('categories', { name: 'Consumo de ensayo', kind: 'expense' });
  const card = await write('cards', { requestId: crypto.randomUUID(), name: 'Crédito diario', kind: 'credit', openingDate: today, creditLimit: '1000.00', initialDebt: '300.00', closingDay: 20, paymentDay: 5 });
  await write('transactions', { requestId: crypto.randomUUID(), kind: 'expense', cardId: card.id, categoryId: category.id, amount: '120.00', date: today, description: 'Compra de ensayo' });
  await write('transactions', { requestId: crypto.randomUUID(), kind: 'card_payment', cardId: card.id, accountId: account.id, amount: '100.00', date: today, description: 'Primer pago' });
  await write('commitments', { requestId: crypto.randomUUID(), name: 'Gasto previsto', kind: 'expense', categoryId: category.id, amount: '25.00', frequency: 'once', nextDate: today });
  await nav('Inicio'); await expect(page.locator('.recent-movements li')).toHaveCount(2); await hidden(); await shot('home-hidden');
  const before = await page.locator('.balance-card').boundingBox();
  const toggle = page.getByRole('button', { name: 'Mostrar montos', exact: true }); await toggle.focus(); await page.keyboard.press('Enter');
  await expect(page.getByTestId('dashboard-balance')).toHaveText('$1,000.00'); await expect(page.getByRole('button', { name: 'Ocultar montos' })).toHaveAttribute('aria-pressed', 'true');
  const after = await page.locator('.balance-card').boundingBox(); expect(after?.height).toBe(before?.height); expect(after?.width).toBe(before?.width);
  const eye = await page.getByRole('button', { name: 'Ocultar montos' }).boundingBox(); expect(eye!.height).toBeGreaterThanOrEqual(48); await shot('home-visible');
  await nav('Actividad'); await expect(page.locator('.activity-totals')).toContainText('$100.00'); await page.getByRole('button', { name: 'Ocultar montos' }).click(); await hidden(); await shot('actividad-hidden');
  await nav('Resumen'); await expect(page.getByTestId('dashboard-balance')).toContainText('••••••'); await hidden(); await shot('resumen-hidden');
  await page.getByRole('button', { name: 'Mostrar montos' }).click(); await expect(page.getByTestId('dashboard-outflow')).toHaveText('$100.00'); await shot('resumen-visible'); await page.getByRole('button', { name: 'Ocultar montos' }).click();
  await setting('Cuentas'); await expect(page.getByRole('heading', { name: 'Banco de ensayo · Principal •••• 7624', exact: true })).toBeVisible();
  expect(await page.locator('main').innerHTML()).not.toContain(originalName); await hidden(); await shot('cuentas-hidden');
  await page.getByRole('button', { name: 'Editar Banco de ensayo · Principal •••• 7624', exact: true }).click(); await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue(originalName); await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await nav('Inicio'); await page.getByRole('button', { name: 'Registrar gasto', exact: true }).click(); await page.getByLabel('Importe del gasto').fill('7.50'); await page.getByRole('button', { name: 'Consumo de ensayo', exact: true }).click();
  await page.getByLabel('Medio de pago').selectOption(`account:${account.id}`); await expect(page.getByRole('option', { name: 'Banco de ensayo · Principal •••• 7624', exact: true })).toBeAttached();
  const saved = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/api/finance/transactions')); await page.getByRole('button', { name: 'Guardar gasto', exact: true }).click();
  expect((await saved).request().postDataJSON() as { accountId: string }).toMatchObject({ accountId: account.id }); await expect(page.getByTestId('dashboard-balance')).toContainText('••••••');
  await setting('Tarjetas'); await expect(page.getByRole('heading', { name: 'Crédito diario', exact: true })).toBeVisible(); await hidden(); await shot('tarjetas-hidden');
  await page.getByRole('button', { name: 'Pagar Crédito diario', exact: true }).click(); await page.getByLabel('Cuenta para operación').selectOption(account.id); await page.getByLabel('Importe de operación (USD)').fill('100.00'); await page.getByLabel('Descripción de operación').fill('Otro pago de ensayo');
  await page.getByRole('button', { name: 'Revisar pago', exact: true }).click(); await expect(page.getByText(/Hay 1 pago vigente/)).toBeVisible(); await expect(page.getByRole('region', { name: 'Revisión del pago' })).toContainText('$792.50'); await shot('pago-confirmacion-visible');
  await page.getByLabel('Confirmo que es otro pago legítimo').check(); await page.getByRole('button', { name: 'Confirmar pago', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver movimientos de Crédito diario', exact: true }).click(); await page.getByRole('button', { name: 'Detalle Otro pago de ensayo', exact: true }).click(); await expect(page.locator('.detail-amount')).toHaveText('••••••');
  expect(await page.getByRole('dialog').innerHTML()).not.toContain('100.00'); await page.getByText('Anular movimiento', { exact: true }).click(); await expect(page.getByText(/Al anular este pago/)).toContainText('$100.00');
  await page.getByLabel('Motivo de anulación').fill('Corrección de ensayo'); await shot('anulacion-confirmacion-visible'); await page.getByRole('button', { name: 'Confirmar anulación', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0); await hidden();
  await page.evaluate(() => document.querySelector('.activity-list')?.scrollIntoView({ block: 'start' })); await shot('historial-hidden');
  await setting('Compromisos'); await expect(page.getByRole('button', { name: `Realizar Gasto previsto ${today}`, exact: true })).toBeVisible(); await hidden(); await shot('compromisos-hidden');
  await page.getByRole('button', { name: `Realizar Gasto previsto ${today}`, exact: true }).click(); await expect(page.locator('.detail-amount')).toHaveText('$25.00'); await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await nav('Inicio'); await page.getByRole('button', { name: 'Mostrar montos' }).click(); await expect(page.getByTestId('dashboard-balance')).toHaveText('$992.50'); await page.reload(); await expect(page.getByTestId('dashboard-balance')).toHaveText('••••••'); await hidden();
  if (info.project.name === 'mobile') { await page.setViewportSize({ width: 320, height: 740 }); await shot('home-compact-hidden'); await page.setViewportSize({ width: 390, height: 844 }); }
  await page.getByRole('button', { name: 'Mostrar montos' }).click(); await nav('Ajustes'); await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click(); await page.locator('#phone').waitFor(); await expect(page.locator('.private-amount')).toHaveCount(0);
  const pause = Math.max(0, 61000 - (Date.now() - requestedAt)); if (pause) await page.waitForTimeout(pause);
  await page.locator('#phone').fill(phone); const loginRequest = page.waitForResponse(r => r.url().endsWith('/api/auth/otp/request')); await page.locator('#phone').press('Enter'); const login = await (await loginRequest).json() as { challengeId: string }; await verify(login.challengeId);
  await expect(page.getByTestId('dashboard-balance')).toHaveText('••••••'); await hidden();
  const persisted = await (await context.request.get(`/api/finance/accounts/${account.id}`)).json() as { name: string; currentBalance: string }; expect(persisted.name).toBe(originalName); expect(persisted.currentBalance).toBe('892.50');
  expect(errors).toEqual([]);
  writeFileSync(`${evidence}/journey-${info.project.name}.json`, JSON.stringify({ synthetic: true, hiddenInitially: true, survivesNavigation: true, reloadResets: true, logoutResets: true, unmaskedOperations: ['expense-input', 'payment-review', 'void-confirmation', 'commitment-confirmation', 'authorized-account-editor'], originalAccountIdPreserved: true, originalAccountNamePreserved: true, accountBalance: '892.50', combinedBalance: '992.50', homeCardBefore: before, homeCardAfter: after, eyeControl: eye, pageErrors: errors }, null, 2));
});
