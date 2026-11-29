---
name: frontend-design
description: Diseñar y revisar toda AlineaApp con la identidad global aprobada UI V2, componentes compartidos y evidencia responsive sobre pantallas reales.
---

La dirección vigente es [UI V2](../../../docs/design/ALINEA-UI-V2.md), que sustituye la propuesta verde de 00B. Lee ese contrato y [DESIGN_SYSTEM](../../../docs/DESIGN_SYSTEM.md). Abre con capacidad visual sus cuatro PNG en docs/design/references/ antes de escribir CSS; no basta enumerarlos. Si hay conflicto, prevalece el contrato.

Para autenticación, inspeccionar además los cuatro mockups en `docs/design/references/auth/` y los cuatro originales de `docs/logos/`. La identidad oficial sustituye la marca tipográfica anterior: reutilizar `src/components/Brand` y los derivados de `frontend/public/brand/`, sin redibujar, recolorear ni deformar los logos. Horizontal en encabezados, símbolo cuadrado oficial en favicon; conservar los originales. No introducir manifest ni PWA por este motivo.

Acceso: fondo azul pálido con arcos discretos, tarjeta blanca amplia, dos columnas en escritorio y secuencia vertical en móvil. Passkey centrada, icono de verificación del mockup, acción principal real y correo alternativo. El icono no garantiza Face ID: conservar el texto sobre código, huella o reconocimiento facial. OTP y registro continúan la misma composición, con labels persistentes y `one-time-code`; no dividir la entrada sacrificando pegado o autocompletado. Mantener destinatario resuelto por backend, mensajes que no enumeren cuentas y controles de reenvío existentes. La plantilla visual no autoriza cambios de seguridad.

- UI V2 está aprobada por el propietario como identidad global permanente. Extender el lenguaje de Inicio y Nuevo gasto a todos los módulos existentes, sin reconstruir esas dos pantallas ni crear prototipos. El alcance integral autorizado está registrado en AGENTS.md; conserva las operaciones y sus contratos.
- Usar azules y neutros UI V2, Plus Jakarta Sans local con licencia, SVG duotono accesible, tarjetas de 16px y controles de 12px. Respetar jerarquía, espacio y alineación de las referencias, sin marco, barra del sistema, campana ficticia ni gráficos decorativos.
- Dinero como cadenas decimales del servidor; no calcular saldos en JavaScript. Carga, vacío y error diferenciados, sin importes ficticios ni obsoletos.
- Conservar autenticación, CSRF, idempotencia, endpoints y reglas financieras. Confirmar guardado solo con éxito real y refrescar saldo y actividad.
- Objetivo móvil: abrir, importe, categoría y guardar cuando el medio sea inequívoco; de lo contrario solicitarlo. Categorías y medios reales, fecha America/Panama y teclado decimal. No crear datos automáticamente.
- Navegación única Inicio / Actividad / Resumen / Ajustes; inferior móvil, lateral escritorio. Foco visible, labels persistentes y errores con texto, sin teléfono completo en header.
- Capturar viewport 390x844, 320x740 y 1440x900 en docs/evidence/ui-v2/. Registrar gasto visible sin scroll inicial, controles principales 48–56px y sin overflow ni campos tapados por teclado/nav.
- Comparar lado a lado con referencias e inspeccionar las imágenes. Medir geometría, tokens y contraste AA (texto 4.5:1, foco/componentes 3:1). Corregir diferencias concretas y recapturar una vez; no inventar puntuación estética.
- Verificar con Playwright las pantallas principales, formularios y operaciones en una base aislada con autenticación OTP local. Capturar móvil y escritorio y revisar las imágenes. Ejecutar pruebas específicas de componentes modificados y una regresión frontend al cierre; sin suites backend ajenas al cambio.
- Actividad agrupada por fecha, filtros bajo demanda, formularios/detalles compartidos y foco contenido. Configuración inicial con acciones directas, sin crear datos sin consentimiento. No exponer identificadores técnicos como contenido de producto.
- Entregar capturas representativas por módulo, resultado y discrepancias breves. La identidad está aprobada; no confundirlo con aprobación automática de cada pantalla. Dejar la aplicación integral disponible para revisión.

No cambiar backend, migraciones, Docker, infraestructura o datos habituales. No añadir recursos remotos en runtime ni dependencias UI sin necesidad. Conservar evidencia histórica de 00B como rechazada, sin usarla de dirección vigente. Sin commits, pushes o despliegues.

PWA V1 está autorizada por separado en `docs/contracts/PWA-V1.md`: iconos derivados del símbolo oficial, `viewport-fit=cover`, áreas seguras y ayuda en Ajustes. Mantener las pantallas aprobadas. Comprobar teclado/visualViewport y formulario de gasto; diferir avisos de actualización mientras hay formularios activos. Solo archivos públicos versionados en caché, nunca API ni información privada; sin escrituras offline ni push. La validación de escritorio o emulación no demuestra instalación física en iOS.
