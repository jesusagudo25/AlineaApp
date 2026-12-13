# Fases 03.5/03.6 — Experiencia y personalización

Entrega local del 2026-12-12, America/Panama. [Contrato único](contracts/03.5-03.6-EXPERIENCIA.md), [ADR 0007](DECISIONS/0007-feedback-personalizacion.md), [ampliación API](API-03.5-03.6.md).

## Implementación

Se revisaron los avisos y estados existentes antes de introducir componentes compartidos. `Feedback`, `Processing`, `SuccessNotice` y `FieldError` presentan éxito, error, advertencia, información y procesamiento con texto e iconos locales. Los mensajes de éxito son específicos para gastos, ingresos, transferencias, compras, pagos, compromisos, creación/edición de catálogos y tarjetas, y anulación. No exigen interacción y se retiran tras ocho segundos.

Los errores locales se señalan junto a campos; los errores de negocio permanecen dentro del formulario. Un fallo inesperado o de conexión comunica que el resultado no pudo confirmarse, sin afirmar que la escritura no ocurrió. Se conservan borradores y claves vigentes de solicitud. Los bloqueos mediante referencias impiden envíos simultáneos además de deshabilitar botones. No se añadió idempotencia a catálogos que no la tenían: sus conflictos de nombre y versión siguen vigentes. Revisar la consulta antes de repetir una escritura de resultado desconocido sigue siendo relevante.

Los avisos de pagos similares, sobrepago, cuenta negativa y anulación utilizan el mismo lenguaje visual, conservando las decisiones y restricciones de 03.2B. Los formularios ordinarios de gasto e ingreso no añaden confirmaciones. El feedback está dentro del flujo de contenido, sin capas flotantes sobre navegación, controles o teclado. Los textos de avisos no interpolan importes, números de cuenta ni datos de movimientos; los valores necesarios de captura y confirmación mantienen las excepciones de privacidad 03.1.

`CategoryAppearancePicker` ofrece 19 iconos y nueve colores de catálogo, selección accesible y vista previa inmediata. `CategorySymbol` y `CategorySelection` reutilizan la selección en categorías, gasto/ingreso rápido, Inicio, Actividad, detalle, compras y compromisos. Se conservan selectores nativos; se acompaña la selección con una muestra contextual donde corresponde. Los pagos y transferencias conservan sus iconos de operación. Inicio añade una lectura del catálogo existente para resolver la apariencia por ID, sin calcular finanzas en el navegador.

## Persistencia y compatibilidad

El modelo no tenía propiedades reutilizables para icono o color. Se generó la migración `20261213015733_CategoryAppearance` (identificador UTC del 13; fecha local del 12): dos columnas `varchar(30)` nullable en `CATEGORIES`, sin actualizaciones, borrados, recreación de registros ni cambios de claves o relaciones. [SQL revisable](evidence/phase035-036/migration.sql).

La API existente acepta y devuelve `iconKey`/`colorKey`, validados por backend contra identificadores permitidos. Los registros anteriores quedan nulos y usan fallback compatible por nombre/azul. Omitir propiedades o enviar null en una edición conserva los valores existentes, para clientes anteriores. El frontend valida el tipo de las propiedades opcionales y resuelve identificadores desconocidos al fallback: nunca inserta CSS, SVG, binarios o URL del usuario. Ampliar iconos mediante código no necesita cambiar el modelo de almacenamiento.

La apariencia actual de una categoría se refleja al consultar movimientos vinculados; no se modifica el movimiento histórico. Se conservan IDs, nombres, clasificación, propietarios, relaciones y reglas financieras. La prueba de migración parte del esquema anterior, inserta filas sintéticas de categoría, cuenta, movimiento y compromiso y compara su JSON completo antes/después, excluyendo únicamente las columnas nuevas. Otra prueba HTTP verifica validación, creación/edición, cliente anterior, aislamiento y relaciones usadas.

## Validación y evidencia

| Comprobación | Resultado / evidencia |
|---|---|
| Frontend completo | 88/88, 18 archivos. [Salida](evidence/phase035-036/frontend-tests.txt). Incluye regresión 03.1/03.2B y ocho pruebas nuevas. |
| Backend dirigido | 2/2 con PostgreSQL real nuevo: migración/conservación y contrato/aislamiento. [Salida](evidence/phase035-036/backend-category-tests.txt), [TRX](evidence/phase035-036/backend/category-appearance.trx). |
| Typecheck y build | [Typecheck](evidence/phase035-036/typecheck.txt), [build](evidence/phase035-036/frontend-build.txt); estado en [entorno](evidence/phase035-036/environment.json). |
| Recorridos integrados | 2/2, móvil y escritorio. [Salida final](evidence/phase035-036/integrated-tests.txt) y [resultado estructurado](evidence/phase035-036/integrated-results.json). |
| Contraste | Pares semánticos y de categorías entre 5.91:1 y 7.09:1, AA para texto e iconos. [Cálculo](evidence/phase035-036/contrast.json). |

Reproducción completa: `node infra/verify-experience.cjs`. Repetir únicamente navegador y compilación: añadir `--integrated-only`; `--skip-backend` repite frontend y navegador sin las pruebas backend ya aprobadas. El ejecutor utiliza PostgreSQL portable local y bases nuevas `alinea035_tests`, `alinea035_migration` y `alinea035_browser`, API/Vite en loopback, datos sintéticos y buzón local. Detiene sus procesos al finalizar. No inicia Docker ni lee la base habitual. [Versiones utilizadas](evidence/phase035-036/versions.json).

El recorrido registra realmente un gasto, pierde deliberadamente su respuesta y reintenta sin cambiar campos: verifica igual clave y un solo movimiento persistido. También cubre personalización creada/editada y conservada tras recarga, fallback, ingreso, transferencia, compra, pago con sobrepago confirmado, compromiso y anulación, manteniendo importes consultivos ocultos. Comprueba objetivos de selección de 48 px, procesamiento separado del botón y reducción de movimiento.

Durante la preparación se adaptaron expectativas de mensajes anteriores y se corrigieron tipos de pruebas. Se observaron timeouts intermitentes del proxy local hacia el API (`ETIMEDOUT`/502), también en lecturas y carga inicial. No se alteró autenticación ni infraestructura para ocultarlos: el recorrido registra transporte sin cuerpos sensibles y permite recuperación limitada mediante recarga o botones existentes, conservando las claves al reintentar escrituras. Un intento adicional de inicialización de una base nueva falló con InvalidOperationException (detalles suprimidos por el API) y fue cerrado; la ejecución posterior completó todos los pasos. Estos incidentes no constituyen evidencia sobre producción.

## Comparación visual

Se inspeccionaron las cuatro referencias globales UI V2 y las dos láminas nuevas. Sus copias se organizaron en [mockups por fase](design/mockups/README.md), conservando los originales. Se mantienen Plus Jakarta Sans local, marca, composición y navegación existentes de Inicio. Las láminas se aplican a componentes y estados; no se incorporan campana, panel de alertas, presupuestos ni nuevas secciones de dashboard.

Las adaptaciones justificadas son formularios en panel existente en escritorio y pantalla completa desplazable en móvil, cuadrícula ajustada al ancho, colores suaves con primer plano contrastado y feedback en el flujo. No se trasladan cifras ilustrativas ni marcos del mockup. Se corrigieron un borde de error duplicado, texto técnico innecesario y la precedencia de estilos antiguos que coloreaban avisos semánticos como información azul.

| Estado | Móvil | Escritorio |
|---|---|---|
| Éxito | [Captura](evidence/phase035-036/exito-mobile.png) | [Captura](evidence/phase035-036/exito-desktop.png) |
| Error recuperable | [Captura](evidence/phase035-036/error-recuperable-mobile.png) | [Captura](evidence/phase035-036/error-recuperable-desktop.png) |
| Procesamiento | [Captura](evidence/phase035-036/procesamiento-mobile.png) | [Captura](evidence/phase035-036/procesamiento-desktop.png) |
| Confirmación financiera | [Captura](evidence/phase035-036/confirmacion-financiera-mobile.png) | [Captura](evidence/phase035-036/confirmacion-financiera-desktop.png) |
| Selector y vista previa | [Captura](evidence/phase035-036/selector-categoria-mobile.png) | [Captura](evidence/phase035-036/selector-categoria-desktop.png) |
| Categoría en Inicio | [Captura](evidence/phase035-036/categoria-inicio-mobile.png) | [Captura](evidence/phase035-036/categoria-inicio-desktop.png) |
| Categoría en detalle de Actividad | [Captura](evidence/phase035-036/categoria-detalle-mobile.png) | [Captura](evidence/phase035-036/categoria-detalle-desktop.png) |

Viewports: 390 × 844 y 1440 × 900; comprobación adicional de Inicio a [320 × 740](evidence/phase035-036/inicio-compacto-mobile.png). La emulación y las comprobaciones DOM no acreditan teclado físico iOS ni todos los lectores de pantalla. La revisión cubre los datos sintéticos del escenario, no todas las longitudes posibles.

## Archivos y cierre

- Backend: `CatalogModels.cs`, `CatalogEndpoints.cs`, nuevo `CategoryAppearance.cs`, migración/Designer y snapshot; nueva prueba `CategoryAppearanceTests.cs`. No cambian endpoints de operaciones, autenticación ni cálculo financiero.
- Frontend: componentes/CSS nuevos de feedback y apariencia, ampliación opcional del parser de categorías, integración en CatalogApp, QuickMovement, Dashboard, TransactionsApp y PlanningApp, ampliación del catálogo SVG. Pruebas relacionadas adaptadas y nuevas pruebas Experience, recorrido feedback y configuración independiente.
- Validación/documentación: ejecutor `infra/verify-experience.cjs`, evidencias de esta fase, contrato/API/ADR/resultados, AGENTS, estándares, sistema de diseño, arquitectura, mockups y roadmap.

El índice de Git quedó intacto; los 680 archivos protegidos comprobados conservan sus hashes, incluidas autenticación, privacidad, lógica financiera, migraciones históricas y evidencia anterior. [Listado de archivos del cambio](evidence/phase035-036/files.json).

Sin acceso a producción, información financiera real, migraciones habituales o productivas, cambios de secretos reales, OTP, Passkeys, Brevo, Cloudflare, Raspberry Pi, volúmenes, ARM64, despliegues, commits o pushes. Solo se migraron y escribieron bases sintéticas nuevas. No se ejecutaron suites ajenas de autenticación, infraestructura o ARM64. No se implementaron otras fases. [Revisión de conservación y cierre](evidence/phase035-036/review.json).

La migración queda generada y probada localmente; su futura aplicación a un entorno con datos reales requiere una entrega operativa autorizada. No se ejecutó su Down ni se propone como reversión automática. La validación local no acredita disponibilidad ni estado de producción.
