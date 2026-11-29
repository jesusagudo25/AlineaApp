# Autenticación · identidad oficial

Implementada sobre el frontend funcional: acceso por Passkey, login/registro por correo, OTP, cierre de registro e iconografía compartida con Seguridad. Logo horizontal oficial en encabezados y símbolo oficial en favicon; originales conservados y derivados locales optimizados. DESIGN_SYSTEM y frontend-design actualizados.

Playwright sobre API real y PostgreSQL aislado: registro con correo sintético, OTP local, rechazo de código incorrecto, creación de Passkey con autenticador virtual, cierre de sesión y acceso passwordless al dashboard. Sin mensajes reales. 27 capturas: 390×844, 320×740 y 1440×900; sin overflow horizontal ni errores JavaScript. Ver `review.json`. No se validó Face ID físico.

| Pantalla | Móvil | Escritorio |
|---|---|---|
| Passkey | [Captura](mobile-passkey.png) | [Captura](desktop-passkey.png) |
| Login | [Captura](mobile-login.png) | [Captura](desktop-login.png) |
| Registro | [Captura](mobile-register.png) | [Captura](desktop-register.png) |
| OTP | [Captura](mobile-otp.png) | [Captura](desktop-otp.png) |
| Completar registro | [Captura](mobile-profile.png) | [Captura](desktop-profile.png) |
| Activar Passkey | [Captura](mobile-activation.png) | [Captura](desktop-activation.png) |
| Seguridad | [Captura](mobile-security.png) | [Captura](desktop-security.png) |

Comparación visual realizada con los cuatro mockups. Se corrigieron el texto contextual oculto en móvil por CSS heredado, la escala de la tarjeta Passkey y los arcos que invadían el encabezado. Diferencias deliberadas: marca oficial nueva en lugar del texto del mockup; ilustración SVG equivalente, sin copiar el raster; botón azul accesible uniforme y controles móviles de 48–60px con scroll natural. OTP y cierre de registro extienden ese lenguaje; no cuentan con mockups específicos entre las cuatro referencias suministradas.

Validación: `npm.cmd --prefix frontend test -- src/features/auth/AuthApp.test.tsx src/features/auth/SecurityPanel.test.tsx`: 14 pruebas aprobadas. `npm.cmd --prefix frontend run build`: aprobado, TypeScript estricto incluido. Favicon y logos responden HTTP 200. Contraste de acciones: blanco sobre #0673CC 4.85:1; texto secundario y placeholder #637381 sobre blanco 4.88:1. Backend, reglas financieras, migraciones y datos habituales conservados.

Revisión disponible en http://localhost:5179, con navegador abierto: pestaña de acceso y pestaña autenticada con datos sintéticos. El entorno habitual de Docker no fue reconstruido. Pendiente: revisión del propietario y comprobación visual en iPhone físico. Sin PWA, commits, pushes ni despliegues.
