import { useEffect, useState, type ReactNode } from 'react';
import { AuthError } from '../auth/api';
import { UiIcon } from './UiIcon';
import './feedback.css';

export type FeedbackKind = 'success' | 'error' | 'warning' | 'info' | 'processing';
const titles = { success: 'Operación realizada', error: 'Revisa lo ocurrido', warning: 'Antes de continuar', info: 'Ten en cuenta', processing: 'Procesando solicitud' };
export function Feedback({ kind, children, id, className = '' }: { kind: FeedbackKind; children: ReactNode; id?: string; className?: string }) {
  return <div id={id} className={`feedback feedback-${kind} ${className}`} role={kind === 'error' ? 'alert' : 'status'} aria-atomic="true">
    <span className="feedback-symbol"><UiIcon name={kind === 'processing' ? 'spinner' : kind === 'success' ? 'check' : kind === 'warning' ? 'warning' : kind === 'error' ? 'close' : 'info'} /></span>
    <div><strong>{titles[kind]}</strong><div>{children}</div></div>
  </div>;
}
export function SuccessNotice({ message }: { message: string }) {
  const [dismissed, setDismissed] = useState('');
  useEffect(() => { if (!message) { setDismissed(''); return; } const timer = window.setTimeout(() => setDismissed(message), 8000); return () => window.clearTimeout(timer); }, [message]);
  return message && dismissed !== message ? <Feedback kind="success">{message}</Feedback> : null;
}
export function Processing({ active, text = 'Guardando los cambios…' }: { active: boolean; text?: string }) {
  return active ? <Feedback kind="processing">{text}</Feedback> : null;
}
export function operationError(cause: unknown): string {
  if (cause instanceof AuthError && cause.status < 500) return cause.message;
  return 'No pudimos confirmar el resultado. Tus datos se conservan. Revisa la consulta antes de reintentar.';
}
export function FieldError({ id, message }: { id: string; message: string }) {
  return message ? <p className="field-error" id={id}>{message}</p> : null;
}
