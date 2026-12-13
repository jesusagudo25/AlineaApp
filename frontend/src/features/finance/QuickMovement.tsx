import { CategorySymbol } from './CategoryVisual';
import { Feedback, FieldError, Processing, operationError } from './Feedback';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AuthError } from '../auth/api';
import { accounts, banks, categories, catalogRequest, type Bank, type Account, type Category } from './api';
import { cards, type Card } from './planning-api';
import { businessToday, movement, validAmount } from './transactions-api';
import { UiIcon } from './UiIcon';
import { accountReference } from './account-reference';

export function QuickMovement({ onClose, onSaved, onSetup, onSessionExpired, initialKind = 'expense' }: { onClose: () => void; onSaved: (kind: 'expense' | 'income') => void; onSetup: (catalog: 'accounts' | 'categories') => void; onSessionExpired: () => void; initialKind?: 'expense' | 'income' }) {
  const [rows, setRows] = useState<{ banks: Bank[]; accounts: Account[]; categories: Category[]; cards: Card[] } | null>(null);
  const [kind, setKind] = useState<'expense' | 'income'>(initialKind), [amount, setAmount] = useState(''), [categoryId, setCategory] = useState('');
  const [payment, setPayment] = useState(''), [date, setDate] = useState(businessToday), [description, setDescription] = useState('');
  const [all, setAll] = useState(false), [saving, setSaving] = useState(false), [error, setError] = useState(''), [revision, setRevision] = useState(0);
  const key = useRef(crypto.randomUUID()), locked = useRef(false), request = useRef<AbortController | null>(null), heading = useRef<HTMLHeadingElement>(null), errorRef = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLElement>(null);
  useEffect(() => { heading.current?.focus(); return () => request.current?.abort(); }, []);
  useEffect(() => {
    const viewport = window.visualViewport;
    function resize() {
      const top = Math.max(0, (screen.current?.getBoundingClientRect().top ?? 0) - (viewport?.offsetTop ?? 0));
      screen.current?.style.setProperty('--quick-height', `${Math.max(160, (viewport?.height ?? window.innerHeight) - top)}px`);
      if (document.activeElement instanceof HTMLInputElement) document.activeElement.scrollIntoView({ block: 'nearest' });
    }
    resize(); viewport?.addEventListener('resize', resize);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    const root = document.getElementById('root'); if (root) observer?.observe(root);
    return () => { viewport?.removeEventListener('resize', resize); observer?.disconnect(); };
  }, []);
  useEffect(() => {
    const controller = new AbortController(); setRows(null); setError('');
    void Promise.all([catalogRequest('accounts', 'GET', undefined, controller.signal), catalogRequest('categories', 'GET', undefined, controller.signal), catalogRequest('cards', 'GET', undefined, controller.signal), catalogRequest('banks', 'GET', undefined, controller.signal)])
      .then(([a, c, t, b]) => { if (controller.signal.aborted) return;
        const next = { banks: banks(b), accounts: accounts(a).filter(r => r.isActive), categories: categories(c).filter(r => r.isActive), cards: cards(t).filter(r => r.isActive) };
        setRows(next);
        const options = [...next.accounts.map(r => `account:${r.id}`), ...(kind === 'income' ? [] : next.cards.filter(r => r.kind === 'credit' || next.accounts.some(a => a.id === r.accountId)).map(r => `card:${r.id}`))];
        setPayment(current => options.includes(current) ? current : options.length === 1 ? options[0]! : '');
      }).catch((cause: unknown) => { if (!controller.signal.aborted) fail(cause); });
    return () => controller.abort();
  }, [revision]);
  function fail(cause: unknown) {
    if (cause instanceof AuthError && cause.status === 401) { onSessionExpired(); return; }
    setError(operationError(cause));
  }
  function changed() { key.current = crypto.randomUUID(); setError(''); }
  const options = rows?.categories.filter(r => r.kind === kind) ?? [], selected = options.find(r => r.id === categoryId);
  const card = payment.startsWith('card:') ? rows?.cards.find(r => r.id === payment.slice(5)) : undefined;
  const account = card ? rows?.accounts.find(r => r.id === card.accountId) : rows?.accounts.find(r => r.id === payment.slice(8));
  const invalid = error.startsWith('Indica');
  const amountError = invalid && !validAmount(amount.replace(',', '.')) ? 'Introduce un importe positivo con hasta dos decimales.' : '';
  const categoryError = invalid && !selected ? 'Selecciona una categoría.' : '';
  const paymentError = invalid && !payment ? 'Selecciona una cuenta o tarjeta.' : '';
  const opening = card && card.openingDate > (account?.openingDate ?? '') ? card.openingDate : account?.openingDate;
  const dateError = invalid && (!date || date > businessToday() || !!opening && date < opening) ? 'Selecciona una fecha desde la apertura y hasta hoy.' : '';
  async function submit(event: FormEvent) {
    event.preventDefault(); if (locked.current) return;
    if (!rows || !validAmount(amount.replace(',', '.')) || !selected || !payment || (!account && card?.kind !== 'credit') || (kind === 'income' && card)
      || !date || date > businessToday() || (opening && date < opening)) {
      setError('Indica un importe positivo de hasta dos decimales, categoría, medio de pago, concepto y una fecha válida.');
      requestAnimationFrame(() => errorRef.current?.focus()); return;
    }
    locked.current = true; setSaving(true); setError(''); const controller = new AbortController(); request.current = controller;
    try {
      const result = await catalogRequest('transactions', 'POST', { requestId: key.current, kind, accountId: card?.kind === 'credit' ? null : account!.id, cardId: card?.id ?? null,
        categoryId, amount: amount.replace(',', '.'), date, description: description.trim() || selected.name, destinationAccountId: null }, controller.signal);
      movement(result);
      if (!controller.signal.aborted) onSaved(kind);
    } catch (cause: unknown) { if (!controller.signal.aborted) { fail(cause); requestAnimationFrame(() => errorRef.current?.focus()); } }
    finally { locked.current = false; if (!controller.signal.aborted) setSaving(false); }
  }
  return <section ref={screen} className="quick-movement" aria-labelledby="quick-title">
    <header className="quick-header"><button type="button" className="icon-button" aria-label="Volver a Inicio" disabled={saving} onClick={onClose}><UiIcon name="back" /></button><h1 id="quick-title" ref={heading} tabIndex={-1}>{kind === 'expense' ? 'Nuevo gasto' : 'Nuevo ingreso'}</h1><button type="button" className="icon-button" aria-label="Cerrar registro" disabled={saving} onClick={onClose}><UiIcon name="close" /></button></header>
    <form onSubmit={event => void submit(event)} noValidate aria-label="Nuevo movimiento rápido" aria-busy={saving}>
      <div className="quick-fields">
      <div className="movement-switch" aria-label="Tipo de movimiento">{(['expense', 'income'] as const).map(value => <button key={value} type="button" aria-pressed={kind === value} disabled={saving} onClick={() => { changed(); setKind(value); setCategory(''); setDescription(''); if (value === 'income' && payment.startsWith('card:')) setPayment(rows?.accounts.length === 1 ? `account:${rows.accounts[0]!.id}` : ''); }}>{value === 'expense' ? 'Gasto' : 'Ingreso'}</button>)}</div>
      <div className="quick-amount"><label htmlFor="quick-amount">Importe del {kind === 'expense' ? 'gasto' : 'ingreso'}</label><div className={amount.length > 10 ? 'long-amount' : ''}><span aria-hidden="true">$</span><input id="quick-amount" style={{ width: `${Math.max(amount.length, 4) + .8}ch` }} inputMode="decimal" autoComplete="off" placeholder="0.00" maxLength={19} disabled={saving} value={amount} onChange={e => { changed(); setAmount(e.target.value); }} aria-invalid={!!amountError} aria-describedby={`quick-currency${amountError ? ' quick-amount-error' : ''}`} /></div><span id="quick-currency">USD</span><FieldError id="quick-amount-error" message={amountError} /></div>
      {error && <div className="quick-error-host" ref={errorRef} tabIndex={-1}><Feedback kind="error">{error}</Feedback>{!rows && <button type="button" className="text-button" onClick={() => setRevision(v => v + 1)}>Reintentar</button>}</div>}
      {!rows && !error && <p role="status">Cargando tus cuentas y categorías…</p>}
      {rows && <>
        <fieldset className="quick-categories" aria-invalid={!!categoryError} aria-describedby={categoryError ? 'quick-category-error' : undefined}><legend>Categoría</legend><FieldError id="quick-category-error" message={categoryError} /><div className="category-grid">{(all ? options : options.slice(0, 6)).map(row => <button key={row.id} type="button" aria-pressed={categoryId === row.id} disabled={saving} onClick={() => { changed(); setCategory(row.id); if (!description || description === selected?.name) setDescription(row.name); }}><CategorySymbol category={row} /><span>{row.name}</span></button>)}</div>
          {options.length > 6 && <button type="button" className="text-button" aria-expanded={all} onClick={() => setAll(v => !v)}>{all ? 'Ver menos' : 'Ver todas las categorías'}</button>}
          {!options.length && <p>No tienes categorías de {kind === 'expense' ? 'gasto' : 'ingreso'}. <button type="button" className="text-button" onClick={() => onSetup('categories')}>Configurar categorías</button></p>}
        </fieldset>
        <div className="quick-payment"><UiIcon name="wallet" /><div><label htmlFor="quick-payment">{kind === 'expense' ? 'Medio de pago' : 'Cuenta de destino'}</label><select id="quick-payment" aria-invalid={!!paymentError} aria-describedby={paymentError ? 'quick-payment-error' : undefined} value={payment} disabled={saving} onChange={e => { changed(); setPayment(e.target.value); }}><option value="">Selecciona una cuenta{kind === 'expense' ? ' o tarjeta' : ''}</option>{rows.accounts.map(row => <option key={row.id} value={`account:${row.id}`}>{accountReference(row, rows.banks, rows.accounts)}</option>)}{kind === 'expense' && rows.cards.filter(row => row.kind === 'credit' || rows.accounts.some(a => a.id === row.accountId)).map(row => <option key={row.id} value={`card:${row.id}`}>{row.name} · {row.kind === 'credit' ? 'Crédito' : 'Débito'}</option>)}</select><FieldError id="quick-payment-error" message={paymentError} /></div></div>
        {!rows.accounts.length && (kind === 'income' || !rows.cards.some(r => r.kind === 'credit')) && <p>Primero necesitas un medio de pago. <button type="button" className="text-button" onClick={() => onSetup('accounts')}>Crear una cuenta</button></p>}
        <div className="quick-note"><UiIcon name="note" /><div><label htmlFor="quick-description">Concepto / nota (opcional)</label><input id="quick-description" maxLength={500} value={description} placeholder="Añadir nota" disabled={saving} onChange={e => { changed(); setDescription(e.target.value); }} /><small>{!description && selected ? `Se usará: ${selected.name}` : 'Puedes editar el concepto de la categoría.'}</small></div></div>
        <details className="quick-date" open={dateError ? true : undefined}><summary>Fecha · {date === businessToday() ? 'Hoy' : date}</summary><label htmlFor="quick-date">Fecha del movimiento</label><input id="quick-date" aria-invalid={!!dateError} aria-describedby={dateError ? 'quick-date-error' : undefined} type="date" value={date} min={opening} max={businessToday()} disabled={saving} onChange={e => { changed(); setDate(e.target.value); }} /><FieldError id="quick-date-error" message={dateError} /></details>
      </>}
      </div>
      <footer className="quick-save"><Processing active={saving} text="Registrando el movimiento…" /><button className="primary-button" type="submit" disabled={saving || !rows}>{saving ? 'Guardando…' : kind === 'expense' ? 'Guardar gasto' : 'Guardar ingreso'}</button></footer>
    </form>
  </section>;
}
