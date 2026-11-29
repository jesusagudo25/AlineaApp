# AUTH V2.2 · evidencia

29 de noviembre de 2026. PostgreSQL aislado; Identity 10.0.15; Chromium con autenticadores virtuales CDP. Cero mensajes reales y ninguna prueba sobre Face ID físico.

| Verificación | Resultado |
|---|---|
| Backend específico | 11 Passkeys/configuración/recuperación + 19 OTP correo + 22 autenticación existente: 52 correctas |
| Frontend específico | 14 pruebas de acceso, alternativa correo y Seguridad correctas |
| Build | API sin advertencias; TypeScript estricto y Vite correctos |
| WebAuthn real contra Identity | [46 comprobaciones Playwright](playwright-result.json): registro, múltiples credenciales, acceso, firmas/origen/RP/UV inválidos, expiración, repetición, cookie ajena, credencial de otro usuario, revalidación, revocación y bloqueo, recuperación por correo |
| Migración 6 → 7 | [Identidad y sesiones conservadas](migration-result.json), incluidos tokens/logins antiguos de 200 caracteres; ninguna columna estrechada |
| Diseño final | [Recaptura](final-review.json): Plus Jakarta Sans, botones azules y sin overflow móvil/escritorio |
| Nginx | Syntax test correcto sobre copia temporal; sin instalar ni recargar la configuración activa |

| Pantalla | Móvil | Escritorio |
|---|---|---|
| Acceso | [390px](mobile-access.png) · [320px](compact-access.png) | [1440px](desktop-access.png) |
| Activación | [Oferta opcional y alta](mobile-activation.png) | — |
| Seguridad | [Gestión propia](mobile-security.png) | [Ajustes y Seguridad](desktop-security.png) |

Inspección visual realizada. Se corrigieron el corte del panel al cambiar de viewport y la distribución del perfil/Seguridad en escritorio; se recapturaron las pantallas reales. Las diferencias de composición frente a Inicio son deliberadas para un acceso minimalista, con los mismos tokens y tipografía. No se detectaron otros defectos visuales concretos en estos viewports.

No se repitieron suites financieras. El stack habitual y su esquema permanecen intactos. Pendientes: dominio HTTPS definitivo, cadena de proxy confiable, prueba de Safari/iPhone físico y recuperación con correo real autorizado. Las Passkeys de localhost deberán registrarse de nuevo en el RP definitivo. [Política y configuración](../../AUTH-V2.2.md).
