import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SecurityPanel } from './SecurityPanel';
import { authApi } from './api';
import { usePasskey } from './passkeys';
vi.mock('./api', async original => ({ ...await original<typeof import('./api')>(), authApi: vi.fn() }));
vi.mock('./passkeys', async original => ({ ...await original<typeof import('./passkeys')>(), usePasskey: vi.fn(), passkeysSupported: () => true }));
const api = vi.mocked(authApi), passkey = vi.mocked(usePasskey);
const item = { credentialId: 'synthetic-public-id', name: 'Mi dispositivo', createdAt: '2026-11-29T12:00:00Z' };
beforeEach(() => { api.mockReset(); passkey.mockReset(); api.mockResolvedValue({ recent: true, items: [] }); passkey.mockResolvedValue(); });
describe('Seguridad y Passkeys', () => {
  it('añade una credencial real mediante el flujo WebAuthn y confirma después del servidor', async () => {
    render(<SecurityPanel onExpired={vi.fn()} onEmail={vi.fn()} />);
    const add = await screen.findByRole('button', { name: 'Añadir Passkey' });
    api.mockResolvedValue({ recent: true, items: [item] }); fireEvent.click(add);
    expect(await screen.findByRole('status')).toHaveTextContent('Passkey lista');
    expect(passkey).toHaveBeenCalledWith('register', 'Mi dispositivo', expect.any(AbortSignal));
    expect(screen.getByRole('button', { name: 'Cambiar nombre' })).toBeInTheDocument();
  });
  it('una sesión antigua exige verificar de nuevo antes de cambiar credenciales', async () => {
    api.mockResolvedValue({ recent: false, items: [item] });
    const onEmail = vi.fn(); render(<SecurityPanel onExpired={vi.fn()} onEmail={onEmail} />);
    expect(await screen.findByRole('button', { name: 'Cambiar nombre' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Añadir Passkey' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Volver a entrar con código' })); expect(onEmail).toHaveBeenCalledOnce();
    api.mockResolvedValue({ recent: true, items: [item] });
    fireEvent.click(screen.getByRole('button', { name: 'Verificar con Passkey' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cambiar nombre' })).toBeEnabled());
    expect(passkey).toHaveBeenCalledWith('reauth', undefined, expect.any(AbortSignal));
  });
  it('renombra y exige confirmación explícita para eliminar, respetando la sesión revocada', async () => {
    api.mockResolvedValue({ recent: true, items: [item] }); const expired = vi.fn();
    render(<SecurityPanel onExpired={expired} onEmail={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar nombre' }));
    fireEvent.change(screen.getByLabelText('Nombre de la Passkey'), { target: { value: 'Mi teléfono' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Nombre actualizado');
    expect(api).toHaveBeenCalledWith('/passkeys/rename', { credentialId: item.credentialId, name: 'Mi teléfono' }, expect.any(AbortSignal));
    fireEvent.click(screen.getByRole('button', { name: /^Eliminar$/ }));
    expect(api).not.toHaveBeenCalledWith('/passkeys/revoke', expect.anything(), expect.anything());
    api.mockResolvedValue({ currentSessionRevoked: true }); fireEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }));
    await waitFor(() => expect(expired).toHaveBeenCalledOnce());
  });
  it('no confirma el alta si el navegador o el servidor rechaza la verificación', async () => {
    passkey.mockRejectedValue(new DOMException('Cancelled', 'NotAllowedError'));
    render(<SecurityPanel onExpired={vi.fn()} onEmail={vi.fn()} />); fireEvent.click(await screen.findByRole('button', { name: 'Añadir Passkey' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se completó la verificación');
    expect(screen.queryByText(/Passkey lista/)).not.toBeInTheDocument();
  });
  it('explica en español cuando el dispositivo ya tiene una Passkey', async () => {
    passkey.mockRejectedValue(new DOMException('Already registered', 'InvalidStateError'));
    render(<SecurityPanel onExpired={vi.fn()} onEmail={vi.fn()} />); fireEvent.click(await screen.findByRole('button', { name: 'Añadir Passkey' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya tienes una Passkey en este dispositivo');
    expect(screen.queryByText(/Already registered/)).not.toBeInTheDocument();
  });
});
