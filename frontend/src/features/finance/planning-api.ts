import { isRecord } from '../auth/api';
export type PaymentReview = { amount: string; date: string; cardId: string; accountId: string; accountBalanceAfterPayment: string; debtAfterPayment: string; availableCreditAfterPayment: string; isOverpayment: boolean; leavesAccountNegative: boolean; similarPaymentCount: number; similarPayments: Array<{ id: string; date: string; description: string; amount: string }> };
export function paymentReview(value: unknown): PaymentReview {
  if (!isRecord(value) || !['amount', 'accountBalanceAfterPayment', 'debtAfterPayment', 'availableCreditAfterPayment'].every(key => amount(value[key]))
    || !['date', 'cardId', 'accountId'].every(key => typeof value[key] === 'string') || typeof value.isOverpayment !== 'boolean' || typeof value.leavesAccountNegative !== 'boolean'
    || !Number.isSafeInteger(value.similarPaymentCount) || (value.similarPaymentCount as number) < 0 || !Array.isArray(value.similarPayments)
    || !value.similarPayments.every(row => isRecord(row) && typeof row.id === 'string' && typeof row.date === 'string' && typeof row.description === 'string' && amount(row.amount))) throw new Error('Revisión del pago no válida.');
  return value as PaymentReview;
}
// Sign formatting only; all balances and projections come from the server.
export function debtPresentation(debt: string) { return debt.startsWith('-') ? { label: 'Saldo a favor', amount: debt.slice(1) } : { label: 'Deuda actual', amount: debt }; }
export type Card = { id: string; version: string; name: string; kind: 'credit' | 'debit'; accountId: string | null; openingDate: string; creditLimit: string; initialDebt: string; currentDebt: string | null; availableCredit: string | null; closingDay: number | null; paymentDay: number | null; openingLocked: boolean; isActive: boolean };
export type Plan = { id: string; version: string; name: string; kind: 'income' | 'expense'; categoryId: string; amount: string; frequency: string; nextDate: string | null; status: string };
export type Pending = { commitmentId: string; version: string; dueDate: string; concept: string; kind: 'income' | 'expense'; categoryId: string; amount: string };
export type Forecast = { items: Pending[]; actualAvailable: string; pendingExpenses: string; estimatedAvailable: string };
function amount(value: unknown): value is string { return typeof value === 'string' && /^-?\d+\.\d{2}$/.test(value); }
function base(value: unknown): value is Record<string, unknown> { return isRecord(value) && typeof value.id === 'string' && typeof value.version === 'string' && typeof value.name === 'string'; }
export function cards(value: unknown): Card[] {
  if (!Array.isArray(value) || !value.every(v => base(v) && (v.kind === 'credit' || v.kind === 'debit') && (v.accountId === null || typeof v.accountId === 'string') && typeof v.openingDate === 'string'
    && amount(v.creditLimit) && amount(v.initialDebt) && (v.currentDebt === null || amount(v.currentDebt)) && (v.availableCredit === null || amount(v.availableCredit))
    && (v.kind === 'credit' ? amount(v.currentDebt) && amount(v.availableCredit) && v.accountId === null && typeof v.closingDay === 'number' && Number.isInteger(v.closingDay) && v.closingDay >= 1 && v.closingDay <= 31
      && typeof v.paymentDay === 'number' && Number.isInteger(v.paymentDay) && v.paymentDay >= 1 && v.paymentDay <= 31
      : typeof v.accountId === 'string' && v.currentDebt === null && v.availableCredit === null && v.closingDay === null && v.paymentDay === null)
    && typeof v.openingLocked === 'boolean' && typeof v.isActive === 'boolean')) throw new Error('Respuesta de tarjetas no válida.');
  return value as Card[];
}
export function plans(value: unknown): Plan[] {
  if (!Array.isArray(value) || !value.every(v => base(v) && (v.kind === 'income' || v.kind === 'expense') && typeof v.categoryId === 'string' && amount(v.amount)
    && ['once', 'weekly', 'fortnightly', 'monthly'].includes(String(v.frequency)) && (v.nextDate === null || typeof v.nextDate === 'string') && ['active', 'paused', 'inactive'].includes(String(v.status)))) throw new Error('Respuesta de compromisos no válida.');
  return value as Plan[];
}
export function forecast(value: unknown): Forecast {
  if (!isRecord(value) || !Array.isArray(value.items) || !amount(value.actualAvailable) || !amount(value.pendingExpenses) || !amount(value.estimatedAvailable)
    || !value.items.every(v => isRecord(v) && typeof v.commitmentId === 'string' && typeof v.version === 'string' && typeof v.dueDate === 'string' && typeof v.concept === 'string'
      && (v.kind === 'income' || v.kind === 'expense') && typeof v.categoryId === 'string' && amount(v.amount))) throw new Error('Previsión recibida no válida.');
  return value as Forecast;
}
