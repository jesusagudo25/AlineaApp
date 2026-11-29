import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { FormSheet } from './ProductUI';
it('contiene la operación y no permite Escape mientras se guarda', () => {
  const close = vi.fn(); const view = render(<FormSheet title="Transferir" busy onClose={close}><button>Guardar</button></FormSheet>);
  expect(screen.getByRole('dialog', { name: 'Transferir' })).toHaveAttribute('aria-modal', 'true');
  expect(screen.getByRole('button', { name: 'Cerrar panel' })).toBeDisabled();
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); expect(close).not.toHaveBeenCalled();
  view.rerender(<FormSheet title="Transferir" onClose={close}><button>Guardar</button></FormSheet>);
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); expect(close).toHaveBeenCalledOnce();
  view.unmount(); expect(document.body.style.overflow).not.toBe('hidden');
});
