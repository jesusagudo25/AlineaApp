# UI V2 · primera entrega

Inicio y Nuevo gasto sobre el frontend funcional. Cuatro referencias inspeccionadas; comparación lado a lado en revisión local. Fuente Plus Jakarta Sans variable de Google Fonts (`ofl/plusjakartasans`), archivo local y licencia OFL incluidos. Sin nuevas dependencias.

- Cambiados: Dashboard, shell CatalogApp, presentación del perfil (teléfono enmascarado), título HTML; añadidos QuickMovement, UiIcon, ui-v2.css y fuente local. Actualizados la skill frontend-design existente y DESIGN_SYSTEM.
- Build y TypeScript aprobados; 8 casos UI focalizados aprobados. Un recorrido Playwright UI V2 aprobado, repetido una vez tras corregir el pie del formulario para recapturar.
- OTP local y PostgreSQL real en base aislada nueva; ninguna escritura de pruebas en la base habitual. Autenticación, endpoints, backend, esquema y reglas financieras conservados. Sin reconstrucción de Docker, commits ni despliegue.
- Recorrido móvil: abrir, importe, categoría y guardar, con una cuenta inequívoca. POST 201; gasto 4.50 persistido una sola vez, saldo 1422.70 → 1418.20 y actividad actualizada. UI específica verifica clave tras fallo, doble envío, contrato inválido, selección ambigua y crédito sin cuenta de efectivo.
- Capturas de viewport: `inicio-{mobile,compact,desktop}.png` y `nuevo-gasto-{mobile,compact,desktop}.png`, a 390×844, 320×740 y 1440×900. También vacío, error y gasto guardado. Captura vacía conserva el desplazamiento de esa vista; las comparaciones principales están en el inicio de la página.
- `geometry.json`: acción de gasto visible sin scroll, guardar 56px, grilla de tres columnas y tokens renderizados. Sin overflow; foco de nota fuera del pie a 320px y con viewport reducido a 390×500. Esto no acredita teclado físico/Safari.
- `contrast.json`: blanco/azul 4.85:1, secundario/fondo 4.67:1, borde/blanco 3.57:1; demás pares medidos cumplen mínimos. No es una auditoría WCAG completa.

## Diferencias y límites

La tarjeta tiene más altura para distinguir saldo actual y disponible estimado y explicar su significado. Azul sólido más oscuro para AA; sin degradados ni campana. Orden y nombres de categorías/movimientos proceden del servidor; no se fuerzan los datos de las referencias. A 320px, la nota y fecha pueden requerir scroll dentro del formulario. Pendientes: aprobación estética y teclado/Safari en dispositivo físico. Las demás vistas conservan sus operaciones y no se han rediseñado.

## Reproducción específica

Con una base de navegador NUEVA del verificador existente y servicios nativos 5084/5174/5544 disponibles: `npm.cmd run build`, `npm.cmd run test -- src/features/finance/Dashboard.test.tsx src/features/finance/QuickMovement.test.tsx` y `npx.cmd playwright test --config playwright.ui-v2.config.ts`, desde frontend. El modo `UI_V2_RECAPTURE=1` utiliza el segundo usuario sintético, conservando el primero. No repetir contra una cuenta ya poblada.

La revisión se sirve en http://127.0.0.1:5174; 8080 conserva la imagen habitual anterior. No se actualizan sus contenedores como parte de esta entrega. Detención antes de extender el diseño.
