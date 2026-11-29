import { useEffect, useState, type FormEvent } from 'react';
import { AuthError } from '../auth/api';
import { accounts, catalogRequest, money, type Account } from './api';
import { cards, forecast, type Card, type Forecast } from './planning-api';
import { businessToday, history, type History } from './transactions-api';

type Snapshot = { accounts: Account[]; cards: Card[]; period: History; recent: History; forecast: Forecast; upcoming: Forecast };
export type Destination = 'home' | 'movements' | 'catalogs' | 'cards' | 'commitments';
const kinds = { expense: 'Gasto', income: 'Ingreso', transfer: 'Transferencia', card_payment: 'Pago de tarjeta' };
function monthPeriod() {
  const today = businessToday(), [year, month] = today.split('-').map(Number);
  return { from: `${today.slice(0, 7)}-01`, to: new Date(Date.UTC(year!, month!, 0)).toISOString().slice(0, 10) };
}
function nextMonth(today: string) { const date = new Date(`${today}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + 30); return date.toISOString().slice(0, 10); }

export function Dashboard({ onSessionExpired, navigate }: { onSessionExpired: () => void; navigate: (destination: Destination, quickExpense?: boolean) => void }) {
  const [period, setPeriod] = useState(monthPeriod), [draft, setDraft] = useState(monthPeriod);
  const [data, setData] = useState<Snapshot | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState(''), [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setData(null); setError('');
    const query = new URLSearchParams(period), today = businessToday();
    void Promise.all([
      catalogRequest('accounts', 'GET', undefined, controller.signal), catalogRequest('cards', 'GET', undefined, controller.signal),
      catalogRequest(`transactions?${query}&pageSize=5`, 'GET', undefined, controller.signal), catalogRequest('transactions?pageSize=5', 'GET', undefined, controller.signal),
      catalogRequest(`commitments/pending?${query}`, 'GET', undefined, controller.signal),
      catalogRequest(`commitments/pending?from=${today}&to=${nextMonth(today)}`, 'GET', undefined, controller.signal)
    ]).then(([a, c, p, r, f, u]) => {
      if (!controller.signal.aborted) setData({ accounts: accounts(a), cards: cards(c), period: history(p), recent: history(r), forecast: forecast(f), upcoming: forecast(u) });
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      if (cause instanceof AuthError && cause.status === 401) { onSessionExpired(); return; }
      setError(cause instanceof AuthError ? cause.message : 'No se pudo actualizar el inicio. Reintenta para consultar tus datos.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [period, revision]);
  function apply(event: FormEvent) {
    event.preventDefault();
    if (!draft.from || !draft.to || draft.from > draft.to || (Date.parse(draft.to) - Date.parse(draft.from)) / 86400000 > 365) { setError('Selecciona un período válido de hasta 366 días.'); return; }
    setPeriod({ ...draft });
  }
  const activeAccounts = data?.accounts.filter(row => row.isActive) ?? [], activeCards = data?.cards.filter(row => row.isActive) ?? [];
  return <section className="dashboard" aria-label="Resumen financiero">
    <header className="catalog-heading"><div><p className="finance-eyebrow">Tu dinero · USD</p><h1>Inicio</h1></div><button className="primary-button" onClick={() => navigate('movements', true)}>Registrar gasto</button></header>
    <form className="dashboard-period" aria-label="Período del resumen" onSubmit={apply}>
      <label>Desde<input type="date" required value={draft.from} onChange={event => setDraft({ ...draft, from: event.target.value })} /></label>
      <label>Hasta<input type="date" required value={draft.to} min={draft.from} onChange={event => setDraft({ ...draft, to: event.target.value })} /></label>
      <button className="secondary-button" type="submit">Consultar período</button><button className="text-button" type="button" onClick={() => setRevision(value => value + 1)}>Actualizar</button>
    </form>
    {loading && <p role="status">Cargando tu resumen financiero…</p>}
    {error && <div className="finance-error" role="alert"><p>{error}</p><button className="secondary-button" onClick={() => setRevision(value => value + 1)}>Reintentar</button></div>}
    {!loading && data && <>
      <p className="finance-caption">Período: {period.from} a {period.to}. Saldos de cuentas y tarjetas al momento de la consulta.</p>
      <div className="dashboard-metrics">
        <section className="metric metric-main"><h2>Saldo total de cuentas</h2><p className="metric-amount" data-testid="dashboard-balance">{money(data.forecast.actualAvailable)} <small>USD</small></p><p>{activeAccounts.length} {activeAccounts.length === 1 ? 'cuenta activa' : 'cuentas activas'} · No incluye crédito de tarjetas.</p></section>
        <section className="metric"><h2>Ingresos del período</h2><p className="metric-amount" data-testid="dashboard-income">{money(data.period.income)}</p><p>Movimientos reales; sin transferencias.</p></section>
        <section className="metric"><h2>Gastos del período</h2><p className="metric-amount" data-testid="dashboard-expense">{money(data.period.expense)}</p><p>Incluye compras con tarjeta; no sus pagos.</p></section>
        <section className="metric metric-estimate"><h2>Disponible estimado</h2><p className="metric-amount" data-testid="dashboard-estimate">{money(data.forecast.estimatedAvailable)} <small>USD</small></p><p>Saldo actual menos {money(data.forecast.pendingExpenses)} en gastos pendientes del período. Sin sumar ingresos futuros.</p></section>
      </div>
      <div className="dashboard-columns">
        <section className="dashboard-section"><header><h2>Cuentas</h2><button className="text-button" onClick={() => navigate('catalogs')}>Gestionar cuentas</button></header>
          {!activeAccounts.length ? <div className="finance-empty"><p>Aún no tienes cuentas activas.</p><button className="secondary-button" onClick={() => navigate('catalogs')}>Crear una cuenta</button></div> : <ul className="dashboard-list">{activeAccounts.map(row => <li key={row.id}><div><strong>{row.name}</strong><span>{row.kind === 'cash' ? 'Efectivo' : 'Cuenta bancaria'}</span></div><strong>{money(row.currentBalance)}</strong></li>)}</ul>}
        </section>
        <section className="dashboard-section"><header><h2>Tarjetas</h2><button className="text-button" onClick={() => navigate('cards')}>Gestionar tarjetas</button></header>
          {!activeCards.length ? <p className="finance-empty">No tienes tarjetas activas.</p> : <ul className="dashboard-list">{activeCards.map(row => <li key={row.id}><div><strong>{row.name}</strong><span>{row.kind === 'debit' ? 'Débito · Saldo en la cuenta vinculada' : `Deuda: ${money(row.currentDebt!)}`}</span></div>{row.availableCredit !== null && <div className="amount-label"><strong>{money(row.availableCredit)}</strong><span>Crédito disponible</span></div>}</li>)}</ul>}
        </section>
        <section className="dashboard-section"><header><h2>Últimos movimientos</h2><button className="text-button" onClick={() => navigate('movements')}>Ver historial</button></header>
          {!data.recent.items.length ? <p className="finance-empty">No hay movimientos registrados.</p> : <ul className="dashboard-list">{data.recent.items.map(row => <li key={row.id}><div><strong>{row.description || kinds[row.kind]}</strong><span>{row.date} · {kinds[row.kind]}{row.isVoided ? ' · Anulado' : ''}</span></div><strong className={row.isVoided ? 'voided-amount' : ''}>{money(row.amount)}</strong></li>)}</ul>}
        </section>
        <section className="dashboard-section"><header><h2>Próximos compromisos</h2><button className="text-button" onClick={() => navigate('commitments')}>Ver compromisos</button></header><p className="finance-caption">Pendientes desde hoy, próximos 30 días. No son movimientos reales.</p>
          {!data.upcoming.items.length ? <p className="finance-empty">No hay compromisos pendientes en los próximos 30 días.</p> : <ul className="dashboard-list">{data.upcoming.items.slice(0, 5).map(row => <li key={`${row.commitmentId}-${row.dueDate}`}><div><strong>{row.concept}</strong><span>{row.dueDate} · {row.kind === 'expense' ? 'Gasto previsto' : 'Ingreso previsto'}</span></div><strong>{money(row.amount)}</strong></li>)}</ul>}
        </section>
      </div>
    </>}
  </section>;
}
