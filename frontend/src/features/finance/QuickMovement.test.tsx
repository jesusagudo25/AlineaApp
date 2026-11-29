import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { QuickMovement } from './QuickMovement';
import { catalogRequest } from './api';
vi.mock('./api', async original => ({ ...await original<typeof import('./api')>(), catalogRequest: vi.fn() }));
const api = vi.mocked(catalogRequest);
const account = { id: 'account', name: 'Efectivo', kind: 'cash', bankId: null, currency: 'USD', openingBalance: '100.00', currentBalance: '100.00', openingDate: '2026-01-01', openingLocked: false, version: 'v', isActive: true };
const category = { id: 'category', name: 'Café', kind: 'expense', isInitial: false, version: 'v', isActive: true };
const card = { id: 'credit', version: 'v', name: 'Crédito', kind: 'credit', accountId: null, openingDate: '2026-01-01', creditLimit: '500.00', initialDebt: '0.00', currentDebt: '0.00', availableCredit: '500.00', closingDay: 20, paymentDay: 5, openingLocked: false, isActive: true };
function read(path: string) { return path === 'accounts' ? [account] : path === 'categories' ? [category] : []; }
beforeEach(() => { api.mockReset(); api.mockImplementation(async path => read(path)); });
function open(saved = vi.fn()) { render(<QuickMovement onClose={vi.fn()} onSaved={saved} onSetup={vi.fn()} onSessionExpired={vi.fn()} />); return saved; }
async function fill() { await screen.findByRole('button', { name: 'Café' }); fireEvent.change(screen.getByLabelText('Importe del gasto'), { target: { value: '4,50' } }); fireEvent.click(screen.getByRole('button', { name: 'Café' })); }
it('conserva clave tras fallo, bloquea doble envío y no confirma un contrato inválido', async () => {
  const saved = open(); await fill();
  api.mockRejectedValueOnce(new TypeError('timeout'));
  fireEvent.click(screen.getByRole('button', { name: 'Guardar gasto' })); await screen.findByRole('alert');
  const first = api.mock.calls.find(c => c[1] === 'POST')![2] as { requestId: string };
  let done: (v: unknown) => void = () => undefined;
  api.mockImplementationOnce(() => new Promise(resolve => { done = resolve; }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardar gasto' }));
  expect(screen.getByRole('button', { name: 'Guardando…' })).toBeDisabled();
  expect(api.mock.calls.filter(c => c[1] === 'POST').at(-1)![2]).toMatchObject({ requestId: first.requestId, amount: '4.50', description: 'Café', accountId: 'account', cardId: null });
  done({}); await screen.findByRole('alert'); expect(saved).not.toHaveBeenCalled();
});
it('no preselecciona un pago ambiguo y envía crédito sin cuenta de efectivo', async () => {
  api.mockImplementation(async path => path === 'cards' ? [card] : read(path)); const saved = open(); await fill();
  expect(screen.getByLabelText('Medio de pago')).toHaveValue('');
  fireEvent.click(screen.getByRole('button', { name: 'Guardar gasto' })); await screen.findByRole('alert'); expect(api.mock.calls.some(c => c[1] === 'POST')).toBe(false);
  fireEvent.change(screen.getByLabelText('Medio de pago'), { target: { value: 'card:credit' } });
  api.mockResolvedValueOnce({ id: 'movement', version: 'v', kind: 'expense', accountId: null, cardId: 'credit', destinationAccountId: null, categoryId: 'category', amount: '4.50', date: '2026-11-29', description: 'Café', isVoided: false });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar gasto' }));
  await waitFor(() => expect(saved).toHaveBeenCalledWith('expense'));
  expect(api.mock.calls.filter(c => c[1] === 'POST').at(-1)![2]).toMatchObject({ accountId: null, cardId: 'credit', amount: '4.50' });
});
