# PWA V1 · resultado

Manifest AlineaApp / Alinea, es-PA, standalone; iconos oficiales 192/512, maskable 512 y Apple Touch 180. Instrucciones según dispositivo en Ajustes. Áreas seguras y formulario desplazable adaptado al visualViewport, con Guardar accesible. Sin dependencias nuevas.

El build genera un Service Worker con lista cerrada de 11 archivos públicos versionados: JS, CSS, fuente, logos, iconos y shell HTML estático anónimo. La instalación solicita esos archivos sin credenciales. API, salud, métodos de escritura, recursos externos y URL fuera de la lista no se almacenan. Navegación online por red, sin guardarla; al abrir sin conexión se carga solo el shell público y se indica que hace falta conexión. No se conserva una sesión ni se reproducen respuestas privadas desde CacheStorage.

Los datos ya abiertos y el borrador permanecen solo en memoria mientras la ventana siga abierta. No hay transacciones offline, cola, reenvío automático, almacenamiento local de datos privados ni push. Reintentar un gasto conserva la idempotencia existente. La actualización espera al cierre de todas las ventanas; nunca fuerza recarga. Su aviso se difiere mientras se usa un formulario de autenticación, gasto o panel modal.

Validado con compilación de producción y CSP equivalente a Nginx en http://localhost:5179, sobre la API y PostgreSQL aislados ya existentes. Backend, autenticación, configuraciones financieras y datos habituales conservados. Sin migraciones, reconstrucciones Docker, commits, pushes ni despliegues.

## Evidencia y pruebas

20 pruebas específicas únicas aprobadas: 4 de PWA, 2 de gasto rápido y 14 de autenticación/Seguridad. TypeScript estricto y build aprobados. Playwright: **34 comprobaciones**, incluyendo OTP local, Passkey virtual, caché tras autenticación/consultas, gasto con corte de conexión y reintento único, activación diferida de actualización en varias ventanas y arranque offline sin sesión recuperada desde caché. [Resultados](evidence/pwa-v1/results.json).

Capturas inspeccionadas: [instalación iPhone](evidence/pwa-v1/mobile-install.png), [gasto móvil](evidence/pwa-v1/mobile-expense.png), [compacto](evidence/pwa-v1/compact-expense.png), [horizontal](evidence/pwa-v1/landscape-expense.png), [viewport reducido](evidence/pwa-v1/mobile-reduced-viewport.png), [error sin conexión conservando borrador](evidence/pwa-v1/mobile-offline-draft.png), [actualización en escritorio](evidence/pwa-v1/desktop-update.png) y [arranque offline](evidence/pwa-v1/mobile-offline-launch.png).

Para reproducir en este entorno aislado: `npm.cmd --prefix frontend run build`, mantener el preview de producción con proxy en el origen WebAuthn autorizado, y ejecutar `node infra/verify-pwa.cjs`. El script requiere `.local/auth-v22/runtime.json`, comprueba que la base sea aislada y crea una identidad sintética nueva. No imprime claves ni OTP. Modifica temporalmente solo `frontend/dist/sw.js` para probar actualización y lo restaura al finalizar. Iconos reproducibles mediante `node frontend/scripts/generate-pwa-icons.cjs` desde el original de `docs/logos/`.

## Pendiente físico

WebKit no está instalado en este entorno. Chromium móvil y viewport reducido no sustituyen Safari, teclado real ni Face ID físico. Queda pendiente instalar desde Safari y autenticar en iPhone sobre el dominio HTTPS definitivo, con RP ID y orígenes de [AUTH V2.2](AUTH-V2.2.md) configurados para ese dominio. No se modificaron Raspberry Pi ni Cloudflare.

En iPhone: abrir el dominio HTTPS en Safari → Ajustes → Instalar AlineaApp, o Compartir → Añadir a pantalla de inicio → Abrir como app web cuando aparezca → Añadir. Abrir desde el icono y acceder con Passkey o correo. La sesión del navegador puede requerir un nuevo acceso en la aplicación instalada: Apple documenta almacenamiento y cookies separados para [Home Screen web apps](https://developer.apple.com/videos/play/wwdc2023/10120/). El ciclo de actualización sigue la [espera del Service Worker](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers), sin skipWaiting forzado.
