import { useEffect, useId, useRef, type ReactNode } from 'react';
import { UiIcon } from './UiIcon';
import { PrivacyToggle } from './Privacy';

export function PageHeading({ title, description, children, privacyControl = false }: { title: string; description?: string; children?: ReactNode; privacyControl?: boolean }) {
  return <header className="product-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{(children || privacyControl) && <div className="product-actions">{children}{privacyControl && <PrivacyToggle />}</div>}</header>;
}
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty-state"><span className="empty-symbol"><UiIcon name="wallet" /></span><h2>{title}</h2>{children && <p>{children}</p>}{action}</div>;
}
export function FormSheet({ title, children, onClose, busy = false }: { title: string; children: ReactNode; onClose: () => void; busy?: boolean }) {
  const root = useRef<HTMLDivElement>(null), titleId = useId();
  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const siblings: Array<{ element: HTMLElement; inert: boolean }> = [];
    let current: HTMLElement | null = root.current?.parentElement ?? null;
    while (current?.parentElement && current.parentElement !== document.body) {
      for (const element of current.parentElement.children) if (element !== current && element instanceof HTMLElement) { siblings.push({ element, inert: element.inert }); element.inert = true; }
      current = current.parentElement;
    }
    root.current?.querySelector<HTMLElement>('h2')?.focus();
    return () => { document.body.style.overflow = overflow; siblings.forEach(({ element, inert }) => { element.inert = inert; }); if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, []);
  return <div className="sheet-backdrop"><div className="form-sheet" ref={root} role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={event => {
    if (event.key === 'Escape' && !busy) { event.stopPropagation(); onClose(); }
    if (event.key === 'Tab') {
      const controls = [...(root.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), summary, [tabindex="0"]') ?? [])].filter(e => e.getClientRects().length > 0);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && (document.activeElement === first || document.activeElement === root.current?.querySelector('h2'))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
  }}><header className="sheet-heading"><h2 id={titleId} tabIndex={-1}>{title}</h2><button type="button" className="icon-button" aria-label="Cerrar panel" disabled={busy} onClick={onClose}><UiIcon name="close" /></button></header><div className="sheet-content">{children}</div></div></div>;
}
