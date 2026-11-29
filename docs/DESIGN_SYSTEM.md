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

AUTH V2.2: acceso minimalista con «Bienvenido de nuevo», Passkey principal y «Usar código por correo» alternativo. Activación opcional tras OTP y gestión propia en Seguridad dentro de Ajustes. Sin botones biométricos simulados ni promesa de Face ID exclusivo. Mantener los tokens y componentes aprobados.

- Acceso: marca, mensaje breve y panel sin navegación privada. Registro y OTP mantienen seguridad y comportamiento existentes. Perfil en Ajustes, teléfono enmascarado.
- Actividad: agrupación por fecha, icono, concepto, cuenta y cantidad; filtros cerrados inicialmente. Ingresos y gastos reutilizan el formulario rápido. Transferencias, edición, anulación y compras/pagos usan panel compartido con foco contenido y cierre seguro. Historial de cambios y anulación bajo demanda.
- Bancos/cuentas/categorías: listas de superficies, iconos, saldo actual protagonista y datos de apertura secundarios. Configuración inicial guiada con acciones directas y categorías sugeridas solo tras consentimiento.
- Tarjetas: alias, tipo, deuda/disponible y acciones claras. Compromisos: pendientes primero, recurrencias después, confirmación explícita de cada realización.
- Resumen: período compacto y datos del servidor; sin gráficos ornamentales. Ajustes: filas de acceso directas a cada catálogo y perfil.
- Compartidos: PageHeading, EmptyState, FormSheet y UiIcon. Panel modal con foco contenido, fondo inerte, Escape/cierre bloqueados al guardar y devolución del foco. Formularios con controles de 48–56px, labels persistentes y errores dentro del panel.
- Saludo según hora local del navegador. Navegación inferior única con espacio reservado; escritorio usa lateral y grillas de dos columnas. Mantener Inicio y Nuevo gasto aprobados.

Capturas integrales en docs/evidence/ui-v2-integral/: móvil 390x844, compacto 320x740 y escritorio 1440x900. Datos sintéticos solo en base aislada. Verificar operaciones reales, vacío/error/carga, foco, overflow y contraste. Pruebas específicas más regresión frontend al cierre; sin regresión backend ajena al alcance. La identidad está aprobada; cada pantalla queda disponible para revisión visual del propietario.
