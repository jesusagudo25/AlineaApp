import { renderWithVisibleAmounts as render } from './privacy-test-utils';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthError } from '../auth/api';
import { Dashboard, localGreeting } from './Dashboard';
import { CatalogApp } from './CatalogApp';
import { catalogRequest } from './api';
vi.mock('./api', async original => ({ ...await original<typeof import('./api')>(), catalogRequest: vi.fn() }));
const api = vi.mocked(catalogRequest);
const emptyHistory = { items: [], total: 0, page: 1, pageSize: 5, income: '50.00', expense: '25.00' };
const balance = { items: [], actualAvailable: '525.00', pendingExpenses: '20.00', estimatedAvailable: '505.00' };
function respond(path: string): unknown { return path === 'accounts' || path === 'cards' || path === 'banks' || path === 'categories' ? [] : path.startsWith('transactions?') ? emptyHistory : balance; }
beforeEach(() => { vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined); api.mockReset(); api.mockImplementation(async path => respond(path)); });
describe('inicio financiero real', () => {
  it('saluda según la hora local sin cambiar las fechas financieras', () => {
    expect(localGreeting(8)).toBe('Hola, buenos días'); expect(localGreeting(15)).toBe('Hola, buenas tardes'); expect(localGreeting(22)).toBe('Hola, buenas noches');
  });
  it('usa los totales del servidor, sin estimar saldos desde listas vacías', async () => {
    const navigate = vi.fn(); render(<Dashboard onSessionExpired={vi.fn()} navigate={navigate} />);
    expect(screen.getByRole('status')).toHaveTextContent('Cargando'); expect(screen.queryByTestId('dashboard-balance')).not.toBeInTheDocument();
    expect(await screen.findByTestId('dashboard-balance')).toHaveTextContent('$525.00');
    expect(screen.getByTestId('dashboard-estimate')).toHaveTextContent('$505.00');
    expect(screen.getByTestId('dashboard-income')).toHaveTextContent('$50.00'); expect(screen.getByTestId('dashboard-expense')).toHaveTextContent('$25.00');
    expect(screen.getByText(/Todavía no hay movimientos/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar gasto' })); expect(navigate).toHaveBeenCalledWith('movements', true);
    fireEvent.click(screen.getByRole('button', { name: 'Crear una cuenta' })); expect(navigate).toHaveBeenCalledWith('catalogs');
  });
  it('consulta el período en el servidor y conserva recientes sin ese filtro', async () => {
    render(<Dashboard summary onSessionExpired={vi.fn()} navigate={vi.fn()} />); await screen.findByTestId('dashboard-balance');
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-01-31' } });
    fireEvent.click(screen.getByRole('button', { name: 'Consultar período' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('transactions?from=2026-01-01&to=2026-01-31&pageSize=5', 'GET', undefined, expect.any(AbortSignal)));
    expect(api).toHaveBeenCalledWith('transactions?pageSize=5', 'GET', undefined, expect.any(AbortSignal));
    expect(api).toHaveBeenCalledWith('commitments/pending?from=2026-01-01&to=2026-01-31', 'GET', undefined, expect.any(AbortSignal));
  });
  it('no muestra ceros ni datos anteriores ante fallos o contratos inválidos y permite recuperar', async () => {
    render(<Dashboard summary onSessionExpired={vi.fn()} navigate={vi.fn()} />); await screen.findByTestId('dashboard-balance');
    api.mockResolvedValue({}); fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    await screen.findByRole('alert'); expect(screen.queryByTestId('dashboard-balance')).not.toBeInTheDocument();
    expect(screen.queryByText(/Todavía no hay movimientos/)).not.toBeInTheDocument();
    api.mockImplementation(async path => respond(path)); fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByTestId('dashboard-balance')).toHaveTextContent('$525.00');
  });
  it('renueva sesión ante 401 sin mostrar contenido privado', async () => {
    api.mockRejectedValue(new AuthError(401, 'Sesión vencida')); const expired = vi.fn();
    render(<Dashboard onSessionExpired={expired} navigate={vi.fn()} />);
    await waitFor(() => expect(expired).toHaveBeenCalled()); expect(screen.queryByTestId('dashboard-balance')).not.toBeInTheDocument();
  });
  it('aborta consultas al salir y no publica respuestas tardías', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    api.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    const view = render(<Dashboard onSessionExpired={vi.fn()} navigate={vi.fn()} />);
    const signal = api.mock.calls[0]![3] as AbortSignal; view.unmount(); expect(signal.aborted).toBe(true);
    await act(async () => { resolve([]); }); expect(screen.queryByTestId('dashboard-balance')).not.toBeInTheDocument();
  });
  it('navega desde inicio y abre un gasto tras cargar los catálogos, sin guardarlo automáticamente', async () => {
    render(<CatalogApp onSessionExpired={vi.fn()} />); await screen.findByTestId('dashboard-balance');
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar montos' }));
    expect(screen.getByRole('button', { name: 'Inicio' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByRole('button', { name: 'Registrar gasto' }));
    expect(await screen.findByRole('form', { name: 'Nuevo movimiento rápido' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gasto' })).toHaveAttribute('aria-pressed', 'true');
    expect(api.mock.calls.every(call => call[1] === 'GET')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar registro' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ajustes' }));
    fireEvent.click(screen.getByRole('button', { name: /Cuentas Efectivo/ }));
    expect(await screen.findByRole('heading', { name: 'Cuentas' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bancos' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Inicio' }));
    expect(await screen.findByTestId('dashboard-balance')).toHaveTextContent('$525.00');
  });
});
