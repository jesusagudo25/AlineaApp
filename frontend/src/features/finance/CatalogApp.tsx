import { CategoryAppearancePicker, CategorySymbol } from './CategoryVisual';
import { Feedback, FieldError, Processing, SuccessNotice, operationError } from './Feedback';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AuthError } from '../auth/api';
import { accounts, banks, categories, catalogRequest, type Account, type Bank, type Catalog, type Category } from './api';
import './catalog.css';
import { TransactionsApp } from './TransactionsApp';
import { PlanningApp } from './PlanningApp';
import { Dashboard, type Destination } from './Dashboard';
import './experience.css';
import './ui-v2.css';
import './product.css';
import { EmptyState, FormSheet, PageHeading } from './ProductUI';
import { businessToday } from './transactions-api';
import { QuickMovement } from './QuickMovement';
import { UiIcon } from './UiIcon';
import { Brand } from '../../components/Brand';
import { PrivacyProvider, PrivateAmount } from './Privacy';
import { accountReference } from './account-reference';
import { InstallApp } from '../../pwa/Pwa';

type Form = { id: string | null; version?: string; name: string; kind: string; bankId: string; openingBalance: string; openingDate: string; isActive: boolean; confirm: boolean; locked: boolean; iconKey: string; colorKey: string };
const titles: Record<Catalog, string> = { banks: 'Bancos', accounts: 'Cuentas', categories: 'Categorías' };
const singular: Record<Catalog, string> = { banks: 'banco', accounts: 'cuenta', categories: 'categoría' };
function emptyForm(tab: Catalog): Form { return { id: null, name: '', kind: tab === 'accounts' ? 'cash' : 'expense', bankId: '', openingBalance: '', openingDate: businessToday(), isActive: true, confirm: false, locked: false, iconKey: '', colorKey: '' }; }

export function CatalogContent({ onSessionExpired, initialTab = 'accounts' }: { onSessionExpired: () => void; initialTab?: Catalog }) {
  const [tab, setTab] = useState<Catalog>(initialTab);
  const [bankRows, setBanks] = useState<Bank[]>([]);
  const [accountRows, setAccounts] = useState<Account[]>([]);
  const [categoryRows, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [inactive, setInactive] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const writeLock = useRef(false);
  const activeRequest = useRef<AbortController | null>(null);
  useEffect(() => () => activeRequest.current?.abort(), []);
  useEffect(() => { title.current?.focus(); }, [tab]);
  useEffect(() => { if (form) input.current?.focus(); }, [form?.id, form !== null]);

  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    async function load() {
      try {
        const [bankData, accountData, categoryData] = await Promise.all([
          catalogRequest('banks', 'GET', undefined, controller.signal), catalogRequest('accounts', 'GET', undefined, controller.signal), catalogRequest('categories', 'GET', undefined, controller.signal)
        ]);
        if (!controller.signal.aborted) { setBanks(banks(bankData)); setAccounts(accounts(accountData)); setCategories(categories(categoryData)); }
      } catch (cause) { if (!controller.signal.aborted) fail(cause, false); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load(); return () => controller.abort();
  }, [revision]);

  function fail(cause: unknown, inForm: boolean) {
    if (cause instanceof AuthError && cause.status === 401) { onSessionExpired(); return; }
    const message = operationError(cause);
    if (inForm) setFormError(message); else setError(message);
  }
  function navigate(next: Catalog) { setTab(next); setForm(null); setFormError(''); setNotice(''); setInactive(false); }
  function edit(row: Bank | Account | Category) {
    setForm({ id: row.id, version: row.version, name: row.name, isActive: row.isActive, kind: 'kind' in row ? row.kind : '',
      bankId: 'bankId' in row ? row.bankId ?? '' : '', openingBalance: 'openingBalance' in row ? row.openingBalance : '',
      openingDate: 'openingDate' in row ? row.openingDate : '', locked: 'openingLocked' in row ? row.openingLocked : false, confirm: false, iconKey: 'iconKey' in row ? row.iconKey ?? '' : '', colorKey: 'colorKey' in row ? row.colorKey ?? '' : '' }); setFormError(''); setNotice('');
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); if (!form || saving || writeLock.current) return;
    const name = form.name.trim();
    if (!name || name.length > 100) { setFormError('Introduce un nombre de entre 1 y 100 caracteres.'); return; }
    if (tab === 'accounts' && (!/^-?\d{1,16}(\.\d{1,2})?$/.test(form.openingBalance) || !form.openingDate || (form.kind === 'bank' && !form.bankId)
      || (form.kind === 'cash' && form.openingBalance.startsWith('-')))) { setFormError('Revisa banco, fecha y saldo inicial (máximo dos decimales; efectivo no negativo).'); return; }
    const body = { name, isActive: form.isActive, version: form.version,
      ...(tab === 'categories' ? { kind: form.kind, iconKey: form.iconKey || null, colorKey: form.colorKey || null } : {}),
      ...(tab === 'accounts' ? { kind: form.kind, bankId: form.kind === 'bank' ? form.bankId : null, openingBalance: form.openingBalance, openingDate: form.openingDate, currency: 'USD', confirmOpeningChange: form.confirm } : {}) };
    const controller = new AbortController(); activeRequest.current = controller;
    writeLock.current = true; setSaving(true); setFormError(''); setNotice('');
    try {
      await catalogRequest(`${tab}${form.id ? `/${form.id}` : ''}`, form.id ? 'PUT' : 'POST', body, controller.signal);
      if (!controller.signal.aborted) { setForm(null); setNotice(`${titles[tab] === 'Bancos' ? 'Banco' : tab === 'accounts' ? 'Cuenta' : 'Categoría'} ${form.id ? (tab === 'banks' ? 'actualizado' : 'actualizada') : (tab === 'banks' ? 'creado' : 'creada')}.`); setRevision(value => value + 1); title.current?.focus(); }
    } catch (cause) { if (!controller.signal.aborted) fail(cause, true); }
    finally { writeLock.current = false; if (!controller.signal.aborted) setSaving(false); }
  }
  async function initialize() {
    if (saving || writeLock.current) return; writeLock.current = true; setSaving(true); setError(''); setNotice('');
    const controller = new AbortController(); activeRequest.current = controller;
    try { await catalogRequest('categories/initialize', 'POST', {}, controller.signal); if (!controller.signal.aborted) { setNotice('Categorías listas para usar.'); setRevision(value => value + 1); } }
    catch (cause) { if (!controller.signal.aborted) fail(cause, false); }
    finally { writeLock.current = false; if (!controller.signal.aborted) setSaving(false); }
  }
  const allRows: Array<Bank | Account | Category> = tab === 'banks' ? bankRows : tab === 'accounts' ? accountRows : categoryRows;
  const rows = allRows.filter(row => inactive || row.isActive);
  const localError = formError.startsWith('Introduce') || formError.startsWith('Revisa');
  const fieldError = (id: string, invalid: boolean, message: string) => <FieldError id={id} message={localError && invalid ? message : ''} />;
  const change = (patch: Partial<Form>) => setForm(current => current ? { ...current, ...patch } : null);
  return <section className="catalog" aria-label="Gestión financiera">
    <nav className="catalog-nav" aria-label="Catálogos financieros">{(['banks', 'accounts', 'categories'] as Catalog[]).map(item =>
      <button key={item} disabled={saving} aria-current={tab === item ? 'page' : undefined} onClick={() => navigate(item)}>{titles[item]}</button>)}</nav>
    <div ref={element => { if (element) { const heading = element.querySelector('h1'); if (heading) { heading.tabIndex = -1; title.current = heading; } } }}><PageHeading privacyControl title={titles[tab]} description={tab === 'accounts' ? 'Cada cuenta, en un solo lugar.' : tab === 'banks' ? 'Organiza tus cuentas por banco.' : 'Dale un lugar a cada gasto e ingreso.'}><button className="primary-button" disabled={saving || loading} onClick={() => { setForm(emptyForm(tab)); setFormError(''); setNotice(''); }}>Añadir {singular[tab]}</button></PageHeading></div>
    <SuccessNotice message={notice} />
    {error && <Feedback kind="error"><p>{error}</p><button disabled={saving} onClick={() => setRevision(value => value + 1)}>Reintentar</button></Feedback>}
    {form && <FormSheet title={`${form.id ? 'Editar' : 'Añadir'} ${singular[tab]}`} busy={saving} onClose={() => setForm(null)}><form className="catalog-form" onSubmit={event => void submit(event)} noValidate aria-busy={saving} aria-labelledby="catalog-form-title">
      <h2 id="catalog-form-title">{form.id ? 'Editar' : 'Añadir'} {singular[tab]}</h2>
      <label htmlFor="catalog-name">Nombre</label><div className="phone-field"><input ref={input} id="catalog-name" value={form.name} maxLength={100} required disabled={saving} onChange={event => change({ name: event.target.value })} aria-invalid={localError && (!form.name.trim() || form.name.length > 100)} aria-describedby={formError ? 'catalog-form-error' : undefined} /></div>
      {fieldError('catalog-name-error', !form.name.trim() || form.name.length > 100, 'El nombre es obligatorio (máximo 100 caracteres).')}{tab !== 'banks' && <><label htmlFor="catalog-kind">Tipo</label><select id="catalog-kind" value={form.kind} disabled={saving || form.locked} onChange={event => change({ kind: event.target.value, bankId: '' })}>
        {tab === 'accounts' ? <><option value="cash">Efectivo</option><option value="bank">Bancaria</option></> : <><option value="expense">Gasto</option><option value="income">Ingreso</option></>}
      </select></>}
      {tab === 'accounts' && <>
        {form.kind === 'bank' && <><label htmlFor="catalog-bank">Banco</label><select id="catalog-bank" aria-invalid={localError && !form.bankId} aria-describedby="catalog-bank-error" required value={form.bankId} disabled={saving || form.locked} onChange={event => change({ bankId: event.target.value })}>
          <option value="">Selecciona un banco</option>{bankRows.filter(bank => bank.isActive || bank.id === form.bankId).map(bank => <option key={bank.id} value={bank.id}>{bank.name}{!bank.isActive ? ' (inactivo)' : ''}</option>)}
        </select>{fieldError('catalog-bank-error', !form.bankId, 'Selecciona un banco propio activo.')}{!bankRows.some(bank => bank.isActive) && <p>Primero añade tu banco. <button type="button" className="text-button" onClick={() => navigate('banks')}>Ir a Bancos</button></p>}</>}
        <label htmlFor="catalog-balance">Saldo inicial (USD)</label><div className="phone-field"><input id="catalog-balance" inputMode="decimal" type="text" required value={form.openingBalance} disabled={saving || form.locked} onChange={event => change({ openingBalance: event.target.value })} aria-invalid={localError && (!/^-?\d{1,16}(\.\d{1,2})?$/.test(form.openingBalance) || form.kind === 'cash' && form.openingBalance.startsWith('-'))} aria-describedby="balance-hint catalog-balance-error" /></div>
        {fieldError('catalog-balance-error', !/^-?\d{1,16}(\.\d{1,2})?$/.test(form.openingBalance) || form.kind === 'cash' && form.openingBalance.startsWith('-'), 'Revisa el saldo inicial; efectivo no admite negativos.')}<p className="field-hint" id="balance-hint">Usa punto decimal y hasta dos decimales. Efectivo no admite saldo negativo.</p>
        <label htmlFor="catalog-date">Fecha de apertura</label><div className="phone-field"><input id="catalog-date" aria-invalid={localError && !form.openingDate} aria-describedby="catalog-date-error" type="date" required value={form.openingDate} disabled={saving || form.locked} onChange={event => change({ openingDate: event.target.value })} /></div>
        {fieldError('catalog-date-error', !form.openingDate, 'Selecciona la fecha de apertura.')}{form.locked ? <p>La apertura está protegida por movimientos y no puede modificarse.</p> : form.id && <label className="catalog-check"><input type="checkbox" checked={form.confirm} disabled={saving} onChange={event => change({ confirm: event.target.checked })} />Confirmo cualquier cambio de saldo o fecha de apertura</label>}
      </>}
      {form.id && <label className="catalog-check"><input type="checkbox" checked={form.isActive} disabled={saving} onChange={event => change({ isActive: event.target.checked })} />{tab === 'banks' ? 'Banco activo' : tab === 'accounts' ? 'Cuenta activa' : 'Categoría activa'}</label>}
      {tab === 'categories' && <CategoryAppearancePicker name={form.name} iconKey={form.iconKey} colorKey={form.colorKey} disabled={saving} onChange={change} />}
      {formError && <Feedback kind="error" id="catalog-form-error">{formError}</Feedback>}<Processing active={saving} />
      <div className="catalog-actions"><button className="primary-button" disabled={saving} type="submit">{saving ? 'Guardando…' : 'Guardar'}</button><button className="secondary-button" disabled={saving} type="button" onClick={() => { setForm(null); title.current?.focus(); }}>Cancelar</button></div>
    </form></FormSheet>}
    {!loading && !error && tab === 'accounts' && !accountRows.length && <div className="setup-card"><span className="list-symbol"><UiIcon name="wallet" /></span><div><h2>Comienza con lo que tienes hoy</h2><p>Añade tu efectivo o una cuenta bancaria. Después elige las categorías que usarás.</p><button className="text-button" onClick={() => navigate('categories')}>Preparar mis categorías</button></div></div>}
    {!loading && !error && tab === 'categories' && !categoryRows.length && <div className="setup-card"><div><h2>Un comienzo más fácil</h2><p>Puedes añadir las categorías sugeridas o crear las tuyas. Tú decides.</p></div></div>}
    <div className="catalog-tools"><label className="catalog-check"><input type="checkbox" checked={inactive} onChange={event => setInactive(event.target.checked)} />Mostrar inactivos</label>
      {tab === 'categories' && <button className="secondary-button" disabled={saving || loading} onClick={() => void initialize()}>Añadir categorías iniciales</button>}</div>
    {loading ? <p role="status">Cargando {titles[tab].toLowerCase()}…</p> : error ? null : rows.length === 0 ? <EmptyState title={`Tus ${titles[tab].toLowerCase()}, a tu manera`}>No hay {titles[tab].toLowerCase()} {tab === 'banks' ? inactive ? 'registrados' : 'activos' : inactive ? 'registradas' : 'activas'}. Añade {tab === 'banks' ? 'el primero' : 'la primera'} para comenzar.</EmptyState> :
      <ul className="catalog-list">{rows.map(row => <li key={row.id}>
        {'isInitial' in row ? <CategorySymbol category={row} /> : <span className="list-symbol"><UiIcon name={tab === 'banks' ? 'bank' : 'wallet'} /></span>}<div><h2>{'openingBalance' in row ? accountReference(row, bankRows, accountRows) : row.name}</h2><p>{row.isActive ? 'Activo' : 'Inactivo'}{'kind' in row ? row.kind === 'bank' ? ' · Bancaria' : row.kind === 'cash' ? ' · Efectivo' : row.kind === 'income' ? ' · Ingreso' : ' · Gasto' : ''}</p>
          {'bankId' in row && row.bankId && <p>Banco: {bankRows.find(bank => bank.id === row.bankId)?.name ?? 'No disponible'}</p>}
          {'openingBalance' in row && <><dl><div><dt>Saldo actual</dt><dd><PrivateAmount value={row.currentBalance} /></dd></div></dl><details><summary>Datos de apertura</summary><p><PrivateAmount value={row.openingBalance} /> · {row.openingDate}</p></details></>}
        </div><button className="secondary-button" disabled={saving} onClick={() => edit(row)} aria-label={`Editar ${'openingBalance' in row ? accountReference(row, bankRows, accountRows) : row.name}`}>Editar</button>
      </li>)}</ul>}
    {tab === 'accounts' && <p className="field-hint">Tu saldo incluye los movimientos confirmados.</p>}
  </section>;
}

export function CatalogApp(props: { onSessionExpired: () => void; profile?: ReactNode }) {
  return <PrivacyProvider><FinanceShell {...props} /></PrivacyProvider>;
}
function FinanceShell({ onSessionExpired, profile }: { onSessionExpired: () => void; profile?: ReactNode }) {
  const [catalogTab, setCatalogTab] = useState<Catalog>('accounts');
  const [section, setSection] = useState<Destination>('home');
  const [quickExpense, setQuickExpense] = useState(false), [visit, setVisit] = useState(0);
  const [quickKind, setQuickKind] = useState<'expense' | 'income'>('expense');
  const content = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState('');
  const labels = { home: 'Inicio', movements: 'Actividad', summary: 'Resumen', settings: 'Ajustes' } as const;
  const icons = { home: 'home', movements: 'activity', summary: 'summary', settings: 'settings' } as const;
  const active = section === 'catalogs' || section === 'cards' ? 'settings' : section === 'commitments' ? 'summary' : section;
  function navigate(destination: Destination, quick = false) { setNotice(''); if (destination === 'catalogs') setCatalogTab('accounts'); if (quick) setQuickKind('expense'); setQuickExpense(quick); setSection(quick ? 'home' : destination); setVisit(value => value + 1); }
  useEffect(() => { if (visit) { content.current?.focus(); window.scrollTo({ top: 0 }); } }, [visit]);
  return <div className={`finance-shell shell-v2 ${quickExpense ? 'quick-open' : ''}`}><a className="skip-link" href="#finance-content">Ir al contenido financiero</a>
    {!quickExpense && <header className="v2-brand"><button className="brand-word" onClick={() => navigate('home')} aria-label="alinea. · Inicio"><Brand /></button><button className="profile-button" aria-label="Tu perfil y ajustes" onClick={() => navigate('settings')}><UiIcon name="user" /></button></header>}
    {!quickExpense && <nav className="finance-navigation" aria-label="Finanzas">{(Object.keys(labels) as (keyof typeof labels)[]).map(key => <button key={key} aria-current={active === key ? 'page' : undefined} onClick={() => navigate(key)}><UiIcon name={icons[key]} /><span>{labels[key]}</span></button>)}</nav>}
    <div id="finance-content" className="finance-content" ref={content} tabIndex={-1} key={`${section}-${visit}`}>
      <SuccessNotice message={notice} />
      {quickExpense ? <QuickMovement initialKind={quickKind} onClose={() => navigate('home')} onSetup={catalog => { navigate('catalogs'); setCatalogTab(catalog); }} onSaved={kind => { setQuickExpense(false); setSection('home'); setVisit(v => v + 1); setNotice(`${kind === 'expense' ? 'Gasto' : 'Ingreso'} registrado correctamente.`); }} onSessionExpired={onSessionExpired} />
        : section === 'home' || section === 'summary' ? <Dashboard summary={section === 'summary'} onSessionExpired={onSessionExpired} navigate={navigate} />
        : section === 'settings' ? <section className="v2-settings"><PageHeading title="Ajustes" description="Tu espacio, a tu manera." /><div className="settings-layout">{profile}<div className="settings-links">{([
          { title: 'Cuentas', description: 'Efectivo y cuentas bancarias', icon: 'wallet', catalog: 'accounts' },
          { title: 'Bancos', description: 'Dónde guardas tu dinero', icon: 'bank', catalog: 'banks' },
          { title: 'Categorías', description: 'Organiza gastos e ingresos', icon: 'tag', catalog: 'categories' },
          { title: 'Tarjetas', description: 'Débito, crédito, compras y pagos', icon: 'card', destination: 'cards' },
          { title: 'Compromisos', description: 'Lo que tienes previsto', icon: 'calendar', destination: 'commitments' }
        ] as const).map(row => <button className="settings-row" key={row.title} onClick={() => { if ('catalog' in row) { navigate('catalogs'); setCatalogTab(row.catalog); } else navigate(row.destination); }}><span className="list-symbol"><UiIcon name={row.icon} /></span><span><strong>{row.title}</strong>{' '}<small>{row.description}</small></span><UiIcon name="chevron" /></button>)}<InstallApp /></div></div></section>
        : section === 'catalogs' ? <CatalogContent initialTab={catalogTab} onSessionExpired={onSessionExpired} /> : section === 'movements' ? <TransactionsApp onQuick={kind => { navigate('home', true); setQuickKind(kind); }} onSessionExpired={onSessionExpired} /> : <PlanningApp mode={section} onSessionExpired={onSessionExpired} />}
    </div>
  </div>;
}
