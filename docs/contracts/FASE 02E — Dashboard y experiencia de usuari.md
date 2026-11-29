# FASE 02E — Dashboard y experiencia de usuario de AlineaApp

Implementa exclusivamente el cierre de experiencia funcional y visual del MVP.

## Contexto

Las Fases 02B, 02C y 02D ya implementaron bancos, cuentas, categorías, transacciones, tarjetas y compromisos.

La identidad visual propuesta en Fase 00B fue rechazada. No debe considerarse aprobada ni reutilizarse automáticamente como referencia definitiva.

## 1. Dashboard financiero real

Conectar el inicio de AlineaApp con los datos reales del usuario autenticado:

- Saldo total de cuentas.
- Ingresos y gastos del período.
- Disponible estimado, descontando compromisos pendientes.
- Cuentas y tarjetas.
- Próximos compromisos.
- Últimos movimientos.
- Acción principal para registrar una transacción.

No utilizar datos ficticios ni gráficos decorativos.

## 2. Experiencia y navegación

- Revisar las pantallas existentes de bancos, cuentas, categorías, tarjetas, transacciones y compromisos.
- Garantizar navegación coherente en móvil y escritorio.
- Priorizar el registro rápido de gastos desde el teléfono.
- Corregir formularios difíciles de utilizar, navegación que oculte controles y problemas de jerarquía.
- Mantener estados de carga, vacío, error y confirmación.

## 3. Dirección visual

Utilizar las referencias originales seleccionadas para AlineaApp, si están disponibles como archivos accesibles en el repositorio.

La referencia principal corresponde a una aplicación financiera contemporánea en verdes suaves y petróleo; la complementaria utiliza minimalismo editorial.

No basta con mencionar estos estilos. Analizar las imágenes y extraer características concretas de composición, tipografía, color, proporciones y densidad.

Si las imágenes no están disponibles, no inventar una comparación. Continuar con la integración funcional y dejar la aprobación estética pendiente.

No crear landing pages, banners de prototipo ni pantallas decorativas.

## 4. Validación con Playwright

- Verificar las pantallas reales en móvil y escritorio.
- Probar navegación, registro rápido y visualización de información financiera.
- Inspeccionar las capturas renderizadas.
- Detectar y corregir problemas visuales concretos.
- No considerar aprobado el diseño simplemente porque las pruebas E2E pasen.

## 5. Restricciones

- No modificar cálculos financieros, autenticación ni Brevo.
- No agregar nuevos módulos.
- No aplicar migraciones al entorno habitual sin autorización.
- Utilizar bases aisladas para pruebas.
- No realizar commits, pushes ni despliegues.
- Evitar regresiones completas innecesarias.

## Entrega

Resumen breve de cambios, dashboard conectado, capturas de móvil/escritorio, pruebas realizadas y pendientes.

Detenerse al finalizar Fase 02E.