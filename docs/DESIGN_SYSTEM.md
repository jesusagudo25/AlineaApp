# AlineaApp · UI V2

Fuente de verdad: [contrato UI V2](design/ALINEA-UI-V2.md). Sustituye la dirección verde de 00B; el [informe histórico](FASE-00B-RESULTADOS.md) y sus evidencias se conservan. Las cuatro referencias se inspeccionaron visualmente: mockups de composición, paleta y concepto. No reproducir marco, elementos del sistema operativo ni campana.

| Uso | Token |
|---|---|
| Azul principal / hover / oscuro | #078DEE / #0673CC / #0351AB |
| Azul claro / suave | #A6D8FA / #E8F4FD |
| Superficie / fondo / neutro | #FFFFFF / #F8FAFC / #F4F6F8 |
| Texto / secundario / deshabilitado | #1C252E / #637381 / #919EAB |
| Separadores | #E4E9EF |
| Éxito / advertencia / error / info | #22C55E / #FFAB00 / #FF5630 / #078DEE |

Semánticos brillantes para acentos y superficies. Texto de error #B42318 y éxito #147D45; texto pequeño azul #0351AB; blanco sobre #0673CC. Entrada #7C8996 y foco 3px #0351AB. Comprobar contraste AA renderizado.

Plus Jakarta Sans variable local, fuente y licencia OFL en frontend/public/fonts/, sin peticiones remotas. Números tabulares, tarjetas 16px y controles 12px; SVG duotono y sombras discretas. Espaciado 4/8/12/16/20/24/32px.

Inicio: marca y perfil, saludo 24px, saldo real ~36px, ingresos/gastos en dos columnas, disponible estimado explícito, Registrar gasto 56px y movimientos en filas de 68px. Período compacto en Resumen. Navegación única Inicio / Actividad / Resumen / Ajustes, inferior móvil y lateral escritorio. Ajustes conserva acceso a operaciones existentes, sin rediseñarlas.

Nuevo gasto: pantalla completa móvil y panel escritorio. Gasto inicial / Ingreso alternativo, importe decimal protagonista, categorías propias en tres columnas, medio real visible y editable, fecha Panamá y concepto editable derivado de categoría. Guardar confirma éxito real, conserva idempotencia y refresca Inicio. Scroll y footer adhesivo sin navegación inferior superpuesta.

Primera entrega limitada a Inicio + Nuevo gasto. Capturas 390x844, 320x740 y 1440x900 en docs/evidence/ui-v2/; datos sintéticos solo en base aislada. Verificar vacío, error, foco, geometría, contraste y gasto persistido. Aprobación estética del propietario pendiente antes de extender a otras pantallas.