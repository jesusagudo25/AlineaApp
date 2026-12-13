import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Feedback, SuccessNotice, operationError } from './Feedback';
import { CategoryAppearancePicker, CategorySymbol, visualColor, visualIcon } from './CategoryVisual';
import { CatalogContent } from './CatalogApp';
import { PlanningApp } from './PlanningApp';
import { QuickMovement } from './QuickMovement';
import { catalogRequest } from './api';
import { AuthError } from '../auth/api';
vi.mock('./api', async original => ({ ...await original<typeof import('./api')>(), catalogRequest: vi.fn() }));
const api = vi.mocked(catalogRequest);
beforeEach(() => { api.mockReset(); api.mockResolvedValue([]); });
afterEach(() => vi.useRealTimers());
it('presenta cinco estados con semántica y éxito temporal sin exigir interacción', () => {
  const view = render(<><Feedback kind="error">Error de negocio</Feedback><Feedback kind="warning">Confirma la decisión</Feedback><Feedback kind="info">Información</Feedback><Feedback kind="processing">Registrando…</Feedback></>);
  expect(screen.getByRole('alert')).toHaveTextContent('Error de negocio'); expect(screen.getAllByRole('status')).toHaveLength(3);
  view.unmount(); vi.useFakeTimers(); const notice = render(<SuccessNotice message="Gasto registrado correctamente" />);
  expect(screen.getByRole('status')).toHaveTextContent('Gasto registrado'); act(() => vi.advanceTimersByTime(8000)); expect(screen.queryByRole('status')).toBeNull();
  notice.rerender(<SuccessNotice message="" />); notice.rerender(<SuccessNotice message="Gasto registrado correctamente" />); expect(screen.getByRole('status')).toBeInTheDocument();
});
it('distingue negocio de resultado desconocido y no usa mensajes técnicos del servidor', () => {
  expect(operationError(new AuthError(409, 'La categoría cambió.'))).toBe('La categoría cambió.');
  expect(operationError(new TypeError('private transport detail'))).toContain('No pudimos confirmar el resultado');
  expect(operationError(new AuthError(500, 'internal secret'))).not.toContain('internal secret');
});
it('fallback compatible y catálogo seguro ante valores desconocidos', () => {
  expect(visualIcon({name:'Alimentación', iconKey:null, colorKey:null})).toBe('food');
  expect(visualColor({name:'Otra', iconKey:'<svg>', colorKey:'url(x)'})).toBe('blue');
  const view = render(<CategorySymbol category={{name:'Otra', iconKey:'<svg>', colorKey:'url(x)'}} />);
  expect(view.container.innerHTML).not.toContain('url(x)'); expect(view.container.querySelector('svg')).toBeInTheDocument();
});
it('permite elegir icono y color con selección accesible y vista previa', () => {
  const change = vi.fn(); render(<CategoryAppearancePicker name="Mascotas" iconKey="pets" colorKey="violet" disabled={false} onChange={change} />);
  expect(screen.getByRole('button',{name:'Mascotas'})).toHaveAttribute('aria-pressed','true');
  fireEvent.click(screen.getByRole('button',{name:'Salario'})); expect(change).toHaveBeenCalledWith({iconKey:'salary'});
  fireEvent.click(screen.getByRole('button',{name:'Color Verde'})); expect(change).toHaveBeenCalledWith({colorKey:'green'});
  expect(screen.getByLabelText('Vista previa de categoría')).toHaveTextContent('Mascotas');
});
it('crea categoría personalizada, conserva borrador ante negocio y bloquea doble envío', async () => {
  render(<CatalogContent initialTab="categories" onSessionExpired={vi.fn()} />); await screen.findByText(/No hay categorías activas/);
  fireEvent.click(screen.getByRole('button',{name:'Añadir categoría'})); fireEvent.change(screen.getByLabelText('Nombre',{exact:true}),{target:{value:'Mascotas'}});
  fireEvent.click(screen.getByRole('button',{name:'Mascotas'})); fireEvent.click(screen.getByRole('button',{name:'Color Violeta'}));
  api.mockRejectedValueOnce(new AuthError(409,'Ya existe una categoría.')); fireEvent.click(screen.getByRole('button',{name:'Guardar'})); await screen.findByRole('alert');
  expect(screen.getByLabelText('Nombre',{exact:true})).toHaveValue('Mascotas'); expect(screen.getByRole('button',{name:'Mascotas'})).toHaveAttribute('aria-pressed','true');
  let done: (v:unknown)=>void = ()=>{}; api.mockImplementationOnce(()=>new Promise(resolve=>{done=resolve;}));
  const form=screen.getByRole('form',{name:'Añadir categoría'}); fireEvent.submit(form); fireEvent.submit(form);
  expect(api.mock.calls.filter(c=>c[1]==='POST')).toHaveLength(2); expect(screen.getByRole('button',{name:'Guardando…'})).toBeDisabled();
  expect(screen.getByText('Procesando solicitud')).toBeInTheDocument(); done({}); await screen.findByText('Categoría creada.');
  expect(api.mock.calls.filter(c=>c[1]==='POST').at(-1)?.[2]).toMatchObject({iconKey:'pets',colorKey:'violet',kind:'expense'});
});
it('edita categoría existente manteniendo ID, clasificación y valores elegidos',async()=>{
  const category={id:'existing',version:'v',name:'Ensayo',kind:'income',isActive:true,isInitial:false,iconKey:'salary',colorKey:'green'};
  api.mockImplementation(async path=>path==='categories'?[category]:[]); render(<CatalogContent initialTab="categories" onSessionExpired={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button',{name:'Editar Ensayo'})); expect(screen.getByRole('button',{name:'Salario'})).toHaveAttribute('aria-pressed','true');
  fireEvent.click(screen.getByRole('button',{name:'Color Azul'})); fireEvent.click(screen.getByRole('button',{name:'Guardar'}));
  await waitFor(()=>expect(api).toHaveBeenCalledWith('categories/existing','PUT',expect.objectContaining({kind:'income',version:'v',iconKey:'salary',colorKey:'blue'}),expect.any(AbortSignal)));
});
it('asocia los errores locales a los campos de tarjeta sin enviar la solicitud',async()=>{
  render(<PlanningApp mode="cards" onSessionExpired={vi.fn()} />);
  await waitFor(()=>expect(screen.getByRole('button',{name:'Añadir tarjeta'})).not.toBeDisabled());
  fireEvent.click(screen.getByRole('button',{name:'Añadir tarjeta'}));
  fireEvent.click(screen.getByRole('button',{name:'Guardar'}));
  expect(screen.getByLabelText('Alias de tarjeta')).toHaveAttribute('aria-invalid','true');
  expect(screen.getByLabelText('Límite de crédito (USD)')).toHaveAccessibleDescription('Introduce un importe positivo con hasta dos decimales.');
  expect(api.mock.calls.some(c=>c[1]==='POST')).toBe(false);
});
it('asocia validación al importe rápido y conserva el control de recuperación',async()=>{
  render(<QuickMovement onClose={vi.fn()} onSaved={vi.fn()} onSetup={vi.fn()} onSessionExpired={vi.fn()} />);
  await waitFor(()=>expect(screen.getByRole('button',{name:'Guardar gasto'})).not.toBeDisabled());
  fireEvent.click(screen.getByRole('button',{name:'Guardar gasto'}));
  expect(screen.getByLabelText('Importe del gasto')).toHaveAttribute('aria-invalid','true');
  expect(screen.getByLabelText('Importe del gasto')).toHaveAccessibleDescription(/Introduce un importe positivo/);
  expect(screen.getByRole('alert')).toBeInTheDocument(); expect(api.mock.calls.some(c=>c[1]==='POST')).toBe(false);
});
