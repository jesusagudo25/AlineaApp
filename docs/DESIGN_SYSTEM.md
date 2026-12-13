# AlineaApp · UI V2

**Estándar global aprobado por el propietario.** Inicio y Nuevo gasto fijan el lenguaje visual permanente de AlineaApp. Fuente de verdad: [contrato UI V2](design/ALINEA-UI-V2.md), ampliado a todos los módulos existentes por autorización del propietario. Sustituye la dirección verde de 00B; el [informe histórico](FASE-00B-RESULTADOS.md) y sus evidencias se conservan. Las cuatro referencias se inspeccionaron visualmente. No reproducir marco, elementos del sistema operativo ni campana.

| Uso | Token |
|---|---|
| Azul principal / hover / oscuro | #078DEE / #0673CC / #0351AB |
| Azul claro / suave | #A6D8FA / #E8F4FD |
| Superficie / fondo / neutro | #FFFFFF / #F8FAFC / #F4F6F8 |
| Texto / secundario / deshabilitado | #1C252E / #637381 / #919EAB |
| Separadores | #E4E9EF |
| Éxito / advertencia / error / info | #22C55E / #FFAB00 / #FF5630 / #078DEE |

Semánticos brillantes para acentos y superficies. Texto de error #B42318 y éxito #147D45; texto pequeño azul #0351AB; blanco sobre #0673CC. Entrada #7C8996 y foco 3px #0351AB. Comprobar contraste AA renderizado.

Plus Jakarta Sans variable local, fuente y licencia OFL en frontend/public/fonts/, sin peticiones remotas. Números tabulares, tarjetas 16px y controles 12px; SVG duotono y sombras discretas. Espaciado 4/8/12/16/20/24/32px.

Inicio: marca y perfil, saludo 24px, saldo real ~36px, ingresos/gastos en dos columnas, disponible estimado explícito, Registrar gasto 56px y movimientos en filas de 68px. Período compacto en Resumen. Navegación única Inicio / Actividad / Resumen / Ajustes, inferior móvil y lateral escritorio. Ajustes ofrece filas directas a las operaciones existentes, con el mismo lenguaje visual.

Nuevo gasto: pantalla completa móvil y panel escritorio. Gasto inicial / Ingreso alternativo, importe decimal protagonista, categorías propias en tres columnas, medio real visible y editable, fecha Panamá y concepto editable derivado de categoría. Guardar confirma éxito real, conserva idempotencia y refresca Inicio. Scroll y footer adhesivo sin navegación inferior superpuesta.

## Patrones globales

### Identidad oficial y autenticación

Los cuatro PNG de `design/references/auth/` son las referencias obligatorias de acceso móvil/escritorio. Se inspeccionaron junto con los cuatro logos de `logos/`. El logo horizontal oficial sustituye el texto «alinea.» en el acceso y encabezado compartido; el símbolo cuadrado oficial se usa como favicon. `frontend/src/components/Brand.tsx` centraliza la marca. Derivados locales en `frontend/public/brand/`, recortados al área visible, con proporción y transparencia conservadas: horizontal 720×147, símbolo 192×192 y favicon 32×32. Fuentes originales: `10_08_40 AM-1.png` y `10_08_42 AM-3.png` de `docs/logos/`. No redibujar ni aplicar filtros de color; las otras variantes oficiales permanecen disponibles como originales.

Acceso: fondo #F5FAFF con arcos azul pálido, superficie blanca y borde #D9E4F0; tarjeta de 28–30px y controles de 16px como excepción de autenticación a los radios globales. Escritorio: contexto e ilustración financiera a la izquierda y formulario a la derecha. Móvil: secuencia vertical con scroll natural, sin contenido fijo sobre el formulario. Passkeys: tarjeta centrada, símbolo de verificación coherente con el mockup, acción real y alternativa por correo. Mantener la aclaración del método de desbloqueo del dispositivo; el icono no promete Face ID. Azul accesible #0673CC para acciones con texto blanco, sin copiar el degradado brillante del mockup. Plus Jakarta Sans local en todo el flujo.

OTP y cierre de registro reutilizan la tarjeta, con ilustraciones vectoriales decorativas de correo y confirmación. Una sola entrada numérica admite pegado y autocompletado `one-time-code`. Teléfono como identificador, correo resuelto en servidor, destino enmascarado únicamente tras verificación y sin promesas de entrega para números no elegibles. Los avisos de buzón local aparecen solo cuando el servidor informa ese modo.

Adenda OTP: referencias obligatorias en `evidence/auth-otp/` (los dos originales de noviembre de 2026). `components/OtpInput` representa un único input semántico mediante seis casillas decorativas, 64px en escritorio y 52/46px en móvil, foco azul y error textual con `aria-invalid`. Usar `inputMode="numeric"`, `autocomplete="one-time-code"`, pegado completo, selección y edición nativa; el botón Verificar permanece deshabilitado con menos de seis dígitos. No fragmentar la navegación del lector de pantalla. Mantener reenvío, expiración y validación del servidor. En colores forzados se muestra el input nativo. Logo centrado e ilustración de correo protegido sobre la tarjeta móvil; dos columnas en escritorio.

Correo OTP: logo horizontal oficial, ilustración de seguridad derivada en PNG y seis dígitos contiguos seleccionables, diferenciados visualmente. HTML con tablas y estilos inline, ancho fluido hasta 600px, fallback Arial cuando el cliente no dispone de Plus Jakarta Sans; no depender de fuentes remotas, SVG, scripts ni localhost. Los PNG para subir a Brevo están en `logos/email/`; sus URLs HTTPS se configuran con `BREVO_EMAIL_LOGO_URL` y `BREVO_EMAIL_SECURITY_ILLUSTRATION_URL`, sin valores hardcodeados en la plantilla. Alt de marca/ilustración, código y advertencias como texto: el correo debe seguir siendo útil si se bloquean imágenes. Vista con código ficticio y capturas en `evidence/auth-otp/`; no almacenar OTP generados en evidencias. Las capturas web no acreditan renderizado en clientes físicos de correo.

Evidencia visual y recorrido aislado: `docs/evidence/auth-visual/`, 390×844, 320×740 y 1440×900. El logo oficial, las ilustraciones SVG y el azul accesible son diferencias deliberadas frente al raster de referencia. No incorporar estos mockups como fondos.

PWA V1, autorizada posteriormente: iconos oficiales derivados sin redibujar, instrucciones discretas en Ajustes y colores existentes. Usar áreas seguras iOS y `visualViewport` para conservar el formulario de gasto desplazable con teclado. Aviso de conexión en el flujo sin superponer controles; actualizaciones diferidas al salir del formulario. No cambiar la composición aprobada ni ofrecer transacciones offline. Evidencia: `docs/evidence/pwa-v1/`.

AUTH V2.2: acceso minimalista con «Bienvenido de nuevo», Passkey principal y «Usar código por correo» alternativo. Activación opcional tras OTP y gestión propia en Seguridad dentro de Ajustes. Sin botones biométricos simulados ni promesa de Face ID exclusivo. Mantener los tokens y componentes aprobados.

- Acceso: marca, mensaje breve y panel sin navegación privada. Registro y OTP mantienen seguridad y comportamiento existentes. Perfil en Ajustes, teléfono enmascarado.
- Actividad: agrupación por fecha, icono, concepto, cuenta y cantidad; filtros cerrados inicialmente. Ingresos y gastos reutilizan el formulario rápido. Transferencias, edición, anulación y compras/pagos usan panel compartido con foco contenido y cierre seguro. Historial de cambios y anulación bajo demanda.
- Bancos/cuentas/categorías: listas de superficies, iconos, saldo actual protagonista y datos de apertura secundarios. Configuración inicial guiada con acciones directas y categorías sugeridas solo tras consentimiento.
- Tarjetas: alias, tipo, deuda/disponible y acciones claras. Compromisos: pendientes primero, recurrencias después, confirmación explícita de cada realización.
- Resumen: período compacto y datos del servidor; sin gráficos ornamentales. Ajustes: filas de acceso directas a cada catálogo y perfil.
- Compartidos: PageHeading, EmptyState, FormSheet y UiIcon. Panel modal con foco contenido, fondo inerte, Escape/cierre bloqueados al guardar y devolución del foco. Formularios con controles de 48–56px, labels persistentes y errores dentro del panel.
- Saludo según hora local del navegador. Navegación inferior única con espacio reservado; escritorio usa lateral y grillas de dos columnas. Mantener Inicio y Nuevo gasto aprobados.

Capturas integrales en docs/evidence/ui-v2-integral/: móvil 390x844, compacto 320x740 y escritorio 1440x900. Datos sintéticos solo en base aislada. Verificar operaciones reales, vacío/error/carga, foco, overflow y contraste. Pruebas específicas más regresión frontend al cierre; sin regresión backend ajena al alcance. La identidad está aprobada; cada pantalla queda disponible para revisión visual del propietario.

## Privacidad 03.1

Aplicar los [estándares visuales permanentes](design/VISUAL-STANDARDS.md). El ojo de Inicio vive dentro de la tarjeta de saldo, con objetivo de 48 px, foco visible y etiqueta de acción. Usar `PrivateAmount` en consultas y el mismo estado temporal en todas las vistas. Ocultar con seis puntos de ancho constante; no incluir el importe original en DOM, title ni ARIA. Mantener visibles los valores necesarios para operar. [Referencia organizada](design/mockups/03.1-privacidad/home-privacy.png), [validación](FASE-03.1-RESULTADOS.md).

## Feedback y categorías 03.5/03.6

`Feedback`, `Processing`, `SuccessNotice` y `FieldError` comparten estados semánticos y accesibles, con superficies suaves y texto contrastado. No superponen contenido ni desplazan el foco para éxitos. `CategorySymbol`, `CategorySelection` y `CategoryAppearancePicker` resuelven identificadores permitidos a SVG locales y pares de color controlados; selección por botón con estado pulsado y vista previa inmediata. Mantener selectores nativos con muestra contextual. [Referencias](design/mockups/README.md), [medidas de contraste](evidence/phase035-036/contrast.json), [resultados](FASE-03.5-03.6-RESULTADOS.md).
