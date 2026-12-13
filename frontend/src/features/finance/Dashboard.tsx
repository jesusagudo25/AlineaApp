import { useEffect, useState, type FormEvent } from 'react';
import { AuthError } from '../auth/api';
import { accounts, banks, categories, catalogRequest, type Bank, type Account, type Category } from './api';
import { cards, forecast, debtPresentation, type Card, type Forecast } from './planning-api';
import { businessToday, history, movementSign, type History } from './transactions-api';
import { UiIcon } from './UiIcon';
import { PrivateAmount, PrivacyToggle } from './Privacy';
import { accountReference } from './account-reference';
import { FlowBreakdown } from './FlowBreakdown';

import { CategorySymbol } from './CategoryVisual';

type Snapshot = { categories: Category[]; banks: Bank[]; accounts: Account[]; cards: Card[]; period: History; recent: History; forecast: Forecast; upcoming: Forecast };
export type Destination = 'home' | 'movements' | 'catalogs' | 'cards' | 'commitments' | 'summary' | 'settings';
const kinds = { expense: 'Gasto', income: 'Ingreso', transfer: 'Transferencia', card_payment: 'Pago de tarjeta' };
export function localGreeting(hour = new Date().getHours()) { return hour < 12 ? 'Hola, buenos días' : hour < 19 ? 'Hola, buenas tardes' : 'Hola, buenas noches'; }
function monthPeriod() {
  const today = businessToday(), [year, month] = today.split('-').map(Number);
  return { from: `${today.slice(0, 7)}-01`, to: new Date(Date.UTC(year!, month!, 0)).toISOString().slice(0, 10) };
}
function nextMonth(today: string) { const date = new Date(`${today}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + 30); return date.toISOString().slice(0, 10); }

export function Dashboard({ onSessionExpired, navigate, summary = false }: { onSessionExpired: () => void; navigate: (destination: Destination, quickExpense?: boolean) => void; summary?: boolean }) {
  const [period, setPeriod] = useState(monthPeriod), [draft, setDraft] = useState(monthPeriod);
  const [data, setData] = useState<Snapshot | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState(''), [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setData(null); setError('');
    const query = new URLSearchParams(period), today = businessToday();
    void Promise.all([
      catalogRequest('accounts', 'GET', undefined, controller.signal), catalogRequest('cards', 'GET', undefined, controller.signal),
      catalogRequest(`transactions?${query}&pageSize=5`, 'GET', undefined, controller.signal), catalogRequest('transactions?pageSize=5', 'GET', undefined, controller.signal),
      catalogRequest(`commitments/pending?${query}`, 'GET', undefined, controller.signal),
      catalogRequest(`commitments/pending?from=${today}&to=${nextMonth(today)}`, 'GET', undefined, controller.signal), catalogRequest('banks', 'GET', undefined, controller.signal), catalogRequest('categories', 'GET', undefined, controller.signal)
    ]).then(([a, c, p, r, f, u, b, cat]) => {
      if (!controller.signal.aborted) setData({ categories: categories(cat), banks: banks(b), accounts: accounts(a), cards: cards(c), period: history(p), recent: history(r), forecast: forecast(f), upcoming: forecast(u) });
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
  return <section className={`dashboard dashboard-v2 ${summary ? 'dashboard-summary' : ''}`} aria-label="Resumen financiero">
    <header className="home-greeting"><h1>{summary ? 'Resumen' : localGreeting()}</h1><p>{summary ? 'Tus cuentas y lo que viene.' : 'Así van tus finanzas.'}</p></header>
    {summary && <details className="period-picker"><summary>Período · {period.from} a {period.to}</summary><form className="dashboard-period" aria-label="Período del resumen" onSubmit={apply}>
      <label>Desde<input type="date" required value={draft.from} onChange={event => setDraft({ ...draft, from: event.target.value })} /></label>
      <label>Hasta<input type="date" required value={draft.to} min={draft.from} onChange={event => setDraft({ ...draft, to: event.target.value })} /></label>
      <button className="secondary-button" type="submit">Consultar período</button><button className="text-button" type="button" onClick={() => setRevision(value => value + 1)}>Actualizar</button>
    </form></details>}
    {loading && <p role="status">Cargando tu resumen financiero…</p>}
    {error && <div className="finance-error" role="alert"><p>{error}</p><button className="secondary-button" onClick={() => setRevision(value => value + 1)}>Reintentar</button></div>}
    {!loading && data && <>
      <div className="home-top">
        <section className="balance-card"><PrivacyToggle className="balance-privacy" /><h2>Saldo de tus cuentas <span>USD</span></h2><p className="balance-amount" data-testid="dashboard-balance"><PrivateAmount value={data.forecast.actualAvailable} /></p><div className="balance-totals"><div><span>Ingresos del {summary ? 'período' : 'mes'}</span><strong data-testid="dashboard-income"><PrivateAmount value={data.period.income} /></strong></div><div><span>Consumo del {summary ? 'período' : 'mes'}</span><strong data-testid="dashboard-expense"><PrivateAmount value={data.period.expense} /></strong></div></div><div className="balance-estimate"><span>Disponible estimado</span><strong data-testid="dashboard-estimate"><PrivateAmount value={data.forecast.estimatedAvailable} /></strong></div><small className="balance-explanation">Saldo menos gastos pendientes del {summary ? 'período' : 'mes'}. Sin sumar crédito.</small></section>
        <button className="home-expense" onClick={() => navigate('movements', true)}><UiIcon name="plus" />Registrar gasto</button>
      </div>
      {!activeAccounts.length && <div className="home-empty"><h2>Tu primera cuenta, tu punto de partida</h2><p>Aún no tienes cuentas activas. Añade una para registrar tu primer gasto.</p><button className="text-button" onClick={() => navigate('catalogs')}>Crear una cuenta</button></div>}
      <div className="home-content">
        <section className="recent-movements"><header><h2>Movimientos</h2><button className="text-button" onClick={() => navigate('movements')}>Ver todos</button></header>
          {!data.recent.items.length ? <p className="finance-empty">Todavía no hay movimientos. Tu próximo gasto aparecerá aquí.</p> : <ul>{data.recent.items.map(row => <li key={row.id}>{row.kind === 'transfer' || row.kind === 'card_payment' ? <span className="movement-icon"><UiIcon name={row.kind === 'transfer' ? 'activity' : 'card'} /></span> : <CategorySymbol category={data.categories.find(c => c.id === row.categoryId)} fallback={row.description} />}<div><strong>{row.description || kinds[row.kind]}</strong><span>{row.date === businessToday() ? 'Hoy' : row.date}{row.kind === 'card_payment' ? ' · Pago de tarjeta' : ''}{row.isVoided ? ' · Anulado' : ''}</span></div><strong className={row.isVoided ? 'voided-amount' : ''}><PrivateAmount value={row.amount} prefix={movementSign(row)} /></strong></li>)}</ul>}
        </section>
        {summary && <div className="dashboard-columns">
        {data.period.metrics && <section className="dashboard-section" aria-label="Flujo de dinero del período"><h2>Salidas de dinero</h2><p className="detail-amount" data-testid="dashboard-outflow"><PrivateAmount value={data.period.metrics.outflow} /></p><FlowBreakdown metrics={data.period.metrics} /></section>}
        <p className="finance-caption">Gastos pendientes del período: <PrivateAmount value={data.forecast.pendingExpenses} />.</p>
        <section className="dashboard-section"><header><h2>Cuentas</h2><button className="text-button" onClick={() => navigate('catalogs')}>Gestionar cuentas</button></header>
          {!activeAccounts.length ? <div className="finance-empty"><p>Aún no tienes cuentas activas.</p><button className="secondary-button" onClick={() => navigate('catalogs')}>Crear una cuenta</button></div> : <ul className="dashboard-list">{activeAccounts.map(row => <li key={row.id}><div><strong>{accountReference(row, data.banks, data.accounts)}</strong><span>{row.kind === 'cash' ? 'Efectivo' : 'Cuenta bancaria'}</span></div><strong><PrivateAmount value={row.currentBalance} /></strong></li>)}</ul>}
        </section>
        <section className="dashboard-section"><header><h2>Tarjetas</h2><button className="text-button" onClick={() => navigate('cards')}>Gestionar tarjetas</button></header>
          {!activeCards.length ? <p className="finance-empty">No tienes tarjetas activas.</p> : <ul className="dashboard-list">{activeCards.map(row => <li key={row.id}><div><strong>{row.name}</strong><span>{row.kind === 'debit' ? 'Débito · Saldo en la cuenta vinculada' : <>{debtPresentation(row.currentDebt!).label}: <PrivateAmount value={debtPresentation(row.currentDebt!).amount} /></>}</span></div>{row.availableCredit !== null && <div className="amount-label"><strong><PrivateAmount value={row.availableCredit} /></strong><span>Crédito disponible</span></div>}</li>)}</ul>}
        </section>
        <section className="dashboard-section"><header><h2>Próximos compromisos</h2><button className="text-button" onClick={() => navigate('commitments')}>Ver compromisos</button></header><p className="finance-caption">Pendientes desde hoy, próximos 30 días. No son movimientos reales.</p>
          {!data.upcoming.items.length ? <p className="finance-empty">No hay compromisos pendientes en los próximos 30 días.</p> : <ul className="dashboard-list">{data.upcoming.items.slice(0, 5).map(row => <li key={`${row.commitmentId}-${row.dueDate}`}><div><strong>{row.concept}</strong><span>{row.dueDate} · {row.kind === 'expense' ? 'Gasto previsto' : 'Ingreso previsto'}</span></div><strong><PrivateAmount value={row.amount} /></strong></li>)}</ul>}
        </section>
      </div>}
      </div>
    </>}
  </section>;
}
