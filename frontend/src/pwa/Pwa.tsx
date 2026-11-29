import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { FormSheet } from '../features/finance/ProductUI';
import './pwa.css';

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type PwaState = { installed: boolean; prompt: InstallPrompt | null; clearPrompt: () => void };
const PwaContext = createContext<PwaState>({ installed: false, prompt: null, clearPrompt: () => {} });
export function PwaProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState(navigator.onLine), [update, setUpdate] = useState(false);
  const [installed, setInstalled] = useState(false), [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)');
    const detect = () => setInstalled(media.matches || ('standalone' in navigator && navigator.standalone === true));
    const connectivity = () => setOnline(navigator.onLine);
    const offer = (event: Event) => { event.preventDefault(); setPrompt(event as InstallPrompt); };
    const complete = () => { setInstalled(true); setPrompt(null); };
    detect(); media.addEventListener('change', detect);
    window.addEventListener('online', connectivity); window.addEventListener('offline', connectivity);
    window.addEventListener('beforeinstallprompt', offer); window.addEventListener('appinstalled', complete);
    return () => { media.removeEventListener('change', detect); window.removeEventListener('online', connectivity); window.removeEventListener('offline', connectivity); window.removeEventListener('beforeinstallprompt', offer); window.removeEventListener('appinstalled', complete); };
  }, []);
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !window.isSecureContext) return;
    let active = true, registration: ServiceWorkerRegistration | undefined;
    const waiting = () => { if (active && registration?.waiting) setUpdate(true); };
    const visibility = () => { if (document.visibilityState === 'visible') void registration?.update().catch(() => {}); };
    void navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then(value => {
      if (!active) return; registration = value; waiting();
      value.onupdatefound = () => {
        const worker = value.installing;
        if (worker) worker.onstatechange = () => { if (active && worker.state === 'installed' && navigator.serviceWorker.controller) setUpdate(true); };
      };
    }).catch(() => { /* Network or browser policy may prevent installation; normal access remains available. */ });
    document.addEventListener('visibilitychange', visibility);
    return () => { active = false; document.removeEventListener('visibilitychange', visibility); if (registration) registration.onupdatefound = null; };
  }, []);
  return <PwaContext.Provider value={{ installed, prompt, clearPrompt: () => setPrompt(null) }}>
    {!online && <div className="pwa-status" role="status">Sin conexión. Puedes conservar lo que estás escribiendo aquí; para entrar o guardar necesitas internet. No cierres esta ventana.</div>}
    {update && <div className="pwa-status pwa-update" role="status"><span>Hay una versión nueva. Guarda lo que estés haciendo y cierra todas las ventanas de AlineaApp para actualizar al volver a abrir.</span><button onClick={() => setUpdate(false)}>Entendido</button></div>}
    {children}
  </PwaContext.Provider>;
}

export function InstallApp() {
  const { installed, prompt, clearPrompt } = useContext(PwaContext), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  async function install() {
    if (!prompt) return; setBusy(true); setError('');
    try { await prompt.prompt(); await prompt.userChoice; setOpen(false); }
    catch { setError('Usa el menú de tu navegador para añadir AlineaApp.'); }
    finally { clearPrompt(); setBusy(false); }
  }
  return <><button className="settings-row pwa-install" onClick={() => setOpen(true)}><span className="list-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2M12 3v12m-4-4 4 4 4-4M16 3h5v6" /></svg></span><span><strong>{installed ? 'AlineaApp instalada' : 'Instalar AlineaApp'}</strong><small>{installed ? 'Lista en tu pantalla de inicio' : 'Un acceso directo a tu día a día'}</small></span></button>
    {open && <FormSheet title={installed ? 'AlineaApp instalada' : 'Instalar AlineaApp'} busy={busy} onClose={() => setOpen(false)}><div className="pwa-instructions">
      <img src="/pwa/apple-touch-icon.png" width="64" height="64" alt="" />
      {installed ? <p>Ya estás usando AlineaApp como una aplicación independiente.</p> : ios ? <><p>Añádela a la pantalla de inicio de tu iPhone o iPad.</p><ol><li>Abre AlineaApp en Safari.</li><li>Toca Compartir y elige «Añadir a pantalla de inicio».</li><li>Si aparece la opción, activa «Abrir como app web» y toca Añadir.</li></ol><p>Ábrela desde su icono. Es posible que necesites entrar de nuevo con tu Passkey o un código por correo.</p></> : <><p>Abre el menú del navegador y busca «Instalar AlineaApp», «Instalar aplicación» o «Añadir a pantalla de inicio».</p>{prompt && <button className="primary-button" disabled={busy} onClick={() => void install()}>Instalar ahora</button>}<p>Si no aparece, prueba con Safari en iPhone o con Chrome o Edge en Android y escritorio.</p></>}
      <p>Necesitas conexión para entrar, consultar tus finanzas y guardar movimientos.</p>{error && <p role="alert">{error}</p>}
    </div></FormSheet>}
  </>;
}
