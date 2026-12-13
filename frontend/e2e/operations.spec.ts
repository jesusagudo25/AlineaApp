import { test, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';
const inboxKey = process.env.ALINEA_TEST_INBOX_KEY;
if (!inboxKey) throw new Error('Isolated development mailbox required.');
test('pagos revisados, historial, saldo a favor y anulación sin duplicar consumo', async ({ page, context, baseURL }, info) => {
  expect(baseURL).toBe('http://127.0.0.1:5178');
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.name));
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Panama', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const phone = info.project.name === 'desktop' ? '+999000000501' : '+999000000502';
  const evidence = '../docs/evidence/phase032b';
  const nav = async (name: string) => page.getByRole('navigation', { name: 'Finanzas', exact: true }).getByRole('button', { name, exact: true }).click();
  const setting = async (name: string) => { await nav('Ajustes'); await page.locator('.settings-row').filter({ hasText: name }).click(); };
  const shot = async (name: string) => {
    await page.evaluate(async () => { await document.fonts.ready; });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `${evidence}/${name}-${info.project.name}.png`, fullPage: false });
  };
  await page.goto('/'); await page.getByRole('button', { name: 'Registrarme', exact: true }).click();
  await page.locator('#phone').fill(phone); const pending = page.waitForResponse(r => r.url().endsWith('/api/auth/otp/request')); await page.locator('#phone').press('Enter');
  const challenge = await (await pending).json() as { challengeId: string };
  const inbox = await context.request.get(`/api/development/sms/${challenge.challengeId}`, { headers: { 'X-Local-Sms-Inbox': inboxKey } }); expect(inbox.status()).toBe(200);
  const code = await inbox.json() as { code: string }; await page.locator('#code').fill(code.code); await page.locator('#code').press('Enter');
  await page.getByRole('button', { name: 'Completar registro', exact: true }).click(); await expect(page.getByTestId('dashboard-balance')).toHaveText('••••••'); await page.getByRole('button', { name: 'Mostrar montos' }).click(); await expect(page.getByTestId('dashboard-balance')).toHaveText('$0.00');
  async function write(path: string, body: object) {
    const csrf = await (await context.request.get('/api/auth/csrf')).json() as { token: string };
    const response = await context.request.post(`/api/finance/${path}`, { headers: { 'X-CSRF-TOKEN': csrf.token }, data: body }); expect(response.status()).toBe(201); return await response.json() as { id: string };
  }
  const bank = await write('banks', { name: 'Banco de ensayo' });
  const account = await write('accounts', { name: 'Cuenta principal', kind: 'bank', bankId: bank.id, openingBalance: '1000.00', currency: 'USD', openingDate: today });
  const category = await write('categories', { name: 'Consumo de ensayo', kind: 'expense' });
  const card = await write('cards', { requestId: crypto.randomUUID(), name: 'Crédito diario', kind: 'credit', openingDate: today, creditLimit: '1000.00', initialDebt: '300.00', closingDay: 20, paymentDay: 5 });
  await write('transactions', { requestId: crypto.randomUUID(), kind: 'expense', cardId: card.id, categoryId: category.id, amount: '120.00', date: today, description: 'Compra de ensayo' });
  async function startPayment(amount: string, description: string) {
    await page.getByRole('button', { name: 'Pagar Crédito diario', exact: true }).click(); await page.getByLabel('Cuenta para operación').selectOption({ label: 'Banco de ensayo · Cuenta principal' });
    await page.getByLabel('Importe de operación (USD)').fill(amount); await page.getByLabel('Descripción de operación').fill(description);
    await page.getByRole('button', { name: 'Revisar pago', exact: true }).click(); await expect(page.getByRole('region', { name: 'Revisión del pago' })).toBeVisible();
  }
  const confirm = async () => { await page.getByRole('button', { name: 'Confirmar pago', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0); await expect(page.getByRole('button', { name: 'Pagar Crédito diario', exact: true })).toBeVisible(); };
  await setting('Tarjetas'); await startPayment('100.00', 'Primer pago'); await confirm();
  await startPayment('100.00', 'Segundo pago legítimo'); await expect(page.getByText(/Hay 1 pago/)).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar pago', exact: true }).click(); await expect(page.getByRole('alert')).toContainText('Confirma los avisos');
  const visualMetrics = await page.evaluate(() => {
    const button = document.querySelector<HTMLButtonElement>('.card-operation-form .primary-button')!;
    const warning = document.querySelector<HTMLElement>('.operation-warning')!;
    return { buttonHeight: button.getBoundingClientRect().height, buttonBackground: getComputedStyle(button).backgroundColor, buttonText: getComputedStyle(button).color,
      warningBackground: getComputedStyle(warning).backgroundColor, warningText: getComputedStyle(warning).color };
  });
  expect(visualMetrics.buttonHeight).toBeGreaterThanOrEqual(48); expect(visualMetrics.buttonBackground).toBe('rgb(3, 81, 171)');
  await shot('pago-similar');
  await page.getByRole('button', { name: 'Revisar pagos relacionados', exact: true }).click(); await expect(page.getByRole('button', { name: 'Detalle Primer pago', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Volver a revisar el pago', exact: true }).click(); await expect(page.getByLabel('Importe de operación (USD)')).toHaveValue('100.00');
  await page.getByRole('button', { name: 'Revisar pago', exact: true }).click(); await page.getByLabel('Confirmo que es otro pago legítimo').check(); await confirm();
  await startPayment('300.00', 'Pago con saldo a favor'); await page.getByLabel('Confirmo el pago con saldo a favor').check(); await confirm();
  await expect(page.getByText('Saldo a favor', { exact: true })).toBeVisible(); await expect(page.locator('.card-amount')).toHaveText('$80.00'); await shot('saldo-a-favor');
  await page.getByRole('button', { name: 'Ver movimientos de Crédito diario', exact: true }).click(); await page.getByRole('button', { name: 'Detalle Pago con saldo a favor', exact: true }).click();
  await page.getByText('Anular movimiento', { exact: true }).click(); await expect(page.getByText(/La deuda de la tarjeta aumentará/)).toBeVisible(); await page.getByLabel('Motivo de anulación').fill('Pago registrado por error'); await shot('anulacion');
  await page.getByRole('button', { name: 'Confirmar anulación', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Detalle Pago con saldo a favor', exact: true })).toContainText('Anulado');
  await shot('historial');
  await page.evaluate(() => document.querySelector('.activity-list')?.scrollIntoView({ block: 'start' })); await shot('historial-operaciones');
  await page.getByRole('button', { name: 'Volver a Tarjetas', exact: true }).click(); await expect(page.locator('.card-amount')).toHaveText('$220.00');
  await page.getByRole('button', { name: 'Editar Crédito diario', exact: true }).click(); await page.getByLabel('Tarjeta activa', { exact: true }).uncheck(); await page.getByRole('button', { name: 'Guardar', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver movimientos de Crédito diario', exact: true }).click(); await expect(page.getByRole('button', { name: 'Detalle Primer pago', exact: true })).toBeVisible();
  await page.locator('.compact-options > summary').filter({ hasText: 'Filtrar actividad' }).click(); await page.getByLabel('Estado del movimiento').selectOption('true'); await page.getByRole('button', { name: 'Aplicar filtros', exact: true }).click();
  await expect(page.locator('.activity-row')).toHaveCount(1); await expect(page.locator('.activity-totals')).toContainText('$0.00'); await shot('tarjeta-inactiva');
  await setting('Compromisos'); await page.getByRole('button', { name: 'Añadir compromiso', exact: true }).click(); await page.getByLabel('Concepto', { exact: true }).fill('Pago previsto de ensayo');
  await page.getByLabel('Categoría prevista').selectOption({ label: 'Consumo de ensayo' }); await page.getByLabel('Importe previsto (USD)').fill('25.00'); await page.getByRole('button', { name: 'Guardar', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: `Realizar Pago previsto de ensayo ${today}`, exact: true }).click(); await page.getByRole('button', { name: 'Confirmar realización', exact: true }).click(); await expect(page.getByRole('dialog')).toHaveCount(0);
  await nav('Actividad'); await expect(page.locator('.activity-totals')).toContainText('$145.00'); await expect(page.locator('.activity-totals')).toContainText('$225.00'); await shot('actividad');
  await nav('Resumen'); await expect(page.getByTestId('dashboard-balance')).toHaveText('$775.00'); await expect(page.getByTestId('dashboard-outflow')).toHaveText('$225.00'); await shot('resumen');
  await nav('Inicio'); await expect(page.getByTestId('dashboard-balance')).toHaveText('$775.00'); expect(await page.getByRole('button', { name: 'Registrar gasto', exact: true }).boundingBox()).not.toBeNull(); await shot('inicio');
  if (info.project.name === 'mobile') { await page.setViewportSize({ width: 320, height: 740 }); await nav('Actividad'); await shot('actividad-compacta'); }
  expect(errors).toEqual([]);
  const finalAccount = await context.request.get(`/api/finance/accounts/${account.id}`); expect(finalAccount.status()).toBe(200);
  expect((await finalAccount.json() as { currentBalance: string }).currentBalance).toBe('775.00');
  writeFileSync(`${evidence}/journey-${info.project.name}.json`, JSON.stringify({ synthetic: true, finalBalance: '775.00', consumption: '145.00', outflow: '225.00', debt: '220.00', pageErrors: errors, visualMetrics, viewport: info.project.name === 'mobile' ? '390x844 + 320x740' : '1440x900' }, null, 2));
});
