import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DesignPreview } from './features/design-preview/DesignPreview';
import { AuthApp } from './features/auth/AuthApp';
import './styles.css';
import { PwaProvider } from './pwa/Pwa';

createRoot(document.getElementById('root')!).render(<StrictMode><PwaProvider>{window.location.pathname === '/prototype' ? <DesignPreview /> : <AuthApp />}</PwaProvider></StrictMode>);
