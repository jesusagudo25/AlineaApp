import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OtpInput } from './OtpInput';

function Example() {
  const [value, setValue] = useState('');
  return <><label htmlFor="otp">Código</label><OtpInput id="otp" value={value} onChange={setValue} /><output>{value}</output></>;
}
describe('entrada OTP compartida', () => {
  it('mantiene un input semántico numérico con seis casillas decorativas', () => {
    const { container } = render(<Example />);
    const input = screen.getByRole('textbox', { name: 'Código' });
    expect(input).toHaveAttribute('inputmode', 'numeric');
    expect(input).toHaveAttribute('autocomplete', 'one-time-code');
    expect(container.querySelectorAll('input')).toHaveLength(1);
    expect(container.querySelectorAll('.otp-cell')).toHaveLength(6);
    fireEvent.change(input, { target: { value: '12x3' } });
    expect(input).toHaveValue('123');
    expect(container.querySelectorAll('.is-filled')).toHaveLength(3);
  });
  it('pega el código completo incluso sobre un valor previo y admite borrar y corregir', () => {
    render(<Example />); const input = screen.getByRole('textbox', { name: 'Código' });
    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.paste(input, { clipboardData: { getData: () => '423 605' } });
    expect(input).toHaveValue('423605');
    fireEvent.change(input, { target: { value: '42360' } }); expect(input).toHaveValue('42360');
    fireEvent.change(input, { target: { value: '423609' } }); expect(input).toHaveValue('423609');
  });
  it('expone error y bloqueo de carga a las tecnologías de asistencia', () => {
    render(<><label htmlFor="otp">Código</label><OtpInput id="otp" value="123456" onChange={() => {}} disabled invalid describedBy="error" /><p id="error">Revisa el código</p></>);
    const input = screen.getByRole('textbox', { name: 'Código' });
    expect(input).toBeDisabled(); expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Revisa el código');
  });
});
