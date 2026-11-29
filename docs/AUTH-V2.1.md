# AUTH V2.1 · OTP por correo

El teléfono sigue siendo el identificador. Un correo opcional del perfil anterior **no autoriza** entregas: el administrador debe asociarlo al teléfono permitido. EmailConfirmed y PhoneNumberConfirmed son pruebas distintas. El correo no confirma posesión del teléfono. La alternativa SMS sí puede confirmarla tras su OTP.

La asociación se guarda en TELEFONOS_PERMITIDOS con revisión propia. Cambiarla o retirarla invalida códigos, permisos de registro/login y sesiones anteriores; no habilita usuarios deshabilitados. No se permite compartir una asociación entre teléfonos. Solicitud pública siempre genérica, sin revelar destinatario, existencia o elegibilidad. Solo después de verificar el OTP se devuelve un destino enmascarado. El canal correo exige ACCESO_PROTEGIDO=YES incluso si alguien cambia la configuración histórica a NO.

## Configuración externa a Git

| Variable Compose | Valor |
|---|---|
| AUTH_OTP_CHANNEL | Email (predeterminado); Sms como alternativa explícita |
| EMAIL_PROVIDER | Disabled (predeterminado), DevelopmentMailbox o Brevo |
| BREVO_EMAIL_SENDING_ENABLED | false hasta autorización de envío real |
| BREVO_EMAIL_API_KEY | Secreto externo; nunca incluir en código ni conversación |
| BREVO_EMAIL_SENDER | Remitente autorizado/verificado en Brevo |
| BREVO_EMAIL_SENDER_NAME | alinea. |
| DEV_EMAIL_INBOX_KEY | Aleatoria privada, mínimo 64 caracteres; solo buzón local |
| SMS_PROVIDER | Disabled |

Para correo local: Development/Testing, AUTH_OTP_CHANNEL=Email, EMAIL_PROVIDER=DevelopmentMailbox y clave privada del buzón. `infra/init-auth-env.ps1` puede generar DEV_EMAIL_INBOX_KEY sin mostrarla; no se ejecutó sobre el entorno habitual en esta entrega. Para Brevo: EMAIL_PROVIDER=Brevo, credenciales/remitente externos; **mantener el bloqueo false hasta autorización expresa**. La API usa HttpClientFactory y [POST /v3/smtp/email oficial](https://developers.brevo.com/reference/send-transac-email), sin reintentos ni redirecciones; exige aceptación 201/messageId, con límite de cuerpo y tiempo total. Un fallo impide obtener un permiso de acceso.

## Administración local

Requiere API actualizada y migración aditiva `20261129153613_EmailOtp` aplicada previamente al entorno elegido. Esta entrega solo la aplicó en bases aisladas; el entorno habitual sigue intacto. El helper nunca migra como efecto secundario.

```powershell
# El teléfono debe estar previamente permitido y habilitado.
# Ambos datos se piden con entrada oculta; no quedan en el historial.
powershell -NoProfile -ExecutionPolicy Bypass -File .\infra\set-authorized-email.ps1

# Retirar la asociación y revocar accesos anteriores:
powershell -NoProfile -ExecutionPolicy Bypass -File .\infra\set-authorized-email.ps1 -Unlink
```

Equivalente CLI: `dotnet Alinea.Api.dll --associate-email`, con ALINEA_ADMIN_PHONE y ALINEA_ADMIN_EMAIL en el entorno privado del proceso; `--unlink-email` solo requiere teléfono. Sin ruta administrativa HTTP. No modificar directamente el correo de Identity: hacerlo no cambia la asociación autorizada.

En el navegador, una cuenta existente usa **Iniciar sesión**, introduce el teléfono habitual y después el código recibido en el correo asociado. Una cuenta nueva permitida usa **Registrarme**. El código vence en 5 minutos, admite 5 intentos y se reenvía tras 60 segundos; permanece vinculado a la cookie del dispositivo. Autocompletado one-time-code cuando el dispositivo lo soporte. No hay selección libre de destinatario.

Buzón local: GET `/api/development/email/{challengeId}`, header `X-Local-Email-Inbox` y cookie del mismo navegador. Solo Development/Testing, proveedor local, clave correcta y código vigente; en otros casos 404. Es una herramienta de desarrollo, no una bandeja pública. Playwright consume el buzón sin copiar cookies ni códigos manualmente; nunca registra los códigos.

## Validación

41 pruebas finales de autenticación (19 correo + 22 existentes), 28 del proveedor SMS conservado, una del bloqueo SMS, 7 del componente AuthApp y compilación frontend. PostgreSQL real aislado: migración desde 02D preservó usuario, verificación telefónica, sesión y permitido. Playwright verificó registro, código incorrecto, acceso, cierre y nuevo login en móvil/escritorio; compacto sin overflow. [Evidencia](evidence/auth-v21/RESULTADO.md).

Pendiente: incorporar el binario/migración al entorno habitual con autorización, asociar el correo real y configurar secretos/remitente. Entrega real y render en clientes de correo no comprobados porque no se autorizó enviar. Sin cambios financieros, commits, pushes ni despliegues.
