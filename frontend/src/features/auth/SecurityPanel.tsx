import { useEffect, useRef, useState } from 'react';
import { authApi, AuthError, isRecord } from './api';
import { passkeyMessage, passkeysSupported, usePasskey } from './passkeys';
import { UiIcon } from '../finance/UiIcon';
import { PasskeyIcon } from './AuthArtwork';

type Passkey = { credentialId: string; name: string; createdAt: string };
export function SecurityPanel({ onExpired, onEmail, onAdded }: { onExpired: () => void; onEmail: () => void; onAdded?: () => void }) {
  const [items, setItems] = useState<Passkey[]>([]), [recent, setRecent] = useState(false), [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [name, setName] = useState('Mi dispositivo'), [editing, setEditing] = useState(''), [newName, setNewName] = useState(''), [removing, setRemoving] = useState('');
  const abort = useRef<AbortController | null>(null);
  async function load(signal?: AbortSignal) {
    const data = await authApi('/passkeys/', undefined, signal);
    if (!isRecord(data) || !Array.isArray(data.items) || typeof data.recent !== 'boolean') throw new Error('No pudimos cargar tus Passkeys.');
    const rows = data.items.map(item => {
      if (!isRecord(item) || typeof item.credentialId !== 'string' || !(item.name === null || typeof item.name === 'string') || typeof item.createdAt !== 'string') throw new Error('Lista no válida.');
      return { credentialId: item.credentialId, name: item.name || 'Mi dispositivo', createdAt: item.createdAt };
    });
    setItems(rows); setRecent(data.recent); setLoading(false);
  }
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch(cause => { if (!controller.signal.aborted) { setLoading(false); setError(passkeyMessage(cause)); } });
    return () => { controller.abort(); abort.current?.abort(); };
  }, []);
  async function act(operation: (signal: AbortSignal) => Promise<void>) {
    if (busy) return;
    const controller = new AbortController(); abort.current = controller; setBusy(true); setError(''); setNotice('');
    try { await operation(controller.signal); }
    catch (cause) { if (!controller.signal.aborted) { if (cause instanceof AuthError && cause.status === 401) onExpired(); else { if (cause instanceof AuthError && cause.status === 403) setRecent(false); setError(passkeyMessage(cause)); } } }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  return <section className="passkey-security" aria-labelledby="security-heading" aria-busy={busy || loading}>
    <div className="security-title"><PasskeyIcon /><div><h2 id="security-heading">Seguridad</h2><p>Entra más rápido con una Passkey.</p></div></div>
    <p>Tu dispositivo confirma que eres tú con su método de desbloqueo. AlineaApp no recibe datos biométricos.</p>
    {loading && <p role="status">Cargando tus Passkeys…</p>}
    {error && <p role="alert" className="field-error">{error}</p>}{notice && <p role="status">{notice}</p>}
    {!loading && !recent && <div className="security-reauth"><p>Para hacer cambios, verifica tu identidad de nuevo.</p>
      {items.length > 0 && passkeysSupported() && <button className="secondary-button" disabled={busy} onClick={() => void act(async signal => { await usePasskey('reauth', undefined, signal); await load(signal); setNotice('Identidad verificada.'); })}>Verificar con Passkey</button>}
      <button className="secondary-button" disabled={busy} onClick={onEmail}>Volver a entrar con código</button>
    </div>}
    {!loading && items.length === 0 && <div className="security-empty"><strong>Aún no tienes Passkeys</strong><p>Puedes añadir una ahora o seguir usando códigos por correo.</p></div>}
    <ul className="passkey-list">{items.map(item => <li key={item.credentialId}>
      <div><strong>{item.name}</strong><small>Añadida el {new Date(item.createdAt).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}</small></div>
      {editing === item.credentialId ? <form onSubmit={event => { event.preventDefault(); void act(async signal => { await authApi('/passkeys/rename', { credentialId: item.credentialId, name: newName.trim() }, signal); setEditing(''); await load(signal); setNotice('Nombre actualizado.'); }); }}>
        <label htmlFor="passkey-rename">Nombre de la Passkey</label><input id="passkey-rename" value={newName} maxLength={60} required disabled={busy} onChange={event => setNewName(event.target.value)} />
        <button className="secondary-button" disabled={busy}>Guardar nombre</button><button type="button" disabled={busy} onClick={() => setEditing('')}>Cancelar</button>
      </form> : <div className="passkey-actions"><button disabled={busy || !recent} onClick={() => { setEditing(item.credentialId); setNewName(item.name); setRemoving(''); }}>Cambiar nombre</button><button disabled={busy || !recent} onClick={() => { setRemoving(item.credentialId); setEditing(''); }}>Eliminar</button></div>}
      {removing === item.credentialId && <div className="security-confirm"><p>¿Eliminar esta Passkey? Se cerrarán las sesiones que la usaron. Conservas el acceso por correo.</p>
        <button className="secondary-button" disabled={busy} onClick={() => void act(async signal => {
          const result = await authApi('/passkeys/revoke', { credentialId: item.credentialId }, signal);
          if (isRecord(result) && result.currentSessionRevoked === true) { onExpired(); return; }
          setRemoving(''); await load(signal); setNotice('Passkey eliminada.');
        })}>Sí, eliminar</button><button disabled={busy} onClick={() => setRemoving('')}>Conservar</button>
      </div>}
    </li>)}</ul>
    {!loading && recent && items.length < 10 && (passkeysSupported() ? <form className="passkey-add" onSubmit={event => { event.preventDefault(); void act(async signal => {
      await usePasskey('register', name.trim(), signal); await load(signal); setNotice('Passkey lista. Ya puedes usarla para entrar.'); onAdded?.();
    }); }}><label htmlFor="passkey-name">Nombre para reconocer este dispositivo</label><input id="passkey-name" value={name} required maxLength={60} disabled={busy} onChange={event => setName(event.target.value)} />
      <button className="primary-button" disabled={busy || !name.trim()}>{busy ? 'Esperando al dispositivo…' : 'Añadir Passkey'}<UiIcon name="plus" /></button>
      {busy && <button type="button" onClick={() => { abort.current?.abort(); setBusy(false); }}>Cancelar verificación</button>}
    </form> : <p>Este navegador no permite crear Passkeys aquí. Usa una conexión HTTPS y un navegador compatible; puedes seguir entrando por correo.</p>)}
  </section>;
}
