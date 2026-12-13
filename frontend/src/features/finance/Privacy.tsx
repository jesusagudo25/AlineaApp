import { createContext, useContext, useState, type ReactNode } from 'react';
import { money } from './api';
import { UiIcon } from './UiIcon';
import './privacy.css';

const PrivacyContext = createContext({ visible: false, toggle: () => {} });
export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  return <PrivacyContext.Provider value={{ visible, toggle: () => setVisible(current => !current) }}>{children}</PrivacyContext.Provider>;
}
export function usePrivacy() { return useContext(PrivacyContext); }
export function PrivacyToggle({ className = '' }: { className?: string }) {
  const { visible, toggle } = usePrivacy();
  return <button type="button" className={`privacy-toggle ${className}`} aria-label={visible ? 'Ocultar montos' : 'Mostrar montos'} aria-pressed={visible} onClick={toggle}><UiIcon name={visible ? 'eye' : 'eye-off'} /></button>;
}
export function PrivateAmount({ value, prefix = '', expose = false }: { value: string; prefix?: string; expose?: boolean }) {
  const { visible } = usePrivacy();
  // No real text, title or accessible amount is rendered in the hidden branch.
  return visible || expose ? <span className="private-amount">{prefix}{money(value)}</span>
    : <span className="private-amount amount-masked" role="img" aria-label="Monto oculto"><span aria-hidden="true">••••••</span></span>;
}
