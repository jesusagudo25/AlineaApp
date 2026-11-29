# Fase 02E — Inicio y experiencia funcional

## Implementado

- Inicio autenticado con saldo de cuentas activas, ingresos/gastos del período, disponible estimado, cuentas, tarjetas, cinco últimos movimientos por fecha y hasta cinco próximos compromisos (horizonte de 30 días).
- Los importes se leen de los endpoints existentes; no se suman en JavaScript ni se convierten a punto flotante. El saldo y el crédito son actuales; ingresos/gastos y descuento de compromisos corresponden al período seleccionado. El período inicial abarca el mes completo en America/Panama, incluidos sus compromisos futuros. Los ingresos previstos y el crédito de tarjetas no se suman al dinero disponible.
- Lecturas cancelables y validación de contratos. Durante actualización se retiran los importes anteriores; un fallo no se presenta como cero, vacío o respuesta parcial. Reintento y consulta de períodos disponibles tras errores.
- Navegación única entre Inicio, Movimientos, Cuentas (incluye bancos y categorías), Tarjetas y Compromisos. Inferior en móvil y lateral en escritorio, con destino activo, foco y enlace al contenido.
- Registro rápido de gasto desde Inicio: abre el formulario existente en modo gasto. Se conservan su envío con CSRF, validaciones e idempotencia. Formularios con controles de 44 px como mínimo, entradas de 16 px y espacio de scroll para la navegación inferior. Pestañas de catálogos horizontales también en escritorio; período de compromisos con controles agrupados.
- Sin datos financieros de demostración en el producto. Las capturas contienen exclusivamente registros sintéticos creados por las pruebas en una base aislada. Encabezado de sesión enmascarado; sin trazas con OTP o credenciales.

No se modificaron backend, cálculos financieros, autenticación, Brevo, esquema, dependencias, Docker ni infraestructura externa. No se creó una migración en 02E ni se migró la base habitual. No se realizaron commits, pushes ni despliegues.

## Dirección visual

No se encontraron imágenes originales seleccionadas en el repositorio (búsqueda de PNG/JPG/JPEG/WebP/SVG/AVIF; las evidencias generadas no se usan como referencias originales). Por tanto, no se afirma haber comparado composición, tipografía o color con esas imágenes. Los ajustes son de jerarquía, legibilidad y distribución funcional, acotados al espacio financiero. Los controles existentes mantienen continuidad operativa, sin convertir su paleta o componentes en identidad definitiva.

**La dirección de 00B permanece rechazada y la aprobación estética de 02E queda pendiente del propietario.** Un resultado E2E correcto no constituye aprobación visual.

## Validación específica

| Comprobación | Resultado | Evidencia |
|---|---|---|
| TypeScript estricto y build Vite | Aprobado | [Build](evidence/phase02e/frontend-build.txt) |
| UI: dashboard, catálogos, movimientos y planificación | 22 pruebas aprobadas (6 nuevas del inicio) | [Vitest](evidence/phase02e/ui-results.txt) |
| Playwright con API y PostgreSQL reales aislados | 2 recorridos aprobados: escritorio 1440×1000 y móvil 390×844; adicional 320×740 en el recorrido móvil | [Resultados JSON](evidence/phase02e/e2e-results.json) |
| Entorno habitual y procesos temporales al cierre | Tres contenedores saludables; puertos temporales 5084/5174/5544 cerrados | [Entorno](evidence/phase02e/final-environment.json), [esquema habitual](evidence/phase02e/habitual-schema.txt) |

Los recorridos registran una cuenta, banco, categorías, tarjeta, compra, pago, compromisos futuros, gasto rápido e ingreso mediante la interfaz real. Comprueban saldo 505, ingresos 50, gastos 35 y estimado 485 USD: el pago no duplica gasto, el ingreso futuro no aumenta disponible y el compromiso al final del mes sí se descuenta. Verifican cambio de período, movimientos recientes independientes del filtro, error HTTP simulado/recuperación, ausencia de errores JavaScript y overflow horizontal, destinos táctiles y acceso al botón Guardar con foco por encima de la barra móvil.

Las pruebas UI cubren carga, vacío, totales proporcionados por servidor, períodos, contratos inválidos, ausencia de importes obsoletos ante fallos, 401, cancelación, navegación y apertura de gasto sin escritura automática. Se conservaron las pruebas financieras existentes relacionadas con los formularios. No se ejecutaron suites generales de backend ni regresiones de OTP/Brevo: sus fuentes no cambiaron. La API existente se ejercitó con las operaciones reales de Playwright.

Al cierre se detuvieron exclusivamente los procesos nativos temporales. Las bases aisladas y evidencias se conservaron. La base habitual mantiene dos migraciones y ninguna de las tablas financieras comprobadas; por tanto, esta entrega no supone activación de las finanzas en el entorno habitual. La revisión heurística de patrones sensibles en los archivos de texto cambiados/nuevos no encontró coincidencias; no sustituye una auditoría general de secretos.

## Capturas inspeccionadas

- Inicio: [escritorio](evidence/phase02e/dashboard-desktop.png), [móvil](evidence/phase02e/dashboard-mobile.png), [320 px](evidence/phase02e/dashboard-compact.png), [contenido completo en escritorio](evidence/phase02e/dashboard-full-desktop.png).
- Gasto rápido: [escritorio](evidence/phase02e/quick-expense-desktop.png), [móvil](evidence/phase02e/quick-expense-mobile.png), [guardar accesible en móvil](evidence/phase02e/quick-expense-save-mobile.png), [320 px](evidence/phase02e/quick-expense-compact.png).
- [Cuentas](evidence/phase02e/accounts-desktop.png), [bancos](evidence/phase02e/banks-mobile.png), [categorías](evidence/phase02e/categories-desktop.png), [tarjetas](evidence/phase02e/cards-mobile.png), [compromisos](evidence/phase02e/commitments-desktop.png), [movimientos](evidence/phase02e/movements-mobile.png). El directorio conserva ambas dimensiones y vistas compactas adicionales.

Se inspeccionaron las imágenes renderizadas, no solo las aserciones. Se corrigieron la orientación heredada de las pestañas en escritorio, la separación de controles de período y el registro de capturas móviles (viewport real, con navegación en su borde inferior). Las imágenes de página completa son auxiliares: los elementos fijos se dibujan en la posición correspondiente al viewport inicial.

## Reproducción

Con dependencias instaladas, PostgreSQL habitual ya ejecutándose y configuración privada de verificación 02D existente bajo `.local/phase02d/` (ignorada por Git):

```powershell
# Sin verificador nativo anterior ejecutándose. Crea otra BD y conserva la anterior.
node infra/verify-planning-native.cjs renew-browser
node infra/verify-planning-native.cjs serve
# En otra terminal:
cd frontend
npm.cmd run build
npm.cmd run test -- src/features/finance/Dashboard.test.tsx src/features/finance/CatalogApp.test.tsx src/features/finance/TransactionsApp.test.tsx src/features/finance/PlanningApp.test.tsx
npx.cmd playwright test --config playwright.experience.config.ts
```

Se reutiliza el verificador nativo de 02D: API Testing en loopback 5084, Vite 5174 y puente local PostgreSQL 5544; SMS exclusivamente de buzón local. Sus migraciones de arranque se limitan a la nueva base de pruebas. La suite requiere esa base limpia por ejecución. No apunta al frontend habitual de 8080 ni actualiza sus contenedores. No registrar ni compartir el contenido de la configuración privada. El verificador requiere la API compilada de 02D y configuración local descrita en su informe; no es un comando de despliegue.

## Pendientes y límites reales

- Referencias originales y revisión estética del propietario; sin identidad definitiva aprobada.
- Revisión con lector de pantalla, teclado virtual y dispositivo físico/Safari. La emulación móvil usa Chromium; no acredita esos entornos.
- El dashboard realiza seis lecturas existentes: cada endpoint es coherente en su snapshot, pero no hay snapshot global entre endpoints ante escrituras simultáneas en otra sesión. «Actualizar» vuelve a consultar todos. No se añadió cálculo ni endpoint agregador para alterar ese contrato.
- PostgreSQL se aisló por base en el servidor ya disponible, no mediante un servidor independiente. Los registros sintéticos quedan conservados en esas bases; ningún dato se sembró en el entorno habitual.
- Activación real de Brevo y operación/migración del entorno habitual siguen siendo pendientes previos, fuera de 02E. No se enviaron SMS reales.

Detención al finalizar 02E, sin avance automático a otro módulo o fase.
