# Fase 03.2A — Diagnóstico de integridad financiera

Fecha: 2026-12-12, America/Panama. Alcance: [contrato 03.2A](contracts/03.2A-DIAGNOSTICO.md). Estado: diagnóstico terminado; 03.2B propuesto, sin implementar. Repositorio limpio al inicio (`git status --short` sin cambios). Se revisaron instrucciones, skills database-finance/quality-review, arquitectura, reglas, ADR 0001–0005, contratos 02C/02D/02F.2, documentación de verificación y respaldo. Las guías históricas se aplicaron según el riesgo del diagnóstico; no justifican repetir infraestructura, seguridad ni suites ajenas.

## 1. Conclusión y alcance de la evidencia

En la versión local revisada, pagar una tarjeta **sí reduce la cuenta de origen y la deuda**, aumenta el crédito disponible y crea una transacción consultable y anulable. No se encontró una discrepancia aritmética en los escenarios ejecutados. La anulación ya existe en Actividad y revierte ambos efectos conservando auditoría. No hace falta crear otro gasto para representar el pago: duplicaría el consumo.

Las carencias confirmadas son de exposición y consulta: no existe una métrica diferenciada de salidas de dinero; Tarjetas no ofrece historial propio ni acceso directo al detalle/anulación; pagos aparecen sin signo de salida en las listas. Además, la idempotencia evita reintentos de una misma solicitud, pero no impide registrar dos pagos iguales con claves distintas.

**No se verificó la versión desplegada ni ningún movimiento real.** El relato de uso en Raspberry Pi es contexto del propietario. No se puede atribuir a producción el resultado local ni concluir que sus datos estén correctos o incorrectos. Los defectos de presentación se confirmaron por lectura del código; las pruebas UI existentes usan mocks, no navegador ni API real. Las cifras y garantías ejercitadas provienen de HTTP contra PostgreSQL real aislado.

## 2. Estado actual y mapa de entidades

La lógica financiera está en métodos estáticos del módulo `Features/Finance`, con `AlineaDbContext`; no hay un servicio de saldos independiente ni un segundo libro por tarjeta. Importes C# `decimal`, columnas `numeric(18,2)`, respuestas monetarias como cadenas; fechas de operación `DateOnly` y eventos UTC. El servidor deriva el propietario de la sesión y filtra relaciones/consultas.

| Entidad / tabla | Responsabilidad y relaciones |
|---|---|
| `Bank` / `BANKS` | Catálogo bancario por propietario. |
| `FinancialAccount` / `ACCOUNTS` | Banco, moneda USD, saldo/fecha de apertura, actividad y bloqueo permanente de apertura. No guarda saldo actual mutable. |
| `Category` / `CATEGORIES` | Naturaleza ingreso/gasto; tipo protegido después del uso. |
| `PaymentCard` / `PAYMENT_CARDS` | Crédito/débito, alias, límite, deuda/fecha inicial, corte/pago, cuenta vinculada solo en débito. |
| `FinancialTransaction` / `TRANSACTIONS` | Libro único: `income`, `expense`, `transfer`, `card_payment`; cuentas, categoría, tarjeta y ocurrencia opcionales; fecha, importe, versión y `IsVoided`. |
| `TransactionRevision` / `TRANSACTION_REVISIONS` | Snapshot JSON por creación/edición/anulación con motivo y momento. |
| `FinancialRequest` / `FINANCIAL_REQUESTS` | Clave por propietario, hash de operación/contenido y respuesta original persistidos. |
| `Commitment` / `COMMITMENTS` | Programación prevista, frecuencia, categoría, importe, próxima fecha, estado y versión. |
| `CommitmentOccurrence` / `COMMITMENT_OCCURRENCES` | Condiciones originales de la ocurrencia materializada y vínculo con movimientos. |

Referencias: [catálogos](../backend/Alinea.Api/Features/Finance/CatalogModels.cs), [libro y auditoría](../backend/Alinea.Api/Features/Finance/TransactionModels.cs), [tarjetas/compromisos](../backend/Alinea.Api/Features/Finance/PlanningModels.cs), [contexto](../backend/Alinea.Api/Infrastructure/AlineaDbContext.cs). Las FK compuestas incluyen propietario; borrado restrictivo. El esquema controla importes positivos y forma de movimientos; algunas reglas semánticas (tipo de tarjeta/categoría y fechas) las impone la API, no todas están expresadas en checks de tabla. No hay endpoints de borrado financiero.

## 3. Flujos y cálculos identificados

| Flujo | Escritura / cálculo actual | Efecto financiero |
|---|---|---|
| Compra a crédito | `POST /api/finance/transactions`, `expense`, `cardId`, categoría; `accountId=null` | Aumenta deuda y consumo; no reduce efectivo. |
| Compra con débito | Mismo endpoint, `expense`, tarjeta y cuenta vinculada | Una sola fila/gasto reduce cuenta; no genera deuda de crédito. |
| Pago de crédito | Mismo endpoint, `card_payment`, tarjeta y cuenta de origen; sin categoría | Reduce cuenta/deuda; no suma consumo. La API admite cualquier cuenta propia activa, incluida efectivo, no exige tipo banco. |
| Gasto bancario / ingreso | Mismo endpoint, `expense`/`income`, cuenta y categoría del tipo correspondiente | Disminuye/aumenta saldo y gasto/ingreso del período respectivamente. |
| Transferencia | Una fila `transfer` con cuenta origen/destino | Resta y suma el mismo importe; no crea ingreso/gasto. Entre cuentas activas el agregado global no cambia. |
| Confirmar compromiso | `POST /api/finance/commitments/{id}/confirm` → `TransactionEndpoints.Save` | Crea ocurrencia y movimiento real; actualiza programación. Gasto desde cuenta reduce efectivo y cuenta como consumo; por eso se ve distinto del pago de tarjeta. API admite tarjeta opcional; UI de confirmación usa cuenta. |
| Anular | `POST /api/finance/transactions/{id}/void`, versión, motivo y clave | Marca `IsVoided=true`; consultas excluyen su efecto. No genera otra fila de dinero ni borra la original. |
| Editar | `PUT /api/finance/transactions/{id}`, motivo/versión/clave | Modifica movimiento ordinario y agrega revisión. Si ya tiene tarjeta u ocurrencia, 409: anular y registrar/confirmar otra vez. Anulados no se reabren. |

`CatalogEndpoints` sirve GET/POST de cuentas/bancos/categorías y GET/PUT por id; `PlanningEndpoints` GET/POST de tarjetas/compromisos y GET/PUT por id. `TransactionEndpoints` añade GET de lista y GET de detalle con revisiones. `GET /api/finance/commitments/pending?from=&to=` devuelve previsión y disponible. No hay endpoint financiero de eliminación física ni ruta de historial específica por tarjeta.

Fórmulas verificadas en código y en pruebas relacionadas:

- **Saldo de cuenta:** apertura + ingresos vigentes − gastos con esa cuenta − pagos de tarjeta − transferencias enviadas + recibidas. Compra a crédito queda fuera porque no tiene cuenta. Ver `TransactionEndpoints.Balance` y GET de cuentas en [CatalogEndpoints](../backend/Alinea.Api/Features/Finance/CatalogEndpoints.cs).
- **Deuda:** inicial + compras vigentes de tarjeta − pagos vigentes. **Crédito disponible:** límite − deuda; no se agrega al efectivo. Ver `PlanningEndpoints.CardView`.
- **Ingresos/gastos del período:** sumas de `income`/`expense`, excluyendo anulados, con los filtros recibidos. Pago/transferencia no se suman. El filtro de cuenta excluye las compras de crédito sin cuenta, por diseño del modelo. No existe `outflow` en la respuesta. Ver `TransactionEndpoints.List`.
- **Disponible estimado:** saldo actual de cuentas activas − compromisos de gasto pendientes del período. No suma ingresos previstos ni crédito; tampoco resta toda la deuda de tarjeta. El saldo es actual acumulado, no saldo histórico al cierre del período elegido. Desactivar una cuenta con saldo cambia ese agregado aunque no cambie el patrimonio total registrado; las transferencias nuevas exigen ambas cuentas activas. Ver `PlanningEndpoints.Pending`.

Referencias principales: [transacciones](../backend/Alinea.Api/Features/Finance/TransactionEndpoints.cs), [planificación](../backend/Alinea.Api/Features/Finance/PlanningEndpoints.cs), [ADR 0004](DECISIONS/0004-transacciones.md), [ADR 0005](DECISIONS/0005-tarjetas-compromisos.md).

## 4. Recorrido React y trazabilidad visible

| Archivo | Comportamiento actual |
|---|---|
| [PlanningApp.tsx](../frontend/src/features/finance/PlanningApp.tsx) | `submitOperation` envía compra/pago al libro. Cuenta seleccionable en pago; mensaje explica deuda y ausencia de segundo gasto, sin explicar que baja el saldo. Recarga tarjetas/cuentas tras guardar. La vista de tarjeta solo ofrece editar, registrar compra y registrar pago; no historial. `submitConfirmation` registra el compromiso desde cuenta y lo expresa como gasto/ingreso. |
| [TransactionsApp.tsx](../frontend/src/features/finance/TransactionsApp.tsx) | Actividad consulta el libro completo, filtra por cuenta/tipo/categoría/fechas, incluye `card_payment` con etiqueta «Pago de tarjeta», abre detalle con tarjeta y revisiones y permite anular con motivo. No hay filtro por tarjeta. El pago muestra importe sin «−»; el signo negativo solo se aplica a `expense`. Ingresos y gastos son los dos únicos totales. |
| [Dashboard.tsx](../frontend/src/features/finance/Dashboard.tsx) | Inicio/Resumen consumen seis consultas: cuentas, tarjetas, totales del período, cinco movimientos recientes y dos previsiones. Usa gasto de consumo del servidor; no muestra salidas separadas. Los pagos recientes también carecen de signo de salida. |
| [QuickMovement.tsx](../frontend/src/features/finance/QuickMovement.tsx) | Registro rápido de gasto/ingreso. Permite compra a crédito sin cuenta y débito vinculado; no crea pagos de tarjeta. |
| [api.ts](../frontend/src/features/finance/api.ts), [transactions-api.ts](../frontend/src/features/finance/transactions-api.ts), [planning-api.ts](../frontend/src/features/finance/planning-api.ts) | Transporte con CSRF y validación de respuestas; montos preservados como cadenas. No calculan saldos. |

Ruta existente para corregir un pago: **Actividad → filtrar «Pago de tarjeta» → abrir movimiento → Anular movimiento → motivo → Confirmar anulación**. La lista general conserva anulados y el detalle sus revisiones. El vínculo a la tarjeta existe en el dato; no existe historial dedicado accesible desde la tarjeta. Las FK guardan identidad relacionada, pero los nombres mostrados se resuelven contra catálogos actuales: las revisiones no son un historial de todos los cambios de alias del catálogo.

## 5. Atomicidad, idempotencia y concurrencia

`CatalogEndpoints.Protect` se aplica a los tres grupos financieros. Las escrituras validan CSRF, abren transacción PostgreSQL y adquieren `pg_advisory_xact_lock(hashtextextended(owner, 202602))`. Así se serializan por propietario a través de procesos que usen este flujo. Movimiento, revisión, clave idempotente, bloqueos de apertura y, al confirmar, ocurrencia/programación se guardan y confirman juntos. Un pago es una fila con ambas referencias; no hay dos actualizaciones de saldos que puedan quedar separadas.

La anulación cambia estado y versión y añade revisión/clave en esa misma transacción. Repetir la misma solicitud devuelve la respuesta original; otra clave contra un movimiento ya anulado devuelve 409. El cálculo por movimientos vigentes revierte cuenta, deuda y crédito. No es una transacción compensatoria nueva; el modelo actual es estado vigente más snapshots de auditoría.

Las lecturas GET tienen snapshot `RepeatableRead` dentro de cada endpoint. No existe snapshot compartido entre los endpoints simultáneos de Inicio ni de otras pantallas. Las versiones UUID controlan ediciones obsoletas. La PK de idempotencia, número de revisión único, ocurrencia única por programación/fecha e índice parcial de un movimiento vigente por ocurrencia aportan defensas de BD. El lock no convierte escrituras SQL externas en operaciones seguras: deben permanecer fuera del flujo normal.

Las pruebas ejecutadas cubren reintentos concurrentes, versiones obsoletas, FK de propietario, confirmación duplicada y fallo de auditoría. La nueva prueba inyecta fallo PostgreSQL al insertar revisión tanto al crear un pago como al anularlo: sin escritura parcial de dinero, auditoría ni clave; al retirar el fallo admite el reintento. Son garantías del escenario ensayado, no una auditoría exhaustiva de caídas/red/disco ni de producción.

## 6. Reproducción controlada: esperado frente a obtenido

Base nueva, usuario/catálogo sintéticos, banco con cuenta USD 1,000.00, tarjeta con límite 1,000.00 y deuda inicial 300.00. Fecha fijada por el reloj de tests a 2026-11-10, America/Panama. Se añade compromiso único pendiente de 25.00 para comprobar disponible estimado. Cada celda muestra **esperado / obtenido**, en USD.

| Paso | Cuenta | Deuda | Crédito disponible | Consumo | Salidas de cuenta¹ | Disponible estimado | Filas de actividad |
|---|---|---|---|---|---|---|---|
| Aperturas | 1,000 / 1,000 | 300 / 300 | 700 / 700 | 0 / 0 | 0 / 0 | 975 / 975 | 0 / 0 |
| Compra 120 | 1,000 / 1,000 | 420 / 420 | 580 / 580 | 120 / 120 | 0 / 0 | 975 / 975 | 1 / 1 |
| Pago 100 | 900 / 900 | 320 / 320 | 680 / 680 | 120 / 120 | 100 / 100 | 875 / 875 | 2 / 2 |
| Segundo pago 50 | 850 / 850 | 270 / 270 | 730 / 730 | 120 / 120 | 150 / 150 | 825 / 825 | 3 / 3 |
| Anular primer pago | 950 / 950 | 370 / 370 | 630 / 630 | 120 / 120 | 50 / 50 | 925 / 925 | 3 / 3 |
| Anular segundo pago | 1,000 / 1,000 | 420 / 420 | 580 / 580 | 120 / 120 | 0 / 0 | 975 / 975 | 3 / 3 |

¹ Salidas calculadas **solo por la prueba diagnóstica** desde las filas HTTP de esa cuenta: movimientos vigentes distintos de ingreso. En este escenario son exclusivamente pagos. No es un agregado existente en API/UI ni una definición aprobada para todos los reportes. No se replica el saldo para validarlo: se comparan expectativas explícitas con cuenta, tarjeta, historial y previsión devueltos por HTTP. El JSON registra dos decimales, resultados por paso y procedencia de la proyección: [scenario.json](evidence/phase032a/scenario.json).

El reintento del segundo pago con la misma clave conserva tres filas. La consulta por tipo devuelve dos pagos; por cuenta devuelve dos movimientos (no la compra de crédito). Tras anular, se conservan tres filas y dos revisiones del primer pago. Repetir su misma anulación responde 200 sin otro efecto; clave distinta responde 409. Ingresos permanecen en 0.00 durante todo el escenario.

Otro caso concurrente independiente envía dos pagos de 200.00 con claves distintas contra deuda inicial 300.00: ambos responden 201, cuenta 600.00, deuda −100.00, crédito disponible 1,100.00 y consumo 0.00. Confirma duplicidad semántica posible y sobrepago permitido; no demuestra que un pago real esté duplicado.

## 7. Hallazgos confirmados, diferencias y riesgos

| ID | Resultado confirmado / evidencia | Diferencia o riesgo |
|---|---|---|
| F01 | Compra/pago calculan cuenta, deuda y crédito como se espera. Escenario HTTP y `PlanningTests`. | Sin defecto aritmético reproducido en este flujo. No inferir corrupción de datos reales. |
| F02 | No hay total de salidas; `List` suma solo ingresos y consumo. `TransactionsApp`/`Dashboard` muestran esos dos totales. | Un pago sale de la cuenta sin aumentar «Gastos». Correcto para consumo, insuficiente para explicar flujo de dinero. Filtrar solo pagos muestra consumo/ingreso cero. |
| F03 | Pago existe en Actividad, detalle y auditoría; backend/UI permiten anular. | La corrección esperada ya está implementada, pero cuesta descubrirla desde Tarjetas. No duplicar endpoint ni mecanismo de reversión. |
| F04 | Tarjetas no carga movimientos ni ofrece historial; API de lista carece de `cardId`. | Falta navegación y consulta eficiente por tarjeta. No filtrar solo la primera página en cliente ni asumir que enviar `cardId` ya filtra. |
| F05 | Pagos sin signo negativo en listas y mensaje de pago sin efecto explícito sobre cuenta. Lectura React. | Baja claridad sobre la salida de dinero; pendiente validar la mejora visual en 03.2B. |
| F06 | Mismo requestId/cuerpo no duplica; claves distintas sí. Pruebas nuevas y concurrencia del libro. | Tras cerrar/reabrir formulario o usar otro dispositivo, una intención repetida puede volver a registrarse. Dos pagos legítimos iguales también son posibles; no prohibirlos con unicidad por fecha/importe. |
| F07 | Auditoría fallida revierte creación/anulación de pago. Doble anulación rechazada o reproducida sin nuevo efecto. | No se reprodujo escritura parcial. Conservar transacción, auditoría e idempotencia al mejorar UX. |
| F08 | Sobrepagos, deuda negativa, disponible superior al límite y cuentas negativas se permiten. ADR 0005 y pruebas. | Saldo a favor/sobregiro necesitan explicación. Prohibirlos ahora cambiaría reglas válidas y puede bloquear correcciones. |
| F09 | Cada endpoint es consistente; Inicio compone snapshots independientes. Lectura de filtros/React. | Una escritura concurrente puede producir una vista transitoriamente mezclada. No se reprodujo aquí una carrera visual; el impacto concreto es hipótesis pendiente. |
| F10 | Historial ordena por fecha descendente y UUID descendente; Inicio pide cinco filas. Código de `List`/`Dashboard`. | Pagos del mismo día no están necesariamente ordenados por hora de registro y pueden quedar fuera de los cinco visibles. Es orden estable de 02C, no prueba de movimiento ausente. |

**Hipótesis no verificadas:** versión productiva distinta, filtros de actividad activos, pago fuera de los cinco recientes, uso de otra cuenta/fecha, registro duplicado por nueva clave o actualización visual concurrente. Son explicaciones posibles del reporte, no diagnósticos de registros reales. No se necesita acceder a datos productivos para implementar las mejoras de consulta propuestas.

## 8. Deuda inicial, intereses, comisiones y límites

La deuda inicial representa apertura, no gasto del período ni una compra histórica. Pagarla usa el mismo `card_payment`: reduce efectivo y deuda sin consumo adicional. La prueba de dos pagos de 200 sin compras lo confirma. Su composición no está desglosada; no se puede inferir capital/interés histórico a partir del importe inicial.

No hay cálculo automático de intereses/comisiones ni estado de cuenta por ciclo. Los días de corte/pago son configuración; no implican generación de cargos, vencimientos ni liquidación automática. Un cargo ya ocurrido puede representarse con el gasto manual/categoría apropiada: en tarjeta de crédito aumenta deuda y consumo; en cuenta reduce efectivo. No existe clasificación estructurada capital/interés/comisión, asignación de pagos a cargos o conciliación con extracto. Cualquier regla de reconocimiento diferente debe definirse antes de desarrollarse.

Sobrepago y deuda por encima del límite están admitidos; no hay rechazo por fondos insuficientes. Deuda negativa es saldo a favor y disponible puede superar límite. Propuesta para decidir en 03.2B: mostrar advertencia explicativa y confirmar intención, manteniendo la regla vigente; un bloqueo o tope requiere decisión explícita y evaluación de correcciones retroactivas. No se aplicó ninguna de estas propuestas.

## 9. Propuesta 03.2B y efecto en datos/migraciones

1. Aprobar vocabulario y contrato de métricas: «Gastos de consumo», «Salidas de dinero», «Pagos de tarjeta» y «Transferencias». Conservar `expense` actual para compatibilidad. Propuesta: salidas externas = gastos pagados desde cuentas + pagos de crédito; excluir compras a crédito y transferencias internas en agregado de todas las cuentas. Para una cuenta mostrar transferencias enviadas por separado; definir explícitamente cómo cambia el alcance al filtrar cuentas/categorías/tipo/fechas. No restar anulados ni duplicar pago como consumo.
2. Agregar filtro servidor `cardId` con identidad, fechas, tipo, anulados y paginación conservados. Consultar historial de tarjeta desde UI usando ese filtro, no descargar y filtrar páginas parciales. Preferir extensión del endpoint existente; no un segundo libro.
3. Añadir acceso «Ver movimientos» en cada tarjeta y navegación al detalle existente. Detalle de pago: cuenta de origen, tarjeta, importe/fecha, estado, revisión y efecto previsto de anular. Reutilizar `POST .../void` con versión, clave y motivo; refrescar cuenta, tarjeta, actividad y resumen al completar. Desactivar tarjeta/cuenta no debe impedir anular operaciones anteriores.
4. Explicar antes y después del pago que baja saldo y deuda sin otro consumo; mostrar signo y etiqueta de salida. Presentar saldo a favor cuando corresponda. Mantener Plus Jakarta Sans, tokens/componentes UI V2, móvil primero y filtros bajo demanda; sin rediseño global.
5. Reducir duplicados accidentales conservando idempotencia y bloqueo de envío. Evaluar aviso por pago parecido y revisión de pagos recientes; no bloquear pagos legítimos iguales. Persistir borradores o identificar una intención entre dispositivos cambiaría el alcance y requiere diseño adicional. No anular automáticamente duplicados sospechosos.
6. Evaluar orden intradía y refresco coordinado solo si la revisión de UX demuestra necesidad; mantener orden/paginación deterministas y probar sus efectos. Un snapshot global sería una ampliación opcional de contrato, no requisito para corregir las consultas mínimas.

La propuesta mínima (agregados SQL derivados, filtro y navegación) **no requiere migración ni reescritura de datos**. Todas las referencias necesarias ya existen. No crear pagos o gastos históricos adicionales, alterar aperturas, recalcular deuda guardada (no existe) ni anular movimientos en masa. Consultar filas vigentes y conservar auditoría existente.

Si el rendimiento lo justifica, un índice por propietario/tarjeta/fecha/id sería una migración aditiva a evaluar con datos sintéticos representativos y plan de consulta; no se generó. Guardar una identidad de intención nueva, otra política de reversión, desglose de cargos o campos adicionales de auditoría también requeriría diseño/migración propios. No dar por innecesaria toda migración de cualquier ampliación futura.

Datos existentes: las lecturas nuevas clasificarían también pagos anteriores sin backfill; los anulados seguirían visibles sin efecto monetario. Cambios de etiquetas no cambian cifras. El historial de tarjeta revelaría operaciones que ya están en el libro. No afirmar que esto concilia con extractos reales; una conciliación sería tarea separada expresamente autorizada.

## 10. Estrategia de pruebas y despliegue seguro propuestos

Antes de implementar 03.2B: aprobar definiciones de salidas/filtros y alcance de historial/anulación. Mantener contratos de dinero/propietario y pruebas de caracterización de esta entrega.

Pruebas dirigidas 03.2B: agregado de consumo/efectivo con compra a crédito, deuda inicial, dos pagos, gasto bancario, débito, transferencia, ingreso y compromiso; filtros por tarjeta/cuenta/período/categoría, páginas posteriores a la primera y anulados; saldo a favor; idempotencia con respuesta perdida, claves diferentes y versiones obsoletas; anulación concurrente y fallo de auditoría; accesos cruzados entre propietarios. Diferenciar que la API soporta algo de que la UI lo permite hacer.

Frontend: mensaje/efecto del pago, navegación tarjeta→historial→detalle→anular, tarjeta o cuenta inactiva, error recuperable y sesión vencida con contratos existentes. Un recorrido integrado móvil y otro escritorio con datos sintéticos para los cambios visuales; pruebas de componente relacionadas y build/typecheck. No repetir suites generales de backend, seguridad, OTP o infraestructura sin un riesgo nuevo.

Despliegue futuro, solo tras autorización independiente: respaldo cifrado y restauración verificada con mecanismo operativo aprobado; ensayo de versión y, si la hubiera, migración aditiva en entorno aislado. Si se necesitan datos reales restaurados, requiere autorización específica y manejo seguro fuera de este diagnóstico. Revisar compatibilidad del frontend/backend y posibilidad de rollback de aplicación sin `Down` destructivo. Preparar artefactos ARM64 únicamente en una entrega autorizada. No iniciar pagos, cargos, anulaciones ni correos reales como smoke automático. Pruebas productivas de lectura o escrituras requerirían aprobación explícita. Esta entrega no construyó paquetes ni ejecutó despliegues.

## 11. Evidencia, reproducción y límites finales

| Validación ejecutada | Resultado | Evidencia |
|---|---|---|
| HTTP/PostgreSQL: 3 nuevos casos diagnósticos + 16 PlanningTests + 13 TransactionTests | 32/32 aprobadas, 0 omitidas; compilación API/tests incluida | [backend-tests.txt](evidence/phase032a/backend-tests.txt), [pruebas nuevas](../tests/Alinea.Api.Tests/FinancialIntegrityDiagnosticTests.cs) |
| Escenario de cuenta, compra, dos pagos y anulaciones | Todos los esperados coinciden con obtenidos | [scenario.json](evidence/phase032a/scenario.json) |
| UI relacionada: PlanningApp, TransactionsApp y Dashboard, sin modificaciones | 17/17 aprobadas en tres archivos; mocks, no E2E | [frontend-tests.txt](evidence/phase032a/frontend-tests.txt) |
| Aislamiento y cierre | Clúster nuevo en loopback 55432; salida tests 0 y parada PostgreSQL 0; Docker no arrancado | [environment.json](evidence/phase032a/environment.json) |

Runtime local: SDK .NET 10.0.404, Node 22.23.1 y PostgreSQL portable 18.7 Windows x64. Se eligió portable porque Docker Desktop estaba detenido; iniciarlo podía reactivar el entorno habitual. No se instalaron servicios ni cambiaron variables persistentes, secretos/configuración existentes, contenedores o datos habituales. El runner conserva base sintética y claves efímeras bajo `.local/phase032a/runs/`, ignorado por Git, y detiene su servidor al salir. Se aplicaron las migraciones existentes exclusivamente a esa base nueva, sin generar migraciones.

Binarios obtenidos de la [distribución oficial Windows enlazada por PostgreSQL](https://www.postgresql.org/download/windows/) y la [página de binarios EDB](https://www.enterprisedb.com/download-postgresql-binaries), ZIP `postgresql-18.7-1-windows-x64-binaries.zip`. SHA256 observado `EAD0BBC27FB678FA24DCF86B738981323042ABD073C744103BF7F3AED23F9A33` (identifica esta descarga; no se afirma cotejo con checksum publicado). Solo se extrajeron `pgsql/bin`, `pgsql/lib` y `pgsql/share` bajo `.local/phase032a/runtime/`. Sin dependencia de aplicación nueva. Referencias operativas consultadas: [initdb](https://www.postgresql.org/docs/18/app-initdb.html), [pg_ctl](https://www.postgresql.org/docs/18/app-pg-ctl.html).

Reproducir con dependencias del proyecto disponibles y ese runtime extraído:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File infra/verify-financial-integrity.ps1
# Otra terminal, en frontend:
npm.cmd test -- --run src/features/finance/PlanningApp.test.tsx src/features/finance/TransactionsApp.test.tsx src/features/finance/Dashboard.test.tsx
```

El verificador crea un directorio/clúster nuevo en cada ejecución, comprueba que el puerto esté libre, fuerza destino sintético y restaura variables de proceso al terminar. No usa `.env`, backups existentes, conexiones habituales ni la base productiva. La primera invocación directa de PowerShell y de `npm` fue rechazada por la política local de scripts; se usó `-ExecutionPolicy Bypass` solo en el proceso del runner y `npm.cmd`, sin alterar la política del equipo. La terminal sandbox falló al iniciar; las ejecuciones locales aprobadas se realizaron con escalación de herramienta.

No se ejecutaron navegador, suites completas, nuevas pruebas de backup/restauración ni validación ARM64; no hay cambios de producto/UI o esquema que las requieran en 03.2A. No se afirma conciliación de producción, rendimiento con volumen real, auditoría integral de seguridad, snapshot entre endpoints ni compatibilidad en Raspberry Pi física. El cierre se limita al diagnóstico y al plan: **03.2B sigue pendiente de aprobación.**
