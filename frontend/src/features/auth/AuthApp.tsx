import { useEffect, useRef, useState, type FormEvent } from 'react';
import { UiIcon as Icon } from '../finance/UiIcon';
import { authApi, AuthError, isRecord } from './api';
import { CatalogApp } from '../finance/CatalogApp';
import './auth.css';
import { passkeyMessage, passkeysSupported, usePasskey } from './passkeys';
import { SecurityPanel } from './SecurityPanel';
import { FormSheet } from '../finance/ProductUI';
import { Brand } from '../../components/Brand';
import { FinanceArtwork, PasskeyIcon, StepArtwork } from './AuthArtwork';
import { OtpInput } from '../../components/OtpInput';

type Profile = { id: string; phone: string; name: string | null; email: string | null };
function profile(value: unknown): Profile {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.phone !== 'string'
    || !(value.name === null || typeof value.name === 'string') || !(value.email === null || typeof value.email === 'string')) throw new Error('Respuesta de sesión no válida.');
  return value as Profile;
}

export function AuthApp() {
  const [stage, setStage] = useState<'loading' | 'phone' | 'code' | 'profile' | 'session'>('loading');
  const [purpose, setPurpose] = useState<'login' | 'register'>('login');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [challenge, setChallenge] = useState('');
  const [maskedDestination, setMaskedDestination] = useState('');
  const proof = useRef('');
  const [user, setUser] = useState<Profile | null>(null);
  const [delivery, setDelivery] = useState('');
  const [passkeysEnabled, setPasskeysEnabled] = useState(false), [emailForm, setEmailForm] = useState(false);
  const [offerPasskey, setOfferPasskey] = useState(false), [securityOpen, setSecurityOpen] = useState(false);
  const passkeyAbort = useRef<AbortController | null>(null);
  const emailDelivery = delivery === 'email' || delivery === 'local-email';
  const [until, setUntil] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    async function load() {
      try {
        const status = await authApi('/status', undefined, controller.signal);
        if (!isRecord(status) || typeof status.deliveryMode !== 'string') throw new Error('Estado del servicio no válido.');
        if (active) { setDelivery(status.deliveryMode); setPasskeysEnabled(status.passkeysEnabled === true); }
        try {
          const current = profile(await authApi('/session', undefined, controller.signal));
          if (active) { setUser(current); setStage('session'); }
        } catch (cause) {
          if (!(cause instanceof AuthError && cause.status === 401)) throw cause;
          if (active) setStage('phone');
        }
      } catch (cause) { if (active) { setError(message(cause)); setStage('phone'); } }
    }
    void load(); return () => { active = false; controller.abort(); passkeyAbort.current?.abort(); };
  }, []);
  useEffect(() => { heading.current?.focus(); }, [stage]);
  useEffect(() => {
    const tick = () => setSeconds(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    tick(); const timer = window.setInterval(tick, 1000); return () => window.clearInterval(timer);
  }, [until]);

  async function act(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try { await action(); } catch (cause) { setError(message(cause)); } finally { setBusy(false); }
  }
  async function request() {
    setMaskedDestination('');
    const international = /^\d{8}$/.test(phone.trim()) ? `+507${phone.trim()}` : phone.trim();
    const result = await authApi('/otp/request', { phone: international, purpose });
    if (!isRecord(result) || typeof result.challengeId !== 'string' || typeof result.retryAfterSeconds !== 'number') throw new Error('Respuesta de código no válida.');
    setChallenge(result.challengeId); setSeconds(result.retryAfterSeconds); setUntil(Date.now() + result.retryAfterSeconds * 1000); setCode(''); proof.current = ''; setStage('code');
    setNotice(emailDelivery ? '' : 'Si el número es elegible, recibirás un código.');
  }
  async function finish(token: string) {
    await authApi(purpose === 'register' ? '/register' : '/login', {
      verificationToken: token, ...(purpose === 'register' ? { name: name.trim() || null } : {}),
    });
    proof.current = ''; setCode(''); setPhone(''); setName('');
    setUser(profile(await authApi('/session'))); setStage('session');
    if (passkeysEnabled) {
      try { const inventory = await authApi('/passkeys/'); setOfferPasskey(isRecord(inventory) && Array.isArray(inventory.items) && inventory.items.length === 0); }
      catch { setOfferPasskey(false); }
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    await act(async () => {
      if (stage === 'phone') await request();
      else if (stage === 'code') {
        const result = await authApi('/otp/verify', { challengeId: challenge, code });
        if (!isRecord(result) || typeof result.verificationToken !== 'string') throw new Error('Respuesta de verificación no válida.');
        setMaskedDestination(typeof result.maskedDestination === 'string' ? result.maskedDestination : '');
        setCode('');
        if (purpose === 'register') { proof.current = result.verificationToken; setStage('profile'); }
        else await finish(result.verificationToken);
      } else if (stage === 'profile') await finish(proof.current);
    });
  }
  function reset() { setStage('phone'); setCode(''); proof.current = ''; setError(''); setNotice(''); }
  function expired() { setUser(null); setPurpose('login'); setSecurityOpen(false); setOfferPasskey(false); setEmailForm(false); reset(); setError('Tu sesión ha vencido. Inicia sesión de nuevo.'); }
  function enterByEmail() { void act(async () => { await authApi('/logout', {}); setUser(null); setPurpose('login'); setSecurityOpen(false); setOfferPasskey(false); setEmailForm(true); reset(); }); }

  if (stage === 'phone' && passkeysEnabled && !emailForm) return <main className="ui-v2 auth-v2 passkey-access"><header className="auth-brand"><Brand /></header>
    <section className="passkey-welcome" aria-labelledby="welcome-title" aria-busy={busy}>
      <span className="passkey-emblem"><PasskeyIcon /><span className="auth-spark" aria-hidden="true" /></span><h1 id="welcome-title">Bienvenido de nuevo.</h1><p>Tu dinero, más claro. Entra y sigue con tu día.</p>
      {error && <p role="alert" className="field-error">{error}</p>}
      {passkeysSupported() ? <><button className="primary-button" disabled={busy} onClick={() => void act(async () => {
        const controller = new AbortController(); passkeyAbort.current = controller;
        try { await usePasskey('login', undefined, controller.signal); setUser(profile(await authApi('/session'))); setStage('session'); setOfferPasskey(false); }
        catch (cause) { throw new AuthError(400, passkeyMessage(cause)); }
        finally { passkeyAbort.current = null; }
      })}><PasskeyIcon /><span>{busy ? 'Esperando al dispositivo…' : 'Entrar con Passkey'}</span><Icon name="arrow" /></button>
      <p className="field-hint">Tu dispositivo puede pedirte su código, huella o reconocimiento facial.</p></>
        : <p>Las Passkeys necesitan una conexión segura y un navegador compatible. Puedes entrar por correo.</p>}
      {busy && <button className="secondary-button" onClick={() => passkeyAbort.current?.abort()}>Cancelar verificación</button>}
      <button className="secondary-button email-alternative" disabled={busy} onClick={() => { setEmailForm(true); setError(''); }}>Usar código por correo</button>
    </section></main>;

  if (stage === 'session' && user) return <main className="ui-v2">
    {error && <p className="field-error" role="alert">{error}</p>}
    {passkeysEnabled && offerPasskey && passkeysSupported() && <aside className="passkey-offer"><div><strong>La próxima vez, entra con una Passkey.</strong><p>Sin esperar un correo. Puedes configurarla cuando quieras.</p></div><button className="secondary-button" onClick={() => { setOfferPasskey(false); setSecurityOpen(true); }}>Activar Passkey</button><button onClick={() => setOfferPasskey(false)}>Ahora no</button></aside>}
    {securityOpen && <FormSheet title="Activar Passkey" onClose={() => setSecurityOpen(false)}><SecurityPanel onExpired={expired} onEmail={enterByEmail} onAdded={() => setOfferPasskey(false)} /></FormSheet>}
    <CatalogApp profile={<div className="security-profile"><header className="session-header"><div><h2>Tu perfil</h2><p>{user.name || 'Mi cuenta'} · <span>•••• {user.phone.slice(-4)}</span></p>{user.email && <p>{user.email}</p>}</div><button className="secondary-button" disabled={busy} onClick={() => void act(async () => { await authApi('/logout', {}); setUser(null); setPurpose('login'); setEmailForm(false); reset(); })}>Cerrar sesión</button></header>{passkeysEnabled && !securityOpen && <SecurityPanel onExpired={expired} onEmail={enterByEmail} />}</div>} onSessionExpired={expired} />
  </main>;
  return <main className={`ui-v2 auth-v2 auth-step-${stage}`}><header className="auth-brand"><Brand /></header>
    <section className="access-layout" aria-labelledby="auth-title">
      <div className="access-context">
        {stage === 'code' ? <img className="auth-otp-art" src="/brand/otp-security.svg" alt="" width="300" height="230" /> : <FinanceArtwork />}
        <h1 id="auth-title">Tu dinero, más claro.</h1>
        <p>Un espacio para entender tus finanzas y seguir con tu día.</p>
        <div className="access-principle"><Icon name="lock" /><div><strong>Un espacio privado</strong><p>{emailDelivery ? 'Entra con un código en tu correo autorizado.' : 'Verifica tu teléfono para acceder a tu perfil.'}</p></div></div>
        {delivery === 'local-email' && <div className="preview-note"><span aria-hidden="true">ⓘ</span><p>Pruebas locales: no se envían correos reales.</p></div>}
        {delivery === 'local-test' && <div className="preview-note"><span aria-hidden="true">ⓘ</span><p>Pruebas locales: no se envían SMS reales.</p></div>}
      </div>
      <div className="access-form-panel" aria-busy={busy || stage === 'loading'}>
        {stage === 'phone' && <div className="preview-switch" aria-label="Tipo de acceso">
          <button disabled={busy} aria-pressed={purpose === 'login'} onClick={() => setPurpose('login')}>Iniciar sesión</button>
          <button disabled={busy} aria-pressed={purpose === 'register'} onClick={() => setPurpose('register')}>Registrarme</button>
        </div>}
        {(stage === 'code' || stage === 'profile') && <StepArtwork complete={stage === 'profile'} />}
        <h2 ref={heading} tabIndex={-1}>{stage === 'loading' ? 'Comprobando sesión…' : stage === 'session' ? 'Tu perfil' : stage === 'code' ? emailDelivery ? 'Revisa tu correo' : 'Verificar tu teléfono' : stage === 'profile' ? 'Completar registro' : purpose === 'register' ? 'Crear acceso' : 'Entrar a AlineaApp'}</h2>
        {stage !== 'loading' && stage !== 'session' && <p className="form-intro">{stage === 'phone' ? emailDelivery ? 'Usa tu teléfono habitual. Enviaremos el código al correo autorizado para tu cuenta.' : 'Verifica tu teléfono con un código de un solo uso.' : stage === 'code' ? emailDelivery ? 'Si tu número tiene acceso, recibirás el código en su correo autorizado.' : 'Introduce el código para continuar.' : emailDelivery ? 'Correo verificado. ¿Cómo te llamamos?' : 'Tu teléfono está verificado. Completa los datos opcionales.'}</p>}
        {error && <p className="field-error" role="alert" id="auth-error">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {stage !== 'loading' && <form onSubmit={event => void submit(event)}>
          {stage === 'phone' && <>
            <label htmlFor="phone">Número de teléfono</label>
            <div className="phone-field"><input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+507 · Tu número" maxLength={40} required value={phone} onChange={event => setPhone(event.target.value)} aria-describedby="phone-hint" disabled={busy} /></div>
            <p className="field-hint" id="phone-hint">Usa tu número internacional o los 8 dígitos de Panamá.</p>
            {delivery === 'unavailable' && <p role="status">El envío de códigos no está habilitado.</p>}
          </>}
          {stage === 'code' && <>
            <label htmlFor="code">Código de seis dígitos</label>
            <OtpInput id="code" value={code} onChange={setCode} disabled={busy} invalid={!!error} describedBy={`code-hint${error ? ' auth-error' : ''}`} />
            <p className="field-hint otp-expiry" id="code-hint"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="9" /><path d="M12 6v6l4 2" /></svg><span>El código vence en <strong>5 minutos.</strong> Solo puedes usarlo una vez.</span></p>
          </>}
          {stage === 'profile' && <>
            {maskedDestination && <p className="field-hint">Correo verificado: {maskedDestination}</p>}
            <p>Tu nombre es opcional.</p>
            <label htmlFor="name">Nombre (opcional)</label><div className="phone-field"><input id="name" autoComplete="name" maxLength={120} value={name} onChange={event => setName(event.target.value)} disabled={busy} /></div>
          </>}
          <button className="primary-button" type="submit" disabled={busy || (stage === 'code' && code.length !== 6) || (stage === 'phone' && delivery === 'unavailable')}>{busy ? 'Procesando…' : stage === 'phone' ? 'Solicitar código' : stage === 'code' ? 'Verificar código' : 'Completar registro'}<Icon name="arrow" /></button>
          {stage === 'code' && <button type="button" disabled={busy || seconds > 0} onClick={() => void act(request)}>{seconds > 0 ? `Reenviar en ${seconds} s` : 'Reenviar código'}</button>}
          {stage !== 'phone' && <button type="button" disabled={busy} onClick={reset}>Volver al teléfono</button>}
        </form>}
        {stage === 'phone' && passkeysEnabled && <button className="auth-passkey-link" disabled={busy} onClick={() => { setEmailForm(false); setError(''); }}><PasskeyIcon />Usar Passkey</button>}
      </div>
    </section>
  </main>;
}
function message(cause: unknown): string { return cause instanceof AuthError ? cause.message : 'No se pudo conectar con el servicio. Inténtalo de nuevo.'; }
