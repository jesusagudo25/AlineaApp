# Adenda OTP · resultado

Verificación: un input accesible con seis casillas, teclado numérico, pegado completo, selección/borrado/autocompletado nativos, foco/error/carga y botón habilitado solo con seis dígitos. Reenvío y expiración conservados. Logo móvil centrado e ilustración de correo protegido conforme a las referencias. Sin cambios de reglas de autenticación, Passkeys, PWA ni finanzas.

Correo: logo oficial e ilustración PNG, seis dígitos visualmente diferenciados y copiables juntos, HTML de tablas y estilos inline con fallback tipográfico y textos alternativos. Código, expiración y seguridad siguen legibles sin imágenes. Sin dependencia de localhost ni URLs hardcodeadas.

## Recursos para Brevo

Subir manualmente estos dos PNG a la biblioteca de imágenes de Brevo y copiar sus URLs HTTPS públicas:

- [alinea-logo.png](logos/email/alinea-logo.png): 480×98, logo horizontal derivado del original oficial.
- [otp-security.png](logos/email/otp-security.png): 600×460, ilustración de correo protegido. Fuente editable: `frontend/public/brand/otp-security.svg`.

Configurar en `.env` (no versionado):

```dotenv
BREVO_EMAIL_LOGO_URL=<URL HTTPS pública de alinea-logo.png>
BREVO_EMAIL_SECURITY_ILLUSTRATION_URL=<URL HTTPS pública de otp-security.png>
BREVO_EMAIL_SENDING_ENABLED=false
```

Compose las transmite como `Email__LogoUrl` y `Email__SecurityIllustrationUrl`. Después de guardar las URLs, cargar la configuración sin enviar mensajes:

```powershell
docker compose up -d --no-deps --no-build --force-recreate api
```

No se subieron recursos ni se contactó Brevo para esta validación. El envío habitual quedó desactivado durante la revisión por instrucción del propietario; no volver a habilitarlo sin autorización. Si faltan URLs, se muestra la marca como texto y se omite la ilustración. Con URLs configuradas, los clientes que bloqueen imágenes conservan alt y todo el contenido esencial.

## Evidencias y límites

- 13 pruebas frontend de AuthApp/OtpInput y 17 de plantilla/payload/configuración/aceptación del proveedor con transporte simulado aprobadas. Build TypeScript/Vite y ambas imágenes Docker aprobados. La primera compilación Debug encontró binarios abiertos por revisiones anteriores; la validación se ejecutó correctamente en Release sin cerrar esos procesos.
- [21 comprobaciones Playwright](evidence/auth-otp/validation.json) en PostgreSQL separado y DevelopmentMailbox: escritura, pegado del portapapeles completo, corrección/borrado intermedio, código inválido rechazado por API, registro con OTP válido y acceso autenticado. Sin suites financieras ni correos reales.
- Docker habitual actualizado en [http://localhost:8080](http://localhost:8080): API/frontend/PostgreSQL saludables, `/health`, `/health/ready` e inicio 200. Contenedor PostgreSQL conservado; envío real desactivado. [Disponibilidad final](evidence/auth-otp/habitual.json). No se solicitó ningún OTP habitual ni se ejecutaron migraciones nuevas.
- [OTP móvil](evidence/auth-otp/otp-mobile.png), [escritorio](evidence/auth-otp/otp-desktop.png), [completo ficticio](evidence/auth-otp/otp-mobile-filled.png), [error](evidence/auth-otp/otp-mobile-error.png), [320px](evidence/auth-otp/otp-compact.png).
- [Correo HTML ficticio](evidence/auth-otp/otp-email-preview.html), [escritorio](evidence/auth-otp/email-desktop.png), [móvil](evidence/auth-otp/email-mobile.png), [imágenes bloqueadas](evidence/auth-otp/email-images-blocked.png). La vista usa el código fijo ficticio `423605`; sus URLs de ejemplo se sustituyeron por PNG locales durante la captura. El archivo HTML de revisión incluye esas imágenes para abrirse sin alojamiento; los correos reales utilizan exclusivamente las URLs HTTPS configuradas. No acredita que los recursos ya estén alojados públicamente.

Diferencias deliberadas respecto al mockup: ilustración vectorial propia del mismo lenguaje azul, botón deshabilitado hasta completar el código y advertencia de buzón solo en el entorno de prueba. El correo usa fuentes del sistema cuando Plus Jakarta Sans no está disponible. Pendientes: subir PNG/configurar URLs y comprobar el correo en Gmail, Outlook y Apple Mail reales tras autorización; no se afirma compatibilidad física a partir de capturas Chromium.
