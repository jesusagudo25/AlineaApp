# Contratos financieros aditivos — 03.2B

Ver [autorización](contracts/03.2B-INTEGRIDAD.md) y [ADR 0006](DECISIONS/0006-integridad-experiencia-operaciones.md). Sesión, propietario, protección CSRF de escrituras, snapshots de lecturas y límites de paginación existentes se conservan. No cambian las entradas/respuestas de crear, editar o anular movimientos. Importes siempre como cadenas decimales en respuestas; moneda USD.

## GET /api/finance/transactions

Parámetros nuevos, opcionales:

| Parámetro | Comportamiento |
|---|---|
| `cardId` | UUID de tarjeta; intersección con todos los filtros. Funciona para tarjetas inactivas y operaciones anuladas. Recurso ajeno o inexistente devuelve lista vacía y totales cero, sin revelar su existencia. |
| `isVoided` | Ausente: todos, preservando comportamiento anterior. `false`: vigentes. `true`: anulados. Valor inválido: 400. |

Se conservan `from`, `to`, `accountId`, `categoryId`, `kind`, `page`, `pageSize` (máximo 100), orden descendente por fecha e id y campos `items`, `total`, `page`, `pageSize`, `income`, `expense`. `expense` mantiene su significado: consumo. `total` cuenta todas las filas del filtro, también anuladas si se incluyen; ingresos, consumo y métricas excluyen anulados.

Objeto nuevo `metrics`, calculado en backend sobre **todas** las filas filtradas antes de paginar:

| Campo | Definición |
|---|---|
| `accountExpenses` | `expense` vigente con cuenta de origen; incluye gastos bancarios/efectivo, débito y compromisos de gasto confirmados desde cuenta. |
| `creditPurchases` | `expense` vigente con tarjeta y sin cuenta; consumo con crédito. |
| `cardPayments` | `card_payment` vigente; incluye pago de deuda inicial, sin sumar consumo. |
| `outflow` | `accountExpenses + cardPayments`: salidas externas. |
| `internalTransfers` | Importe de transferencias vigentes coincidentes, cada fila una vez; no es salida externa ni consumo. |
| `transfersSent` | Transferencias enviadas desde la cuenta filtrada; sin filtro de cuenta, importe de todas las transferencias coincidentes. |
| `transfersReceived` | Transferencias recibidas en la cuenta filtrada; sin filtro de cuenta, importe de todas las transferencias coincidentes. |

Todos son cadenas no negativas con dos decimales. Ejemplo sintético: `income="200.00"`, `expense="175.00"`, `metrics={"accountExpenses":"55.00","creditPurchases":"120.00","cardPayments":"200.00","outflow":"255.00","internalTransfers":"70.00","transfersSent":"70.00","transfersReceived":"70.00"}`.

Los filtros se **intersectan**, no amplían el conjunto para rellenar totales:

- Fecha: inclusiva por fecha de operación (`DateOnly`), no momento de creación. No cambia saldos acumulados ni deuda actual.
- Cuenta: origen o destino; excluye compras a crédito sin cuenta y separa transferencias enviadas/recibidas. No sustituye consumo total de todas las cuentas.
- Tarjeta: solo operaciones vinculadas a esa tarjeta, sin excluirla por inactividad.
- Tipo: `card_payment` conserva ingreso/consumo cero, muestra pagos/salidas. `expense` incluye consumo y sus salidas desde cuenta. `transfer` solo transferencias.
- Categoría: exige esa referencia; pagos/transferencias sin categoría quedan fuera. No atribuirlos artificialmente a la categoría de una compra.
- Estado: solo anulados produce filas históricas con todos los agregados cero. Ausente incluye esas filas pero nunca su efecto monetario.
- Página: solo limita `items`; no altera `total` ni agregados. Filtros incompatibles, UUID ajeno/no existente o período sin filas: lista vacía y sumas cero.

Compatibilidad: clientes anteriores pueden ignorar `metrics` y seguir usando `income`/`expense`. El cliente nuevo acepta ausencia de `metrics` para servidores antiguos sin mostrar salidas inventadas; un objeto presente inválido causa error recuperable. Los pagos desde la UI nueva requieren la lectura de revisión siguiente: actualizar backend antes o junto al frontend. Un servidor antiguo no soporta las nuevas funciones aunque pueda servir lecturas antiguas.

## GET /api/finance/cards/{id}/payment-review

Lectura privada nueva; no crea ni reserva movimientos. Query obligatoria `accountId` UUID, `amount` decimal positivo de hasta dos decimales y `date` YYYY-MM-DD. Cuenta y tarjeta de crédito propias activas; fechas desde ambas aperturas hasta hoy en America/Panama. Cuenta puede ser bancaria o efectivo, según regla existente.

Respuesta 200:

```json
{
  "amount": "100.00",
  "date": "2026-11-10",
  "cardId": "00000000-0000-4000-8000-000000000001",
  "accountId": "00000000-0000-4000-8000-000000000002",
  "accountBalanceAfterPayment": "900.00",
  "debtAfterPayment": "200.00",
  "availableCreditAfterPayment": "800.00",
  "isOverpayment": false,
  "leavesAccountNegative": false,
  "similarPaymentCount": 0,
  "similarPayments": []
}
```

Valores proyectados con `decimal` desde agregados PostgreSQL del snapshot actual, no desde saldo de apertura solamente. `isOverpayment`: importe mayor a deuda actual (si ya hay saldo a favor, cualquier pago positivo lo aumenta). `leavesAccountNegative`: importe mayor al saldo actual de origen. Deuda puede ser negativa y crédito superar el límite, sin prohibir operación.

Coincidencias: pagos vigentes de **misma tarjeta, cuenta, importe numérico y fecha**. No compara descripción. `similarPaymentCount` cuenta todas las coincidencias; `similarPayments` aporta hasta cinco ejemplos ordenados por fecha/id, cada uno con `id`, `date`, `description`, `amount`. La UI permite consultar el historial completo paginado por tarjeta/cuenta/fecha/tipo; ese historial puede incluir otros importes del día. Un pago anulado no genera aviso de similar.

Errores: 401 sin sesión; 404 tarjeta inexistente/ajena; 400 importe/fecha/cuenta inválidos, cuenta ajena o inactiva, tarjeta de débito/inactiva o query incompleta. Conserva comportamiento genérico de errores de dependencias. No requiere CSRF por ser GET sin efectos de negocio.

La revisión no tiene clave de idempotencia porque no escribe. No modifica la clave del POST: tras timeout se reintenta el mismo cuerpo/requestId y el servidor devuelve el original. Las confirmaciones de avisos son estado efímero de interfaz y no se añaden al movimiento ni a tablas. El POST existente sigue permitiendo pagos iguales, sobrepagos y cuentas negativas; no constituye un control obligatorio de doble pago para otros clientes.

Límites: revisión y confirmación son solicitudes distintas. Una operación de otra sesión entre ambas puede cambiar coincidencias/saldos. Los avisos no detectan un mismo pago registrado con distinta cuenta/fecha/importe, ni verifican extractos bancarios. No hay prevención infalible ni correcciones automáticas.

## Persistencia

Sin cambios de entidades, snapshot EF, migraciones, índices, backfill ni datos históricos. Las métricas y revisión son derivadas. Anulación conserva el mecanismo `IsVoided` + revisión + idempotencia y transacción existente; no se introduce asiento compensatorio ni borrado físico.
