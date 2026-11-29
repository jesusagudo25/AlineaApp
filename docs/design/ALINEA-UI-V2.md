# AlineaApp — UI V2: contrato de implementación

## Objetivo y alcance
Transformar el frontend real existente, no crear otro prototipo. Una persona debe poder abrir la web desde el móvil, registrar un café en pocos segundos y continuar su día. Mantener backend, autenticación, contratos HTTP, PostgreSQL, datos y reglas financieras existentes. Esta especificación sustituye la dirección visual verde de 00B; actualizar DESIGN_SYSTEM.md y frontend-design/SKILL.md para que apunten aquí, sin duplicar skills. No iniciar IA, notificaciones ni otros módulos.

## Referencias obligatorias
Abrir e inspeccionar visualmente `references/01-inicio.png`, `02-nuevo-gasto.png`, `03-paleta-original.png` y `04-concepto-original.png` (rutas relativas a este documento). Las dos primeras son mockups de composición; las dos últimas fijan el concepto y paleta aportados por el propietario. Si hay conflicto, los tokens y reglas de este documento prevalecen. No usar las imágenes como fondos de la interfaz. No reproducir barra de estado, marco ni indicador de inicio del iPhone: pertenecen al dispositivo, no a la web. No simular notificaciones inexistentes: omitir campana hasta que exista funcionalidad. Datos ilustrativos solo en pruebas aisladas.

## Tokens
| Token | HEX |
|---|---|
| primary | #078DEE |
| primary-hover | #0673CC |
| primary-dark | #0351AB |
| primary-light | #A6D8FA |
| primary-soft | #E8F4FD |
| surface | #FFFFFF |
| background | #F8FAFC |
| neutral | #F4F6F8 |
| text | #1C252E |
| secondary | #637381 |
| disabled | #919EAB |
| border | #E4E9EF |
| success | #22C55E |
| warning | #FFAB00 |
| error | #FF5630 |
| info | #078DEE |

Plus Jakarta Sans (fuente local con licencia, sin dependencia de peticiones remotas en runtime); iconografía coherente duotono, SVG accesible; no emojis como iconos principales. Aproximadamente 80% neutros, 15% azul, 5% semánticos; no es una cuota matemática. Radio tarjetas 16px, controles 12px, blancos amplios, sin degradados habituales, sombras casi imperceptibles. Usar primary-dark o una variante accesible para texto pequeño sobre blanco; para texto blanco sobre azul usar #0673CC o #0351AB según contraste medido. No usar colores semánticos brillantes como texto pequeño sin comprobar contraste. Focus visible y consistente, errores con texto, no solo color.

## Inicio — referencia 01
A 390px CSS: padding horizontal 16–20px, marca alinea. arriba, perfil accesible, saludo breve (24px aprox.), tarjeta principal de saldo con cifra 36px aprox. e ingresos/gastos del período en dos columnas. Mostrar disponible estimado con el significado real del backend; no confundir saldo de cuentas con ingresos menos gastos ni sumar crédito. Acción Registrar gasto de ancho completo, 52–56px, inmediatamente después del saldo. Lista de movimientos recientes: icono 40–44px, concepto y fecha, importe alineado a derecha; filas ~60–68px, separadores discretos. Sin filtros de fecha grandes al inicio: selector de período compacto en Resumen. Estado vacío breve con acción de configurar primera cuenta. No mostrar saldo ficticio ni teléfono completo en header. Título de pestaña AlineaApp.

## Nuevo gasto — referencia 02
Abrir desde Inicio en un toque, como pantalla completa móvil (escritorio puede ser panel/modal). Tipo Gasto seleccionado por defecto, Ingreso alternativo; importe editable protagonista, teclado decimal nativo, USD, categoría en grilla de 3 columnas, selección clara. Categorías reales del usuario (mostrar frecuentes si existen, opción ver todas); seleccionar medio de pago real: cuenta o tarjeta según operación; preseleccionar únicamente si es inequívoco o existe preferencia válida, siempre visible y editable. Fecha de hoy en America/Panama por defecto, editable en detalle compacto; nota opcional. Si el contrato API exige descripción, resolverla con el nombre de categoría visible y editable o pedir el dato mínimo, sin cambiar semántica. Guardar fijo abajo cuando sea apropiado, sin cubrir campos ni teclado. Botón deshabilitado mientras guarda, idempotencia existente, confirmar solo éxito real, actualizar saldo/actividad. Con cuenta y categoría disponibles: objetivo 4 acciones principales (abrir, importe, categoría, guardar), sin contar teclas ni selección adicional de cuenta cuando necesaria. No imponer el objetivo sacrificando integridad financiera.

## Navegación y restantes vistas
- Inicio / Actividad / Resumen / Ajustes: barra inferior de 4 destinos en móvil; escritorio adapta el mismo lenguaje mediante lateral compacto. No duplicar navegación accesible ni simular pantallas nativas.
- Actividad: lista agrupada por fecha, importe, icono, filtro/búsqueda bajo acción compacta; conservar detalle, edición, anulación y transferencias accesibles. No mostrar formulario de filtros completo por defecto.
- Resumen: período compacto, saldos, ingresos, gastos, disponible estimado, próximos compromisos. Gráficos solo cuando datos reales lo permitan y aporten valor; no introducir métricas inventadas.
- Ajustes: perfil, bancos, cuentas, tarjetas, categorías y acceso a compromisos (también visible desde Resumen). Usar filas/listas, iconos, estados vacíos accionables, formularios sencillos. Conservar operaciones existentes, incluida gestión de tarjetas, compras/pagos y recurrencias. No esconder acciones financieras necesarias tras navegación confusa.
- Acceso/registro/OTP: misma identidad, sin sidebar ni navegación privada antes de autenticación. Mantener seguridad, CSRF, cookies, rate limits y comportamiento del servidor. No añadir bypass.
- Estado de primera utilización: crear cuenta y categoría de forma guiada con enlaces directos, sin documentación ni pasos obligatorios innecesarios. No crear datos financieros automáticamente sin consentimiento.

## Responsive y aceptación Playwright
Primera entrega: implementar Inicio + Nuevo gasto reales, sin rediseñar aún otras vistas. Inspeccionar las referencias antes de escribir CSS. Capturar viewport 390x844 y 320x740 CSS px y escritorio 1440x900; usar datos sintéticos en entorno aislado con autenticación real del proveedor local de pruebas. Tomar capturas del viewport, no solo full-page. Comparar visualmente referencia y captura lado a lado: composición, jerarquía, alineación, paleta, tipografía, densidad y posición de acciones. Las imágenes de concepto no son baselines pixel-perfect: excluir marco/OS y adaptar contenido variable. Medir geometría y tokens con Playwright; no fingir una puntuación estética automática. Comprobar que registrar gasto sea visible sin scroll inicial en 390x844, controles principales 48–56px, sin desbordamiento ni elementos ocultos por teclado/nav, foco correcto y contraste WCAG AA. Ejecutar un recorrido real que registre un gasto sintético y verifique su aparición y cambio de saldo. Probar vacío y error. Corregir defectos observados y recapturar una vez; informar discrepancias pendientes en lugar de repetir indefinidamente. Guardar capturas en docs/evidence/ui-v2/. Solo después de revisión visual del propietario extender a las demás vistas, en una segunda tarea; no generar nuevas fases de infraestructura ni suites completas por pantalla.

## Límites
No tocar datos habituales ni enviar SMS reales durante pruebas. No cambiar backend, migraciones, Docker/Cloudflare ni desplegar. No agregar dependencias masivas; justificar cualquier biblioteca pequeña necesaria. Mantener contratos API, accesibilidad y seguridad. No hacer commits/push sin autorización. No declarar aprobación estética a partir de tests. Entrega breve: archivos modificados, capturas, recorrido y diferencias pendientes. 
