# AUTH V2.2 · Passkeys

Implementación sobre Identity/EF **10.0.15**, usando IPasskeyHandler y UserManager nativos. Sin biblioteca criptográfica nueva, contraseñas, biometría almacenada ni tokens en localStorage. [Documentación oficial de Identity 10](https://learn.microsoft.com/aspnet/core/security/authentication/passkeys/?view=aspnetcore-10.0).

## Política implementada

- El teléfono conserva la identidad; el acceso diario puede descubrir la cuenta mediante una Passkey residente, sin introducir teléfono. OTP por correo sigue disponible para acceso inicial y recuperación.
- Registrar, nombrar o eliminar exige sesión válida y verificación de hace menos de cinco minutos. Una Passkey existente puede revalidar esa sesión; sin ella, volver a entrar por correo. Revalidar no extiende la expiración absoluta.
- Hasta diez credenciales por cuenta, nombres de hasta 60 caracteres, aislamiento por usuario y auditoría con sujetos protegidos. El listado no publica claves públicas, firmas ni datos del autenticador.
- Challenges nativos de 32 bytes, dos minutos de vigencia, estado protegido con Data Protection y consumo único en PostgreSQL. Vinculados a dispositivo y, en registro/revalidación, a usuario, sesión y security stamp. Límites persistentes de 30 operaciones por dispositivo y 60 por IP/15 minutos, separados por opciones/finalización/gestión. Las operaciones mantienen CSRF.
- Origin y RP ID explícitos, verificación del usuario y credenciales residentes obligatorios, sin iframes ni subdominios implícitos. Attestation=none: se verifica el protocolo de autenticación, no se certifica el fabricante del dispositivo.
- Eliminar una credencial termina las sesiones que entraron con ella. Bloquear cuenta/teléfono o cambiar/retirar el correo autorizado retira las credenciales anteriores y revoca sesiones. Readmitir el teléfono no recupera credenciales ni rehabilita automáticamente la cuenta.

## Configuración WebAuthn

Deshabilitada por defecto. Variables externas mapeadas por Compose:

```dotenv
WEBAUTHN_ENABLED=false
WEBAUTHN_RP_ID=
WEBAUTHN_ORIGIN=
```

La revisión aislada usa Enabled=true, RP ID `localhost` y origen exacto `http://localhost:5179`. La excepción HTTP solo se admite con localhost en Development/Testing y la opción local de cookies explícita. Abrir **localhost**, no 127.0.0.1, para ese RP ID.

En el dominio definitivo, configurar el hostname sin esquema/puerto como RP ID y la URL HTTPS exacta como origen, sin ruta ni barra final. Las opciones de aplicación son WebAuthn:Enabled, RpId y Origins (lista explícita, sin comodines). No se eligió ni configuró ningún dominio real. Las credenciales creadas en localhost no se trasladan a otro RP ID: deben registrarse de nuevo desde el dominio definitivo.

Vite y la ruta Nginx de Passkeys preservan el Host público, incluido el puerto; el backend mantiene su comprobación de Host/origen. Los demás proxies permanecen sin cambios. Antes de HTTPS definitivo, verificar la cadena de proxy/TLS y los proxies IP exactos confiables de Auth. No se modificaron Cloudflare, Raspberry Pi ni la configuración activa de Nginx.

Migración aditiva `20261129185523_Passkeys`: AspNetUserPasskeys nativa (datos públicos JSONB), PASSKEY_CEREMONIES y VerifiedAt/CredentialHash en AUTH_SESSIONS. Conserva columnas antiguas sin estrecharlas y no modifica tablas financieras. Las sesiones antiguas siguen con su expiración original; VerifiedAt=null obliga a verificar de nuevo antes de gestionar credenciales. **No aplicada al entorno habitual.**

## Sesiones

Se conserva la política actual: **30 minutos absolutos**, cookie de sesión HttpOnly/SameSite Strict/Secure fuera de desarrollo local, sin sliding y con validación de revocación en cada petición.

Propuesta para aprobar tras la prueba en iPhone: **8 horas absolutas y 15 minutos de inactividad**, sin persistencia entre sesiones del navegador ni renovación automática del límite absoluto. Reduce reingresos durante un día de uso y limita una sesión desatendida. Mantener revalidación de cinco minutos para gestionar Passkeys, revocación inmediata y OTP como recuperación. **La ampliación no está implementada ni activada.**

## Resultado y pendientes

[Pruebas y capturas](evidence/auth-v22/RESULTADO.md). Vista de revisión aislada: http://localhost:5179; requiere una credencial registrada en el navegador/autenticador correspondiente o el buzón local de pruebas. El script infra/verify-passkeys.cjs usa credenciales sintéticas nuevas en .local/auth-v22/, y no guarda claves privadas ni OTP en evidencia.

Pendiente real: incorporar el esquema/binario al entorno habitual con autorización y validar sobre el dominio HTTPS definitivo con Safari/iPhone físico: alta, acceso, cancelación, PIN/biometría elegidos por iOS, otra Passkey, eliminación y recuperación por correo. No se ha comprobado Face ID físico ni sincronización entre dispositivos. La entrega no envió mensajes, ejecutó suites financieras, hizo commits, pushes o despliegues.
