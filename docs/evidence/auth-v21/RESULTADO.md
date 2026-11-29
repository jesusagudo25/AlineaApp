# AUTH V2.1 · resultado

Validado el 29 de noviembre de 2026 exclusivamente con PostgreSQL aislado y direcciones sintéticas example.invalid. Cero correos/SMS reales. Vista local de revisión: http://127.0.0.1:5178 (Testing; no es el entorno habitual 8080).

- Backend: 19 pruebas de correo, 22 de autenticación existente, 28 del proveedor SMS y una del bloqueo de envío SMS. Incluyen destinatario resuelto en servidor, correo libre ignorado, intentos, expiración, consumo único, reenvío/cooldown, dispositivo/buzón aislados, cambio/retiro de correo, revocación, identidad existente, alternativa SMS, proveedor fallido/timeout/cuerpo inválido y prohibición del buzón en Production.
- Frontend: 7 pruebas AuthApp; TypeScript estricto y Vite build correctos. Sin suites financieras ni backend ajeno al alcance.
- Migración aditiva: usuario existente, prueba telefónica, sesión y permitido conservados al pasar de cinco a seis migraciones. [Resultado](migration-result.json). No aplicada al entorno habitual.
- Playwright: registro, rechazo de código incorrecto, sesión autenticada, logout y nuevo login en 390x844 y 1440x900. Compacto 320x740 sin overflow. [Flujo completo](playwright-result.json), [recaptura final](final-review.json). Script: infra/verify-email-auth.cjs; usa configuración privada ignorada en .local/auth-v21/ y requiere identidades sintéticas nuevas previamente autorizadas en esa base.

| Pantalla | Móvil | Escritorio |
|---|---|---|
| Acceso | [390px](mobile-access.png) · [320px](compact-access.png) | [1440px](desktop-access.png) |
| Código | [Móvil](mobile-code.png) | [Escritorio](desktop-code.png) |
| Error | [Móvil](mobile-error.png) | [Escritorio](desktop-error.png) |
| Registro y destino enmascarado tras verificar | [Móvil](mobile-registration.png) | [Escritorio](desktop-registration.png) |
| Sesión y dashboard cargado | [Móvil](mobile-authenticated.png) | [Escritorio](desktop-authenticated.png) |

[Plantilla responsive](email-template.png): vista del HTML real con código fijo de demostración, sin valor de autenticación. No se capturaron OTP reales ni secretos.

Se inspeccionaron visualmente las cuatro referencias UI V2 y las capturas reales. Se conservaron Plus Jakarta Sans local, azules, tarjetas y composición de acceso aprobadas. Se corrigieron el hover verde heredado, el foco ornamental del título y el mensaje repetido. Se recapturó el dashboard tras terminar de cargar. No quedan diferencias visuales concretas detectadas en estos viewports. El correo usa fallback Arial si el cliente no dispone de Plus Jakarta Sans; su render en clientes reales está pendiente de la autorización de envío.

Pendiente operativo: actualizar el entorno habitual y su esquema con autorización, asociar el correo real, suministrar API key/remitente externos y autorizar el primer envío. BREVO_EMAIL_SENDING_ENABLED sigue false por defecto. No hay commits, pushes ni despliegues.
