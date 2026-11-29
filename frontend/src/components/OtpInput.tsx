import { useRef, useState } from 'react';
import './otp-input.css';

/** One semantic input preserves native editing, paste and SMS/email autofill. */
export function OtpInput({ id, value, onChange, disabled = false, invalid = false, describedBy }: {
  id: string; value: string; onChange: (value: string) => void; disabled?: boolean;
  invalid?: boolean; describedBy?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [position, setPosition] = useState(0);
  return <div className="otp-input" data-invalid={invalid || undefined} data-disabled={disabled || undefined}>
    <input ref={input} id={id} type="text" inputMode="numeric" autoComplete="one-time-code"
      pattern="[0-9]{6}" maxLength={6} required value={value} disabled={disabled}
      aria-invalid={invalid || undefined} aria-describedby={describedBy} spellCheck={false}
      onSelect={event => setPosition(event.currentTarget.selectionStart ?? value.length)}
      onPointerDown={event => {
        if (disabled) return;
        event.preventDefault();
        const bounds = event.currentTarget.getBoundingClientRect();
        const index = Math.min(value.length, 5, Math.max(0, Math.floor((event.clientX - bounds.left) / (bounds.width / 6))));
        input.current?.focus(); input.current?.setSelectionRange(index, Math.min(index + 1, value.length)); setPosition(index);
      }}
      onChange={event => { const next = event.target.value.replace(/\D/g, '').slice(0, 6); onChange(next); setPosition(Math.min(event.target.selectionStart ?? next.length, next.length)); }}
      onPaste={event => {
        const pasted = event.clipboardData.getData('text').replace(/\D/g, '');
        if (pasted.length === 6) { event.preventDefault(); onChange(pasted); setPosition(6); requestAnimationFrame(() => input.current?.setSelectionRange(6, 6)); }
      }} />
    <div className="otp-cells" aria-hidden="true">{Array.from({ length: 6 }, (_, index) =>
      <span key={index} className={`otp-cell${Math.min(position, 5) === index ? ' is-current' : ''}${value[index] ? ' is-filled' : ''}`}>{value[index] || ''}</span>
    )}</div>
  </div>;
}
