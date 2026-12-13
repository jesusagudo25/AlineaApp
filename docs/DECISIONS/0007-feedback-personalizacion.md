# ADR 0007 — Feedback y apariencia de categorías

Fecha: 2026-12-12, America/Panama. Alcance: [03.5/03.6](../contracts/03.5-03.6-EXPERIENCIA.md).

- Reutilizar React, SVG duotono, formularios y tokens UI V2. No incorporar dependencias ni sustituir navegación, Inicio o selectores nativos.
- Un componente compartido presenta éxito, error, advertencia, información y procesamiento. El feedback vive en el flujo para no superponer campos, acciones, teclado ni navegación. Éxitos sin interacción obligatoria, durante ocho segundos; decisiones y errores persistentes en el formulario.
- Una respuesta perdida o inesperada no acredita ausencia de escritura. Conservar borrador y claves vigentes. Operaciones con idempotencia recuperan el resultado al reintentar sin cambios; catálogos mantienen sus restricciones de nombre y versión, sin prometerles idempotencia nueva.
- Los mensajes globales no interpolan cifras, nombres de cuenta ni datos de movimientos. Los importes de revisión/confirmación siguen bajo las excepciones necesarias de privacidad 03.1.
- Añadir únicamente `IconKey` y `ColorKey` opcionales a categoría. Identificadores de catálogo cerrado validados por servidor, sin CSS, URL, imágenes ni SVG de usuario. Ausencia implica fallback por nombre/azul compatible. Cliente anterior que omite las propiedades conserva su valor al editar.
- La apariencia pertenece a la categoría actual, no a cada movimiento: editarla se refleja en representaciones de movimientos vinculados sin modificar filas históricas, clasificación ni relaciones.
- Extender los catálogos de iconos en código no necesita migrar el modelo. Los colores se resuelven localmente a pares contrastados. La validación se limita a PostgreSQL sintético y UI local; ninguna migración habitual o productiva.
