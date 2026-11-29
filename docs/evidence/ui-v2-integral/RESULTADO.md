# UI V2 · extensión integral

Identidad global aprobada por el propietario y aplicada a los módulos existentes. Inicio y Nuevo gasto conservan su composición aprobada; saludo según hora local, ingresos reutilizan QuickMovement y el resto comparte PageHeading, EmptyState, FormSheet y UiIcon. Actualizados AGENTS.md, DESIGN_SYSTEM y la skill frontend-design existente. Sin dependencias nuevas.

## Verificación

| Comprobación | Resultado |
|---|---|
| Build / TypeScript estricto | Aprobado |
| Regresión frontend al cierre | 49/49, 12 archivos |
| Playwright integral | 2/2: móvil 390×844 y escritorio 1440×900; comprobaciones adicionales a 320×740 |
| Operaciones reales | Registro/login/logout; bancos y categorías con edición; cuentas de efectivo/bancarias; ingreso, transferencia, gasto, edición/anulación; tarjetas de débito/crédito, compras/pago/edición; compromiso semanal, realización y pausa |
| Persistencia / saldo | Saldo final comprobado en servidor/UI: 1821.00 USD en ambos recorridos |
| Interacción | Sin overflow horizontal; navegación móvil sin tapar acciones; foco contenido/restaurado, fondo inerte y campo accesible con altura reducida a 500px |

Evidencia reproducible: [Playwright](playwright-results.json), [cobertura móvil](coverage-mobile.json), [escritorio](coverage-desktop.json), [geometría y foco](interaction.json). Las comprobaciones usan una nueva base aislada dentro del PostgreSQL local y OTP DevelopmentMailbox. No se tocaron datos habituales, backend, endpoints, reglas, Brevo, Docker ni dependencias. No se ejecutaron suites backend.

## Capturas reales inspeccionadas

| Pantalla | Móvil | Escritorio |
|---|---|---|
| Acceso | [Ver](acceso-mobile.png) | [Ver](acceso-desktop.png) |
| Registro / OTP | [Registro](registro-mobile.png), [OTP](otp-mobile.png) | [Registro](registro-desktop.png), [OTP](otp-desktop.png) |
| Actividad / filtros | [Actividad](actividad-mobile.png), [filtros](actividad-filtros-mobile.png) | [Actividad](actividad-desktop.png), [filtros](actividad-filtros-desktop.png) |
| Ingreso / transferencia | [Ingreso](nuevo-ingreso-mobile.png), [transferencia](transferencia-mobile.png) | [Ingreso](nuevo-ingreso-desktop.png), [transferencia](transferencia-desktop.png) |
| Detalle / edición / anulación | [Detalle](movimiento-detalle-mobile.png), [editar](movimiento-editar-final-mobile.png), [anular](movimiento-anular-mobile.png) | [Detalle](movimiento-detalle-desktop.png), [editar](movimiento-editar-final-desktop.png), [anular](movimiento-anular-desktop.png) |
| Bancos | [Ver](bancos-mobile.png) | [Ver](bancos-desktop.png) |
| Cuentas / configuración | [Cuentas](cuentas-mobile.png), [inicio](configuracion-inicial-mobile.png), [editar](cuenta-editar-mobile.png) | [Cuentas](cuentas-desktop.png), [inicio](configuracion-inicial-desktop.png), [editar](cuenta-editar-desktop.png) |
| Categorías | [Ver](categorias-mobile.png) | [Ver](categorias-desktop.png) |
| Tarjetas / compra / pago | [Tarjetas](tarjetas-mobile.png), [compra](tarjeta-compra-mobile.png), [pago](tarjeta-pago-mobile.png) | [Tarjetas](tarjetas-desktop.png), [compra](tarjeta-compra-desktop.png), [pago](tarjeta-pago-desktop.png) |
| Compromisos | [Pendientes](compromisos-mobile.png), [crear](compromiso-nuevo-mobile.png), [guardar](compromiso-guardar-mobile.png), [confirmar](compromiso-confirmar-mobile.png) | [Pendientes](compromisos-desktop.png), [crear](compromiso-nuevo-desktop.png), [confirmar](compromiso-confirmar-desktop.png) |
| Resumen | [Ver](resumen-mobile.png) | [Ver](resumen-desktop.png) |
| Ajustes / perfil | [Ver](ajustes-perfil-mobile.png) | [Ver](ajustes-perfil-desktop.png) |
| Inicio / error | [Inicio](inicio-final-mobile.png), [error](tarjetas-error-mobile.png) | [Inicio](inicio-final-desktop.png), [error](tarjetas-error-desktop.png) |

Se corrigieron el propósito retenido en registro después de cerrar sesión, la jerarquía del importe en detalle, el espacio de filas móviles y la superposición del pie de formularios largos. Las capturas finales de esos formularios se reabrieron sin escrituras financieras; conservan scroll normal para acceder a Guardar. No se considera aprobación estética automática de cada pantalla.

## Revisión y límites

Aplicación completa en **http://127.0.0.1:5176**, con ventanas móvil y escritorio autenticadas y datos sintéticos. Sus sesiones duran 30 minutos; son distintas de la sesión habitual. El entorno de 8080 conserva su imagen anterior, sin reconstrucción ni despliegue.

Pendientes reales: revisión del propietario de las nuevas pantallas, Safari/teclado en dispositivo físico y lector de pantalla real. La reducción de viewport prueba geometría, no acredita esos dispositivos. No se introdujeron nuevas capacidades financieras ni edición de perfil por endpoints nuevos.

Comandos focalizados: desde frontend, `npm.cmd run build`, `npm.cmd test` y `npx.cmd playwright test --config playwright.ui-v2-integral.config.ts`. E2E requiere el entorno aislado privado de `.local/ui-v2-integral/`, API 5086, Vite 5176 y puente 5546, con una base nueva y los teléfonos sintéticos autorizados. `UI_V2_RECAPTURE=1` elige el segundo par de ensayo; no repetir sobre cuentas ya pobladas. Claves, conexiones y sesiones permanecen solo en `.local/`, ignorado por Git.

Sin commits, pushes, despliegues ni cambios Cloudflare/Raspberry Pi. El directorio docs/logos apareció como cambio externo durante el trabajo y se dejó intacto.
