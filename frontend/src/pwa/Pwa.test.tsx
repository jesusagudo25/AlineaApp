import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { InstallApp, PwaProvider } from './Pwa';

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});

it('avisa sin conexión sin desmontar ni borrar un formulario en curso', async () => {
  render(<PwaProvider><label htmlFor="draft">Concepto</label><input id="draft" defaultValue="Café" /></PwaProvider>);
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  fireEvent(window, new Event('offline'));
  expect(await screen.findByRole('status')).toHaveTextContent('para entrar o guardar necesitas internet');
  expect(screen.getByLabelText('Concepto')).toHaveValue('Café');
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  fireEvent(window, new Event('online'));
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Concepto')).toHaveValue('Café');
  vi.restoreAllMocks();
});

it('ofrece instrucciones iPhone y permite cerrarlas sin simular instalación', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone');
  render(<PwaProvider><main className="ui-v2"><InstallApp /></main></PwaProvider>);
  fireEvent.click(screen.getByRole('button', { name: /Instalar AlineaApp/ }));
  expect(await screen.findByRole('dialog')).toHaveTextContent('Abre AlineaApp en Safari');
  expect(screen.getByRole('dialog')).toHaveTextContent('Añadir a pantalla de inicio');
  expect(screen.queryByRole('button', { name: 'Instalar ahora' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar panel' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  vi.restoreAllMocks();
});

it('utiliza la oferta real del navegador cuando está disponible', async () => {
  render(<PwaProvider><main className="ui-v2"><InstallApp /></main></PwaProvider>);
  const prompt = vi.fn().mockResolvedValue(undefined);
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: 'dismissed' }) });
  fireEvent(window, event);
  expect(event.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: /Instalar AlineaApp/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Instalar ahora' }));
  expect(prompt).toHaveBeenCalledOnce();
  await screen.findByRole('button', { name: /Instalar AlineaApp/ });
});

it('reconoce ejecución standalone sin ofrecer otra instalación', async () => {
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  render(<PwaProvider><main className="ui-v2"><InstallApp /></main></PwaProvider>);
  fireEvent.click(await screen.findByRole('button', { name: /AlineaApp instalada/ }));
  expect(screen.getByRole('dialog')).toHaveTextContent('aplicación independiente');
  expect(screen.queryByRole('button', { name: 'Instalar ahora' })).not.toBeInTheDocument();
});
