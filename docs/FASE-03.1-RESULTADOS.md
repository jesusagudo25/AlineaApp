# Fase 03.1 — Privacidad de montos y cuentas

Implementada y validada localmente el 2026-12-12. [Contrato](contracts/03.1-PRIVACIDAD.md).

## Comportamiento entregado

Los montos comienzan ocultos. El ojo dentro de la tarjeta de saldo de Inicio alterna la visibilidad compartida entre Inicio, Actividad, Resumen, cuentas, tarjetas y compromisos. También hay controles en las cabeceras de consulta. El estado vive únicamente en React: navegar lo conserva; recargar, desmontar el área autenticada o cerrar sesión lo descarta. No se guarda en preferencias, cookies ni almacenamiento web.

`Privacy.tsx` centraliza el estado y la presentación. El modo oculto renderiza seis puntos y la etiqueta accesible «Monto oculto»; no inserta el importe, signo, title ni texto oculto con el valor. El control tiene nombre de acción, estado pulsado, foco visible y superficie de 48 × 48 px. Las consultas incluyen totales, desglose, detalle, auditoría, historial, deuda, límite, saldos y previsiones.

Captura y edición conservan sus campos originales. Revisión de pago, coincidencias, proyecciones y confirmaciones muestran los valores necesarios para decidir. La confirmación de anulación se monta al expandirla: antes de abrirla no deja su importe visible en el DOM. Se conservan los contratos y resultados financieros de 03.2B.

## Cuentas y límites

El modelo actual no tiene un campo independiente de número de cuenta. `account-reference.ts` utiliza banco y alias existentes, enmascara secuencias de más de cuatro dígitos del alias (incluidos espacios y guiones) y conserva los últimos cuatro. No inventa bancos ni sufijos. Las referencias coincidentes reciben un ordinal local para distinguirlas. Listas, selectores y referencias de movimientos comparten esta presentación; los valores de los selectores siguen siendo los identificadores originales.

El alias completo permanece en la edición autorizada. No se modifica el dato almacenado ni la respuesta API. La validación integrada confirma ambos hechos. Se reutiliza la lectura existente de bancos para componer las etiquetas. Esta privacidad es visual: no cifra respuestas ni elimina datos de memoria, y no pretende redactar números que el usuario escriba libremente en descripciones.

## Validación reproducible

- `npm run test --prefix frontend`: **80/80**, 17 archivos, incluida la regresión final tras el ajuste de accesibilidad. [Salida final](evidence/phase031/frontend-tests-final.txt).
- `npm run build --prefix frontend`: typecheck estricto y build correctos, también repetidos tras ese ajuste final.
- `node infra/verify-privacy.cjs --integrated-only`: **2/2** recorridos Chromium, escritorio 1440 × 900 y móvil 390 × 844; captura adicional de Inicio a 320 px. [Salida](evidence/phase031/integrated-tests.txt), [resultado estructurado](evidence/phase031/integrated-results.json).
- Los recorridos verifican navegación compartida, teclado, recarga, cierre y nuevo acceso, ausencia de importes consultivos en DOM/ARIA, referencias enmascaradas, captura con el ID original, revisión y confirmación de pago, historial y anulación, y confirmación de compromiso. [Medidas móvil](evidence/phase031/journey-mobile.json), [escritorio](evidence/phase031/journey-desktop.json).

El ejecutor crea PostgreSQL portable nuevo y datos sintéticos, sirve API y Vite en loopback y detiene los procesos al terminar. No inicia Docker ni toca el entorno habitual. La compilación de API es requisito para alojar ese entorno aislado; no se repitieron las 34 pruebas backend ni validaciones de infraestructura de 03.2B. [Cierre del entorno](evidence/phase031/environment.json).

Hubo un intento inicial fallido de creación de base aislada, cerrado por el ejecutor. Durante la preparación se adaptó una prueba antigua al nuevo estado oculto y se corrigieron opciones de tipos en las pruebas nuevas. Los resultados aprobados enlazados corresponden a las ejecuciones posteriores.

## Revisión visual

Se conserva UI V2, Plus Jakarta Sans local, componentes y tokens existentes. El [estándar permanente](design/VISUAL-STANDARDS.md) queda enlazado desde AGENTS y el sistema de diseño. El [índice de mockups](design/mockups/README.md) organiza las referencias sin borrar sus ubicaciones históricas. La copia de la referencia 03.1 es idéntica por SHA-256 al original.

Se compararon Inicio oculto y visible con la referencia: ojo dentro de la tarjeta, identidad azul, jerarquía y máscaras, sin trasladar los marcos de teléfono ni el panel explicativo del mockup a la aplicación. Se conserva la composición existente de escritorio. La tarjeta mantiene exactamente su ancho y alto al alternar en los dos recorridos; a 320 px los textos largos ajustan a varias líneas. No se detectaron solapamientos en las capturas revisadas. La revisión cubre los textos e importes sintéticos del escenario, no todas las longitudes posibles.

| Vista | Móvil | Escritorio |
|---|---|---|
| Inicio oculto | [Captura](evidence/phase031/home-hidden-mobile.png) | [Captura](evidence/phase031/home-hidden-desktop.png) |
| Inicio visible | [Captura](evidence/phase031/home-visible-mobile.png) | [Captura](evidence/phase031/home-visible-desktop.png) |
| Actividad | [Captura](evidence/phase031/actividad-hidden-mobile.png) | [Captura](evidence/phase031/actividad-hidden-desktop.png) |
| Resumen | [Captura](evidence/phase031/resumen-hidden-mobile.png) | [Captura](evidence/phase031/resumen-hidden-desktop.png) |
| Cuentas | [Captura](evidence/phase031/cuentas-hidden-mobile.png) | [Captura](evidence/phase031/cuentas-hidden-desktop.png) |
| Tarjetas | [Captura](evidence/phase031/tarjetas-hidden-mobile.png) | [Captura](evidence/phase031/tarjetas-hidden-desktop.png) |
| Historial | [Captura](evidence/phase031/historial-hidden-mobile.png) | [Captura](evidence/phase031/historial-hidden-desktop.png) |
| Compromisos | [Captura](evidence/phase031/compromisos-hidden-mobile.png) | [Captura](evidence/phase031/compromisos-hidden-desktop.png) |
| Revisión de pago | [Captura](evidence/phase031/pago-confirmacion-visible-mobile.png) | [Captura](evidence/phase031/pago-confirmacion-visible-desktop.png) |
| Confirmación de anulación | [Captura](evidence/phase031/anulacion-confirmacion-visible-mobile.png) | [Captura](evidence/phase031/anulacion-confirmacion-visible-desktop.png) |

## Conservación y cierre

Sin cambios en backend, autenticación, Passkeys, API, esquema, migraciones, reglas financieras ni datos habituales o productivos. Las escrituras de prueba ocurrieron exclusivamente en la base sintética nueva. El índice Git preexistente permanece intacto; 42 archivos protegidos de backend, pruebas y evidencia 03.2A/03.2B conservan sus hashes. [Comprobación](evidence/phase031/review.json). `git diff --check` correcto; puertos 55434, 5087 y 5179 sin servicios al cierre.

Sin paquetes ARM64, envíos reales, despliegues, Raspberry Pi, Cloudflare, commits ni pushes. No se implementaron otras fases. La entrega termina en validación local; no acredita el estado de producción.
