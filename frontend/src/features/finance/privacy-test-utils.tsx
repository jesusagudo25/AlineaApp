import { fireEvent, render as renderBase, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { PrivacyProvider, PrivacyToggle } from './Privacy';

// Existing finance tests exercise visible values explicitly. Privacy-specific tests
// use the default provider and verify its hidden branch separately.
export function renderWithVisibleAmounts(ui: ReactNode) {
  const view = renderBase(ui, { wrapper: ({ children }) => <PrivacyProvider><PrivacyToggle />{children}</PrivacyProvider> });
  const toggle = screen.getAllByRole('button', { name: 'Mostrar montos' }).at(-1)!;
  fireEvent.click(toggle);
  return view;
}
