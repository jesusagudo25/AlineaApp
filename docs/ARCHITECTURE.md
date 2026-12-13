# Arquitectura real

```mermaid
flowchart LR
  Browser[Navegador local] -->|127.0.0.1:8080| Web[Nginx + React estático]
  Web -->|/health y /api/auth con CSRF| API[ASP.NET Core 10]
  API -->|EF Core / Npgsql| DB[(PostgreSQL 18)]
  DB --> Volume[Volumen persistente]
```

Un monolito modular pragmático. `Features/Health` consulta estado; `Features/Configuration` modela configuración global, nunca información privada. `Infrastructure` contiene contexto, inicialización y opciones. No hay identidad falsa ni tablas de finanzas.

`GET /health` devuelve `{ "status": "ok", "service": "AlineaApp" }` si el proceso atiende. `GET /health/ready` devuelve 200 `{ "status": "ready" }` si no hay migraciones pendientes y existen las dos claves válidas; en caso contrario 503 `{ "status": "unavailable" }`. Sin detalles internos ni valores de configuración. Fallos inesperados: ProblemDetails genérico y traceId; logs JSON con tipo de excepción, sin mensaje sensible. El logging EF/Npgsql y del handler estándar se suprime para evitar fugas.

La vista técnica conservada en `/prototype` consume ambos endpoints secuencialmente, valida el contrato, cancela al desmontar y limita cada solicitud a 8 segundos. El acceso funcional predeterminado consume `/api/auth`; consulta sesión real y maneja indisponibilidad sin simular autenticación. Un fallo de PostgreSQL no se presenta como fallo del proceso API.

Compose publica solo Nginx en loopback. Red web bridge privada para Nginx/API, red datos con `internal: true` para API/PostgreSQL. Docker Desktop no materializa puertos publicados cuando el frontend solo pertenece a una red `internal`; por eso web usa bridge normal sin publicar API. El override local permite desarrollar con Vite/API nativos: API `127.0.0.1:5080`, BD `127.0.0.1:5432`. CORS cerrado salvo lista exacta opcional. Nginx añade CSP y headers; API y Nginx ejecutan sin root.

Fase 01 agrega `Features/Auth`: Identity/EF, OTP HMAC, sesiones persistidas con cookies HttpOnly/Secure/SameSite Strict y CSRF. El servidor deriva identidad de sesión y filtra perfiles por propietario. La lista de permitidos controla registro y sus revocaciones bloquean cuentas y sesiones existentes, según política aprobada. [ADR y límites](DECISIONS/0002-autenticacion-otp.md), [operación de autenticación](FASE-01-AUTENTICACION.md).

Fase 02B agrega `Features/Finance`, servido por `/api/finance`: bancos, cuentas y categorías propios de cada identidad. Escrituras con autorización, CSRF y transacción serializada por usuario; índices únicos y FK compuesta banco/propietario. No hay libro de movimientos ni organizaciones. El frontend autenticado reutiliza el cliente HTTP y controles existentes. [Decisiones financieras](DECISIONS/0003-catalogos-financieros.md), [resultado y operación](FASE-02B-RESULTADOS.md).

Cloudflare Tunnel futuro es transporte, no autenticación. Antes de exposición pública: autorización, HTTPS, proxy confiable acotado, rate limits OTP, gestión de secretos, permisos mínimos BD, backups restaurados y revisión de dependencias. No se publica en Fase 00.

Fase 02C añade transacciones y revisiones en el mismo módulo Finance. Transferencias representadas por una sola fila; saldos derivados con agregados SQL, sin balance mutable duplicado. Catálogos y libro comparten el advisory lock por usuario y transacciones PostgreSQL; lecturas financieras usan snapshot Repeatable Read para mantener coherencia entre detalle, revisiones, paginación y totales. Aperturas protegidas permanentemente tras el primer uso; versiones e idempotencia persistidas. [ADR 0004](DECISIONS/0004-transacciones.md), [entrega 02C](FASE-02C-RESULTADOS.md). Los párrafos de fases anteriores describen su alcance histórico.

Fase 02D extiende ese mismo libro: gastos con tarjeta y pagos `card_payment`, sin duplicar la compra ni el gasto. Compras a crédito tienen cuenta de efectivo nula; pagos y débito afectan su cuenta. Tarjetas, programaciones y ocurrencias usan FK compuestas por propietario. Confirmar un compromiso crea una transacción real con revisión y clave idempotente dentro del mismo lock/transacción. Un índice único parcial impide dos movimientos vigentes por ocurrencia. Previsiones se proyectan al consultar, sin reservas ni trabajos automáticos. [ADR 0005](DECISIONS/0005-tarjetas-compromisos.md), [resultado 02D](FASE-02D-RESULTADOS.md).

Fase 02E compone el inicio en React con las lecturas autenticadas existentes de cuentas, tarjetas, historial y previsiones. Los importes proceden del servidor y se conservan como cadenas decimales; no se añade otro cálculo financiero ni caché persistente. Cada endpoint mantiene su snapshot PostgreSQL; las seis consultas del inicio no constituyen un snapshot global entre endpoints. Ante una carga fallida no se publican totales parciales ni ceros sustitutivos. Navegación interna con cinco destinos y acción directa al formulario de gasto existente. Sin cambios de backend, autenticación, Brevo ni esquema. [Resultado 02E](FASE-02E-RESULTADOS.md).

Fase 03.2A revisa el modelo financiero existente sin cambiar arquitectura, endpoints, esquema ni UI. El [diagnóstico](FASE-03.2A-DIAGNOSTICO.md) distingue salidas de efectivo de consumo, documenta trazabilidad/anulación ya implementadas y propone mejoras pendientes de autorización 03.2B. La reproducción usa un clúster PostgreSQL portable nuevo, sintético y local, separado del entorno habitual y de producción.

Fase 03.2B añade métricas derivadas y filtros opcionales de tarjeta/estado al GET del libro, junto con una lectura privada de revisión de pagos para calcular proyecciones y coincidencias en servidor. No cambia la escritura ni el modelo de datos. React reutiliza Actividad para historial de tarjeta y anulación; los avisos no reservan fondos ni garantizan ausencia de otra operación concurrente. Se conservan snapshots por endpoint, no entre endpoints. [Contratos aditivos](API-03.2B.md), [decisiones](DECISIONS/0006-integridad-experiencia-operaciones.md), [resultados](FASE-03.2B-RESULTADOS.md).

Fase 03.1 añade privacidad de presentación mediante un contexto React dentro del área autenticada. Inicia oculto, comparte estado en navegación interna y se descarta al desmontar o recargar; no usa almacenamiento persistente. Los importes consultivos ocultos no se insertan en DOM ni etiquetas accesibles. Captura y confirmación conservan los valores necesarios. Las referencias usan banco y alias existentes con secuencias numéricas enmascaradas, preservando identificadores y datos originales. Se reutiliza el GET existente de bancos; no cambia API, esquema ni lógica financiera. [Resultados y límites](FASE-03.1-RESULTADOS.md).

Fases 03.5/03.6 añaden feedback React reutilizable en el flujo de contenido y apariencia opcional de categorías. La única ampliación persistida son IconKey/ColorKey nullable, validados contra catálogo permitido en las escrituras existentes. Las lecturas añaden las propiedades; los clientes anteriores pueden omitirlas sin borrar preferencias. La presentación resuelve iconos y colores locales; no guarda recursos externos ni cambia movimientos históricos. Se preservan privacidad temporal, idempotencia y clasificación financiera. [ADR 0007](DECISIONS/0007-feedback-personalizacion.md), [contrato API](API-03.5-03.6.md), [resultados](FASE-03.5-03.6-RESULTADOS.md).
