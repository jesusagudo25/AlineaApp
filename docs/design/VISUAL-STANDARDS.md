# Estándar visual permanente de AlineaApp

UI V2 es la identidad aprobada. [Contrato global](ALINEA-UI-V2.md), [sistema visual](../DESIGN_SYSTEM.md), [referencias por fase](mockups/README.md). Este estándar es permanente para las fases que modifican interfaz; no amplía autorización funcional.

1. Leer contrato vigente y abrir visualmente los mockups aprobados antes de escribir UI/CSS. Mantener composición, jerarquía, proporciones, Plus Jakarta Sans local, colores y espaciados. Inicio y Nuevo gasto son la base global.
2. Reutilizar tokens, marca oficial, iconos y componentes compartidos. No reinterpretar mockups, introducir otra dirección visual ni rediseñar pantallas sin aprobación.
3. Conservar todas las operaciones existentes, aunque la referencia no las ilustre. Un mockup no reemplaza contratos financieros, accesibilidad, estados de carga/error ni seguridad.
4. No incorporar marcos/dispositivos, barras del sistema, textos explicativos externos ni saldos ilustrativos. Datos de pruebas solo sintéticos y aislados.
5. Generar capturas de viewport de las pantallas intervenidas y compararlas con referencias: composición, alineación, jerarquía, medidas, colores, tipografía y espaciado. Registrar discrepancias concretas, no una puntuación estética inventada.
6. Justificar adaptaciones responsive y de accesibilidad: foco visible, nombres accesibles, controles táctiles, contraste, textos largos, paneles desplazables y teclado. No sacrificar funcionalidad para copiar un raster.
7. Validar proporcionalmente al cambio: componentes relacionados, typecheck/build y recorrido integrado móvil/escritorio con datos sintéticos; inspeccionar las capturas y corregir desviaciones observadas. No repetir suites backend/infraestructura ajenas.
8. Registrar resultados y pendientes en `docs/` y evidencias por fase en `docs/evidence/`. No declarar aprobación estética del propietario a partir de tests.

## 03.1 — Privacidad

[Referencia aprobada](mockups/03.1-privacidad/home-privacy.png): lámina compuesta con Home oculto/visible y explicaciones externas. El ojo va dentro de la tarjeta de saldo, alineado con su cifra principal; tachado al ocultar y abierto al mostrar. Fondo blanco, azul UI V2, bordes redondeados; conservar distribución del Home actual. Los puntos sustituyen importes en consulta sin texto monetario escondido en el DOM accesible.

Conservar etiquetas y funciones de 03.2B (consumo, salidas, pagos, auditoría), aunque la lámina use etiquetas abreviadas. Mantener disponible estimado y su explicación real. Los importes necesarios para introducir/revisar/confirmar una operación se muestran. No es cifrado ni un cambio de autorización.

## 03.5/03.6 — Feedback y categorías

Usar las [referencias organizadas](mockups/README.md) para tarjetas de feedback con icono y texto: verde éxito, rojo error, ámbar advertencia y azul información/procesamiento. Mantenerlos en el flujo, sin cubrir campos, navegación ni safe areas. Los éxitos se anuncian sin exigir interacción y se retiran tras ocho segundos; errores y decisiones permanecen disponibles. No introducir campana, alertas programadas, presupuestos ni reglas financieras a partir de ejemplos de las láminas.

Iconos locales duotono en cuadrícula, selección con borde y estado accesible, colores de catálogo con pares de primer plano/fondo contrastados y vista previa inmediata. Conservar selectores nativos e identidades financieras. Los iconos de transferencias y pagos siguen indicando su naturaleza. Respetar privacidad: feedback sin cifras ni referencias sensibles; importes necesarios únicamente dentro de captura y confirmación.
