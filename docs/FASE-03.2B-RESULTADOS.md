# Fase 03.2B — Integridad financiera y experiencia de operaciones

Fecha de negocio: 2026-12-12, America/Panama. [Autorización](contracts/03.2B-INTEGRIDAD.md), [diagnóstico previo](FASE-03.2A-DIAGNOSTICO.md), [ADR 0006](DECISIONS/0006-integridad-experiencia-operaciones.md), [contratos API](API-03.2B.md). Implementación y validación exclusivamente locales, con información sintética. Se preservan los cambios previos 03.2A; no se accedió a producción ni se modificaron registros históricos.

## Resultado funcional

Actividad y Resumen diferencian ingresos, consumo y salidas de dinero. El desglose identifica gastos pagados desde cuentas, compras con crédito, pagos de tarjetas y transferencias internas. Con filtro de cuenta muestra transferencias enviadas y recibidas separadas. Los importes son agregados `decimal` del backend sobre PostgreSQL, sin sumar en JavaScript ni inferir totales desde una página. Las compras de crédito siguen contando como consumo; pagar la tarjeta reduce efectivo y deuda sin duplicar consumo. Los anulados conservan su historia pero no suman.

Cada tarjeta ofrece **Ver movimientos**, también si está inactiva. Reutiliza Actividad con `cardId` inicial, los demás filtros y paginación desde servidor; muestra compras, pagos, cuenta, fecha y estado, y abre el detalle/auditoría existente. Se añadieron filtros por tarjeta y estado vigente/anulado. El orden por fecha/UUID se conserva para compatibilidad. Los pagos muestran signo de salida en Actividad y movimientos recientes de Inicio/Resumen, además de su etiqueta.

El pago tiene dos pasos: **Revisar pago** consulta la situación vigente; **Confirmar pago** registra con el mismo endpoint financiero. Antes de guardar se explica su efecto sobre cuenta, deuda y crédito disponible. La revisión muestra proyecciones calculadas por servidor y posibles pagos similares. Si hay coincidencias exige marcar que es otro pago legítimo y ofrece ejemplos y acceso a los movimientos relacionados. Puede volver al borrador sin perder campos; al volver debe consultar una nueva revisión. No hay bloqueo de dos pagos iguales legítimos.

Sobrepago y saldo negativo de cuenta se mantienen permitidos. Si la revisión los detecta, requieren aceptación explícita en el formulario. La deuda por debajo de cero se presenta como **Saldo a favor**, con importe positivo y sin confundirlo con efectivo. Tanto las cifras actuales como las proyectadas proceden del servidor; retirar el signo para presentar el saldo a favor es solo formato.

Antes de anular un pago, el detalle explica que el importe vuelve a la cuenta, aumenta la deuda y disminuye el crédito disponible. Mantiene motivo, confirmación, versión, clave idempotente y auditoría actuales. No se cambió ninguna escritura financiera ni se agregaron movimientos compensatorios. La vista recarga cuentas, tarjetas e historial tras anular; Tarjetas invalida la revisión previa. Inicio/Resumen vuelven a consultar al entrar. No se afirma un snapshot global entre esas solicitudes.

UI V2, marca oficial y Plus Jakarta Sans local se conservan. Inicio mantiene su composición y solo aclara «Consumo» y la etiqueta/signo de pagos; el desglose de salidas se incorpora a Resumen. No hay gráficos, calendario, personalización, modo privacidad ni sistema transversal de alertas.

## Contratos API y persistencia

- `GET /api/finance/transactions`: agrega `cardId`, `isVoided` y objeto `metrics`, preservando los parámetros, campos y significado de `income`/`expense` anteriores.
- `GET /api/finance/cards/{id}/payment-review`: nueva lectura privada, sin escritura. Recibe cuenta, importe y fecha; devuelve proyecciones y coincidencias vigentes. Exige sesión y propietario, tarjeta de crédito/cuenta activas y datos válidos. Un snapshot por solicitud incluye todos sus cálculos.
- Crear/editar/anular movimientos y confirmar compromisos conservan sus entradas, respuestas, idempotencia y transacción.

La [documentación API](API-03.2B.md) define cada agregado y su comportamiento bajo filtros de fecha, tipo, categoría, cuenta, tarjeta, estado y página. Incluye ejemplos sintéticos, errores, compatibilidad de versiones y límites de detección.

**No hay migraciones, cambios de modelos/EF snapshot, índices nuevos, backfill ni modificaciones de datos existentes.** No se encontró evidencia de necesidad de un índice adicional en este alcance. Se aplicaron las siete migraciones existentes solo a bases nuevas del verificador. No se alteraron aperturas, límites, historial, reglas de sobregiro o tipos del libro.

## Validación y cifras reproducibles

| Prueba | Resultado | Evidencia |
|---|---|---|
| Compilación API y proyecto de tests | Correcta, cero warnings/errores en compilación previa; también compilados por `dotnet test` | [backend-tests.txt](evidence/phase032b/backend-tests.txt) |
| HTTP/PostgreSQL: nuevos agregados/revisión + diagnóstico + tarjetas/compromisos/libro | **34/34**, cero omitidas | [backend-tests.txt](evidence/phase032b/backend-tests.txt), [pruebas nuevas](../tests/Alinea.Api.Tests/OperationExperienceTests.cs) |
| Regresión frontend completa configurada, incluidos siete casos nuevos | **72/72**, 16 archivos | [frontend-tests.txt](evidence/phase032b/frontend-tests.txt), [Operations.test.tsx](../frontend/src/features/finance/Operations.test.tsx) |
| TypeScript estricto | Correcto | [typecheck.txt](evidence/phase032b/typecheck.txt), salida 0 en [entorno](evidence/phase032b/environment.json) |
| Build frontend | Correcto, sin dependencias nuevas | [frontend-build.txt](evidence/phase032b/frontend-build.txt) |
| Recorridos integrados con API/PostgreSQL y OTP local existente | Un escritorio 1440×900 y un móvil 390×844; adicional captura 320×740 sin otro recorrido | [integrated-tests.txt](evidence/phase032b/integrated-tests.txt), [JSON](evidence/phase032b/integrated-results.json) |
| Escenario diagnóstico conservado | Todos los pasos esperados coinciden | [scenario.json](evidence/phase032b/scenario.json) |
| Aislamiento/cierre | Clúster nuevo, sin Docker, PostgreSQL detenido al finalizar; procesos exclusivos API/Vite cerrados | [environment.json](evidence/phase032b/environment.json) |
| Revisión final | Enlaces locales válidos, fixtures sintéticos, sin cambios de migraciones/autenticación/PWA; sin listeners de prueba restantes | [review.json](evidence/phase032b/review.json), [cierre de servicios](evidence/phase032b/service-closure.json) |

La prueba financiera nueva combina compra a crédito 120, débito 10, gasto de cuenta 20, ingreso 200, transferencia 70, dos pagos legítimos de 100 y compromiso confirmado de 25. Cuenta inicial 1,000; otra cuenta 100; tarjeta con deuda inicial 300. Esperado y obtenido: consumo **175**, gasto desde cuentas **55**, compras a crédito **120**, pagos **200**, salidas **255**, transferencia interna **70**, cuenta origen **875**, deuda **220** y saldo agregado activo **1,045**. Comprueba que la página de una sola fila conserva esos totales completos.

También verifica intersección de filtros y tarjetas inactivas/ajenas, dos páginas distintas con orden estable, estado anulado con totales cero, categoría que excluye pagos sin categoría, cuenta destino con transferencias recibidas y revisión sin escrituras. Seis pagos similares generan conteo seis y cinco ejemplos; anular uno reduce el conteo. Prueba proyecciones negativas, validación de importe/fecha/cuenta y rechazo anónimo/propietario ajeno. Las suites conservadas cubren pago de deuda inicial, idempotencia concurrente, doble anulación, débito/crédito, confirmación de compromisos y fallos inyectados de auditoría al crear y anular, sin efectos parciales.

El recorrido integrado por cada viewport usa cuenta inicial 1,000 y deuda inicial 300. Compra 120; primer pago 100; segundo pago igual legítimo 100, aceptado tras revisar el anterior; sobrepago 300 con confirmación, saldo a favor 80; anulación de ese sobrepago; consulta de historial tras desactivar la tarjeta; compromiso de gasto confirmado 25. Al final: cuenta **775**, consumo **145**, salidas **225**, deuda **220**. Se comprueban cifras desde UI y lectura real de la cuenta; sin errores JS ni desbordamiento horizontal en las capturas. [Escritorio](evidence/phase032b/journey-desktop.json), [móvil](evidence/phase032b/journey-mobile.json).

Las pruebas de componentes validan contratos antiguos/nuevos, métricas corruptas, filtro de tarjeta/estado, saldo a favor e historial inactivo, aceptación de avisos, borrador conservado al revisar historial, bloqueo de envío y reintento del POST con la misma clave tras fallo, explicación de anulación/refresco y desglose en Resumen sin añadirlo al Home. Son tests con mocks; los recorridos integrados aportan la verificación HTTP real.

## Revisión visual y evidencias

Se inspeccionaron las cuatro referencias UI V2 y capturas reales de los flujos modificados. La revisión encontró que el hover del nuevo botón heredaba el verde histórico de `styles.css`; se corrigió solo en el formulario de operaciones de tarjeta, usando azul UI V2 y estado deshabilitado neutro. Se corrigió también el token del separador a `--line`. Se hizo una recaptura tras esa corrección, sin repetir backend.

- Pago similar y confirmación: [móvil](evidence/phase032b/pago-similar-mobile.png), [escritorio](evidence/phase032b/pago-similar-desktop.png).
- Saldo a favor: [móvil](evidence/phase032b/saldo-a-favor-mobile.png), [escritorio](evidence/phase032b/saldo-a-favor-desktop.png).
- Efectos de anulación: [móvil](evidence/phase032b/anulacion-mobile.png), [escritorio](evidence/phase032b/anulacion-desktop.png).
- Historial y filas de operaciones: [móvil](evidence/phase032b/historial-operaciones-mobile.png), [escritorio](evidence/phase032b/historial-operaciones-desktop.png).
- Actividad: [móvil](evidence/phase032b/actividad-mobile.png), [320px](evidence/phase032b/actividad-compacta-mobile.png), [escritorio](evidence/phase032b/actividad-desktop.png).
- Resumen: [móvil](evidence/phase032b/resumen-mobile.png), [escritorio](evidence/phase032b/resumen-desktop.png). Inicio conserva el patrón aprobado: [móvil](evidence/phase032b/inicio-mobile.png).

Las capturas de viewport no pretenden mostrar contenido completo: en móvil los ejemplos, avisos y acciones permanecen en panel desplazable con encabezado fijo; los totales/desglose desplazan las filas hacia abajo en Actividad. Filtros y desglose permanecen bajo demanda. Sin marco de dispositivo, campana ni datos ficticios en producto. Las cifras de las capturas corresponden exclusivamente a los tests. El recorrido registra altura y colores efectivos del botón intervenido; no equivale a auditoría completa de accesibilidad, lector de pantalla o teclado físico móvil. La emulación Chromium no acredita Safari/iOS físico.

Medidas finales: botón de pago 52px; texto blanco sobre hover azul `#0351AB`, contraste 7.58:1. Advertencia `#5C4100` sobre `#FFF8E5`, 8.96:1; texto secundario `#637381` sobre blanco, 4.88:1. Son comprobaciones de las combinaciones intervenidas, no una certificación AA de toda la aplicación. Las capturas finales de pago, filas de historial, Resumen e Inicio se inspeccionaron después de la recaptura.

## Archivos de esta entrega

| Grupo | Archivos |
|---|---|
| Backend | `backend/Alinea.Api/Features/Finance/TransactionEndpoints.cs`, `PlanningEndpoints.cs` |
| Frontend | `frontend/src/features/finance/TransactionsApp.tsx`, `PlanningApp.tsx`, `Dashboard.tsx`, `transactions-api.ts`, `planning-api.ts`, `FlowBreakdown.tsx`, `product.css` |
| Pruebas y ejecución | `tests/Alinea.Api.Tests/OperationExperienceTests.cs`, `frontend/src/features/finance/Operations.test.tsx`, `frontend/e2e/operations.spec.ts`, `frontend/playwright.operations.config.ts`, `infra/verify-operation-experience.cjs` |
| Contrato/decisiones/documentación | `docs/contracts/03.2B-INTEGRIDAD.md`, `docs/DECISIONS/0006-integridad-experiencia-operaciones.md`, `docs/API-03.2B.md`, este resultado, `docs/ROADMAP.md`, `docs/DOMAIN_RULES.md`, `docs/ARCHITECTURE.md`, `AGENTS.md` |
| Evidencia | `docs/evidence/phase032b/`: salidas, resultados JSON y capturas |

La documentación y pruebas diagnósticas sin versionar de 03.2A estaban presentes al inicio y se conservaron. No se modificaron autenticación, Passkeys, OTP, Brevo, PWA, infraestructura productiva, paquetes/locks, migraciones ni archivos financieros históricos. Las únicas configuraciones de autenticación utilizadas para pruebas son variables de procesos aislados del proveedor local ya existente; no hay cambios de código de seguridad ni secretos habituales.

## Reproducción, incidencias y límites

Con dependencias locales del proyecto y el runtime portable de [03.2A](FASE-03.2A-DIAGNOSTICO.md), ejecutar desde la raíz:

```powershell
node infra/verify-operation-experience.cjs
```

Crea clúster y bases `alinea032b_tests`/`alinea032b_browser` nuevos bajo `.local/phase032b/runs/<UUID>`, ignorado; PostgreSQL 18.7 en loopback 55433, API 5086, Vite 5178. Comprueba que los puertos estén libres antes de iniciar; no reutiliza ni borra bases/volúmenes previos. Usa SDK 10.0.404, Node 22.23.1 y dependencias fijadas existentes. No descarga ni instala software. Las claves sintéticas se generan solo para procesos de pruebas y archivos ignorados; no se leen secretos del entorno habitual ni se usan datos reales. Siempre cierra sus servicios y conserva la base sintética detenida para inspección local.

Incidencias registradas: el primer arranque del runner quedó esperando pipes heredados de `pg_ctl` en Windows; se detuvo exclusivamente su clúster nuevo y se cambió la salida a archivo local. No había ejecutado pruebas ni tocado el entorno habitual. La siguiente ejecución aprobó 34 backend y 72 frontend, pero TypeScript detectó una variable sin usar en el test E2E; se agregó la comprobación real de esa cuenta. La continuación `--integrated-only` conservó checks aprobados y completó build/recorridos. Tras detectar y corregir el hover verde, `--skip-backend` volvió a validar frontend y recapturó una vez. Esas opciones requieren evidencia previa aprobada; para una validación independiente usar el comando completo. La salida de Vitest avisa que jsdom no implementa `scrollTo`; los recorridos de navegador real cubren scroll, sin errores JS. No se ocultan esos avisos ni se confunden con fallos de producto.

Limitaciones pendientes: detección de similar es consultiva, no conciliación bancaria. Cambios en otra sesión entre revisión y confirmación pueden alterar los resultados; otro cliente puede enviar POST sin pasar por la nueva UI. No se cambian reglas de intereses/comisiones, deuda inicial o sobrepago; no se ordena por hora intradía. Los snapshots siguen siendo por endpoint. No se midió rendimiento productivo ni se justifica por ahora nuevo índice; el conteo y los agregados consultan el conjunto completo y conviene medirlos antes de escalar. Las rutas nuevas no pueden utilizarse hasta actualizar backend.

## Compatibilidad productiva y siguiente operación autorizable

Los registros ya existentes contienen todas las relaciones necesarias: las lecturas nuevas los clasificarán sin backfill. No se duplican gastos, reconstruyen aperturas, anulan pagos sospechosos ni reescriben historia. Clientes anteriores conservan `income`/`expense` y pueden ignorar campos aditivos. Actualizar backend antes o junto al frontend nuevo; ante servidor antiguo el desglose no se inventa y el formulario de pago falla de forma recuperable al consultar una revisión no disponible.

Antes de una publicación separadamente autorizada: revisar versión exacta, respaldo cifrado y restauración verificada del procedimiento aprobado, y ensayo aislado con esta versión. Si se necesitasen datos reales para otro ensayo, pedir autorización expresa y manejo seguro independiente; esta entrega no los copia. No hay migración nueva que aplicar ni `Down` que ejecutar. Preparar ARM64 y validar operación objetivo solo en una fase autorizada, con rollback de aplicación compatible y sin escrituras financieras reales como smoke automático. No se generaron paquetes, commits, pushes ni despliegues. No se avanzó a 03.1 u otra fase.
