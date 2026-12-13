# Alcance por fases

- **00 — Fundaciones:** plataforma local, configuración persistente, pruebas, Docker y operación documentada; validada. 00B se conserva como prototipo técnico con dirección visual rechazada.
- **01 — Autenticación OTP:** Identity, permitidos, cookies, CSRF, límites y aislamiento implementados y probados localmente.
- **02A — Brevo SMS:** adaptador integrado; envío real pendiente de aprobación, créditos y autorización.
- **02B — Bancos, cuentas y categorías:** implementados y validados con PostgreSQL y UI aislados; su informe original registraba la migración habitual pendiente. La consolidación posterior se documenta en 02F.1.
- **02C — Transacciones:** libro único, saldos derivados, ingresos/gastos/transferencias, auditoría, edición y anulación. [Resultado](FASE-02C-RESULTADOS.md).
- **02D — Tarjetas y compromisos:** compras, pagos y ocurrencias vinculados al libro; previsiones separadas. [Resultado](FASE-02D-RESULTADOS.md).
- **02E — Inicio y experiencia:** resumen conectado a lecturas financieras. [Resultado](FASE-02E-RESULTADOS.md). La identidad global posterior UI V2 está documentada en [contrato visual](design/ALINEA-UI-V2.md).
- **02F.1 / 02F.2 — Consolidación y preparación:** [consolidación](02F.1-RESULTADOS.md) y [preparación ARM64/operación](02F.2-RESULTADOS.md). Estos resultados históricos no verifican el estado productivo actual.
- **Entregas transversales:** [AUTH V2.1](AUTH-V2.1.md), [AUTH V2.2](AUTH-V2.2.md) y [PWA V1](PWA-V1.md). Mantener sus reglas vigentes.

## Fase 03 — Evolución funcional de AlineaApp

Plan registrado el 2026-12-12, America/Panama. El propietario reporta uso productivo con información real; esta entrega no verifica ni accede a ese entorno. Cada implementación requiere contrato y aprobación propios. La numeración no determina el orden de ejecución: se comienza por **03.2**.

| Fase | Propósito | Estado / dependencia |
|---|---|---|
| 03.1 | Privacidad de montos y cuentas | Implementada y validada localmente: [contrato](contracts/03.1-PRIVACIDAD.md), [resultados](FASE-03.1-RESULTADOS.md). Estado temporal sin persistencia. |
| 03.2 | Integridad financiera, tarjetas y reversiones | **03.2A terminado**: [diagnóstico](FASE-03.2A-DIAGNOSTICO.md). **03.2B autorizado e implementado localmente**: [contrato](contracts/03.2B-INTEGRIDAD.md), [resultados y validación](FASE-03.2B-RESULTADOS.md). Sin publicación; las demás fases requieren aprobación independiente. |
| 03.3 | Calendario financiero | Planificada; apoyarse en ocurrencias y fechas de negocio verificadas en 03.2. |
| 03.4 | Gráficos y estadísticas | Planificada; distinguir consumo, flujo de dinero, deuda y transferencias. |
| 03.5 | Alertas y experiencia UX/UI | Implementada localmente junto con 03.6: [contrato](contracts/03.5-03.6-EXPERIENCIA.md), [resultados](FASE-03.5-03.6-RESULTADOS.md). Feedback visual sin canales externos ni alertas programadas. |
| 03.6 | Iconos y colores de categorías | Implementada localmente junto con 03.5: iconos y colores de catálogo por categoría, con migración aditiva validada únicamente en PostgreSQL sintético. [Resultados](FASE-03.5-03.6-RESULTADOS.md). |
| 03.7 | Motor de inteligencia financiera basado en reglas | Planificada; cálculos deterministas verificables, recomendaciones separadas del libro. |
| 03.8 | IA generativa opcional | Planificada; depende de reglas fiables, privacidad, consentimiento y contrato de proveedor/costos. Sin autoridad para modificar saldos. |

Las autorizaciones 03.2A/03.2B no implementan las demás fases ni habilitan IA, notificaciones, reservas o automatizaciones. No se consultan datos productivos; no hay cambios de Cloudflare/Raspberry Pi, despliegues, paquetes ARM64, commits ni pushes. La validación se limita a datos sintéticos locales y pruebas proporcionales al riesgo.

## 03.R1 — Preparación de actualización

Versión `03r1-20261212-01`: consolida 03.2A/03.2B, 03.1 y 03.5/03.6 mediante el mecanismo ARM64 de 02F.2. [Informe](03.R1-RESULTADOS.md), [manual para el propietario](03.R1-ACTUALIZACION.md) y [contrato](contracts/03.R1-PREPARACION.md). Incluye el parche mínimo de seguridad Identity/runtime 10.0.16 autorizado posteriormente. Ensayo sintético ARM64 emulado, respaldo/restauración aislada y conservación verificados; única migración nueva CategoryAppearance. El estado histórico anterior se conserva: esta autorización posterior permite el paquete y un commit local, sin push.

Preparación local; no instalada en producción. Raspberry Pi física, OTP/Passkey del propietario, espacio/almacenamiento externo reales y apertura final quedan para la instalación manual del propietario. No se iniciaron 03.3, 03.4, 03.7 ni 03.8.
