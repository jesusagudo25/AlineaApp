import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { PrivacyProvider, PrivacyToggle, PrivateAmount } from './Privacy';
import { maskAccountName, accountReference } from './account-reference';
import { CatalogApp } from './CatalogApp';
import { TransactionsApp } from './TransactionsApp';
import { QuickMovement } from './QuickMovement';
import { catalogRequest, type Account } from './api';

vi.mock('./api', async original => ({ ...await original<typeof import('./api')>(), catalogRequest: vi.fn() }));
const api = vi.mocked(catalogRequest);
const account: Account = { id: 'original-account-id', name: 'Principal 001234567890', kind: 'bank', bankId: 'bank', currency: 'USD', openingBalance: '1234.56', currentBalance: '1234.56', openingDate: '2026-01-01', openingLocked: true, version: 'v', isActive: true };
const bank = { id: 'bank', name: 'Banco sintético', version: 'v', isActive: true };
const category = { id: 'category', name: 'Consumo', kind: 'expense', isInitial: false, version: 'v', isActive: true };
const payment = { id: 'payment', version: 'v', kind: 'card_payment', accountId: account.id, cardId: 'card', categoryId: null, destinationAccountId: null, amount: '55.55', description: 'Pago de prueba', date: '2026-12-12', isVoided: false };
const ledger = { items: [payment], total: 1, page: 1, pageSize: 10, income: '0.00', expense: '0.00', metrics: { accountExpenses: '0.00', creditPurchases: '0.00', cardPayments: '55.55', outflow: '55.55', internalTransfers: '0.00', transfersSent: '0.00', transfersReceived: '0.00' } };
function respond(path: string): unknown { return path === 'banks' ? [bank] : path === 'accounts' ? [account] : path === 'categories' ? [category] : path === 'cards' ? [] : path.startsWith('transactions?') ? ledger : path === 'transactions/payment' ? { transaction: payment, revisions: [] } : { items: [], actualAvailable: '1234.56', pendingExpenses: '0.00', estimatedAvailable: '1234.56' }; }
beforeEach(() => { api.mockReset(); api.mockImplementation(async path => respond(path)); vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined); });

it('inicia oculto sin cifra, signo o valor accesible en el DOM y permite teclado', () => {
  const view = render(<PrivacyProvider><PrivacyToggle /><PrivateAmount value="1234.56" prefix="−" /></PrivacyProvider>);
  const button = screen.getByRole('button', { name: 'Mostrar montos' }); expect(button).toHaveAttribute('aria-pressed', 'false');
  expect(view.container.innerHTML).not.toContain('1234'); expect(view.container.innerHTML).not.toContain('1,234.56'); expect(view.container.textContent).not.toContain('−');
  expect(screen.getByLabelText('Monto oculto')).not.toHaveAttribute('title'); button.focus(); expect(button).toHaveFocus();
  fireEvent.click(button); expect(screen.getByText('−$1,234.56')).toBeVisible(); expect(button).toHaveAccessibleName('Ocultar montos'); expect(button).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(button); expect(view.container.innerHTML).not.toContain('1,234.56');
});

it('se restablece oculto al desmontar el ámbito de la sesión sin persistencia', () => {
  const ui = <PrivacyProvider><PrivacyToggle /><PrivateAmount value="1234.56" /></PrivacyProvider>;
  const first = render(ui); fireEvent.click(screen.getByRole('button', { name: 'Mostrar montos' })); expect(screen.getByText('$1,234.56')).toBeVisible(); first.unmount();
  const second = render(ui); expect(screen.getByRole('button', { name: 'Mostrar montos' })).toBeVisible(); expect(second.container.innerHTML).not.toContain('1,234.56');
});

it('mantiene visibles solo los importes explícitamente necesarios para una operación', () => {
  const view = render(<PrivacyProvider><PrivateAmount value="1234.56" /><PrivateAmount value="25.00" expose /></PrivacyProvider>);
  expect(screen.getByText('$25.00')).toBeVisible(); expect(view.container.innerHTML).not.toContain('1,234.56');
});

it('enmascara números presentes en alias sin inventar datos ni modificar el original', () => {
  expect(maskAccountName('Principal 001234567890')).toBe('Principal •••• 7890');
  expect(maskAccountName('Reserva 01-23-456-2897')).toBe('Reserva •••• 2897');
  expect(maskAccountName('Ahorro 2026')).toBe('Ahorro 2026'); expect(maskAccountName('Efectivo')).toBe('Efectivo');
  const original = Object.freeze({ ...account }); expect(accountReference(original, [bank], [original])).toBe('Banco sintético · Principal •••• 7890');
  expect(original.name).toBe('Principal 001234567890'); expect(accountReference(original)).not.toContain('Banco sintético');
});

it('distingue cuentas cuyo alias enmascarado y últimos cuatro dígitos coinciden', () => {
  const other = { ...account, id: 'second-id', name: 'Principal 999934567890' };
  const rows = [account, other]; expect(accountReference(account, [bank], rows)).not.toBe(accountReference(other, [bank], rows));
  expect(rows.map(row => row.id)).toEqual(['original-account-id', 'second-id']);
});

it('propaga el estado de Home a Actividad y Resumen y permite ocultar desde allí', async () => {
  const view = render(<CatalogApp onSessionExpired={vi.fn()} />); await screen.findByTestId('dashboard-balance');
  expect(view.container.innerHTML).not.toContain('1,234.56'); fireEvent.click(screen.getByRole('button', { name: 'Mostrar montos' }));
  expect(screen.getByTestId('dashboard-balance')).toHaveTextContent('$1,234.56');
  fireEvent.click(screen.getByRole('button', { name: 'Actividad' })); await screen.findByRole('button', { name: 'Detalle Pago de prueba' });
  expect(screen.getByRole('button', { name: 'Ocultar montos' })).toBeVisible(); expect(screen.getByRole('button', { name: 'Detalle Pago de prueba' })).toHaveTextContent('−$55.55');
  fireEvent.click(screen.getByRole('button', { name: 'Ocultar montos' })); expect(view.container.innerHTML).not.toContain('$55.55');
  fireEvent.click(screen.getByRole('button', { name: 'Resumen' })); await screen.findByTestId('dashboard-balance');
  expect(screen.getByTestId('dashboard-balance')).not.toHaveTextContent('$1,234.56'); expect(screen.getByTestId('dashboard-outflow')).not.toHaveTextContent('$55.55');
});

it('no monta importes de anulación al consultar un detalle oculto; sí al confirmar', async () => {
  const view = render(<PrivacyProvider><TransactionsApp onSessionExpired={vi.fn()} /></PrivacyProvider>);
  fireEvent.click(await screen.findByRole('button', { name: 'Detalle Pago de prueba' })); await screen.findByRole('dialog');
  expect(view.container.innerHTML).not.toContain('55.55'); expect(view.container.innerHTML).not.toContain('001234567890');
  fireEvent.click(screen.getByText('Anular movimiento')); expect(await screen.findByText(/La deuda de la tarjeta aumentará/)).toBeVisible(); expect(screen.getByText(/Al anular este pago/)).toHaveTextContent('$55.55');
});

it('registra con privacidad activa, referencias enmascaradas e identificador original', async () => {
  api.mockImplementation(async path => path === 'accounts' ? [{ ...account, kind: 'cash', bankId: null }] : respond(path));
  render(<PrivacyProvider><QuickMovement onClose={vi.fn()} onSaved={vi.fn()} onSetup={vi.fn()} onSessionExpired={vi.fn()} /></PrivacyProvider>);
  await screen.findByRole('button', { name: 'Consumo' });
  expect(screen.getByRole('option', { name: 'Principal •••• 7890' })).toHaveValue('account:original-account-id');
  fireEvent.change(screen.getByLabelText('Importe del gasto'), { target: { value: '7.50' } }); fireEvent.click(screen.getByRole('button', { name: 'Consumo' }));
  api.mockResolvedValueOnce({ ...payment, kind: 'expense', cardId: null, amount: '7.50', categoryId: 'category' });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar gasto' }));
  await waitFor(() => expect(api.mock.calls.find(call => call[1] === 'POST')?.[2]).toMatchObject({ accountId: 'original-account-id', amount: '7.50' }));
});
