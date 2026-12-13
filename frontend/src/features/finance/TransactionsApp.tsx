import { CategorySelection, CategorySymbol } from './CategoryVisual';
import { Feedback, FieldError, Processing, SuccessNotice, operationError } from './Feedback';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AuthError } from '../auth/api';
import { accounts, banks, categories, catalogRequest, money, type Bank, type Account, type Category } from './api';
import { businessToday, detail, history, movementSign, validAmount, type History, type Movement, type MovementFilters } from './transactions-api';
import { cards, type Card } from './planning-api';
import { EmptyState, FormSheet, PageHeading } from './ProductUI';
import { UiIcon } from './UiIcon';
import { PrivateAmount } from './Privacy';
import { accountReference } from './account-reference';
import { FlowBreakdown } from './FlowBreakdown';

const kinds = { expense: 'Gasto', income: 'Ingreso', transfer: 'Transferencia', card_payment: 'Pago de tarjeta' };
type Form = { id?: string; version?: string; requestId: string; kind: Movement['kind']; accountId: string; destinationAccountId: string; categoryId: string; amount: string; date: string; description: string; reason: string };
const emptyFilters: MovementFilters = { from: '', to: '', accountId: '', categoryId: '', kind: '', cardId: '', isVoided: '' };
export function TransactionsApp({ onSessionExpired, initialExpense = false, onQuick, initialFilters, onChanged }: { onSessionExpired: () => void; initialExpense?: boolean; onQuick?: (kind: 'expense' | 'income') => void; initialFilters?: Partial<MovementFilters>; onChanged?: () => void }) {
  const [accountRows, setAccounts] = useState<Account[]>([]), [categoryRows, setCategories] = useState<Category[]>([]);
  const [cardRows, setCards] = useState<Card[]>([]), [bankRows, setBanks] = useState<Bank[]>([]);
  const [data, setData] = useState<History | null>(null), [filters, setFilters] = useState(() => ({ ...emptyFilters, ...initialFilters })), [draft, setDraft] = useState(() => ({ ...emptyFilters, ...initialFilters }));
  const [page, setPage] = useState(1), [revision, setRevision] = useState(0), [loading, setLoading] = useState(true), [saving, setSaving] = useState(false);
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [form, setForm] = useState<Form | null>(null);
  const [selected, setSelected] = useState<ReturnType<typeof detail> | null>(null), [voidReason, setVoidReason] = useState('');
  const [voidKey, setVoidKey] = useState(() => crypto.randomUUID());
  const [voidOpen, setVoidOpen] = useState(false);
  const request = useRef<AbortController | null>(null), first = useRef<HTMLSelectElement>(null);
  const openedQuickExpense = useRef(false), writeLock = useRef(false);
  useEffect(() => { if (initialExpense && !loading && !error && !openedQuickExpense.current) { openedQuickExpense.current = true; start('expense'); } }, [initialExpense, loading, error]);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => { if (form) first.current?.focus(); }, [form?.id, form !== null]);
  function fail(cause: unknown) {
    if (cause instanceof AuthError && cause.status === 401) { onSessionExpired(); return; }
    setError(operationError(cause));
  }
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setData(null); setError('');
    const query = new URLSearchParams({ page: String(page), pageSize: '10' });
    Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
    void Promise.all([catalogRequest(`transactions?${query}`, 'GET', undefined, controller.signal), catalogRequest('accounts', 'GET', undefined, controller.signal), catalogRequest('categories', 'GET', undefined, controller.signal), catalogRequest('cards', 'GET', undefined, controller.signal), catalogRequest('banks', 'GET', undefined, controller.signal)])
      .then(([h, a, c, cardData, bankData]) => { if (!controller.signal.aborted) { setData(history(h)); setAccounts(accounts(a)); setCategories(categories(c)); setCards(cards(cardData)); setBanks(banks(bankData)); } })
      .catch((cause: unknown) => { if (!controller.signal.aborted) fail(cause); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, page, revision]);
  function start(kind: Movement['kind'] = 'expense', row?: Movement) {
    setSelected(null); setError(''); setNotice('');
    setForm({ requestId: crypto.randomUUID(), kind, accountId: '', destinationAccountId: '', categoryId: '', amount: '', date: businessToday(), description: '', reason: '',
      ...(row ? { ...row, accountId: row.accountId ?? '', destinationAccountId: row.destinationAccountId ?? '', categoryId: row.categoryId ?? '' } : {}) });
  }
  function change(patch: Partial<Form>) { setForm(current => current ? { ...current, ...patch, requestId: crypto.randomUUID() } : null); }
  async function submit(event: FormEvent) {
    event.preventDefault(); if (!form || saving || writeLock.current) return;
    if (!validAmount(form.amount) || !form.date || !form.accountId || (form.kind === 'transfer' ? !form.destinationAccountId || form.destinationAccountId === form.accountId : !form.categoryId)
      || (form.id && !form.reason.trim())) { setError('Revisa importe positivo con hasta dos decimales, fecha, cuentas, categoría y motivo si editas.'); return; }
    const controller = new AbortController(); request.current = controller; writeLock.current = true; setSaving(true); setError('');
    try {
      await catalogRequest(`transactions${form.id ? `/${form.id}` : ''}`, form.id ? 'PUT' : 'POST', { ...form, categoryId: form.kind === 'transfer' ? null : form.categoryId, destinationAccountId: form.kind === 'transfer' ? form.destinationAccountId : null }, controller.signal);
      if (!controller.signal.aborted) { setForm(null); setNotice(form.id ? 'Movimiento actualizado.' : form.kind === 'transfer' ? 'Transferencia registrada correctamente.' : `${kinds[form.kind]} registrado correctamente.`); setRevision(v => v + 1); }
    } catch (cause) { if (!controller.signal.aborted) fail(cause); }
    finally { writeLock.current = false; if (!controller.signal.aborted) setSaving(false); }
  }
  async function open(row: Movement) {
    const controller = new AbortController(); request.current?.abort(); request.current = controller; setError(''); setNotice(''); setSelected(null); setVoidOpen(false); setSaving(true);
    try { const value = detail(await catalogRequest(`transactions/${row.id}`, 'GET', undefined, controller.signal)); if (!controller.signal.aborted) { setSelected(value); setVoidReason(''); setVoidKey(crypto.randomUUID()); setForm(null); } }
    catch (cause) { if (!controller.signal.aborted) fail(cause); }
    finally { writeLock.current = false; if (!controller.signal.aborted) setSaving(false); }
  }
  async function voidMovement(event: FormEvent) {
    event.preventDefault(); if (saving || writeLock.current) return; if (!selected || !voidReason.trim()) { setError('Indica un motivo para confirmar la anulación.'); return; }
    const controller = new AbortController(); request.current = controller; setSaving(true); setError(''); setNotice('');
    try {
      await catalogRequest(`transactions/${selected.transaction.id}/void`, 'POST', { requestId: voidKey, version: selected.transaction.version, reason: voidReason }, controller.signal);
      if (!controller.signal.aborted) { setSelected(null); setNotice('Movimiento anulado correctamente. Conservamos su historial.'); setRevision(v => v + 1); onChanged?.(); }
    } catch (cause) { if (!controller.signal.aborted) fail(cause); }
    finally { writeLock.current = false; if (!controller.signal.aborted) setSaving(false); }
  }
  const localValidation = error.startsWith('Revisa');
  const fieldError = (id: string, invalid: boolean, message: string) => <FieldError id={id} message={localValidation && invalid ? message : ''} />;
  const name = (id: string | null) => id === null ? 'Tarjeta de crédito' : accountRows.find(a => a.id === id) ? accountReference(accountRows.find(a => a.id === id)!, bankRows, accountRows) : 'Cuenta no disponible';
  return <section className="movements" aria-label="Transacciones financieras">
    <PageHeading privacyControl title="Actividad" description="Lo que entra, lo que sale y cada detalle."><button className="primary-button" disabled={saving || loading} onClick={() => onQuick ? onQuick('expense') : start()}>Registrar gasto</button><button className="secondary-button" disabled={saving || loading} onClick={() => onQuick ? onQuick('income') : start('income')}>Nuevo ingreso</button><button className="secondary-button" disabled={saving || loading} onClick={() => start('transfer')}>Transferir</button></PageHeading>
    <SuccessNotice message={notice} />
    {error && !form && !selected && <Feedback kind="error"><p>{error}</p><button className="secondary-button" disabled={saving} onClick={() => setRevision(v => v + 1)}>Actualizar historial</button></Feedback>}
    {form && <FormSheet title={form.id ? 'Editar movimiento' : kinds[form.kind]} busy={saving} onClose={() => setForm(null)}><form className="catalog-form" aria-label={form.id ? 'Editar movimiento' : 'Registrar movimiento'} onSubmit={event => void submit(event)} noValidate aria-busy={saving}>
      {error && <Feedback kind="error">{error}</Feedback>}<Processing active={saving} />
      <h2>{form.id ? 'Editar movimiento' : 'Registrar movimiento'}</h2>
      <label htmlFor="movement-kind">Tipo de movimiento</label><select ref={first} id="movement-kind" disabled={saving} value={form.kind} onChange={e => change({ kind: e.target.value as Movement['kind'], categoryId: '', destinationAccountId: '' })}>{Object.entries(kinds).filter(([key]) => key !== 'card_payment').map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
      <label htmlFor="movement-account">Cuenta de origen</label><select id="movement-account" aria-invalid={localValidation && !form.accountId} aria-describedby="movement-account-error" required disabled={saving} value={form.accountId} onChange={e => change({ accountId: e.target.value })}><option value="">Selecciona una cuenta</option>{accountRows.filter(a => a.isActive).map(a => <option key={a.id} value={a.id}>{accountReference(a, bankRows, accountRows)}</option>)}</select>
      {form.kind === 'transfer' ? <><label htmlFor="movement-destination">Cuenta de destino</label><select id="movement-destination" aria-invalid={localValidation && (!form.destinationAccountId || form.destinationAccountId === form.accountId)} aria-describedby="movement-destination-error" required disabled={saving} value={form.destinationAccountId} onChange={e => change({ destinationAccountId: e.target.value })}><option value="">Selecciona otra cuenta</option>{accountRows.filter(a => a.isActive && a.id !== form.accountId).map(a => <option key={a.id} value={a.id}>{accountReference(a, bankRows, accountRows)}</option>)}</select></> : <><label htmlFor="movement-category">Categoría del movimiento</label><select id="movement-category" aria-invalid={localValidation && !form.categoryId} aria-describedby="movement-category-error" required disabled={saving} value={form.categoryId} onChange={e => change({ categoryId: e.target.value })}><option value="">Selecciona una categoría</option>{categoryRows.filter(c => c.isActive && c.kind === form.kind).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></>}
      {fieldError('movement-account-error', !form.accountId, 'Selecciona la cuenta de origen.')}{fieldError('movement-category-error', form.kind !== 'transfer' && !form.categoryId, 'Selecciona una categoría.')}{fieldError('movement-destination-error', form.kind === 'transfer' && (!form.destinationAccountId || form.destinationAccountId === form.accountId), 'Selecciona una cuenta de destino diferente.')}<CategorySelection category={categoryRows.find(c => c.id === form.categoryId)} /><label htmlFor="movement-amount">Importe (USD)</label><div className="phone-field"><input id="movement-amount" aria-invalid={localValidation && !validAmount(form.amount)} aria-describedby={localValidation && !validAmount(form.amount) ? 'movement-amount-error' : undefined} inputMode="decimal" required disabled={saving} value={form.amount} onChange={e => change({ amount: e.target.value })} /></div>
      {fieldError('movement-amount-error', !validAmount(form.amount), 'Introduce un importe positivo con hasta dos decimales.')}<label htmlFor="movement-date">Fecha del movimiento</label><div className="phone-field"><input id="movement-date" aria-invalid={localValidation && !form.date} aria-describedby="movement-date-error" type="date" required disabled={saving} max={businessToday()} min={accountRows.find(a => a.id === form.accountId)?.openingDate} value={form.date} onChange={e => change({ date: e.target.value })} /></div>
      {fieldError('movement-date-error', !form.date, 'Selecciona la fecha del movimiento.')}<label htmlFor="movement-description">Descripción</label><div className="phone-field"><input id="movement-description" maxLength={500} disabled={saving} value={form.description} onChange={e => change({ description: e.target.value })} /></div>
      {form.id && <><label htmlFor="movement-reason">Motivo de edición</label><div className="phone-field"><input id="movement-reason" aria-invalid={localValidation && !form.reason.trim()} aria-describedby="movement-reason-error" required maxLength={100} disabled={saving} value={form.reason} onChange={e => change({ reason: e.target.value })} /></div>{fieldError('movement-reason-error', !form.reason.trim(), 'Indica el motivo de edición.')}</>}
      <p className="field-hint">{form.kind === 'transfer' ? 'Mueve dinero entre tus cuentas sin contar como ingreso o gasto.' : 'Usa hasta dos decimales y una fecha desde la apertura de tu cuenta.'}</p>
      <div className="catalog-actions"><button className="primary-button" disabled={saving} type="submit">{saving ? 'Guardando…' : 'Guardar movimiento'}</button><button className="secondary-button" disabled={saving} type="button" onClick={() => setForm(null)}>Cancelar</button></div>
    </form></FormSheet>}
    {!loading && accountRows.length === 0 && <p className="field-hint">Añade una cuenta desde Ajustes para empezar. Para gastos e ingresos, elige también una categoría.</p>}
    <details className="compact-options"><summary>Filtrar actividad{Object.values(filters).some(Boolean) ? ' · Filtros activos' : ''}</summary><form className="movement-filters" aria-label="Filtrar movimientos" onSubmit={e => { e.preventDefault(); setFilters({ ...draft }); setPage(1); }}>
      <label>Desde<input type="date" value={draft.from} onChange={e => setDraft({ ...draft, from: e.target.value })} /></label><label>Hasta<input type="date" value={draft.to} onChange={e => setDraft({ ...draft, to: e.target.value })} /></label>
      <label>Filtrar cuenta<select value={draft.accountId} onChange={e => setDraft({ ...draft, accountId: e.target.value })}><option value="">Todas</option>{accountRows.map(a => <option key={a.id} value={a.id}>{accountReference(a, bankRows, accountRows)}</option>)}</select></label>
      <label>Filtrar tarjeta<select value={draft.cardId} onChange={e => setDraft({ ...draft, cardId: e.target.value })}><option value="">Todas</option>{cardRows.map(c => <option key={c.id} value={c.id}>{c.name}{c.isActive ? '' : ' (inactiva)'}</option>)}</select></label>
      <label>Estado del movimiento<select value={draft.isVoided} onChange={e => setDraft({ ...draft, isVoided: e.target.value })}><option value="">Todos</option><option value="false">Vigentes</option><option value="true">Anulados</option></select></label>
      <label>Filtrar tipo<select value={draft.kind} onChange={e => setDraft({ ...draft, kind: e.target.value })}><option value="">Todos</option>{Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>Filtrar categoría<select value={draft.categoryId} onChange={e => setDraft({ ...draft, categoryId: e.target.value })}><option value="">Todas</option>{categoryRows.map(c => <option key={c.id} value={c.id}>{c.name} · {kinds[c.kind]}</option>)}</select></label>
      <button className="secondary-button" disabled={loading || saving}>Aplicar filtros</button><button type="button" className="secondary-button" disabled={loading || saving} onClick={() => { setDraft(emptyFilters); setFilters(emptyFilters); setPage(1); }}>Limpiar filtros</button>
    </form></details>
    {loading ? <p role="status">Cargando movimientos…</p> : !error && data && <>
      {filters.cardId && <p className="field-hint">Movimientos de {cardRows.find(c => c.id === filters.cardId)?.name ?? 'la tarjeta seleccionada'}. Puedes ajustar los filtros.</p>}
      <div className="activity-totals"><span>Ingresos del filtro<strong><PrivateAmount value={data.income} /></strong></span><span>Gastos de consumo<strong><PrivateAmount value={data.expense} /></strong></span>{data.metrics && <span>Salidas de dinero<strong><PrivateAmount value={data.metrics.outflow} /></strong></span>}</div>
      {data.metrics ? <details className="compact-options"><summary>Cómo se mueve tu dinero</summary><FlowBreakdown metrics={data.metrics} accountFiltered={!!filters.accountId} /></details> : <p className="field-hint">El servidor aún no ofrece el desglose de salidas de dinero.</p>}
      {data.items.length === 0 ? <EmptyState title="Tu día a día, aquí">No hay movimientos para estos filtros.</EmptyState> : [...new Set(data.items.map(row => row.date))].map(date => <section key={date} aria-label={`Movimientos del ${date}`}><h2 className="activity-date">{date === businessToday() ? 'Hoy' : date}</h2><ul className="activity-list">{data.items.filter(row => row.date === date).map(row => <li key={row.id}><button className="activity-row" disabled={saving} onClick={() => void open(row)} aria-label={`Detalle ${row.description || kinds[row.kind]}`}>{row.kind === 'transfer' || row.kind === 'card_payment' ? <span className="list-symbol"><UiIcon name={row.kind === 'transfer' ? 'activity' : 'card'} /></span> : <CategorySymbol category={categoryRows.find(c => c.id === row.categoryId)} fallback={row.description} />}<span className="row-copy"><strong>{row.description || kinds[row.kind]}</strong><small>{name(row.accountId)}{row.destinationAccountId && ` → ${name(row.destinationAccountId)}`} · {kinds[row.kind]}{row.isVoided ? ' · Anulado' : ''}</small></span><strong className={row.isVoided ? 'voided' : ''}><PrivateAmount value={row.amount} prefix={movementSign(row)} /></strong></button></li>)}</ul></section>)}
      <nav className="catalog-actions" aria-label="Paginación de movimientos"><button className="secondary-button" disabled={page <= 1 || saving} onClick={() => setPage(p => p - 1)}>Anterior</button><span>Página {page} · {data.total} movimientos</span><button className="secondary-button" disabled={page * data.pageSize >= data.total || saving} onClick={() => setPage(p => p + 1)}>Siguiente</button></nav>
    </>}
    {selected && <FormSheet title="Detalle del movimiento" busy={saving} onClose={() => setSelected(null)}><section className="catalog-form" aria-label="Detalle del movimiento">{error && <Feedback kind="error">{error}</Feedback>}<Processing active={saving} /><CategorySelection category={categoryRows.find(c => c.id === selected.transaction.categoryId)} /><p className="detail-amount"><PrivateAmount value={selected.transaction.amount} /></p><h3>{selected.transaction.description || kinds[selected.transaction.kind]}</h3><span className="badge">{selected.transaction.isVoided ? 'Anulado' : kinds[selected.transaction.kind]}</span><dl className="detail-facts"><div><dt>Fecha</dt><dd>{selected.transaction.date}</dd></div><div><dt>Cuenta</dt><dd>{name(selected.transaction.accountId)}</dd></div>{selected.transaction.destinationAccountId && <div><dt>Hacia</dt><dd>{name(selected.transaction.destinationAccountId)}</dd></div>}</dl>{selected.transaction.cardId && <p>Tarjeta: {cardRows.find(c => c.id === selected.transaction.cardId)?.name ?? 'No disponible'}</p>}
      <details className="compact-options"><summary>Historial de cambios</summary><ol>{selected.revisions.map((r, i) => <li key={i}><p>{r.operation === 'create' ? 'Registro' : r.operation === 'edit' ? 'Edición' : 'Anulación'} · {r.reason} · {new Date(r.at).toLocaleString('es-PA', { timeZone: 'America/Panama' })}</p><p>{kinds[r.transaction.kind]} · <PrivateAmount value={r.transaction.amount} /> · {r.transaction.date} · {name(r.transaction.accountId)}{r.transaction.destinationAccountId && ` → ${name(r.transaction.destinationAccountId)}`} · {r.transaction.description}</p></li>)}</ol></details>
      {(selected.transaction.cardId || selected.transaction.commitmentOccurrenceId) && <p>Operación vinculada. Para corregirla, anula y registra de nuevo desde Tarjetas o confirma el compromiso pendiente.</p>}
      {!selected.transaction.isVoided && <>{!selected.transaction.cardId && !selected.transaction.commitmentOccurrenceId && <button className="secondary-button" disabled={saving} onClick={() => start(selected.transaction.kind, selected.transaction)}>Editar movimiento</button>}<details className="compact-options" onToggle={e => setVoidOpen(e.currentTarget.open)}><summary>Anular movimiento</summary>{voidOpen && <form onSubmit={e => void voidMovement(e)}>{selected.transaction.kind === 'card_payment' ? <Feedback kind="warning">Al anular este pago, {money(selected.transaction.amount)} volverán al saldo de {name(selected.transaction.accountId)}. La deuda de la tarjeta aumentará y el crédito disponible disminuirá por el mismo importe. El registro y su historial se conservarán.</Feedback> : <Feedback kind="warning">Vas a anular {money(selected.transaction.amount)}. Revisa el importe antes de confirmar.</Feedback>}<label htmlFor="void-reason">Motivo de anulación</label><div className="phone-field"><input id="void-reason" aria-invalid={error.startsWith('Indica') && !voidReason.trim()} aria-describedby="void-reason-error" maxLength={100} required disabled={saving} value={voidReason} onChange={e => { setVoidReason(e.target.value); setVoidKey(crypto.randomUUID()); }} /></div><FieldError id="void-reason-error" message={error.startsWith('Indica') && !voidReason.trim() ? 'Indica el motivo de anulación.' : ''} /><button className="secondary-button danger-button" disabled={saving}>Confirmar anulación</button><p>El registro se conserva y deja de afectar tu saldo.</p></form>}</details></>}
      <button className="secondary-button" disabled={saving} onClick={() => setSelected(null)}>Cerrar detalle</button>
    </section></FormSheet>}
  </section>;
}
