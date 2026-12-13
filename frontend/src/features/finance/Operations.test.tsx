import { renderWithVisibleAmounts as render } from './privacy-test-utils';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { catalogRequest } from './api';
import { PlanningApp } from './PlanningApp';
import { TransactionsApp } from './TransactionsApp';
import { Dashboard } from './Dashboard';
import { history } from './transactions-api';
import { paymentReview } from './planning-api';

vi.mock('./api', async original => ({ ...await original<typeof import('./api')>(), catalogRequest: vi.fn() }));
const api = vi.mocked(catalogRequest);
const account = { id: 'account', name: 'Cuenta', kind: 'bank', bankId: 'bank', currency: 'USD', openingBalance: '1000.00', currentBalance: '900.00', openingDate: '2026-01-01', openingLocked: true, version: 'v', isActive: true };
const card = { id: 'card', version: 'v', name: 'Crédito', kind: 'credit', accountId: null, openingDate: '2026-01-01', creditLimit: '1000.00', initialDebt: '300.00', currentDebt: '-80.00', availableCredit: '1080.00', closingDay: 20, paymentDay: 5, openingLocked: true, isActive: true };
const metrics = { accountExpenses: '20.00', creditPurchases: '120.00', cardPayments: '100.00', outflow: '120.00', internalTransfers: '30.00', transfersSent: '30.00', transfersReceived: '0.00' };
const ledger = { items: [], total: 0, page: 1, pageSize: 10, income: '200.00', expense: '140.00', metrics };
const review = { amount: '100.00', date: '2026-12-12', cardId: 'card', accountId: 'account', accountBalanceAfterPayment: '-10.00', debtAfterPayment: '-80.00', availableCreditAfterPayment: '1080.00', isOverpayment: true, leavesAccountNegative: true, similarPaymentCount: 1, similarPayments: [{ id: 'previous', amount: '100.00', date: '2026-12-12', description: 'Pago anterior' }] };
function respond(path: string): unknown {
  return path === 'banks' ? [] : path === 'accounts' ? [account] : path === 'cards' ? [card] : path === 'categories' ? [] : path.includes('payment-review?') ? review : path.startsWith('transactions?') ? ledger : { items: [], actualAvailable: '900.00', pendingExpenses: '0.00', estimatedAvailable: '900.00' };
}
beforeEach(() => { api.mockReset(); api.mockImplementation(async path => respond(path)); });

it('conserva respuestas antiguas y rechaza métricas o revisiones nuevas corruptas', () => {
  expect(history({ ...ledger, metrics: undefined }).metrics).toBeUndefined();
  expect(history(ledger).metrics?.outflow).toBe('120.00');
  expect(() => history({ ...ledger, metrics: { ...metrics, outflow: 120 } })).toThrow();
  expect(() => paymentReview({ ...review, similarPaymentCount: -1 })).toThrow();
  expect(() => paymentReview({ ...review, debtAfterPayment: 'NaN' })).toThrow();
});

it('filtra tarjeta, cuenta y estado desde servidor y separa transferencias de consumo y salidas', async () => {
  render(<TransactionsApp onSessionExpired={vi.fn()} initialFilters={{ cardId: 'card', accountId: 'account', isVoided: 'false' }} />);
  await screen.findByText('Gastos de consumo');
  expect(api.mock.calls.some(c => c[0].includes('cardId=card') && c[0].includes('accountId=account') && c[0].includes('isVoided=false'))).toBe(true);
  fireEvent.click(screen.getByText('Cómo se mueve tu dinero'));
  expect(screen.getByText('Transferencias enviadas')).toBeVisible(); expect(screen.getByText('Transferencias recibidas')).toBeVisible();
  expect(screen.getByText('Salidas de dinero').parentElement).toHaveTextContent('$120.00');
});

it('ofrece historial para tarjeta inactiva y representa saldo a favor sin signo de deuda', async () => {
  api.mockImplementation(async path => path === 'cards' ? [{ ...card, isActive: false }] : respond(path));
  render(<PlanningApp mode="cards" onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('Saldo a favor')).toBeVisible(); expect(screen.getByText('$80.00')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Pagar Crédito' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Ver movimientos de Crédito' }));
  await waitFor(() => expect(api.mock.calls.some(c => c[0].includes('cardId=card'))).toBe(true));
  expect(await screen.findByRole('button', { name: 'Volver a Tarjetas' })).toBeVisible();
});

it('revisa antes de pagar, exige aceptar avisos, bloquea envíos y conserva clave tras fallo', async () => {
  render(<PlanningApp mode="cards" onSessionExpired={vi.fn()} />); await screen.findByText('Saldo a favor');
  fireEvent.click(screen.getByRole('button', { name: 'Pagar Crédito' }));
  fireEvent.change(screen.getByLabelText('Cuenta para operación'), { target: { value: 'account' } });
  fireEvent.change(screen.getByLabelText('Importe de operación (USD)'), { target: { value: '100.00' } });
  fireEvent.click(screen.getByRole('button', { name: 'Revisar pago' }));
  await screen.findByRole('region', { name: 'Revisión del pago' }); expect(api.mock.calls.filter(c => c[1] === 'POST')).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar pago' })); expect(screen.getByRole('alert')).toHaveTextContent('Confirma los avisos');
  fireEvent.click(screen.getByLabelText('Confirmo que es otro pago legítimo')); fireEvent.click(screen.getByLabelText('Confirmo el pago con saldo a favor')); fireEvent.click(screen.getByLabelText('Confirmo el pago con cuenta en negativo'));
  let reject: (value: unknown) => void = () => undefined;
  api.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar pago' })); expect(screen.getByRole('button', { name: 'Guardando…' })).toBeDisabled();
  reject(new TypeError('timeout')); await screen.findByText(/Tus datos se conservan/);
  const first = api.mock.calls.find(c => c[1] === 'POST')![2] as { requestId: string };
  api.mockResolvedValueOnce({}); fireEvent.click(screen.getByRole('button', { name: 'Confirmar pago' })); await screen.findByText('Pago de tarjeta registrado.');
  const writes = api.mock.calls.filter(c => c[1] === 'POST'); expect(writes).toHaveLength(2); expect((writes[1]![2] as { requestId: string }).requestId).toBe(first.requestId);
});

it('permite revisar pagos relacionados y vuelve al borrador exigiendo nueva revisión', async () => {
  render(<PlanningApp mode="cards" onSessionExpired={vi.fn()} />); await screen.findByText('Saldo a favor');
  fireEvent.click(screen.getByRole('button', { name: 'Pagar Crédito' })); fireEvent.change(screen.getByLabelText('Cuenta para operación'), { target: { value: 'account' } }); fireEvent.change(screen.getByLabelText('Importe de operación (USD)'), { target: { value: '100.00' } });
  fireEvent.click(screen.getByRole('button', { name: 'Revisar pago' })); await screen.findByText('Pago anterior', { exact: false });
  fireEvent.click(screen.getByRole('button', { name: 'Revisar pagos relacionados' }));
  await screen.findByRole('button', { name: 'Volver a revisar el pago' }); fireEvent.click(screen.getByRole('button', { name: 'Volver a revisar el pago' }));
  expect(await screen.findByLabelText('Importe de operación (USD)')).toHaveValue('100.00'); expect(screen.getByRole('button', { name: 'Revisar pago' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Confirmar pago' })).not.toBeInTheDocument();
});

it('explica la reversión de pago antes de anular y refresca al confirmar', async () => {
  const payment = { id: 'payment', version: 'v', kind: 'card_payment', accountId: 'account', cardId: 'card', destinationAccountId: null, categoryId: null, amount: '100.00', date: '2026-12-12', description: 'Pago prueba', isVoided: false };
  api.mockImplementation(async path => path === 'transactions/payment' ? { transaction: payment, revisions: [] } : path.startsWith('transactions?') ? { ...ledger, items: [payment], total: 1 } : respond(path));
  const changed = vi.fn(); render(<TransactionsApp onSessionExpired={vi.fn()} onChanged={changed} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Detalle Pago prueba' }));
  fireEvent.click(await screen.findByText('Anular movimiento')); expect(await screen.findByText(/La deuda de la tarjeta aumentará/)).toHaveTextContent('$100.00 volverán al saldo de Cuenta');
  expect(screen.queryByRole('button', { name: 'Editar movimiento' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Motivo de anulación'), { target: { value: 'Duplicado de ensayo' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar anulación' })); await waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
});

it('Resumen muestra salidas calculadas por servidor y el Home conserva su composición', async () => {
  const view = render(<Dashboard summary onSessionExpired={vi.fn()} navigate={vi.fn()} />);
  expect(await screen.findByTestId('dashboard-outflow')).toHaveTextContent('$120.00');
  view.unmount(); render(<Dashboard onSessionExpired={vi.fn()} navigate={vi.fn()} />); await screen.findByTestId('dashboard-balance');
  expect(screen.queryByTestId('dashboard-outflow')).not.toBeInTheDocument();
});
